import { type Ledger, balances, shift, today, type Line } from "./ledger";
export function tasks(s: Ledger, d = today()) {
  const all: {
    title: string;
    company: string;
    detail: string;
    action: string;
    line?: Line;
    priority: number;
    notify: boolean;
  }[] = [];
  for (const b of balances(s, "0000", "9999", d)) {
    const c = s.companies.find((c) => c.name === b.company)!;
    const days = b.due
      ? Math.round((Date.parse(d) - Date.parse(b.due)) / 86400000)
      : NaN;
    if (
      b.diff < 0 ||
      b.status === "Disputed" ||
      (b.diff > 0 && (days >= -c.lead || b.received > 0))
    )
      all.push({
        title: b.status === "Credit" ? "Review credit" : b.status + " payment",
        company: b.company,
        detail:
          b.period.slice(0, 7) +
          " · " +
          (b.due ? "Due " + b.due : "Unscheduled"),
        action: "Payments",
        priority: b.overdue ? 0 : 2,
        notify: days === -c.lead || (days >= 0 && days % c.repeat === 0),
      });
  }
  for (const l of s.lines)
    if (!l.original && (l.pa === null || (l.rate?.evidence && !l.verified)))
      all.push({
        title: l.pa === null ? "Rate required" : "Verify external evidence",
        company: l.company,
        detail: l.product + " · " + l.number,
        action: l.pa === null ? "Rates" : "Details",
        line: l,
        priority: 1,
        notify: true,
      });
  for (const n of s.notes)
    if (
      !["Expired", "Fulfilled", "Decision"].includes(n.status) &&
      ((n.due && n.due <= shift(d, 7)) || (!n.due && n.status !== "Note"))
    )
      all.push({
        title: "Follow up with " + (n.rep || n.company),
        company: n.company,
        detail: n.text,
        action: "Notes & commitments",
        priority: 3,
        notify: true,
      });
  for (const r of s.rates)
    if (r.end && r.end >= d && r.end <= shift(d, 30))
      all.push({
        title: "Agreement expires " + r.end,
        company: r.company,
        detail: r.reference,
        action: "Products & rates",
        priority: 3,
        notify: true,
      });
  return all.sort((a, b) => a.priority - b.priority);
}
