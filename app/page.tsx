"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Inbox,
  ShoppingCart,
  Building2,
  WalletCards,
  NotebookPen,
  Settings2,
  Search,
  Bell,
  ChevronDown,
  ChevronsUpDown,
  Plus,
  CalendarDays,
  Menu,
  ArrowRight,
  Download,
  LogOut,
  Store,
  FileText,
  ChevronRight,
  ContactRound,
  ShieldCheck,
  Percent,
  ArrowLeft,
  Mail,
  Command as Cmd,
} from "lucide-react";
import { Brief } from "../components/brief";
import { Dashboard, Companies, day, money } from "../components/dashboard";
import { Entry, Field, fields, type Draft } from "../components/forms";
import { Dialog } from "../components/ui/dialog";
import { demo, combined } from "../lib/demo";
import {
  balances,
  month,
  shift,
  today,
  totals,
  update,
  type Ledger,
  type Line,
} from "../lib/ledger";
import { tasks } from "../lib/tasks";
import {
  Access,
  api,
  auth,
  live,
  Security,
  type Doc,
} from "../components/access";
const nav = [
  ["Overview", LayoutDashboard],
  ["Action centre", Inbox],
  ["Purchases", ShoppingCart],
  ["Manufacturers", Building2],
  ["Company brief", ContactRound],
  ["Payments", WalletCards],
  ["Commercial terms", Percent],
  ["Notes & commitments", NotebookPen],
  ["Documents", FileText],
] as const;
const pageLabels: Record<string, string> = {
  Manufacturers: "Purchases & payments",
  Purchases: "Invoice register",
  Payments: "Reconciliation",
  "Notes & commitments": "Notes & follow-ups",
};
const tabs = [
  "Overview",
  "Products & rates",
  "Payments",
  "Representatives",
  "Notes & commitments",
];
const types = [
  "This month",
  "Last month",
  "This quarter",
  "This year",
  "Custom range",
];
import { Logo } from "../components/logo";
function range(t: string, d: string) {
  const m = month(
    d,
    t === "Last month"
      ? -1
      : t === "This quarter"
        ? -(+d.slice(5, 7) - 1) % 3
        : t === "This year"
          ? 1 - +d.slice(5, 7)
          : 0,
  );
  return [
    m,
    shift(month(m, t === "This year" ? 12 : t === "This quarter" ? 3 : 1), -1),
  ];
}
export default function Page() {
  const [all, setAll] = useState<Ledger[]>([]),
    [index, setIndex] = useState(0),
    [user, setUser] = useState(""),
    [ready, setReady] = useState(false),
    [docs, setDocs] = useState<Doc[]>([]),
    [login, setLogin] = useState(false);
  const [brief, setBrief] = useState("");
  const [page, setPage] = useState("Overview"),
    [modal, setModal] = useState(""),
    [tab, setTab] = useState("Overview"),
    [company, setCompany] = useState(""),
    [selected, setSelected] = useState<Line>(),
    [filter, setFilter] = useState(""),
    [query, setQuery] = useState(""),
    [drawer, setDrawer] = useState(false),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [doc, setDoc] = useState<Doc>(),
    [initial, setInitial] = useState<Draft[]>(),
    [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState(types[0]),
    [dates, setDates] = useState(range(types[0], today())),
    [from, to] = dates;
  async function refresh() {
    if (live) {
      const session = (await auth!.auth.getSession()).data.session;
      if (session) {
        setUser(session.user.email!);
        const x = await api("load");
        setAll(x.all);
        setDocs(x.docs);
      } else setAll([]);
    } else {
      setUser("Sarah Chen");
      const cached = localStorage.getItem("ledger-v3");
      setAll(cached ? JSON.parse(cached) : [demo(), demo(1)]);
    }
  }
  useEffect(() => {
    refresh()
      .catch((e) => setErr(e.message))
      .finally(() => setReady(true));
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show("Search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function show(k: string, line?: Line, init?: Draft[], file?: Doc) {
    setModal(k);
    setSelected(line);
    setQuery("");
    setErr("");
    setInitial(init);
    setDoc(file);
    setDrawer(false);
  }
  function visit(p: string, c = "", t = "Overview") {
    if (p.startsWith("@")) {
      setDates(range("This month", p.slice(1)));
      setPeriod("Custom range");
      p = "Purchases";
    }
    if (p === "Rates") p = "Commercial terms";
    setPage(p);
    setTab(t);
    setCompany(c);
    setFilter("");
    show("");
    window.scrollTo(0, 0);
  }
  const go = (c: string, t = "Overview") => visit("Manufacturers", c, t);
  function toast(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  }
  if (!ready)
    return (
      <main className="loading">
        <Logo />
      </main>
    );
  if (login || !all.length)
    return (
      <Access
        error={err}
        done={async () => {
          setLogin(false);
          setIndex(0);
          visit("Overview");
          try {
            await refresh();
          } catch (e) {
            setErr(String(e));
          }
        }}
      />
    );
  const group = index < 0,
    s = group
      ? combined(
          all.filter((x) => (x as Ledger & { role?: string }).role !== "staff"),
        )
      : all[index] || all[0],
    rows = balances(s, from, to),
    focus = rows.filter((x) => !company || x.company === company),
    t = totals(focus);
  const files = docs.filter((x) => x.pharmacy_id === s.id && !x.posted),
    actions = tasks(s),
    count = actions.length + files.length;
  const lines = s.lines
    .filter(
      (l) =>
        l.date >= from && l.date <= to && (!company || l.company === company),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const matches = (x: unknown, v = filter) =>
    JSON.stringify(x).toLowerCase().includes(v.toLowerCase());
  const briefName = s.companies.some((c) => c.name === brief)
    ? brief
    : s.companies[0]?.name || "";
  const pageName = company ? tab : page,
    payments = ["Payments", "Outstanding"].includes(pageName),
    terms = ["Commercial terms", "Products & rates"].includes(pageName);
  const visible = focus.filter(
    (x) => matches(x) && (page !== "Outstanding" || x.outstanding > 0),
  );
  const heading = company || pageLabels[page] || page,
    signout = async () => {
      if (live) {
        await auth!.auth.signOut();
        setAll([]);
        setDocs([]);
      }
      setLogin(true);
      visit("Overview");
    };
  const role = (s as Ledger & { role?: string }).role || "administrator",
    staff = role === "staff";
  const canWrite =
    !group &&
    !staff &&
    (role !== "accountant" ||
      payments ||
      ["Overview", "Purchases", "Documents"].includes(pageName));
  const version =
    (s as Ledger & { version?: number }).version ?? s.audit.length;
  async function queueFile(f: Doc) {
    if (
      !confirm(
        "I reviewed every page and confirm this document contains no patient information. Send it for external extraction?",
      )
    )
      return;
    try {
      await api("extract", { id: s.id, doc: f.id, cleared: true });
      await refresh();
      visit("Documents");
      toast("Queued for extraction");
    } catch (e) {
      setErr(String(e));
    }
  }
  async function save(cmd: unknown) {
    if (busy || group) return;
    setBusy(true);
    try {
      const next = update(s, cmd, user);
      if (live) {
        await api("save", { id: s.id, version, cmd });
        await refresh();
      } else {
        const list = all.map((x) => (x.id === s.id ? next : x));
        localStorage.setItem("ledger-v3", JSON.stringify(list));
        setAll(list);
      }
      show("");
      toast("Changes saved");
      if (!s.companies.length && next.companies.length)
        go(next.companies[0].name, "Products & rates");
    } catch (e) {
      setErr(e instanceof Error ? e.message.slice(0, 350) : String(e));
    } finally {
      setBusy(false);
    }
  }
  const button = (k: string, title: string) => (
    <button className="primary" onClick={() => show(k)}>
      <Plus size={17} />
      {title}
    </button>
  );
  function review(f: Doc) {
    show(
      f.kind === "statement" ? "Record payment" : "Add invoice",
      undefined,
      f.rows?.length ? f.rows : undefined,
      f,
    );
  }
  async function upload(f: File) {
    try {
      if (!live)
        throw Error(
          "Document storage and extraction require a configured private workspace. Try a sample CSV or XLSX in the demo.",
        );
      const payload = new FormData();
      payload.set("id", s.id);
      payload.set("file", f);
      const result = await api("upload", payload);
      await refresh();
      review(result.doc);
    } catch (e) {
      setErr(String(e));
    }
  }
  const register = (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {[
              "Product / DIN",
              "Invoice",
              "Manufacturer",
              "Quantity",
              "Unit cost",
              "Purchases",
              "Rate",
              "PA",
              "Net cost",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines
            .filter((l) => matches(l))
            .map((l) => (
              <tr key={l.id} onClick={() => show("Details", l)}>
                <td>
                  <b>{l.product}</b>
                  <small>
                    {l.din} · {l.strength}
                  </small>
                </td>
                <td>
                  {l.number}
                  <small>{day(l.date)}</small>
                </td>
                <td>
                  {l.company}
                  <small>{l.supplier}</small>
                </td>
                <td>{l.qty}</td>
                <td>{money(l.price * 100)}</td>
                <td>{money(l.value)}</td>
                <td>
                  {l.rate?.exclude
                    ? "Excluded"
                    : l.rate
                      ? l.rate.percent + "%"
                      : "Rate required"}
                </td>
                <td>{l.pa === null ? "—" : money(l.pa)}</td>
                <td>{l.pa === null ? "—" : money(l.value - l.pa)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
  const details = (l: Line) => (
    <>
      <h3>{l.product}</h3>
      {Object.entries({
        DIN: l.din,
        Manufacturer: l.company,
        Supplier: l.supplier,
        Payer: l.payer || l.company,
        Invoice: l.number,
        Date: l.date,
        Molecule: l.molecule,
        Strength: l.strength,
        Form: l.form,
        Pack: l.pack,
        Quantity: l.qty,
        "Purchase amount": money(l.value),
        Rate: l.rate?.exclude
          ? "Excluded"
          : l.rate
            ? l.rate.percent + "%"
            : "Rate required",
        Agreement: l.rate?.reference,
        "Expected PA": l.pa === null ? "—" : money(l.pa),
      }).map(([k, v]) => (
        <div className="item" key={k}>
          {k}
          <b>{v || "—"}</b>
        </div>
      ))}
      {canWrite && !l.original && (
        <div className="row wrap">
          {l.pa === null && (
            <button className="primary" onClick={() => show("Rates", l)}>
              Set rate
            </button>
          )}
          {l.rate?.evidence && !l.verified && (
            <button
              className="secondary"
              onClick={() => save({ kind: "verify", id: l.id })}
            >
              Confirm external evidence
            </button>
          )}
          <button className="secondary" onClick={() => show("Return", l)}>
            Record return
          </button>
        </div>
      )}
    </>
  );
  const aging = ["Not due", "1–30 days", "31–60 days", "61+ days"].map(
    (label, i) => {
      const buckets = visible.filter((x) => {
        const n = x.due
          ? Math.round((Date.parse(today()) - Date.parse(x.due)) / 86400000)
          : 0;
        return (
          x.outstanding && (n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : 3) === i
        );
      });
      return { label, buckets, amount: totals(buckets).outstanding };
    },
  );
  const paymentsList = (
    <>
      <div className="aging">
        {aging.map((x) => (
          <button
            key={x.label}
            disabled={!x.amount}
            onClick={() => show(x.label)}
          >
            {x.label}
            <b>{money(x.amount)}</b>
            <progress max={Math.max(1, t.outstanding)} value={x.amount} />
          </button>
        ))}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Manufacturer",
                "Month",
                "Expected",
                "Received",
                "Balance",
                "Due",
                "Status",
                "",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((x) => (
              <tr
                key={x.key}
                onClick={() => show("Payment details", x.items[0])}
              >
                <td>
                  <b>{x.company}</b>
                </td>
                <td>{x.period.slice(0, 7)}</td>
                <td>{money(x.expected)}</td>
                <td>{money(x.received)}</td>
                <td>{money(x.diff)}</td>
                <td>{day(x.due)}</td>
                <td>
                  <span className={"badge " + x.status}>{x.status}</span>
                </td>
                <td>
                  <ChevronRight size={14} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="pad">Confirmed receipts</h3>
      {s.receipts
        .filter(
          (x) =>
            (!company || company === x.company) &&
            matches(x) &&
            x.allocations.some((a) => a.period >= from && a.period <= to),
        )
        .map((r) => (
          <div className="item" key={r.id}>
            <div>
              <b>
                {r.company} · {r.reference}
              </b>
              <small>
                {day(r.date)} · {r.method} · {r.note}
              </small>
              {r.allocations.map((x, j) => (
                <small key={j}>
                  {x.period.slice(0, 7)} · {money(x.amount * 100)}
                </small>
              ))}
            </div>
            {money(r.amount * 100)}
          </div>
        ))}
    </>
  );
  const b = focus.find((x) => x.items.some((l) => l.id === selected?.id));
  const documents = files.map((f) => (
    <button key={f.id} className="item" onClick={() => review(f)}>
      <div>
        <b>{f.name}</b>
        <small>{f.status}</small>
      </div>
      Review <ChevronRight size={15} />
    </button>
  ));
  return (
    <div className={"app " + (drawer ? "shown" : "")}>
      {drawer && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside>
        <Logo />
        <div className="sideLabel">Workspace</div>
        {nav.map(([name, Icon], i) =>
          ((role === "accountant" || staff) &&
            ["Company brief", "Notes & commitments"].includes(name)) ||
          (staff &&
            ["Commercial terms", "Payments", "Action centre"].includes(
              name,
            )) ? null : (
            <div key={name}>
              {i === 6 && <div className="sideLabel">Management</div>}
              <button
                className={
                  "nav " +
                  (page === name ||
                  (name === "Payments" && page === "Outstanding")
                    ? "active"
                    : "")
                }
                onClick={() => visit(name)}
              >
                <Icon />
                {pageLabels[name] || name}
                {i === 1 && count > 0 && <em>{count}</em>}
              </button>
            </div>
          ),
        )}
        <div className="bottom">
          <button
            className={"nav " + (page === "Settings" ? "active" : "")}
            onClick={() => visit("Settings")}
          >
            <Settings2 />
            Settings
          </button>
          <button className="nav" onClick={() => show("Account")}>
            <div className="avatar">
              {user
                .split(/[ .@]/)
                .slice(0, 2)
                .map((x) => x[0])
                .join("")
                .toUpperCase()}
            </div>
            <div className="identity">
              {user}
              <small>{live ? role : "Demo workspace"}</small>
            </div>
            <ChevronsUpDown />
          </button>
        </div>
        {!live && (
          <Link className="nav" href="/coverage">
            <ShieldCheck />
            Coverage Check
          </Link>
        )}
      </aside>
      <div className="workspace">
        <header>
          <button
            className="mobile"
            aria-label="Open menu"
            onClick={() => setDrawer(true)}
          >
            <Menu />
          </button>
          <button className="pharmacy" onClick={() => show("Switch pharmacy")}>
            <span className="tile">
              <Store size={18} />
            </span>
            <span>{s.name}</span>
            <ChevronDown size={16} />
          </button>
          <div className="row right">
            <button className="search" onClick={() => show("Search")}>
              <Search size={17} />
              <span>Search anything…</span>
              <kbd>
                <Cmd size={11} /> K
              </kbd>
            </button>
            <button
              className="bell"
              aria-label="Notifications"
              onClick={() => visit("Action centre")}
            >
              <Bell size={20} />
              {count > 0 && <i />}
            </button>
          </div>
        </header>
        <main>
          {company && (
            <button className="link" onClick={() => visit("Manufacturers")}>
              <ArrowLeft size={16} /> Purchases & payments
            </button>
          )}
          <div className="row between title">
            <h1>{heading}</h1>
            <div className="row wrap">
              {![
                "Settings",
                "Company brief",
                "Action centre",
                "Documents",
                "Notes & commitments",
              ].includes(page) && (
                <label className="secondary picker">
                  <CalendarDays size={16} />
                  {period}
                  <ChevronDown size={14} />
                  <select
                    aria-label="Date range"
                    value={period}
                    onChange={(e) => {
                      setPeriod(e.target.value);
                      if (e.target.value !== types[4])
                        setDates(range(e.target.value, today()));
                    }}
                  >
                    {types.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              {canWrite &&
                (page === "Company brief" && briefName ? (
                  button("Decision", "Record decision")
                ) : company && tab === "Overview" ? (
                  <button
                    className="secondary"
                    onClick={() => show("Manufacturer")}
                  >
                    Payment schedule
                  </button>
                ) : pageName === "Manufacturers" ? (
                  button("Manufacturer", "Add company")
                ) : terms ? (
                  button("Rates", "Add rates")
                ) : payments ? (
                  button("Record payment", "Record payment")
                ) : pageName === "Notes & commitments" ? (
                  button("Commitment", "Add note")
                ) : pageName === "Representatives" ? (
                  button("Representative", "Representative")
                ) : ["Overview", "Purchases", "Documents"].includes(
                    pageName,
                  ) ? (
                  button("Add invoice", "Add invoice")
                ) : null)}
            </div>
          </div>
          {period === types[4] && (
            <div className="row wrap">
              {dates.map((v, i) => (
                <label key={i}>
                  {i ? "To" : "From"}
                  <input
                    type="month"
                    value={v.slice(0, 7)}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const d = range("This month", e.target.value + "-01");
                      setDates(
                        i
                          ? [d[1] < from ? d[0] : from, d[1]]
                          : [d[0], d[0] > to ? d[1] : to],
                      );
                    }}
                  />
                </label>
              ))}
              <small>Purchase months</small>
            </div>
          )}
          {group && (
            <div className="warning">
              Consolidated view · Select a pharmacy to manage its records.
            </div>
          )}
          {company && !group && role !== "accountant" && !staff && (
            <button
              className="link"
              onClick={() => {
                setBrief(company);
                visit("Company brief");
              }}
            >
              Company brief <ArrowRight size={15} />
            </button>
          )}
          {company && !group && (
            <div className="tabs">
              {tabs
                .filter((n) =>
                  role === "accountant"
                    ? n !== "Representatives" && n !== "Notes & commitments"
                    : staff
                      ? n === "Overview"
                      : true,
                )
                .map((n) => (
                  <button
                    key={n}
                    className={tab === n ? "on" : ""}
                    onClick={() => go(company, n)}
                  >
                    {n}
                  </button>
                ))}
            </div>
          )}
          {staff && page !== "Settings" ? (
            <article className="card pad">
              <h2>Purchase register</h2>
              <p>Upload supplier documents for administrator review.</p>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const payload = new FormData();
                    payload.set("id", s.id);
                    payload.set("file", f);
                    await api("upload", payload);
                    toast("Submitted for review");
                  } catch (e) {
                    setErr(String(e));
                  }
                }}
              />
              {register}
            </article>
          ) : page === "Company brief" ? (
            group ? (
              <button className="link" onClick={() => show("Switch pharmacy")}>
                Select a pharmacy to review its relationships
              </button>
            ) : (
              <Brief
                s={s}
                name={briefName}
                select={setBrief}
                go={go}
                save={save}
                add={(k) => show(k)}
                openMonth={(m) => {
                  setPeriod(types[4]);
                  setDates([
                    s.lines.map((l) => month(l.date)).sort()[0] || m,
                    shift(month(today(), 1), -1),
                  ]);
                  go(briefName, "Payments");
                }}
              />
            )
          ) : page === "Overview" && !s.companies.length && !group ? (
            <article className="card pad">
              <h2>Set up your pharmacy</h2>
              <p>
                Start with a manufacturer and its payment schedule. Add a flat
                rate or individual DINs, then import your first invoice.
              </p>
              {button("Manufacturer", "Add first manufacturer")}
              <button className="link" onClick={() => visit("Settings")}>
                Complete profile and connect Gmail <ArrowRight size={15} />
              </button>
            </article>
          ) : page === "Overview" ? (
            <Dashboard
              s={s}
              rows={rows}
              from={from}
              to={to}
              open={(v) => visit(v)}
              go={(n) => go(n)}
            />
          ) : (
            <>
              {page === "Manufacturers" && !company && (
                <div className="metrics">
                  {["Purchases", "Expected PA", "Received", "Outstanding"].map(
                    (x, i) => (
                      <button
                        className="metric card"
                        key={x}
                        onClick={() =>
                          visit(
                            [
                              "Purchases",
                              "Commercial terms",
                              "Payments",
                              "Outstanding",
                            ][i],
                          )
                        }
                      >
                        {x}
                        <strong>
                          {money(
                            [
                              t.purchases,
                              t.expected,
                              t.received,
                              t.outstanding,
                            ][i],
                          )}
                        </strong>
                      </button>
                    ),
                  )}
                </div>
              )}
              {company && tab === "Overview" && (
                <div className="metrics">
                  {["Purchases", "Expected PA", "Received", "Outstanding"].map(
                    (x, i) => (
                      <button
                        key={x}
                        className="metric card"
                        onClick={() =>
                          i === 0
                            ? show("Purchase details")
                            : setTab("Payments")
                        }
                      >
                        {x}
                        <strong>
                          {money(
                            [
                              t.purchases,
                              t.expected,
                              t.received,
                              t.outstanding,
                            ][i],
                          )}
                        </strong>
                        {i === 1 && (
                          <small>{t.rate.toFixed(2)}% effective rate</small>
                        )}
                      </button>
                    ),
                  )}
                </div>
              )}
              {page === "Purchases" && (
                <div className="row wrap">
                  <b>
                    {lines.reduce((a, l) => a + Math.max(0, l.qty), 0)}{" "}
                    purchased
                  </b>{" "}
                  · {lines.reduce((a, l) => a - Math.min(l.qty, 0), 0)} returned
                  · {money(t.purchases)} before PA
                </div>
              )}
              <article className="card content">
                {page === "Manufacturers" && !company && (
                  <div className="pad row between">
                    <h2>Summary by company</h2>
                    <span className="teal">
                      {t.rate.toFixed(2)}% effective PA
                    </span>
                  </div>
                )}
                {page !== "Settings" && page !== "Documents" && (
                  <input
                    type="search"
                    className="filter"
                    value={filter}
                    placeholder={
                      page === "Manufacturers" && !company
                        ? "Find a company…"
                        : "Filter records…"
                    }
                    onChange={(e) => setFilter(e.target.value)}
                  />
                )}
                {(page === "Purchases" || (company && tab === "Overview")) &&
                  register}
                {page === "Manufacturers" && !company && (
                  <Companies
                    rows={rows}
                    names={s.companies
                      .map((x) => x.name)
                      .filter((x) => matches(x))}
                    go={go}
                  />
                )}
                {payments && paymentsList}
                {terms && (
                  <>
                    {s.rates
                      .filter(
                        (r) =>
                          (!company || r.company === company) && matches(r),
                      )
                      .slice()
                      .reverse()
                      .map((r) => (
                        <div className="item" key={r.id}>
                          <div>
                            <b>
                              {r.company} · {r.din || "All products"}
                            </b>
                            <small>
                              {r.category} · {r.reference} · {r.start} to{" "}
                              {r.end || "open"}{" "}
                              {r.evidence ? " · Evidence required" : ""}
                            </small>
                            <small>Approved {r.approved.slice(0, 10)}</small>
                          </div>
                          <b>{r.exclude ? "Excluded" : r.percent + "%"}</b>
                        </div>
                      ))}
                  </>
                )}
                {pageName === "Representatives" &&
                  s.reps
                    .filter((x) => x.company === company && matches(x))
                    .map((r, i) => (
                      <div className="item" key={i}>
                        <div>
                          <b>{r.name}</b>
                          <small>
                            {r.email} · {r.phone} · {r.territory}
                          </small>
                        </div>
                        <a className="link" href={"mailto:" + r.email}>
                          Draft email
                        </a>
                      </div>
                    ))}
                {pageName === "Notes & commitments" &&
                  s.notes
                    .filter(
                      (x) => (!company || x.company === company) && matches(x),
                    )
                    .map((n) => (
                      <div className="item" key={n.id}>
                        <div>
                          <b>
                            {n.company} · {n.rep}
                          </b>
                          <p>{n.text}</p>
                          <small>
                            Created {n.created.slice(0, 10)} · Follow up{" "}
                            {n.due || "unscheduled"}
                          </small>
                        </div>
                        {n.status === "Decision" ? (
                          <b className="teal">Decision</b>
                        ) : (
                          <select
                            aria-label="Commitment status"
                            value={n.status}
                            onChange={(e) =>
                              save({
                                kind: "note",
                                id: n.id,
                                data: { ...n, status: e.target.value },
                              })
                            }
                          >
                            {[
                              "Note",
                              "Proposed",
                              "Awaiting confirmation",
                              "Confirmed",
                              "Fulfilled",
                              "Expired",
                              "Disputed",
                            ].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                {page === "Action centre" && (
                  <>
                    {documents}
                    {actions
                      .filter((x) => matches(x))
                      .map((a, i) => (
                        <button
                          className="item"
                          key={i}
                          onClick={() => {
                            if (a.line) show(a.action, a.line);
                            else {
                              if (a.action === "Payments") {
                                setPeriod(types[4]);
                                setDates(
                                  range(
                                    "This month",
                                    a.detail.slice(0, 7) + "-01",
                                  ),
                                );
                              }
                              go(a.company, a.action);
                            }
                          }}
                        >
                          <div>
                            <b>{a.title}</b>
                            <small>
                              {a.company} · {a.detail}
                            </small>
                          </div>
                          <ArrowRight size={17} />
                        </button>
                      ))}
                    {!count && <p className="pad">No outstanding actions.</p>}
                  </>
                )}
                {page === "Documents" && (
                  <>
                    <div className="pad row between">
                      <h2>Document review</h2>
                      <button
                        className="link"
                        onClick={() =>
                          refresh().catch((e) => setErr(e.message))
                        }
                      >
                        Refresh
                      </button>
                    </div>
                    {documents}
                    {!files.length && (
                      <p className="pad">No documents awaiting review.</p>
                    )}
                    {docs
                      .filter((f) => f.pharmacy_id === s.id && f.posted)
                      .map((f) => (
                        <div className="item" key={f.id}>
                          {f.name}
                          <span>Posted</span>
                        </div>
                      ))}
                  </>
                )}
                {page === "Settings" && !group && (
                  <div className="pad">
                    <h2>Pharmacy profile</h2>
                    <p>
                      {s.name} · Ontario · {s.ocp}
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        save({
                          kind: "settings",
                          ...fields(f),
                          summary: f.has("summary"),
                        });
                      }}
                      key={s.id}
                    >
                      <div className="formgrid">
                        <Field name="owner" title="Owner" value={s.owner} />
                        <Field
                          name="address"
                          title="Address"
                          value={s.address}
                        />
                        <Field
                          name="retention"
                          title="Document retention (days)"
                          type="number"
                          value={s.retention}
                        />
                        <label>
                          <input
                            type="checkbox"
                            name="summary"
                            defaultChecked={s.summary}
                          />
                          Daily digest (connected accounts)
                        </label>
                      </div>
                      {role === "administrator" && (
                        <button className="primary">Save profile</button>
                      )}
                    </form>
                    <Security id={s.id} />
                    <button
                      className="secondary"
                      onClick={() => {
                        const url = URL.createObjectURL(
                          new Blob([JSON.stringify(s, null, 2)], {
                            type: "application/json",
                          }),
                        );
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "ledger.json";
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(url), 2000);
                      }}
                    >
                      <Download size={16} />
                      Export ledger
                    </button>
                    <h3>Activity history</h3>
                    {s.audit.map((a, i) => (
                      <details key={i}>
                        <summary>
                          {a.event} · {a.actor} · {a.time.slice(0, 10)}
                        </summary>
                        <pre>{a.changes}</pre>
                      </details>
                    ))}
                  </div>
                )}
                {page !== "Settings" && (
                  <div className="empty">No matching records</div>
                )}
              </article>
            </>
          )}
          <footer>
            All amounts in CAD · Allowances are estimates based on approved
            terms.
          </footer>
        </main>
      </div>
      {modal && (
        <Dialog
          title={
            modal === "Details"
              ? "Purchase details"
              : modal === "Rates"
                ? "Approve commercial terms"
                : modal === "Decision"
                  ? "Record decision"
                  : modal
          }
          close={() => show("")}
          wide={!!doc || modal === "Purchase details"}
        >
          {modal === "Switch pharmacy" && (
            <>
              {[
                ...all,
                { name: "All pharmacies", address: "Consolidated overview" },
              ].map((a, i) => (
                <button
                  key={i}
                  className="item"
                  onClick={() => {
                    setIndex(i === all.length ? -1 : i);
                    visit("Overview");
                  }}
                >
                  <div>
                    <b>{a.name}</b>
                    <small>{a.address}</small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              ))}
              <button className="link" onClick={() => setLogin(true)}>
                Register a pharmacy <ArrowRight size={16} />
              </button>
            </>
          )}
          {modal === "Account" && (
            <>
              {!live && (
                <div className="warning">
                  Fictional demo · Changes are saved in this browser. Do not
                  enter pharmacy data.
                </div>
              )}
              <p>
                {user} · {s.name}
              </p>
              <button className="secondary" onClick={() => visit("Settings")}>
                Settings
              </button>
              <button className="link" onClick={signout}>
                <LogOut size={16} />
                Sign out
              </button>
            </>
          )}
          {modal === "Search" && (
            <>
              <input
                type="search"
                autoFocus
                placeholder="Search invoices, DINs, manufacturers…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {s.companies
                .filter((c) => matches(c.name, query))
                .map((c) => (
                  <button
                    className="item"
                    key={c.name}
                    onClick={() => go(c.name)}
                  >
                    {c.name}
                    <Building2 size={16} />
                  </button>
                ))}
              {s.lines
                .filter((l) => matches(l, query))
                .slice(-8)
                .reverse()
                .map((l) => (
                  <button
                    className="item"
                    key={l.id}
                    onClick={() => show("Details", l)}
                  >
                    {l.product} · {l.number}
                    <small>{l.date}</small>
                  </button>
                ))}
            </>
          )}
          {modal === "Details" && selected && details(selected)}
          {modal === "Purchase details" && register}
          {aging
            .find((a) => a.label === modal)
            ?.buckets.map((x) => (
              <button
                className="item"
                key={x.key}
                onClick={() => show("Payment details", x.items[0])}
              >
                {x.company} · {x.period.slice(0, 7)}
                <b>{money(x.outstanding)}</b>
              </button>
            ))}
          {modal === "Payment details" && b && (
            <>
              <h3>
                {b.company} · {b.period.slice(0, 7)}
              </h3>
              <p>
                {money(b.diff)} balance · {b.status} · {day(b.due)}
              </p>
              {b.items.map((x) => (
                <button
                  className="item"
                  key={x.id}
                  onClick={() => show("Details", x)}
                >
                  {x.number} · {x.product}
                  <b>{x.pa === null ? "Rate required" : money(x.pa)}</b>
                </button>
              ))}
              {!group && (
                <>
                  <button
                    className="primary"
                    onClick={() =>
                      show("Record payment", undefined, [
                        {
                          company: b.company,
                          period: b.period,
                          amount: String(Math.max(0, b.diff) / 100),
                        },
                      ])
                    }
                  >
                    Record payment
                  </button>
                  <button
                    className="secondary"
                    onClick={() => save({ kind: "dispute", key: b.key })}
                  >
                    {b.status === "Disputed"
                      ? "Resolve dispute"
                      : "Flag dispute"}
                  </button>
                  <a
                    className="link"
                    href={
                      "mailto:" +
                      (s.reps.find((r) => r.company === b.company)?.email ||
                        "") +
                      "?subject=" +
                      encodeURIComponent("Payment follow-up for " + s.name) +
                      "&body=" +
                      encodeURIComponent(
                        "Hello, could you confirm the payment status for " +
                          b.period.slice(0, 7) +
                          "? Our records show a balance of " +
                          money(b.diff) +
                          ". Thank you.",
                      )
                    }
                  >
                    Draft follow-up <Mail size={15} />
                  </a>
                </>
              )}
            </>
          )}
          {[
            "Decision",
            "Note",
            "Rates",
            "Add invoice",
            "Return",
            "Manufacturer",
            "Commitment",
            "Representative",
            "Record payment",
          ].includes(modal) && (
            <div className={doc ? "review" : ""}>
              {doc && (
                <div>
                  <p>{doc.status}</p>
                  {!doc.rows && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => queueFile(doc)}
                    >
                      Review privacy & extract
                    </button>
                  )}
                  <button
                    className="link"
                    onClick={() =>
                      show(
                        modal === "Add invoice"
                          ? "Record payment"
                          : "Add invoice",
                        undefined,
                        undefined,
                        doc,
                      )
                    }
                  >
                    Switch to{" "}
                    {modal === "Add invoice" ? "statement" : "invoice"}
                  </button>
                  <iframe title="Original" src={doc.url} />
                </div>
              )}
              <Entry
                key={doc?.id || modal}
                kind={modal}
                s={s}
                company={
                  selected?.company ||
                  (page === "Company brief" ? briefName : company)
                }
                selected={selected}
                save={save}
                initial={initial}
                doc={doc?.id}
                onFile={upload}
                fail={setErr}
              />
            </div>
          )}
          {err && (
            <p role="alert" className="red">
              {err}
            </p>
          )}
        </Dialog>
      )}
      {(notice || (!modal && err) || busy) && (
        <button className="toast" onClick={() => setErr("")}>
          {busy ? "Saving…" : notice || err}
        </button>
      )}
    </div>
  );
}
