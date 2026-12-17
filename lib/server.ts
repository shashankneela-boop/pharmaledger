import { createClient } from "@supabase/supabase-js";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { type Ledger, update, uid, commands } from "./ledger";
export function db() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY,
    url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !key) throw Error("Private server is not configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function seal(token: string) {
  const nonce = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.MAIL_KEY!, "hex"),
      nonce,
    );
  const data = Buffer.concat([cipher.update(token), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString("base64");
}
export function unseal(token: string) {
  const raw = Buffer.from(token, "base64"),
    d = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.MAIL_KEY!, "hex"),
      raw.subarray(0, 12),
    );
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString();
}
export async function exchange(params: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      ...params,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  });
  if (!r.ok) throw Error("Reconnect Gmail");
  return r.json();
}
export async function signed(path: string) {
  const { data, error } = await db()
    .storage.from("private-ledger")
    .createSignedUrl(path, 600);
  if (error) throw Error("Document unavailable");
  return data.signedUrl;
}
export async function storeFile(folder: string, file: File, proof = false) {
  if (!file || !file.size || file.size > 10485760)
    throw Error("File must be under 10 MB");
  const raw = Buffer.from(await file.arrayBuffer());
  const type =
    raw.subarray(0, 5).toString() === "%PDF-"
      ? "application/pdf"
      : raw.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "image/png"
        : raw.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "image/jpeg"
          : "";
  if (!type || (proof && type !== "application/pdf"))
    throw Error("Unsupported file format");
  const path = folder + "/" + uid(),
    hash = createHash("sha256").update(raw).digest("hex");
  const { error } = await db()
    .storage.from("private-ledger")
    .upload(path, raw, { contentType: type });
  if (error) throw Error("Private upload failed");
  return { path, hash };
}
export async function ingest(id: string, file: File, source = "") {
  const client = db(),
    { path, hash } = await storeFile(id, file);
  const { data, error } = await client
    .from("documents")
    .insert({
      pharmacy_id: id,
      path,
      hash,
      name: file.name.slice(0, 200),
      source,
    })
    .select()
    .single();
  if (error) {
    await client.storage.from("private-ledger").remove([path]);
    throw Error(
      error.code === "23505" ? "Duplicate document" : "Upload failed",
    );
  }
  return { ...data, url: await signed(path) };
}
export async function commit(s: Ledger, cmd: unknown, actor: string) {
  const c = commands.parse(cmd),
    next = update(s, c, actor);
  const { error } = await db().rpc("commit_ledger", {
    pid: s.id,
    previous: s.audit.length,
    updated: next,
    file_id: ("doc" in c && c.doc) || null,
  });
  if (error)
    throw Error(
      "Ledger changed or document already posted. Refresh and review.",
    );
}
