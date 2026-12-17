import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, uid } from "../lib/ledger";
test("Postgres approval, duplicate pharmacy, tenant document binding, concurrency and access restrictions", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint);`);
    await pg.exec(await readFile("supabase/schema.sql", "utf8"));
    const applicant = uid(),
      reviewer = uid(),
      app = uid(),
      pid = uid(),
      pid2 = uid();
    await pg.query("insert into auth.users values ($1),($2)", [
      applicant,
      reviewer,
    ]);
    const apply = (id: string) =>
      pg.query(
        "insert into applications(id,user_id,email,ocp,name,applicant,address,approver,position,phone,proof) values ($1,$2,'test@example.com','123','A','B','C','D','Owner','123','signed')",
        [id, applicant],
      );
    await apply(app);
    const approve = (id: string, user: string, pid: string) =>
      pg.query("select approve_application($1,$2,'{}',$3)", [
        id,
        user,
        JSON.stringify(empty(pid, "A", "123")),
      ]);
    await assert.rejects(approve(app, applicant, pid));
    await approve(app, reviewer, pid);
    const dup = uid();
    await apply(dup);
    await assert.rejects(approve(dup, reviewer, pid2));
    assert.equal((await pg.query("select * from memberships")).rows.length, 1);
    await pg.query(
      "insert into pharmacies(id,ocp,ledger) values($1,'124','{}')",
      [pid2],
    );
    const file = uid();
    await pg.query(
      "insert into documents(id,pharmacy_id,hash,name,path) values($1,$2,'1','test','test')",
      [file, pid],
    );
    const commit = (id: string, version: number, doc: string | null) =>
      pg.query("select commit_ledger($1,$2,'{}',$3)", [id, version, doc]);
    await assert.rejects(commit(pid2, 0, file));
    await commit(pid2, 0, null);
    await commit(pid, 0, file);
    await assert.rejects(commit(pid, 0, null));
    await assert.rejects(commit(pid, 1, file));
    for (const role of ["anon", "authenticated"]) {
      await pg.exec("set role " + role);
      await assert.rejects(pg.query("select * from pharmacies"));
      await assert.rejects(pg.query("select * from applications"));
      await assert.rejects(commit(pid, 1, null));
      await pg.exec("reset role");
    }
  } finally {
    await pg.close();
  }
});
