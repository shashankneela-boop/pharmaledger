import Decimal from "decimal.js";
import { z } from "zod";

export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const shift = (date: string, n: number) =>
  iso(new Date(Date.parse(date) + 86400000 * n));
export const month = (date: string, n = 0) =>
  iso(new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1 + n, 1)));
export const uid = () => crypto.randomUUID();
const str = z.string().trim().min(1).max(300),
  blank = z.string().trim().max(300).default(""),
  date = z.iso.date(),
  din = z.string().regex(/^\d{8}$/, "Enter an eight-digit DIN");
const amount = z
  .union([z.string().trim().min(1), z.number()])
  .pipe(z.coerce.number<string | number>().finite().min(0).max(1e9));
const common = { company: str };
const rate = z.object({
  ...common,
  din: z.union([din, z.literal("")]),
  start: date,
  end: z.union([date, z.literal("")]),
  percent: z
    .union([z.number(), z.string().trim().min(1)])
    .pipe(z.coerce.number<string | number>().min(0).max(100)),
  exclude: z.boolean(),
  evidence: z.boolean(),
  category: str,
  reference: str,
});
const company = z.object({
  name: str,
  cycle: z.enum(["Monthly", "Quarterly", "Unscheduled"]),
  days: z.coerce.number().int().min(0).max(365),
  lead: z.coerce.number().int().min(0).max(90),
  repeat: z.coerce.number().int().min(1).max(90),
});
const line = z.object({
  ...common,
  din,
  product: str,
  molecule: blank,
  strength: blank,
  form: blank,
  pack: blank,
  sku: blank,
  qty: z.coerce.number().int().positive().max(1e7),
  price: amount,
  payer: blank,
});
const receipt = z.object({
  ...common,
  date,
  method: str,
  amount: amount.refine(
    (n) => n > 0 && cents(n) / 100 === n,
    "Enter a positive amount with up to two decimal places",
  ),
  reference: str,
  allocations: z
    .array(
      z.object({
        period: date,
        amount: amount.refine(
          (n) => n > 0 && cents(n) / 100 === n,
          "Enter a positive amount with up to two decimal places",
        ),
      }),
    )
    .min(1),
  note: blank,
});
const note = z.object({
  ...common,
  text: z.string().trim().min(1).max(3000),
  rep: blank,
  due: z.union([z.literal(""), date]),
  status: z.enum([
    "Decision",
    "Note",
    "Proposed",
    "Awaiting confirmation",
    "Confirmed",
    "Fulfilled",
    "Expired",
    "Disputed",
  ]),
});
const rep = z.object({
  ...common,
  name: str,
  email: z.email(),
  phone: blank,
  territory: blank,
});
export const commands = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company"), data: company }),
  z.object({
    kind: z.literal("rates"),
    data: z.array(rate).min(1).max(2000),
    retro: z.boolean(),
  }),
  z.object({
    kind: z.literal("invoice"),
    supplier: str,
    number: str,
    date,
    items: z.array(line).min(1).max(2000),
    total: amount,
    fees: amount,
    doc: blank,
  }),
  z.object({
    kind: z.literal("return"),
    original: str,
    date,
    number: str,
    qty: z.coerce.number().int().positive(),
  }),
  z.object({ kind: z.literal("receipt"), data: receipt, doc: blank }),
  z.object({ kind: z.literal("note"), data: note, id: blank }),
  z.object({ kind: z.literal("rep"), data: rep }),
  z.object({ kind: z.literal("verify"), id: str }),
  z.object({ kind: z.literal("dispute"), key: str }),
  z.object({
    kind: z.literal("settings"),
    owner: str,
    address: str,
    summary: z.boolean(),
    retention: z.coerce.number().int().min(30).max(3650),
  }),
]);
export type Command = z.infer<typeof commands>;
export type Company = z.infer<typeof company>;
export type Rate = z.infer<typeof rate> & { id: string; approved: string };
export type Line = z.infer<typeof line> & {
  supplier: string;
  number: string;
  date: string;
  id: string;
  value: number;
  pa: number | null;
  rate?: Rate;
  original?: string;
  doc?: string;
  verified?: boolean;
};
export type Ledger = {
  id: string;
  name: string;
  ocp: string;
  address: string;
  owner: string;
  summary: boolean;
  retention: number;
  companies: Company[];
  rates: Rate[];
  lines: Line[];
  receipts: (z.infer<typeof receipt> & { id: string; doc?: string })[];
  notes: (z.infer<typeof note> & { id: string; created: string })[];
  reps: z.infer<typeof rep>[];
  disputes: string[];
  audit: { time: string; actor: string; event: string; changes: string }[];
};
export function empty(id: string, name: string, ocp: string): Ledger {
  return {
    id,
    name,
    ocp,
    address: "",
    owner: "",
    summary: false,
    retention: 365,
    companies: [],
    rates: [],
    lines: [],
    receipts: [],
    notes: [],
    reps: [],
    disputes: [],
    audit: [],
  };
}
export const cents = (v: Decimal.Value) =>
  new Decimal(v).times(100).round().toNumber();
export const pa = (value: number, percent: number) =>
  new Decimal(value).times(percent).div(100).round().toNumber();
export function match(rates: Rate[], l: Line) {
  const valid = rates
    .filter(
      (r) =>
        r.company === l.company &&
        r.start <= l.date &&
        (!r.end || r.end >= l.date) &&
        (!r.din || r.din === l.din),
    )
    .reverse()
    .sort((a, b) => b.start.localeCompare(a.start));
  const specific = valid.find((r) => r.din),
    flat = valid.find((r) => !r.din);
  return flat?.exclude ? flat : specific || flat;
}
function applyRate(s: Ledger, l: Line) {
  const base = l.original
    ? s.lines.find((x) => x.id === l.original)
    : undefined;
  const r = base ? base.rate : match(s.rates, l);
  if (l.rate?.id !== r?.id) l.verified = false;
  l.rate = r;
  l.pa = r ? pa(l.value, r.exclude ? 0 : r.percent) : null;
  if (base) {
    const prev = s.lines.filter(
      (x) =>
        x.original === base.id &&
        x !== l &&
        s.lines.indexOf(x) < s.lines.indexOf(l),
    );
    const priorQty = prev.reduce((n, x) => n - x.qty, 0);
    const totalQty = priorQty - l.qty;
    const final = totalQty === base.qty;
    const fraction = (v: number, q: number) =>
      new Decimal(v).times(q).div(base.qty).round().toNumber();
    l.value = fraction(base.value, priorQty) - fraction(base.value, totalQty);
    if (base.pa !== null)
      l.pa = fraction(base.pa, priorQty) - fraction(base.pa, totalQty);
    if (final) {
      l.value = -base.value - prev.reduce((n, x) => n + x.value, 0);
      if (base.pa !== null)
        l.pa = -base.pa - prev.reduce((n, x) => n + (x.pa ?? 0), 0);
    }
    l.verified = base.verified;
  }
}
export const normalize = (s: string) =>
  s.trim().toLowerCase().replace(/\s+/g, " ");
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export function update(current: Ledger, input: unknown, actor: string) {
  const c = commands.parse(input),
    s = structuredClone(current),
    now = new Date().toISOString();
  const known = (v: string) =>
    ensure(
      s.companies.some((x) => x.name === v),
      "Add this manufacturer first",
    );
  const fresh = (supplier: string, num: string) =>
    ensure(
      !s.lines.some(
        (l) =>
          normalize(l.supplier) === normalize(supplier) &&
          normalize(l.number) === normalize(num),
      ),
      "This supplier invoice or credit already exists",
    );
  let changes: string[] = [];
  switch (c.kind) {
    case "company": {
      const old = s.companies.find(
        (x) => normalize(x.name) === normalize(c.data.name),
      );
      if (old) {
        ensure(old.name === c.data.name, "Manufacturer already exists");
        Object.assign(old, c.data);
      } else s.companies.push(c.data);
      break;
    }
    case "rates": {
      for (const r of c.data) {
        known(r.company);
        ensure(!r.end || r.start <= r.end, "Expiry precedes effective date");
        s.rates.push({ ...r, id: uid(), approved: now });
      }
      for (const l of s.lines)
        if (
          l.pa === null ||
          (c.retro &&
            c.data.some(
              (r) => r.company === l.company && (!r.din || r.din === l.din),
            ))
        ) {
          const before = [l.rate?.id, l.pa];
          applyRate(s, l);
          if (before[0] !== l.rate?.id)
            changes.push(JSON.stringify([l.id, before, l.rate?.id, l.pa]));
        }
      break;
    }
    case "invoice": {
      fresh(c.supplier, c.number);
      let total = cents(c.fees);
      for (const item of c.items) {
        known(item.company);
        const value = cents(new Decimal(item.price).times(item.qty));
        ensure(
          Number.isSafeInteger(value) && value <= 1e11,
          "Line exceeds limit",
        );
        total += value;
        const l: Line = {
          ...item,
          value,
          date: c.date,
          number: c.number,
          supplier: c.supplier,
          doc: c.doc,
          id: uid(),
          pa: null,
        };
        applyRate(s, l);
        s.lines.push(l);
      }
      ensure(
        total === cents(c.total),
        "Invoice total does not match items plus fees and taxes",
      );
      break;
    }
    case "return": {
      const base = s.lines.find((x) => x.id === c.original && !x.original);
      ensure(base, "Original purchase required");
      fresh(base.supplier, c.number);
      ensure(
        c.date >= base.date &&
          base.qty +
            s.lines
              .filter((x) => x.original === base.id)
              .reduce((n, x) => n + x.qty, 0) >=
            c.qty,
        "Invalid return date or quantity",
      );
      const l = {
        ...base,
        id: uid(),
        original: base.id,
        number: c.number,
        date: c.date,
        qty: -c.qty,
        value: -cents(new Decimal(base.price).times(c.qty)),
      };
      s.lines.push(l);
      applyRate(s, l);
      break;
    }
    case "receipt": {
      const r = c.data;
      known(r.company);
      ensure(
        !s.receipts.some(
          (x) =>
            x.company === r.company &&
            normalize(x.reference) === normalize(r.reference),
        ),
        "Payment reference already exists",
      );
      ensure(
        r.allocations.every(
          (x) =>
            x.period.endsWith("-01") &&
            cents(x.amount) > 0 &&
            s.lines.some(
              (l) => l.company === r.company && month(l.date) === x.period,
            ),
        ),
        "Allocate to a purchase month for this manufacturer",
      );
      ensure(
        r.allocations.reduce((n, x) => n + cents(x.amount), 0) ===
          cents(r.amount),
        "Allocations must equal money received",
      );
      s.receipts.push({ ...r, id: uid(), doc: c.doc });
      break;
    }
    case "verify": {
      const l = s.lines.find((x) => x.id === c.id && !x.original);
      ensure(l, "Original purchase required");
      l.verified = true;
      for (const x of s.lines) if (x.original === l.id) x.verified = true;
      break;
    }
    case "dispute":
      s.disputes = s.disputes.includes(c.key)
        ? s.disputes.filter((x) => x !== c.key)
        : [...s.disputes, c.key];
      break;
    case "rep":
      known(c.data.company);
      s.reps.push(c.data);
      break;
    case "note": {
      known(c.data.company);
      const existing = s.notes.find((n) => n.id === c.id);
      if (existing) {
        ensure(
          existing.company === c.data.company &&
            existing.status !== "Decision" &&
            c.data.status !== "Decision",
          "Record a new decision to preserve history",
        );
        Object.assign(existing, c.data);
      } else s.notes.unshift({ ...c.data, id: uid(), created: now });
      break;
    }
    case "settings":
      Object.assign(s, {
        address: c.address,
        owner: c.owner,
        summary: c.summary,
        retention: c.retention,
      });
  }
  s.audit.unshift({
    actor,
    time: now,
    event: c.kind,
    changes: JSON.stringify({ command: c, changes }),
  });
  return s;
}
export function dueDate(co: Company, period: string) {
  if (co.cycle === "Unscheduled") return "";
  const n = co.cycle === "Monthly" ? 1 : 3 - ((+period.slice(5, 7) - 1) % 3);
  return shift(month(period, n), co.days - 1);
}
export function balances(s: Ledger, from: string, to: string, asOf = today()) {
  const groups = new Map<string, Line[]>();
  for (const l of s.lines)
    if (l.date >= from && l.date <= to) {
      const k = JSON.stringify([l.company, month(l.date)]);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(l);
    }
  return Array.from(groups, ([key, items]) => {
    const { company, date } = items[0],
      period = month(date),
      co = s.companies.find((c) => c.name === company)!,
      due = dueDate(co, period);
    const purchases = items.reduce((a, l) => a + l.value, 0),
      expected = items.reduce((a, l) => a + (l.pa ?? 0), 0),
      missing = items
        .filter((x) => x.pa === null)
        .reduce((a, l) => a + l.value, 0);
    const received = s.receipts
      .filter((r) => r.company === company)
      .flatMap((r) => r.allocations)
      .filter((a) => a.period === period)
      .reduce((a, x) => a + cents(x.amount), 0);
    const diff = expected - received,
      outstanding = Math.max(0, diff),
      overdue = due && due < asOf ? outstanding : 0;
    const status = s.disputes.includes(key)
      ? "Disputed"
      : diff < 0
        ? "Credit"
        : !diff
          ? items.some((x) => x.pa === null)
            ? "Rate required"
            : "Paid"
          : overdue
            ? "Overdue"
            : received
              ? "Partial"
              : !due
                ? "Unscheduled"
                : due === asOf
                  ? "Due"
                  : "Upcoming";
    return {
      key,
      period,
      company,
      due,
      purchases,
      expected,
      received,
      outstanding,
      overdue,
      missing,
      status,
      items,
      diff,
    };
  }).sort((a, b) => a.due.localeCompare(b.due));
}
export type Balance = ReturnType<typeof balances>[number];
export function totals(rows: Balance[]) {
  const sum = (
    k:
      | "purchases"
      | "expected"
      | "received"
      | "outstanding"
      | "overdue"
      | "missing",
  ) => rows.reduce((a, x) => a + x[k], 0);
  const purchases = sum("purchases"),
    expected = sum("expected"),
    missing = sum("missing");
  return {
    purchases,
    expected,
    received: sum("received"),
    outstanding: sum("outstanding"),
    overdue: sum("overdue"),
    missing,
    rate: purchases !== missing ? (expected * 100) / (purchases - missing) : 0,
  };
}
