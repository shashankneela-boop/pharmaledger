import { useState } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  ShoppingBag,
  Coins,
  Wallet,
  Clock3,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import {
  balances,
  totals,
  month,
  shift,
  type Ledger,
  type Balance,
} from "../lib/ledger";
import { colors, brands } from "../lib/demo";
export const money = (n: number, d = 2) =>
  "$" +
  (n / 100).toLocaleString("en-CA", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
export const day = (d: string) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("en-CA", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Unscheduled";
export const short = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-CA", { month: "short" });
export function Companies({
  rows,
  go,
  names,
}: {
  rows: Balance[];
  go: (name: string) => void;
  names: string[];
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {[
              "Manufacturer",
              "Purchases",
              "Expected PA",
              "Effective rate",
              "Received",
              "Outstanding",
              "",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {names.map((name, i) => {
            const t = totals(rows.filter((r) => r.company === name)),
              color =
                colors[
                  (brands.indexOf(name) < 0 ? i : brands.indexOf(name)) % 5
                ];
            return (
              <tr
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && go(name)}
                key={name}
                onClick={() => go(name)}
              >
                <td>
                  <div className="row">
                    <span
                      className="monogram"
                      style={{ background: color + "19", color }}
                    >
                      {name[0]}
                    </span>
                    <b>{name}</b>
                  </div>
                </td>
                <td>{money(t.purchases)}</td>
                <td>{money(t.expected)}</td>
                <td>{t.rate.toFixed(2)}%</td>
                <td>{money(t.received)}</td>
                <td className={t.overdue ? "red" : ""}>
                  {money(t.outstanding)}
                </td>
                <td>
                  <ChevronRight size={15} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!names.length && <p>No manufacturers in this period.</p>}
    </div>
  );
}
const metrics = ["purchases", "expected", "received", "outstanding"] as const;
const labels = [
  "Total purchases",
  "Expected PA",
  "PA received",
  "Outstanding PA",
];
export function Dashboard({
  s,
  rows,
  to,
  from,
  open,
  go,
}: {
  s: Ledger;
  rows: Balance[];
  to: string;
  from: string;
  open: (page: string) => void;
  go: (company: string) => void;
}) {
  const [metric, setMetric] = useState("Allowances"),
    [span, setSpan] = useState(12),
    [segment, setSegment] = useState(-1);
  const total = totals(rows),
    history = Array.from({ length: 13 }, (_, i) => {
      const period = month(to, i - 12);
      return {
        period,
        label: short(period),
        ...totals(
          balances(
            {
              ...s,
              receipts: s.receipts.filter((r) => r.date < month(period, 1)),
            },
            period,
            shift(month(period, 1), -1),
          ),
        ),
      };
    });
  const data = s.companies
    .map((c) => ({
      name: c.name,
      value: totals(rows.filter((r) => r.company === c.name)).purchases,
    }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  const slices =
    data.length > 5
      ? [
          ...data.slice(0, 4),
          {
            name: "Other",
            value: data.slice(4).reduce((v, x) => v + x.value, 0),
          },
        ]
      : data;
  const sum = data.reduce((a, x) => a + x.value, 0),
    active = slices[segment];
  const prev = totals(
    balances(
      s,
      month(
        from,
        -(
          (+to.slice(0, 4) - +from.slice(0, 4)) * 12 +
          +to.slice(5, 7) -
          +from.slice(5, 7) +
          1
        ),
      ),
      shift(from, -1),
    ),
  );
  const current =
    metric === "Allowances" ? ["expected", "received"] : [metric.toLowerCase()];
  return (
    <>
      <section className="metrics">
        {metrics.map((key, i) => {
          const Icon = [ShoppingBag, Coins, Wallet, Clock3][i],
            color = ["#4679ec", "#009a87", "#855ddd", "#db8c22"][i],
            change = prev[key] ? (total[key] / prev[key] - 1) * 100 : 0,
            Arrow = change >= 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <button
              key={key}
              className="card metric"
              onClick={() =>
                open(["Purchases", "Rates", "Payments", "Outstanding"][i])
              }
            >
              <div className="row">
                <span
                  className="tile"
                  style={{ color, background: color + "14" }}
                >
                  <Icon size={18} />
                </span>
                {labels[i]}
              </div>
              <strong>{money(total[key])}</strong>
              <div className="row micro">
                {i === 1 ? (
                  <>
                    <b className="teal">{total.rate.toFixed(2)}%</b> effective
                    rate
                  </>
                ) : i === 3 ? (
                  <>
                    <b className={total.overdue ? "red" : ""}>
                      {money(total.overdue, 0)}
                    </b>{" "}
                    overdue
                  </>
                ) : prev[key] ? (
                  <>
                    <span className={change >= 0 ? "positive" : "negative"}>
                      <Arrow size={14} />
                      {Math.abs(change).toFixed(1)}%
                    </span>{" "}
                    vs prior period
                  </>
                ) : (
                  "No prior activity"
                )}
              </div>
            </button>
          );
        })}
      </section>
      {rows.some((r) => r.items.some((l) => l.pa === null)) && (
        <button className="warning" onClick={() => open("Action centre")}>
          Rate required · {money(total.missing)} in uncovered purchases{" "}
          <ArrowRight size={16} />
        </button>
      )}
      <section className="charts">
        <article className="card graph">
          <div className="row between">
            <h2>
              {metric === "Allowances"
                ? "Allowance trends"
                : metric + " trends"}
            </h2>
            <label className="compact">
              Last {span} months <ChevronDown size={14} />
              <select
                aria-label="Trend period"
                value={span}
                onChange={(e) => setSpan(+e.target.value)}
              >
                {[6, 12].map((n) => (
                  <option value={n} key={n}>
                    {n} months
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row legend">
            {current.map((k, i) => (
              <button
                key={k}
                onClick={() =>
                  open(
                    k === "purchases"
                      ? "Purchases"
                      : k === "outstanding"
                        ? "Outstanding"
                        : "Payments",
                  )
                }
              >
                <i style={{ background: i ? "#8398ef" : "#009d90" }} />
                {i
                  ? "Received by month-end"
                  : labels[metrics.findIndex((m) => m === k)]}
              </button>
            ))}
            <label className="tiny">
              {metric}
              <ChevronDown size={13} />
              <select
                aria-label="Trend measure"
                value={metric}
                onChange={(e) => setMetric(e.target.value)}
              >
                {["Allowances", "Purchases", "Outstanding"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="plot">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={history.slice(-span)}
                margin={{ top: 12, right: 14, bottom: 0, left: 0 }}
                onClick={(e) => {
                  if (e.activeIndex != null)
                    open(
                      "@" + history.slice(-span)[Number(e.activeIndex)].period,
                    );
                }}
              >
                <defs>
                  {["#00bba2", "#8da2fc"].map((c, i) => (
                    <linearGradient
                      key={i}
                      id={"grad" + i}
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={c} stopOpacity=".23" />
                      <stop offset="100%" stopColor={c} stopOpacity=".01" />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e5eaf0"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="label"
                  tickMargin={11}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={6}
                />
                <YAxis
                  width={49}
                  tickFormatter={(n) =>
                    n >= 100000
                      ? "$" + Number((n / 100000).toFixed(1)) + "k"
                      : money(n, 0)
                  }
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #dfe6ee",
                    fontSize: 12,
                  }}
                />
                {[...current].reverse().map((k) => {
                  const i = current.indexOf(k);
                  return (
                    <Area
                      key={k}
                      type="monotone"
                      dataKey={k}
                      name={
                        i
                          ? "Received by month-end"
                          : labels[metrics.findIndex((m) => m === k)]
                      }
                      stroke={i ? "#8398ef" : "#009d90"}
                      fill={"url(#grad" + i + ")"}
                      strokeWidth={2.7}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="card split">
          <h2>Purchases by manufacturer</h2>
          <div className="distribution">
            <div className="donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices.length ? slices : [{ value: 1 }]}
                    dataKey="value"
                    innerRadius="72%"
                    outerRadius="99%"
                    paddingAngle={2}
                    stroke="none"
                    cornerRadius={4}
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                    onMouseEnter={(_, i) => setSegment(i)}
                    onMouseLeave={() => setSegment(-1)}
                    onClick={(_, i) =>
                      slices[i]?.name === "Other"
                        ? open("Manufacturers")
                        : slices[i] && go(slices[i].name)
                    }
                  >
                    {(slices.length ? slices : [null]).map((x, i) => (
                      <Cell key={i} fill={x ? colors[i] : "#eef2f6"} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div>
                <b>{money(active?.value ?? sum, 0)}</b>
                {active?.name || "Purchases"}
              </div>
            </div>
            <div className="keys">
              {slices.map((x, i) => (
                <button
                  key={x.name}
                  onMouseEnter={() => setSegment(i)}
                  onMouseLeave={() => setSegment(-1)}
                  onClick={() =>
                    x.name === "Other" ? open("Manufacturers") : go(x.name)
                  }
                >
                  <i style={{ background: colors[i] }} />
                  <span>{x.name}</span>
                  <b>{((x.value * 100) / sum).toFixed(1)}%</b>
                </button>
              ))}
            </div>
          </div>
        </article>
      </section>
      <article className="card">
        <div className="row between pad">
          <h2>Purchases & payments by company</h2>
          <button className="link" onClick={() => open("Manufacturers")}>
            View all <ArrowRight size={15} />
          </button>
        </div>
        <Companies
          names={data.slice(0, 5).map((x) => x.name)}
          rows={rows}
          go={go}
        />
      </article>
    </>
  );
}
