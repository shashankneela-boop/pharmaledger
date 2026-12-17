import { createClient } from "@supabase/supabase-js";
import type { Draft } from "./forms";
export type Doc = {
  id: string;
  pharmacy_id: string;
  name: string;
  rows?: Draft[];
  kind: string;
  posted: boolean;
  status: string;
  url: string;
};
export const live = !!process.env.NEXT_PUBLIC_SUPABASE_URL;
export const auth = live
  ? createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
  : null;
export async function api(
  action: string,
  data: Record<string, unknown> | FormData = {},
) {
  const token = (await auth?.auth.getSession())?.data.session?.access_token;
  const response = await fetch("/api/ledger?action=" + action, {
    method: "POST",
    headers: { Authorization: "Bearer " + (token || "") },
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
  const json = await response.json();
  if (!response.ok) throw Error(json.error);
  return json;
}
import { useEffect, useState } from "react";
import { Field, fields } from "./forms";
import { registration, decision, type RequestRecord } from "../lib/access";
import { shift, today } from "../lib/ledger";
import { Logo } from "./logo";
import { ShieldCheck, ArrowRight, LockKeyhole } from "lucide-react";
function message(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
function check<T extends { error: unknown }>(x: T) {
  if (x.error) throw x.error;
  return x;
}
function Mfa({ done, setup = false }: { done: () => void; setup?: boolean }) {
  const [qr, setQr] = useState(""),
    [factor, setFactor] = useState(""),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const code = String(new FormData(e.currentTarget).get("code"));
          const m = auth!.auth.mfa;
          if (setup && !factor) {
            const { data } = check(await m.enroll({ factorType: "totp" }));
            if (data) {
              setQr(data.totp.qr_code);
              setFactor(data.id);
            }
            return;
          }
          const factorId =
            factor || check(await m.listFactors()).data?.totp[0]?.id;
          if (!factorId) throw Error("No authenticator enrolled");
          check(await m.challengeAndVerify({ factorId, code }));
          setQr("");
          setError("Verified");
          done();
        } catch (e) {
          setError(message(e));
        }
      }}
    >
      {qr && <img src={qr} alt="Scan with an authenticator" width={180} />}
      {(!setup || factor) && <Field name="code" title="Authenticator code" />}
      <button className="secondary">
        {setup && !factor ? "Set up authenticator" : "Verify code"}
      </button>
      {error && <p>{error}</p>}
    </form>
  );
}
export function Security({ id }: { id: string }) {
  const [msg, setMsg] = useState(""),
    [details, setDetails] = useState<{
      role: string;
      connected: boolean;
      state: string;
      trial_end: string;
      last_sync?: string;
      last_error?: string;
    }>();
  useEffect(() => {
    if (live)
      api("info", { id })
        .then(setDetails)
        .catch((e) => setMsg(message(e)));
  }, [id]);
  if (!live)
    return (
      <p>
        Demo workspace · Fictional data only. Live Gmail, invitations and
        security settings require a private Supabase project.
      </p>
    );
  return (
    <section className="security">
      <h3>Account security</h3>
      <p>
        {details?.role} ·{" "}
        {details?.state === "trial"
          ? "Trial ends " + details.trial_end
          : details?.state}
      </p>
      <Mfa setup done={() => setMsg("Authenticator enabled")} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            check(
              await auth!.auth.updateUser({
                password: String(new FormData(e.currentTarget).get("password")),
              }),
            );
            setMsg("Password saved");
          } catch (e) {
            setMsg(message(e));
          }
        }}
      >
        <Field type="password" name="password" title="New password" />
        <button className="secondary">Set password</button>
      </form>
      {["administrator", "manager"].includes(details?.role || "") && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("invite", {
                id,
                ...fields(new FormData(e.currentTarget)),
              });
              setMsg(
                "Invitation ready. Ask your colleague to use email sign-in within 7 days.",
              );
            } catch (e) {
              setMsg(message(e));
            }
          }}
        >
          <h3>Invite a colleague</h3>
          <div className="formgrid">
            <Field name="email" title="Email" type="email" />
            <Field
              name="role"
              title="Role"
              options={["manager", "accountant", "staff"]}
            />
          </div>
          <button className="secondary">Create invitation</button>
        </form>
      )}
      {details?.role === "administrator" && (
        <>
          <h3>Supplier mail</h3>
          {details.connected ? (
            <>
              <p>
                {details.last_error ||
                  details.last_sync ||
                  "Waiting for first sync"}
              </p>
              <button
                className="secondary"
                onClick={async () => {
                  await api("disconnect", { id });
                  setDetails({ ...details, connected: false });
                }}
              >
                Disconnect Gmail
              </button>
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  location.assign(
                    (
                      await api("connect", {
                        id,
                        ...fields(new FormData(e.currentTarget)),
                      })
                    ).url,
                  );
                } catch (e) {
                  setMsg(message(e));
                }
              }}
            >
              <Field
                name="senders"
                title="Approved supplier email addresses, comma separated"
              />
              <Field
                name="since"
                type="date"
                title="Import from"
                value={shift(today(), -90)}
              />
              <button className="secondary">Connect Gmail · Read only</button>
            </form>
          )}
        </>
      )}
      <button
        className="link"
        onClick={async () => {
          if (
            confirm(
              "Request deletion review for your login? Pharmacy records are retained separately.",
            )
          ) {
            await api("deletion", { id });
            setMsg("Deletion review requested");
          }
        }}
      >
        Request account deletion
      </button>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
function Review({
  list,
  finish,
}: {
  list: RequestRecord[];
  finish: (id: string, approve: boolean, f: FormData) => void;
}) {
  return (
    <>
      <h2>Registration reviews</h2>
      {list.length === 0 && <p>No pending applications.</p>}
      {list.map((r) => (
        <details key={r.id}>
          <summary>
            {r.name} · OCP {r.ocp}
          </summary>
          <p>
            {r.address} · {r.applicant} · {r.email}
          </p>
          <p>
            Authorization from {r.approver}, {r.position}
          </p>
          <a className="link" href={r.url} target="_blank" rel="noreferrer">
            Review documentation
          </a>
          <a
            className="link"
            href="https://members.ocpinfo.com/pharmacysearch/search.aspx"
            target="_blank"
            rel="noreferrer"
          >
            Open OCP register
          </a>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              finish(r.id, true, new FormData(e.currentTarget));
            }}
          >
            <Field
              name="status"
              title="Operating status"
              options={[
                "Entitled without conditions",
                "Entitled with conditions",
              ]}
            />
            <Field
              name="conditions"
              title="Conditions reviewed (if applicable)"
              optional
            />
            <Field name="number" title="Phone number obtained from OCP" />
            {[
              "Matched current name, address and accreditation",
              "Reviewed documented authorization",
              "Called the independently listed number and confirmed authority",
            ].map((x, i) => (
              <label key={x}>
                <input
                  type="checkbox"
                  required
                  name={["checked", "approval", "called"][i]}
                />{" "}
                {x}
              </label>
            ))}
            <button className="primary">Approve administrator</button>
            <button
              type="button"
              className="link"
              onClick={() => finish(r.id, false, new FormData())}
            >
              Reject application
            </button>
          </form>
        </details>
      ))}
    </>
  );
}
export function Access({
  error,
  done,
}: {
  error: string;
  done: () => Promise<void>;
}) {
  const [accounts, setAccounts] = useState<
    {
      id: string;
      name: string;
      ocp: string;
      state: string;
      trial_end: string;
    }[]
  >([]);
  const [view, set] = useState("Sign in"),
    [msg, setMsg] = useState(error),
    [logged, setLogged] = useState(false),
    [queue, setQueue] = useState<RequestRecord[]>([]),
    [admin, setAdmin] = useState(false);
  async function load() {
    if (!live) return;
    const u = (await auth!.auth.getSession()).data.session;
    if (!u) return;
    setLogged(true);
    if (
      (await auth!.auth.mfa.getAuthenticatorAssuranceLevel()).data
        ?.nextLevel === "aal2" &&
      (await auth!.auth.mfa.getAuthenticatorAssuranceLevel()).data
        ?.currentLevel !== "aal2"
    ) {
      set("Verify sign-in");
      return;
    }
    const x = await api("status");
    setAdmin(x.admin);
    setAccounts(x.accounts);
    setQueue(x.pending);
    if (x.admin) set("Review");
    else if (x.access) set("Register pharmacy");
    else if (x.applied) set("Pending verification");
    else set("Register pharmacy");
  }
  useEffect(() => {
    load().catch((e) => setMsg(message(e)));
  }, []);
  const switchTo = (v: string) => {
    set(v);
    setMsg("");
  };
  const register = view === "Register pharmacy";
  async function submit(f: FormData) {
    try {
      if (register) {
        registration.parse(fields(f));
        if (!live) {
          setMsg("Preview only. No application sent.");
          return;
        }
        await api("apply", f);
        switchTo("Pending verification");
        return;
      }
      if (!live) {
        setMsg("Use the demo workspace to explore the app with sample data.");
        return;
      }
      const { email, password } = fields(f);
      if (view === "Sign in") {
        check(await auth!.auth.signInWithPassword({ email, password }));
        await load();
        await done();
      } else {
        check(
          await auth!.auth.signInWithOtp({
            email,
            options: { emailRedirectTo: location.origin },
          }),
        );
        setMsg(
          "Check your inbox for a secure link. Set a password in Settings after approval.",
        );
      }
    } catch (e) {
      setMsg(message(e));
    }
  }
  return (
    <div className="access">
      <Logo />
      <article className="card">
        <h1>{view === "Review" ? "Verification desk" : view}</h1>
        {view === "Verify sign-in" ? (
          <Mfa
            done={() => {
              load();
              done();
            }}
          />
        ) : view === "Review" ? (
          <Review
            list={queue}
            finish={async (id, approve, f) => {
              try {
                const evidence = approve ? decision.parse(fields(f)) : {};
                await api("review", { id, approve, evidence });
                await load();
                setMsg("Decision recorded");
              } catch (e) {
                setMsg(message(e));
              }
            }}
          />
        ) : view === "Pending verification" ? (
          <p>
            A reviewer will check the OCP entry, documentation and authorization
            by phone. Sign in again after approval.
          </p>
        ) : (
          <>
            {register ? (
              <p>
                Ontario · The first administrator needs written approval from
                the owner or designated manager. We confirm authorization by
                calling the pharmacy number listed by OCP.
              </p>
            ) : view !== "Sign in" ? (
              <p>
                Verify your work email to request access, accept an invitation
                or recover your account.
              </p>
            ) : (
              <p>Access your pharmacy workspace.</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(new FormData(e.currentTarget));
              }}
            >
              {register ? (
                <>
                  <Field name="ocp" title="OCP pharmacy accreditation number" />
                  <Field name="name" title="Registered pharmacy name" />
                  <Field name="address" title="Registered address" />
                  <div className="formgrid">
                    <Field name="applicant" title="Your full name" />
                    <Field name="phone" title="Work phone" />
                    <Field name="approver" title="Authorizing person" />
                    <Field
                      name="position"
                      title="Their position"
                      options={["Owner", "Designated manager"]}
                    />
                  </div>
                  <label>
                    Signed authorization · PDF
                    <input name="proof" type="file" required accept=".pdf" />
                  </label>
                </>
              ) : (
                <>
                  <Field name="email" title="Work email" type="email" />
                  {view === "Sign in" && (
                    <Field name="password" type="password" title="Password" />
                  )}
                </>
              )}
              <button className="primary">
                {register
                  ? "Submit for verification"
                  : view === "Sign in"
                    ? "Sign in"
                    : "Send secure link"}
                <ArrowRight size={16} />
              </button>
            </form>
            {!logged && (
              <button
                className="link"
                onClick={() =>
                  switchTo(
                    view === "Sign in"
                      ? live
                        ? "Email verification"
                        : "Register pharmacy"
                      : "Sign in",
                  )
                }
              >
                {view === "Sign in"
                  ? "Register pharmacy or recover access"
                  : "Back to sign in"}
              </button>
            )}
          </>
        )}
        {admin && view === "Review" && (
          <>
            <h2>Pharmacies · {accounts.length}</h2>
            <p>
              {accounts.filter((a) => a.state === "trial").length} trials ·{" "}
              {accounts.filter((a) => a.state === "active").length} active ·{" "}
              {accounts.filter((a) => a.state === "suspended").length} suspended
            </p>
            {accounts.map((a) => (
              <div className="item" key={a.id}>
                <div>
                  <b>{a.name}</b>
                  <small>
                    OCP {a.ocp} · Trial ends {a.trial_end}
                  </small>
                </div>
                <select
                  aria-label={"Account status for " + a.name}
                  value={a.state}
                  onChange={async (e) => {
                    const state = e.target.value;
                    if (!confirm("Change " + a.name + " to " + state + "?"))
                      return;
                    try {
                      await api("pharmacy-state", { id: a.id, state });
                      await load();
                    } catch (e) {
                      setMsg(message(e));
                    }
                  }}
                >
                  <option>trial</option>
                  <option>active</option>
                  <option>suspended</option>
                </select>
              </div>
            ))}
          </>
        )}
        {msg && <p role="alert">{msg}</p>}
        {logged && (
          <button
            className="link"
            onClick={async () => {
              await auth!.auth.signOut();
              location.reload();
            }}
          >
            Sign out
          </button>
        )}
        {(!live || logged) && (
          <button className="secondary" onClick={done}>
            {live ? "Refresh workspace" : "Open demo workspace"}
          </button>
        )}
        {!live && (
          <small>Local preview · Use fictional information only.</small>
        )}
      </article>
    </div>
  );
}
