"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "./logo";

const example = {
  patient: "Casey Morgan",
  prescription: "RX-DEMO-1042",
  primary: "Private plan",
  member: "DEMO-8821",
  secondary: "Ontario Drug Benefit",
};
const statuses = [
  "In review",
  "More information needed",
  "Prior authorization required",
  "Estimate available",
] as const;
type Status = (typeof statuses)[number];
type Review = { status: Status; estimate: string; message: string };
type Request = typeof example & { review: Review };
const initialReview: Review = {
  status: "In review",
  estimate: "",
  message: "",
};
const storageKey = "pharmaledger-coverage-demo-v1";

export function CoverageDemo() {
  const [role, setRole] = useState<"patient" | "pharmacy">("patient");
  const [draft, setDraft] = useState(example);
  const [request, setRequest] = useState<Request | null>(null);
  const [review, setReview] = useState(initialReview);
  const [notification, setNotification] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const restored = JSON.parse(saved) as Request;
        setRequest(restored);
        setReview(restored.review);
      } catch {
        setNotification("Saved demo data is unavailable. Start a new request.");
      }
    }
    setReady(true);
  }, []);

  function save(next: Request) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    setRequest(next);
    setReview(next.review);
  }

  function switchRole(next: typeof role) {
    setNotification("");
    if (next === "pharmacy") setReview(request?.review ?? initialReview);
    setRole(next);
  }

  return (
    <div className="coverage-shell">
      <div className="coverage-top">
        <Logo />
        <Link href="/" className="secondary">
          <ArrowLeft size={16} /> Commercial workspace
        </Link>
      </div>
      <main className="coverage-main">
        <div className="row between title">
          <div>
            <h1>Coverage Check</h1>
            <p>
              Send a prescription coverage request to Maplewood Pharmacy in
              Ontario before pickup.
            </p>
          </div>
        </div>
        <div className="warning">
          <ShieldCheck size={17} /> Demo only. Use fictional details. This
          workspace uses browser storage.
        </div>
        <div className="tabs" aria-label="Demo view">
          <button
            className={role === "patient" ? "on" : ""}
            aria-pressed={role === "patient"}
            onClick={() => switchRole("patient")}
          >
            Patient view
          </button>
          <button
            className={role === "pharmacy" ? "on" : ""}
            aria-pressed={role === "pharmacy"}
            onClick={() => switchRole("pharmacy")}
          >
            Pharmacy review
          </button>
        </div>
        {role === "patient" && !request && (
          <article className="card pad">
            <h2>Request a coverage check</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                save({ ...draft, review: initialReview });
                setNotification("Request sent to the demo pharmacy.");
              }}
            >
              <div className="formgrid">
                <label>
                  Patient name
                  <input
                    required
                    maxLength={60}
                    value={draft.patient}
                    onChange={(e) =>
                      setDraft({ ...draft, patient: e.target.value })
                    }
                  />
                </label>
                <label>
                  Prescription or refill reference
                  <input
                    required
                    maxLength={40}
                    value={draft.prescription}
                    onChange={(e) =>
                      setDraft({ ...draft, prescription: e.target.value })
                    }
                  />
                </label>
                <label>
                  Primary coverage
                  <select
                    value={draft.primary}
                    onChange={(e) =>
                      setDraft({ ...draft, primary: e.target.value })
                    }
                  >
                    <option>Private plan</option>
                    <option>Ontario Drug Benefit</option>
                    <option>Unsure</option>
                  </select>
                </label>
                <label>
                  Fictional member reference
                  <input
                    required
                    maxLength={30}
                    pattern="DEMO-[A-Za-z0-9-]+"
                    title="Start with DEMO- and use fictional characters"
                    value={draft.member}
                    onChange={(e) =>
                      setDraft({ ...draft, member: e.target.value })
                    }
                  />
                </label>
                <label>
                  Secondary coverage
                  <select
                    value={draft.secondary}
                    onChange={(e) =>
                      setDraft({ ...draft, secondary: e.target.value })
                    }
                  >
                    <option>None</option>
                    <option>Ontario Drug Benefit</option>
                    <option>Private plan</option>
                  </select>
                </label>
              </div>
              <label>
                <input required type="checkbox" /> I authorize this demo
                pharmacy to review my fictional request.
              </label>
              <button className="primary" disabled={!ready}>
                Send coverage request <ArrowRight size={16} />
              </button>
            </form>
          </article>
        )}
        {request && (
          <article className="card pad" aria-label="Coverage request">
            <div className="row between wrap">
              <h2>{role === "patient" ? "Your request" : "Patient request"}</h2>
              <span className="badge">{request.review.status}</span>
            </div>
            <div className="coverage-facts">
              <div>
                <small>Patient</small>
                <b>{request.patient}</b>
              </div>
              <div>
                <small>Prescription</small>
                <b>{request.prescription}</b>
              </div>
              <div>
                <small>Primary coverage</small>
                <b>{request.primary}</b>
              </div>
              <div>
                <small>Secondary coverage</small>
                <b>{request.secondary}</b>
              </div>
              {role === "pharmacy" && (
                <div>
                  <small>Demo member reference</small>
                  <b>{request.member}</b>
                </div>
              )}
            </div>
            {role === "patient" ? (
              <>
                {request.review.status === "Estimate available" && (
                  <div className="coverage-estimate">
                    <small>Estimated cost at pickup</small>
                    <strong>
                      {Number(request.review.estimate).toLocaleString("en-CA", {
                        style: "currency",
                        currency: "CAD",
                      })}
                    </strong>
                    <p>
                      Based on a simulated pharmacy review. Final cost depends
                      on dispensing and claim processing.
                    </p>
                  </div>
                )}
                <p>
                  {request.review.message ||
                    "The pharmacy will review the coverage details and share your next step."}
                </p>
              </>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  save({
                    ...request,
                    review: {
                      ...review,
                      estimate:
                        review.status === "Estimate available"
                          ? review.estimate
                          : "",
                    },
                  });
                  setNotification("Update saved. The patient can now see it.");
                }}
              >
                <p>Record a simulated result from the dispensing software.</p>
                <div className="formgrid">
                  <label>
                    Status
                    <select
                      value={review.status}
                      onChange={(e) =>
                        setReview({
                          ...review,
                          status: e.target.value as Status,
                        })
                      }
                    >
                      {statuses.map((status) => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>
                  </label>
                  {review.status === "Estimate available" && (
                    <label>
                      Estimated cost at pickup (CAD)
                      <input
                        type="number"
                        required
                        min="0"
                        max="100000"
                        step="0.01"
                        value={review.estimate}
                        onChange={(e) =>
                          setReview({ ...review, estimate: e.target.value })
                        }
                      />
                    </label>
                  )}
                </div>
                <label>
                  Message to patient
                  <textarea
                    required
                    maxLength={500}
                    value={review.message}
                    onChange={(e) =>
                      setReview({ ...review, message: e.target.value })
                    }
                  />
                </label>
                <div className="row wrap">
                  <button className="primary">
                    <ClipboardCheck size={16} /> Save patient update
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    onClick={() =>
                      setReview({
                        status: "Estimate available",
                        estimate: "12.50",
                        message:
                          "Your primary plan covers part of the prescription. We’re still checking the secondary plan. Bring your benefits card when you come in.",
                      })
                    }
                  >
                    Load sample estimate
                  </button>
                </div>
              </form>
            )}
          </article>
        )}
        {role === "pharmacy" && !request && (
          <article className="card pad">
            <h2>No pending requests</h2>
            <p>Submit a request from Patient view to start the review.</p>
          </article>
        )}
        {notification && <p role="status">{notification}</p>}
        {request && (
          <button
            className="link"
            onClick={() => {
              localStorage.removeItem(storageKey);
              setRequest(null);
              setReview(initialReview);
              setDraft(example);
              setRole("patient");
              setNotification("Demo reset.");
            }}
          >
            Reset fictional request
          </button>
        )}
      </main>
    </div>
  );
}
