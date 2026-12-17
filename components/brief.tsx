import {
  ArrowUpRight,
  ChevronDown,
  Phone,
  Mail,
  Plus,
  ArrowRight,
  Check,
  Handshake,
  NotebookPen,
} from "lucide-react";
import { type Ledger, today, balances, totals } from "../lib/ledger";
import { day, money } from "./dashboard";
import type { Save } from "./forms";
export function Brief({
  s,
  name,
  select,
  go,
  add,
  save,
  openMonth,
}: {
  s: Ledger;
  name: string;
  select: (v: string) => void;
  go: (name: string, tab?: string) => void;
  add: (kind: string) => void;
  save: Save;
  openMonth: (period: string) => void;
}) {
  const c = s.companies.find((x) => x.name === name);
  if (!c)
    return (
      <div className="card pad">
        <h2>Choose a manufacturer</h2>
        <button className="primary" onClick={() => add("Manufacturer")}>
          Add a manufacturer
        </button>
      </div>
    );
  const contacts = s.reps.filter((r) => r.company === name),
    notes = s.notes
      .filter((n) => n.company === name)
      .sort((a, b) => b.created.localeCompare(a.created));
  const decisions = notes.filter((n) => n.status === "Decision");
  const pending = notes
    .filter(
      (n) =>
        !["Decision", "Fulfilled", "Expired"].includes(n.status) &&
        (n.status !== "Note" || n.due),
    )
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const lines = balances(s, "0000", "9999").filter((x) => x.company === name),
    b = totals(lines);
  const deals = s.rates
    .filter(
      (r) =>
        r.company === name &&
        r.start <= today() &&
        (!r.end || r.end >= today()),
    )
    .reverse()
    .sort((a, b) => b.start.localeCompare(a.start))
    .filter((r, i, a) => a.findIndex((x) => x.din === r.din) === i);
  const next = lines.find((x) => x.outstanding && x.due);
  return (
    <>
      <div className="briefTop">
        <label className="companySelect">
          <span className="monogram">{name[0]}</span>
          {name}
          <ChevronDown size={18} />
          <select
            aria-label="Choose manufacturer"
            value={name}
            onChange={(e) => select(e.target.value)}
          >
            {s.companies.map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        </label>
        <button className="link" onClick={() => go(name)}>
          Manufacturer profile <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="briefGrid">
        <div className="stack">
          <article className="card">
            <div className="row between pad">
              <h2>Contacts</h2>
              <button className="link" onClick={() => add("Representative")}>
                <Plus size={15} />
                Add
              </button>
            </div>
            {contacts.map((r, i) => (
              <div className="contact" key={i}>
                <div className="row">
                  <div className="avatar">
                    {r.name
                      .split(" ")
                      .map((v) => v[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <div>
                    <b>{r.name}</b>
                    <small>
                      Sales representative{r.territory && " · " + r.territory}
                    </small>
                  </div>
                </div>
                {r.phone && (
                  <a href={"tel:" + r.phone}>
                    <Phone size={15} />
                    {r.phone}
                  </a>
                )}
                <a href={"mailto:" + r.email}>
                  <Mail size={15} />
                  {r.email}
                </a>
              </div>
            ))}
            {!contacts.length && <p className="pad">No contacts yet.</p>}
          </article>
          <article className="card">
            <div className="row between pad">
              <h2>Current deals</h2>
              <button className="link" onClick={() => add("Rates")}>
                <Plus size={15} />
                Rate
              </button>
            </div>
            {deals.map((r) => (
              <div key={r.id} className="item">
                <div>
                  <b>{r.din ? "DIN " + r.din : "Manufacturer-wide"}</b>
                  <small>
                    {r.category} · {r.reference}
                  </small>
                  <small>
                    From {day(r.start)}
                    {r.end ? " to " + day(r.end) : ""}
                  </small>
                </div>
                <b className="teal">
                  {r.exclude ? "Excluded" : r.percent + "%"}
                </b>
              </div>
            ))}
            {!deals.length && <p className="pad">No current approved terms.</p>}
            <button
              className="item link"
              onClick={() => go(name, "Products & rates")}
            >
              View rate history <ArrowRight size={15} />
            </button>
          </article>
          <article className="card pad">
            <h2>Payment schedule</h2>
            <p>
              {c.cycle}
              {c.cycle !== "Unscheduled" &&
                " · " + c.days + " days after period close"}
            </p>
            <button className="link" onClick={() => add("Manufacturer")}>
              Edit schedule
            </button>
          </article>
        </div>
        <div className="stack">
          <article className="card">
            <div className="row between pad">
              <h2>
                Pending{" "}
                <span className="count">
                  {pending.length + Number(b.outstanding > 0)}
                </span>
              </h2>
              <button className="link" onClick={() => add("Commitment")}>
                <Plus size={15} />
                Commitment
              </button>
            </div>
            {pending.map((n) => (
              <div className="item" key={n.id}>
                <div>
                  <b>{n.text}</b>
                  <small className={n.due && n.due < today() ? "red" : ""}>
                    {n.due ? "Follow up " + day(n.due) : "No follow-up date"} ·{" "}
                    {n.rep || name}
                  </small>
                </div>
                <select
                  aria-label="Update commitment"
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
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </div>
            ))}
            {b.outstanding > 0 && (
              <button
                className="item"
                onClick={() =>
                  openMonth(
                    next?.period || lines.find((x) => x.outstanding)!.period,
                  )
                }
              >
                <div>
                  <b>{money(b.outstanding)} outstanding</b>
                  <small>
                    {b.overdue
                      ? money(b.overdue) + " overdue"
                      : next
                        ? "Next payment due " + day(next.due)
                        : "Unscheduled"}{" "}
                    · All periods
                  </small>
                </div>
                <ChevronDown
                  size={16}
                  style={{ transform: "rotate(-90deg)" }}
                />
              </button>
            )}
            {!pending.length && !b.outstanding && (
              <p className="pad">All caught up.</p>
            )}
          </article>
          <article className="card">
            <div className="row between pad">
              <h2>Decision history</h2>
            </div>
            {!decisions.length && (
              <p className="pad">Record the outcome of a negotiation here.</p>
            )}
            {decisions.map((n) => (
              <div className="event" key={n.id}>
                <span className="tile">
                  <Check size={16} />
                </span>
                <div>
                  <b>{n.text}</b>
                  <small>
                    {day(n.created.slice(0, 10))} · {n.rep || name}
                  </small>
                </div>
              </div>
            ))}
          </article>
          <article className="card">
            <div className="row between pad">
              <h2>Commitments & notes</h2>
              <button className="link" onClick={() => add("Note")}>
                <Plus size={15} />
                Note
              </button>
            </div>
            {notes
              .filter((n) => n.status !== "Decision")
              .map((n) => (
                <div className="event" key={n.id}>
                  <span className="tile">
                    {n.status === "Note" ? (
                      <NotebookPen size={16} />
                    ) : (
                      <Handshake size={16} />
                    )}
                  </span>
                  <div>
                    <small>
                      {day(n.created.slice(0, 10))} · {n.status}
                    </small>
                    <b>{n.text}</b>
                    <small>{n.rep}</small>
                  </div>
                </div>
              ))}
            {!notes.some((n) => n.status !== "Decision") && (
              <p className="pad">No notes or commitments yet.</p>
            )}
          </article>
        </div>
      </div>
    </>
  );
}
