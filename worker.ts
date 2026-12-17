import { commit, db, exchange, ingest, unseal } from "./lib/server";
import { type Ledger, today, shift, normalize, month } from "./lib/ledger";
import { tasks } from "./lib/tasks";
import { candidate, extract, identify } from "./lib/extract";
const client = db();
type Part = {
  filename: string;
  body: { attachmentId?: string; size: number; data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
};
async function gmail(box: {
  pharmacy_id: string;
  token: string;
  senders: string[];
  since_date: string;
  last_sync?: string;
}) {
  const id = box.pharmacy_id,
    { access_token } = await exchange({
      refresh_token: unseal(box.token),
      grant_type: "refresh_token",
    });
  async function get(path: string) {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages" + path,
      {
        headers: { Authorization: "Bearer " + access_token },
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!r.ok) throw Error("Gmail unavailable");
    return r.json();
  }
  const after = box.last_sync
    ? shift(box.last_sync.slice(0, 10), -1)
    : box.since_date;
  const q =
    "{" +
    box.senders.map((x) => "from:" + x).join(" ") +
    "} has:attachment after:" +
    Math.floor(Date.parse(after) / 1000);
  let pageToken = "";
  do {
    const batch = await get(
      "?" + new URLSearchParams({ q, pageToken, maxResults: "50" }),
    );
    for (const { id: mid } of batch.messages || []) {
      const { payload }: { payload: Part } = await get(
        "/" + mid + "?format=full",
      );
      const from =
        payload.headers?.find((h) => h.name.toLowerCase() === "from")?.value ||
        "";
      if (
        !box.senders.includes(
          (from.match(/<([^>]+)>/)?.[1] || from).trim().toLowerCase(),
        )
      )
        continue;
      async function walk(p: Part) {
        if (
          p.body?.attachmentId &&
          /\.(pdf|png|jpe?g)$/i.test(p.filename) &&
          p.body.size <= 10485760
        ) {
          const source = mid + "/" + p.body.attachmentId;
          const { data: existing } = await client
            .from("documents")
            .select("id")
            .eq("pharmacy_id", id)
            .eq("source", source)
            .maybeSingle();
          if (!existing) {
            const a = await get(
              "/" + mid + "/attachments/" + p.body.attachmentId,
            );
            try {
              await ingest(
                id,
                new File(
                  [new Uint8Array(Buffer.from(a.data, "base64url"))],
                  p.filename,
                ),
                source,
              );
            } catch (e) {
              if ((e as Error).message !== "Duplicate document") throw e;
            }
          }
        }
        for (const child of p.parts || []) await walk(child);
      }
      await walk(payload);
    }
    pageToken = batch.nextPageToken;
  } while (pageToken);
  await client
    .from("mailboxes")
    .update({ last_sync: new Date().toISOString(), last_error: null })
    .eq("pharmacy_id", id);
}
async function processJob(id: string, s: Ledger) {
  const { data: f } = await client
    .from("documents")
    .select("*")
    .eq("id", id)
    .eq("pharmacy_id", s.id)
    .eq("posted", false)
    .single();
  if (!f) return;
  const { data: blob } = await client.storage
    .from("private-ledger")
    .download(f.path);
  if (!blob) throw Error("Missing file");
  const { kind, uncertain, rows } = await extract(blob);
  let status =
    kind === "statement"
      ? "Suggested allocations · confirm receipt"
      : "Check totals and products";
  if (kind === "invoice" && rows.length) {
    let verified = !uncertain;
    for (const row of rows) {
      if (!identify(s, row)) verified = false;
      const { data: drug } = await client
        .from("drug_master")
        .select("*")
        .eq("din", row.din)
        .single();
      if (
        !drug ||
        normalize(drug.company) !== normalize(row.company) ||
        normalize(drug.brand) !== normalize(row.product)
      )
        verified = false;
      if (drug) {
        for (const k of ["molecule", "strength", "form"])
          if (!row[k]) row[k] = drug[k] || "";
      }
    }
    if (verified && process.env.AUTO_POST === "true") {
      try {
        await commit(s, candidate(s, rows, id), "Invoice worker");
        return;
      } catch {
        status = "Review duplicate, rate mapping or totals";
      }
    }
  } else if (kind === "statement") {
    for (const r of rows)
      if (!r.period) {
        const months = [
          ...new Set(
            s.lines
              .filter((l) => l.company === r.company)
              .map((l) => month(l.date)),
          ),
        ];
        if (months.length === 1) r.period = months[0].slice(0, 7);
      }
  }
  const { error } = await client
    .from("documents")
    .update({ kind, rows, status })
    .eq("id", id)
    .eq("posted", false);
  if (error) throw Error("Save failed");
}
async function cycle() {
  if (process.env.PRIVACY_REVIEWED !== "true")
    throw Error("Privacy review required");
  const { data: pharmacies, error } = await client
    .from("pharmacies")
    .select("id,last_digest,ledger")
    .neq("state", "suspended");
  if (error) throw error;
  for (const p of pharmacies) {
    const s: Ledger = p.ledger,
      id = s.id;
    const { data: box } = await client
      .from("mailboxes")
      .select("*")
      .eq("pharmacy_id", id)
      .maybeSingle();
    if (
      box &&
      (!box.last_sync || Date.parse(box.last_sync) < Date.now() - 900000)
    )
      try {
        await gmail(box);
      } catch {
        await client
          .from("mailboxes")
          .update({
            last_error:
              "Sync failed. Check Gmail authorization or attachments.",
          })
          .eq("pharmacy_id", id);
      }
    await client
      .from("jobs")
      .update({ state: "queued" })
      .eq("state", "processing")
      .lt("started_at", new Date(Date.now() - 900000).toISOString())
      .lt("attempts", 3);
    const { data: jobs } = await client
      .from("jobs")
      .select("*")
      .eq("pharmacy_id", id)
      .eq("state", "queued")
      .limit(10);
    for (const j of jobs || []) {
      const { data: lock } = await client
        .from("jobs")
        .update({
          state: "processing",
          started_at: new Date().toISOString(),
          attempts: j.attempts + 1,
        })
        .eq("id", j.id)
        .eq("state", "queued")
        .select("id")
        .maybeSingle();
      if (!lock) continue;
      try {
        const { data: latest } = await client
          .from("pharmacies")
          .select("ledger")
          .eq("id", id)
          .single();
        await processJob(j.document_id, latest!.ledger);
        await client.from("jobs").update({ state: "done" }).eq("id", j.id);
      } catch {
        await client
          .from("jobs")
          .update({ state: j.attempts >= 2 ? "failed" : "queued" })
          .eq("id", j.id);
        if (j.attempts >= 2)
          await client
            .from("documents")
            .update({ status: "Extraction failed · manual review required" })
            .eq("id", j.document_id);
      }
    }
    const { data: expired } = await client
      .from("documents")
      .select("path,id")
      .eq("pharmacy_id", id)
      .lt("created_at", shift(today(), -s.retention));
    for (const f of expired || []) {
      const { error } = await client.storage
        .from("private-ledger")
        .remove([f.path]);
      if (!error) await client.from("documents").delete().eq("id", f.id);
    }
    if (
      s.summary &&
      p.last_digest !== today() &&
      process.env.RESEND_API_KEY &&
      process.env.DIGEST_FROM
    ) {
      const { count } = await client
        .from("documents")
        .select("id", { count: "exact", head: true })
        .eq("pharmacy_id", id)
        .eq("posted", false);
      const n = tasks(s).filter((t) => t.notify).length + (count || 0);
      const { data: users } = await client
        .from("memberships")
        .select("user_id")
        .eq("pharmacy_id", id)
        .eq("role", "administrator");
      let sent = true;
      for (const m of users || [])
        if (n) {
          const {
            data: { user },
          } = await client.auth.admin.getUserById(m.user_id);
          if (!user?.email) continue;
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + process.env.RESEND_API_KEY,
              "Content-Type": "application/json",
              "Idempotency-Key": id + "-" + today() + "-" + m.user_id,
            },
            body: JSON.stringify({
              from: process.env.DIGEST_FROM,
              to: user.email,
              subject: "PharmaLedger daily summary",
              text:
                n +
                " items need attention. Sign in to your pharmacy workspace to review them.",
            }),
          });
          sent = sent && r.ok;
        }
      if (sent)
        await client
          .from("pharmacies")
          .update({ last_digest: today() })
          .eq("id", id);
    }
  }
}
async function run() {
  try {
    await cycle();
  } catch {
    console.error(
      "Worker cycle failed. Check database access and privacy configuration.",
    );
  } finally {
    setTimeout(run, 60000);
  }
}
void run();
