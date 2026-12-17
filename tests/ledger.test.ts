import { test } from "node:test";
import assert from "node:assert/strict";
import {
  update,
  empty,
  balances,
  totals,
  dueDate,
  commands,
  pa,
} from "../lib/ledger";
import { authorized, decision, project, registration } from "../lib/access";
import { tasks } from "../lib/tasks";
import { candidate, identify } from "../lib/extract";
import { seal, unseal } from "../lib/server";
const data = {
  name: "A",
  cycle: "Monthly" as const,
  days: 30,
  lead: 7,
  repeat: 7,
};
const pharmacy = update(
  empty("test", "Test", "123"),
  { kind: "company", data },
  "admin",
);
const rate = {
  company: "A",
  din: "",
  start: "2026-01-01",
  end: "",
  category: "Terms",
  reference: "Agreement",
  exclude: false,
  evidence: false,
  percent: 10,
};
const rates = (...data: (typeof rate)[]) => ({
  kind: "rates",
  data,
  retro: false,
});
const price = [1000, 2000, 1500, 3000, 2500],
  pct = [20, 15, 25, 10, 30];
const items = price.map((value, i) => ({
  company: "A",
  din: "0000000" + i,
  product: "Product " + i,
  qty: 1,
  price: value,
  sku: "sku" + i,
}));
const invoice = {
  kind: "invoice",
  date: "2026-02-05",
  number: "1",
  supplier: "W",
  items,
  fees: 13,
  total: 10013,
};
const flat = update(pharmacy, rates(rate), "admin");
const posted = update(flat, invoice, "staff");
const receipt = {
  kind: "receipt",
  data: {
    company: "A",
    date: "2026-03-01",
    method: "Deposit",
    amount: 500,
    reference: "r1",
    allocations: [{ period: "2026-02-01", amount: 500 }],
  },
};
test("five DIN example exactly reconciles", () => {
  const s = update(
    update(
      pharmacy,
      rates(...items.map((x, i) => ({ ...rate, din: x.din, percent: pct[i] }))),
      "a",
    ),
    invoice,
    "b",
  );
  const t = totals(balances(s, "2026", "2027"));
  assert.equal(t.expected, 192500);
  assert.equal(t.purchases - t.expected, 807500);
  assert.equal(t.rate, 19.25);
});
test("flat rate, exclusions and overrides", () => {
  const s = update(
    update(
      flat,
      rates(
        { ...rate, din: items[0].din, exclude: true },
        { ...rate, din: items[1].din, percent: 15 },
      ),
      "a",
    ),
    invoice,
    "a",
  );
  assert.deepEqual(
    s.lines.map((x) => x.pa),
    [0, 30000, 15000, 30000, 25000],
  );
  assert.equal(pa(5, 10), 1);
});
test("zero is distinct from missing and historical changes require confirmation", () => {
  const s = update(pharmacy, invoice, "a");
  assert.equal(tasks(s).filter((x) => x.title === "Rate required").length, 5);
  const zero = update(s, rates({ ...rate, percent: 0 }), "a");
  assert.equal(zero.lines[0].pa, 0);
  assert.equal(update(zero, rates(rate), "a").lines[0].pa, 0);
  assert.equal(
    update(zero, { ...rates(rate), retro: true }, "a").lines[0].pa,
    10000,
  );
});
test("wrong totals, duplicate identifiers and unrecognized manufacturers are rejected", () => {
  for (const cmd of [
    invoice,
    { ...invoice, number: "2", total: 10001 },
    { ...invoice, number: "3", items: [{ ...items[0], company: "B" }] },
  ])
    assert.throws(() => update(posted, cmd, "a"));
});
test("multi-manufacturer wholesale invoice", () => {
  const s = update(
    flat,
    { kind: "company", data: { ...data, name: "B" } },
    "a",
  );
  const rows = balances(
    update(
      s,
      {
        ...invoice,
        items: items.map((x, i) => (i ? x : { ...x, company: "B" })),
      },
      "a",
    ),
    "2026",
    "2027",
  );
  assert.equal(rows.length, 2);
  assert.equal(totals(rows).missing, 100000);
});
test("partial returns reverse original pennies including rounding remainder", () => {
  let s = update(
    flat,
    { ...invoice, items: [{ ...items[0], qty: 3, price: 0.05 }], total: 13.15 },
    "a",
  );
  s = update(s, rates({ ...rate, start: "2026-03-01", percent: 45 }), "a");
  const cmd = {
    kind: "return",
    date: "2026-03-04",
    original: s.lines[0].id,
    qty: 1,
  };
  for (let i = 0; i < 3; i++) s = update(s, { ...cmd, number: "CR" + i }, "a");
  assert.equal(
    s.lines.reduce((a, x) => a + x.pa!, 0),
    0,
  );
  assert.throws(() => update(s, { ...cmd, number: "CR4" }, "a"));
});
test("monthly, quarterly, due and weekly reminders", () => {
  assert.equal(
    dueDate({ ...data, cycle: "Quarterly", days: 45 }, "2026-01-01"),
    "2026-05-15",
  );
  for (const date of ["2026-03-23", "2026-03-30", "2026-04-06"])
    assert.ok(tasks(posted, date).some((x) => x.notify));
  assert.ok(!tasks(posted, "2026-04-07").some((x) => x.notify));
});
test("partial and overdue receipts, duplicate and invalid allocations", () => {
  const s = update(posted, receipt, "a");
  assert.equal(balances(s, "2026", "2027", "2026-03-03")[0].status, "Partial");
  assert.equal(balances(s, "2026", "2027", "2026-04-01")[0].overdue, 50000);
  assert.throws(() => update(s, receipt, "a"));
  assert.throws(() =>
    update(posted, { ...receipt, data: { ...receipt.data, amount: 750 } }, "a"),
  );
});
test("30 synthetic invoices, split remittance and overpayment", () => {
  let s = flat;
  for (let i = 1; i <= 30; i++)
    s = update(
      s,
      {
        ...invoice,
        number: String(i),
        date: i <= 15 ? "2026-02-01" : "2026-03-01",
      },
      "a",
    );
  for (let i = 0; i < 3; i++)
    s = update(
      s,
      {
        ...receipt,
        data: {
          ...receipt.data,
          reference: "split" + i,
          amount: 10500,
          allocations: [
            { period: "2026-02-01", amount: 5000 },
            { period: "2026-03-01", amount: 5500 },
          ],
        },
      },
      "a",
    );
  const rows = balances(s, "2026", "2027");
  assert.equal(totals(rows).expected, 3000000);
  assert.equal(rows[0].status, "Paid");
  assert.equal(rows[1].diff, -150000);
});
test("product mapping and incomplete extraction guard", () => {
  const row = { sku: "sku1", supplier: "W", din: "" };
  assert.ok(identify(posted, row));
  assert.equal(row.din, items[1].din);
  assert.throws(() => candidate(posted, [row], "doc"));
});
test("access projection and review enforce authorization", () => {
  const view = project(posted, "staff");
  assert.equal(view.lines[0].pa, null);
  assert.deepEqual(view.rates, []);
  assert.equal(view.audit.length, 0);
  assert.equal(authorized("accountant", commands.parse(rates(rate))), false);
  assert.equal(authorized("staff", commands.parse(invoice)), false);
  assert.equal(authorized("administrator", commands.parse(invoice)), true);
  assert.equal(registration.safeParse({ ocp: "" }).success, false);
  assert.equal(
    decision.safeParse({ checked: "on", approval: "on" }).success,
    false,
  );
});
test("OAuth encryption detects tampering", () => {
  process.env.MAIL_KEY = "aa".repeat(32);
  const value = seal("test-only");
  assert.equal(unseal(value), "test-only");
  assert.throws(() => unseal(value.slice(0, -5) + "aaaaa"));
});
test("decisions stay with the manufacturer, preserve history and never activate a rate", () => {
  const d = {
    company: "A",
    text: "Review next quarter",
    rep: "Maya",
    status: "Decision",
    due: "",
  };
  const s = update(posted, { kind: "note", data: d }, "admin");
  assert.equal(s.notes[0].company, "A");
  assert.equal(s.notes[0].status, "Decision");
  assert.deepEqual(s.rates, posted.rates);
  assert.equal(tasks(s).length, tasks(posted).length);
  assert.throws(() =>
    update(
      s,
      { kind: "note", id: s.notes[0].id, data: { ...d, text: "Replacement" } },
      "admin",
    ),
  );
});
