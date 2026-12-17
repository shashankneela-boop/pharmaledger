import { empty, month, today, shift, pa, uid, type Ledger } from "./ledger";
export const brands = [
  "Apotex",
  "Teva Canada",
  "Sandoz",
  "JAMP Pharma",
  "Viatris",
];
export const colors = ["#009e91", "#527ef1", "#9170df", "#f2ae57", "#a7bacb"];
const products = [
  "Atorvastatin",
  "Metformin",
  "Amlodipine",
  "Rosuvastatin",
  "Pantoprazole",
  "Ramipril",
  "Sertraline",
  "Bisoprolol",
  "Citalopram",
  "Pravastatin",
];
export function demo(i = 0) {
  const s = empty(
      "demo" + i,
      i ? "Cedar Grove Pharmacy" : "Maplewood Pharmacy",
      "DEMO-00" + (i + 1),
    ),
    d = today();
  s.address = i ? "Ottawa, ON" : "Toronto, ON";
  s.owner = "Sarah Chen";
  brands.forEach((name, j) => {
    s.companies.push({ name, cycle: "Monthly", days: 30, lead: 7, repeat: 7 });
    const rate = {
      id: uid(),
      company: name,
      din: "",
      percent: [22, 18, 25, 16, 12][j],
      category: "Commercial terms",
      start: month(d, -24),
      end: "",
      exclude: false,
      evidence: false,
      reference: "Sample agreement",
      approved: d,
    };
    s.rates.push(rate);
    s.reps.push({
      company: name,
      name: [
        "Jordan Lee",
        "Olivia Park",
        "Daniel Roy",
        "Maya Singh",
        "Sam Chen",
      ][j],
      email: "rep" + j + "@example.com",
      territory: "Ontario",
      phone: "416-555-010" + j,
    });
    for (let n = -12; n <= 0; n++) {
      const period = month(d, n),
        v = [
          0.4, 0.52, 0.49, 0.68, 0.58, 0.72, 0.86, 0.74, 0.83, 0.69, 0.91, 0.87,
          1,
        ][12 + n];
      const value = Math.round(
        [41600, 32300, 24500, 18200, 11850][j] * v * (i ? 0.62 : 1),
      );
      let expected = 0;
      for (let k = 0; k < 2; k++) {
        const amount = Math.round(value * (k ? 0.4 : 0.6)),
          p = products[j + k * 5],
          allowance = pa(amount * 100, rate.percent);
        expected += allowance;
        s.lines.push({
          company: name,
          din: "9900000" + (j + k * 5),
          supplier: k ? "Northline Wholesale" : name,
          number: "INV-" + period.slice(2, 7).replace("-", "") + j + k,
          date: shift(
            period,
            (j * 3 + k * 8) % Math.max(1, n ? 27 : +d.slice(8)),
          ),
          product: name.split(" ")[0] + " " + p,
          molecule: p,
          strength: j === 1 ? "500 mg" : "20 mg",
          form: "Tablet",
          pack: "100",
          price: amount / 100,
          qty: 100,
          payer: name,
          sku: "",
          value: amount * 100,
          pa: allowance,
          rate,
          id: uid(),
        });
      }
      const amount =
        Math.round(
          expected *
            (n === 0
              ? [1, 0.72, 1, 0.32, 0][j]
              : n === -2 && j === 1
                ? 0.63
                : n === -1 && j === 2
                  ? 0.79
                  : [
                      0.93, 0.76, 0.83, 0.68, 0.81, 0.94, 0.78, 0.73, 0.88,
                      0.84, 0.77, 1,
                    ][12 + n]),
        ) / 100;
      if (amount)
        s.receipts.push({
          id: uid(),
          amount,
          company: name,
          date: n === 0 ? d : shift(period, 25),
          method: "Deposit",
          reference: "EFT-" + period + "-" + j,
          allocations: [{ period, amount }],
          note: "",
        });
    }
  });
  // Settle earlier cycles while retaining an illustrative overdue balance.
  for (const r of [...s.receipts])
    if (r.date < month(d, -2)) {
      const remainder =
        s.lines
          .filter(
            (x) =>
              x.company === r.company &&
              month(x.date) === r.allocations[0].period,
          )
          .reduce((a, x) => a + x.pa!, 0) /
          100 -
        r.amount;
      const amount = Math.round(remainder * 100) / 100;
      if (amount > 0)
        s.receipts.push({
          ...r,
          reference: r.reference + "-2",
          id: uid(),
          date: shift(month(r.date, 1), 4),
          amount,
          allocations: [{ period: r.allocations[0].period, amount }],
        });
    }
  s.notes.push({
    company: brands[0],
    rep: s.reps[0].name,
    id: uid(),
    created: d,
    text: "Follow up on the written terms for next quarter.",
    due: d,
    status: "Awaiting confirmation",
  });
  for (const [j, name] of brands.entries()) {
    s.notes.push({
      id: uid(),
      company: name,
      rep: s.reps[j].name,
      status: "Decision",
      created: shift(d, -9 - j),
      due: "",
      text: "Keep existing terms through quarter-end. Revisit volume pricing after the next statement.",
    });
    s.notes.push({
      id: uid(),
      company: name,
      rep: s.reps[j].name,
      status: "Fulfilled",
      created: shift(d, -15 - j),
      due: "",
      text: "Received the updated product list and confirmed pack sizes.",
    });
  }
  return s;
}
export function combined(all: Ledger[]) {
  const s = empty("all", "All pharmacies", "");
  for (const a of all) {
    const prefix = (x: string) => x + " · " + a.name;
    s.companies.push(
      ...a.companies.map((x) => ({ ...x, name: prefix(x.name) })),
    );
    s.lines.push(...a.lines.map((x) => ({ ...x, company: prefix(x.company) })));
    s.receipts.push(
      ...a.receipts.map((x) => ({ ...x, company: prefix(x.company) })),
    );
  }
  return s;
}
