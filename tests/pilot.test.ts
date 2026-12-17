import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { balances, empty, totals, update, type Ledger } from "../lib/ledger";
import { tasks } from "../lib/tasks";

function sample(name: string): Record<string, string>[] {
  return parse(readFileSync("samples/" + name + ".csv"), {
    columns: true,
    skip_empty_lines: true,
  });
}

function purchase() {
  const rates = sample("rates");
  let s = empty("pilot", "Example Pharmacy", "TEST");
  for (const { company } of rates) {
    s = update(
      s,
      {
        kind: "company",
        data: { name: company, cycle: "Monthly", days: 30, lead: 7, repeat: 7 },
      },
      "reviewer",
    );
  }
  s = update(
    s,
    {
      kind: "rates",
      retro: false,
      data: rates.map((r) => ({
        ...r,
        exclude: r.exclude === "true",
        evidence: r.evidence === "true",
        reference: "Sample agreement",
        category: "Commercial terms",
      })),
    },
    "reviewer",
  );
  const items = sample("invoice");
  return update(s, { kind: "invoice", ...items[0], items }, "reviewer");
}

const report = (s: Ledger) =>
  balances(s, "2026-12-01", "2026-12-31", "2026-12-15");

test("sample files reconcile from two DIN rates through a confirmed receipt", () => {
  const s = purchase();
  const before = totals(report(s));
  assert.equal(before.purchases, 300000);
  assert.equal(before.expected, 50000);
  assert.equal(before.received, 0);
  const rows = sample("statement");
  const paid = update(
    s,
    {
      kind: "receipt",
      data: {
        ...rows[0],
        allocations: rows.map((r) => ({
          period: r.period + "-01",
          amount: r.allocated,
        })),
      },
    },
    "reviewer",
  );
  const after = report(paid);
  assert.equal(totals(after).received, 20000);
  assert.equal(totals(after).outstanding, 30000);
  assert.equal(after.find((x) => x.company === "Apotex")?.status, "Paid");
  assert.equal(
    after.find((x) => x.company === "Teva Canada")?.outstanding,
    30000,
  );
});

test("opening and resolving a dispute preserves the estimated and received amounts", () => {
  const s = purchase();
  const key = report(s)[0].key;
  const command = { kind: "dispute", key };
  const disputed = update(s, command, "reviewer");
  assert.equal(report(disputed)[0].status, "Disputed");
  assert.deepEqual(totals(report(disputed)), totals(report(s)));
  assert.equal(
    tasks(disputed, "2026-12-15").filter((a) => a.title === "Disputed payment")
      .length,
    1,
  );
  const resolved = update(disputed, command, "reviewer");
  assert.deepEqual(report(resolved), report(s));
});
