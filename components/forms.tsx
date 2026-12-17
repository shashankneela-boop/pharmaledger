import { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import {
  today,
  month,
  type Ledger,
  type Line,
  type Command,
} from "../lib/ledger";
import { money } from "./dashboard";

export type Draft = Record<string, string>;
export type Save = (cmd: unknown) => Promise<void>;
export function Field({
  name,
  title,
  type = "text",
  value = "",
  options,
  optional = false,
  onChange,
  placeholder,
}: {
  name: string;
  title: string;
  type?: string;
  value?: string | number;
  options?: string[];
  optional?: boolean;
  onChange?: (v: string) => void;
  placeholder?: string;
}) {
  const props = {
    name,
    required: !optional,
    defaultValue: value,
    onChange: (e: { target: { value: string } }) => onChange?.(e.target.value),
  };
  return (
    <label>
      {title}
      {options ? (
        <select {...props}>
          {!options.includes("") && <option value="">Select…</option>}
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} />
      ) : (
        <input {...props} type={type} placeholder={placeholder} step="any" />
      )}
    </label>
  );
}
export const fields = (f: FormData, prefix = "") =>
  Object.fromEntries(
    [...f.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k.slice(prefix.length), String(v)]),
  );
export async function sheet(file: File) {
  if (file.size > 5e6) throw Error("Maximum spreadsheet size is 5 MB");
  const rows: unknown[][] = file.name.endsWith(".xlsx")
    ? await (await import("read-excel-file/browser")).readSheet(file)
    : (await import("csv-parse/browser/esm/sync")).parse(await file.text(), {
        bom: true,
        skip_empty_lines: true,
        trim: true,
      });
  if (rows.length < 2 || rows.length > 2001)
    throw Error("Expected 1–2,000 rows and a header");
  const headers = rows.shift()!.map((x) => String(x).trim());
  return rows.map(
    (r) =>
      Object.fromEntries(
        headers.map((x, j) => [
          x,
          r[j] instanceof Date
            ? r[j].toISOString().slice(0, 10)
            : String(r[j] ?? ""),
        ]),
      ) as Draft,
  );
}
export function Entry({
  kind,
  s,
  company,
  save,
  selected,
  initial,
  doc = "",
  onFile,
  fail,
}: {
  kind: string;
  s: Ledger;
  company: string;
  save: Save;
  selected?: Line;
  initial?: Draft[];
  doc?: string;
  onFile?: (f: File) => void;
  fail: (msg: string) => void;
}) {
  const co = s.companies.find((c) => c.name === company),
    names = s.companies.map((c) => c.name),
    isRate = kind === "Rates",
    payment = kind === "Record payment",
    invoice = kind === "Add invoice";
  const [rows, setRows] = useState<Draft[]>(initial || [{}]);
  const [revision, bump] = useState(0);
  const first = rows[0] || {};
  const choose = (name = "company", v = company) => (
    <Field name={name} title="Manufacturer" options={names} value={v} />
  );
  const grid = invoice || payment || isRate;
  function submit(f: FormData) {
    const obj = fields(f),
      data = Object.fromEntries(
        Object.entries(obj).filter(([k]) => !k.includes(".")),
      );
    const list = rows.map((_, i) => fields(f, i + "."));
    let cmd: unknown;
    if (invoice) cmd = { kind: "invoice", ...data, items: list, doc };
    if (payment)
      cmd = {
        kind: "receipt",
        data: {
          ...data,
          allocations: list.map((x) => ({
            period: x.period + "-01",
            amount: x.amount,
          })),
        },
        doc,
      };
    if (isRate) {
      const retro = f.has("retro");
      if (
        retro &&
        !confirm(
          "Recalculate posted lines for the selected products and their returns? Changes are audited.",
        )
      )
        return;
      cmd = {
        kind: "rates",
        retro,
        data: list.map((x) => ({
          ...x,
          exclude: !!x.exclude,
          evidence: !!x.evidence,
          category: data.category,
          reference: data.reference,
        })),
      };
    }
    if (kind === "Return")
      cmd = { kind: "return", original: selected?.id, ...data };
    if (kind === "Manufacturer")
      cmd = { kind: "company", data: { ...data, name: company || data.name } };
    if (kind === "Representative") cmd = { kind: "rep", data };
    if (["Note", "Decision", "Commitment"].includes(kind))
      cmd = { kind: "note", data };
    void save(cmd);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {grid && (
        <details>
          <summary>
            <Upload size={16} />{" "}
            {isRate ? "Import rate sheet" : "Import document"}
          </summary>
          <p>
            {isRate
              ? "CSV or XLSX columns — company, din, percent, start, end, exclude, evidence. Leave DIN empty for a flat rate."
              : invoice
                ? "CSV or XLSX columns — supplier, number, date, total, fees, company, din, product, qty, price, molecule, strength, form, pack, sku, payer. One invoice per file."
                : "CSV or XLSX columns — company, date, reference, method, amount, period, allocated. One payment per file."}
          </p>
          <input
            aria-label="Import"
            type="file"
            accept={isRate ? ".csv,.xlsx" : ".csv,.xlsx,.pdf,.png,.jpg,.jpeg"}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (!/\.(csv|xlsx)$/i.test(file.name)) {
                  onFile?.(file);
                  return;
                }
                const imported = await sheet(file);
                if (
                  !isRate &&
                  imported.some(
                    (x) =>
                      x[invoice ? "number" : "reference"] !==
                        imported[0][invoice ? "number" : "reference"] ||
                      x[invoice ? "supplier" : "company"] !==
                        imported[0][invoice ? "supplier" : "company"],
                  )
                )
                  throw Error("Please import one document at a time");
                bump((n) => n + 1);
                setRows(
                  imported.map((r) => ({
                    ...r,
                    din:
                      r.din && /^\d+$/.test(r.din)
                        ? r.din.padStart(8, "0")
                        : r.din,
                  })),
                );
              } catch (e) {
                fail(String(e));
              }
            }}
          />
        </details>
      )}
      <div className="formgrid" key={revision}>
        {invoice && (
          <>
            <Field name="supplier" title="Supplier" value={first.supplier} />
            <Field name="number" title="Invoice number" value={first.number} />
            <Field
              name="date"
              title="Invoice date"
              type="date"
              value={first.date || today()}
            />
            <Field
              name="fees"
              title="Tax, shipping & fees ($)"
              type="number"
              value={first.fees || 0}
            />
            <Field
              name="total"
              title="Invoice total incl. fees ($)"
              type="number"
              value={first.total}
            />
          </>
        )}
        {isRate && (
          <>
            <Field
              name="category"
              title="Agreement category"
              value="Commercial terms"
            />
            <Field title="Supporting agreement reference" name="reference" />
          </>
        )}
        {payment && (
          <>
            {choose("company", first.company || company)}
            <Field
              name="date"
              type="date"
              title="Received on"
              value={first.date || today()}
            />
            <Field
              name="reference"
              title="Payment reference"
              value={first.reference}
            />
            <Field
              name="method"
              title="Method"
              options={["Deposit", "Cheque", "Account credit"]}
              value={first.method || "Deposit"}
            />
            <Field
              name="amount"
              type="number"
              title="Total received ($)"
              value={first.amount}
            />
            <Field name="note" title="Deductions or notes" optional />
          </>
        )}
        {kind === "Return" && (
          <>
            <Field name="number" title="Credit number" />
            <Field name="qty" title="Quantity returned" type="number" />
            <Field
              name="date"
              title="Credit date"
              type="date"
              value={today()}
            />
          </>
        )}
        {kind === "Manufacturer" && (
          <>
            {!company && <Field name="name" title="Manufacturer name" />}
            <Field
              name="cycle"
              title="Payment cycle"
              options={["Monthly", "Quarterly", "Unscheduled"]}
              value={co?.cycle || "Monthly"}
            />
            <Field
              name="days"
              title="Days after cycle end"
              type="number"
              value={co?.days ?? 30}
            />
            <Field
              name="lead"
              title="Reminder days before"
              type="number"
              value={co?.lead ?? 7}
            />
            <Field
              name="repeat"
              title="Repeat overdue every (days)"
              type="number"
              value={co?.repeat ?? 7}
            />
          </>
        )}
        {kind === "Representative" && (
          <>
            {choose()}
            <Field name="name" title="Full name" />
            <Field name="email" title="Email" type="email" />
            <Field name="phone" title="Phone" optional />
            <Field name="territory" title="Territory" optional />
          </>
        )}
        {["Note", "Decision", "Commitment"].includes(kind) && (
          <>
            {choose()}
            <Field
              name="rep"
              title="Representative"
              value={s.reps.find((r) => r.company === company)?.name}
              optional
            />
            {kind === "Decision" ? (
              <>
                <input type="hidden" name="status" value="Decision" />
                <input type="hidden" name="due" value="" />
              </>
            ) : (
              <>
                <Field
                  name="status"
                  title="Status"
                  options={[
                    "Note",
                    "Proposed",
                    "Awaiting confirmation",
                    "Confirmed",
                    "Fulfilled",
                    "Expired",
                    "Disputed",
                  ]}
                  value={kind === "Note" ? "Note" : "Proposed"}
                />
                <Field type="date" name="due" title="Follow up" optional />
              </>
            )}
            <Field
              name="text"
              title={
                kind === "Decision"
                  ? "Decision and rationale"
                  : "Note or commitment"
              }
              type="textarea"
            />
          </>
        )}
      </div>
      {grid &&
        rows.map((x, i) => {
          const p = i + ".";
          return (
            <fieldset key={p + JSON.stringify(x)}>
              <div className="row between">
                <b>
                  {payment ? "Allocation" : invoice ? "Invoice line" : "Rate"}{" "}
                  {i + 1}
                </b>
                {rows.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove row"
                    onClick={(e) => {
                      const f = new FormData(e.currentTarget.form!);
                      setRows(
                        rows
                          .map((r, j) => ({
                            ...r,
                            exclude: "",
                            evidence: "",
                            ...fields(f, j + "."),
                          }))
                          .filter((_, j) => j !== i),
                      );
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <div className="formgrid">
                {!payment && (
                  <>
                    {choose(p + "company", x.company || company)}
                    <Field
                      name={p + "din"}
                      title={isRate ? "DIN (blank for flat rate)" : "DIN"}
                      optional={isRate}
                      value={x.din || selected?.din}
                    />
                  </>
                )}
                {invoice && (
                  <>
                    {[
                      "product",
                      "qty",
                      "price",
                      "molecule",
                      "strength",
                      "form",
                      "pack",
                      "sku",
                      "payer",
                    ].map((k, j) => (
                      <Field
                        key={k}
                        name={p + k}
                        value={x[k]}
                        title={
                          [
                            "Product",
                            "Quantity",
                            "Unit price before PA ($)",
                            "Molecule",
                            "Strength",
                            "Dosage form",
                            "Pack size",
                            "Supplier code",
                            "Payer (defaults to manufacturer)",
                          ][j]
                        }
                        type={j === 1 || j === 2 ? "number" : "text"}
                        optional={j > 2}
                      />
                    ))}
                  </>
                )}
                {isRate && (
                  <>
                    <Field
                      name={p + "percent"}
                      type="number"
                      title="PA (%)"
                      value={x.percent}
                    />
                    <Field
                      type="date"
                      name={p + "start"}
                      title="Effective from"
                      value={x.start || selected?.date || month(today())}
                    />
                    <Field
                      type="date"
                      name={p + "end"}
                      title="Expiry"
                      optional
                      value={x.end}
                    />
                    <label>
                      <input
                        type="checkbox"
                        name={p + "exclude"}
                        defaultChecked={
                          x.exclude === "true" || x.exclude === "on"
                        }
                      />{" "}
                      Excluded
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name={p + "evidence"}
                        defaultChecked={
                          x.evidence === "true" || x.evidence === "on"
                        }
                      />{" "}
                      Evidence required
                    </label>
                  </>
                )}
                {payment && (
                  <>
                    <Field
                      name={p + "period"}
                      title="Purchase month"
                      type="month"
                      value={x.period?.slice(0, 7) || today().slice(0, 7)}
                    />
                    <Field
                      name={p + "amount"}
                      title="Allocated ($)"
                      type="number"
                      value={x.allocated || x.amount}
                    />
                  </>
                )}
              </div>
            </fieldset>
          );
        })}
      {grid && (
        <button
          className="link"
          type="button"
          onClick={() => setRows([...rows, {}])}
        >
          <Plus size={16} />
          Add {payment ? "allocation" : "row"}
        </button>
      )}
      {isRate && (
        <label>
          <input type="checkbox" name="retro" /> Recalculate previously rated
          lines
        </label>
      )}
      {payment && (
        <p>
          Confirm the actual receipt of funds before recording payment. A
          statement alone does not establish receipt.
        </p>
      )}
      {selected && (
        <p>
          {selected.product} · {selected.number} · {money(selected.value)}
        </p>
      )}
      <button className="primary">
        {isRate
          ? "Approve rates"
          : invoice
            ? "Post invoice"
            : payment
              ? "Confirm receipt"
              : "Save"}
      </button>
    </form>
  );
}
