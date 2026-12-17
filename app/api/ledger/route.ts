import { z } from "zod";
import {
  authorized,
  decision,
  registration,
  project,
} from "../../../lib/access";
import { empty, commands, uid, today } from "../../../lib/ledger";
import { commit, db, ingest, storeFile, signed } from "../../../lib/server";
const ok = (body: unknown = {}) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });
function fail(msg: string): never {
  throw Error(msg);
}
export async function POST(req: Request) {
  try {
    const client = db(),
      action = new URL(req.url).searchParams.get("action"),
      token = req.headers.get("authorization")?.slice(7) || "";
    const {
      data: { user },
    } = await client.auth.getUser(token);
    if (!user?.email_confirmed_at || !user.email)
      fail("Sign in using a verified email");
    const email = user.email.toLowerCase(),
      admin = user.id === process.env.REVIEWER_USER_ID;
    const aal = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    ).aal;
    if (user.factors?.some((f) => f.status === "verified") && aal !== "aal2")
      fail("Verify sign-in with your authenticator");
    const form = req.headers.get("content-type")?.includes("multipart")
      ? await req.formData()
      : null;
    const input = form ? Object.fromEntries(form) : await req.json();
    if (action === "apply") {
      const a = registration.parse(input);
      const { count } = await client
        .from("applications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gt("created_at", new Date(Date.now() - 86400000).toISOString());
      if (count === null || count >= 5)
        fail("Please contact support for additional applications");
      const { path } = await storeFile(
        "proof/" + user.id,
        form!.get("proof") as File,
        true,
      );
      const { error } = await client
        .from("applications")
        .insert({ ...a, proof: path, user_id: user.id, email });
      if (error) {
        await client.storage.from("private-ledger").remove([path]);
        fail("Could not submit. Check for an existing request.");
      }
      return ok();
    }
    if (action === "pharmacy-state" && admin) {
      const state = z.enum(["trial", "active", "suspended"]).parse(input.state);
      const { error } = await client
        .from("pharmacies")
        .update({ state })
        .eq("id", z.uuid().parse(input.id));
      if (error) fail("Unable to change status");
      await client
        .from("security_events")
        .insert({
          actor: user.id,
          pharmacy_id: input.id,
          event: "Status changed to " + state,
        });
      return ok();
    }
    if (action === "review" && admin) {
      const { data: a } = await client
        .from("applications")
        .select("*")
        .eq("id", input.id)
        .eq("status", "pending")
        .single();
      if (!a || a.user_id === user.id) fail("Application unavailable");
      if (input.approve === true) {
        const evidence = decision.parse(input.evidence),
          initial = empty(uid(), a.name, a.ocp);
        initial.address = a.address;
        const { error } = await client.rpc("approve_application", {
          app: a.id,
          initial,
          evidence,
          reviewer_id: user.id,
        });
        if (error)
          fail(
            "Unable to approve. Check for an existing pharmacy or completed review.",
          );
      } else {
        const { error } = await client
          .from("applications")
          .update({
            status: "rejected",
            reviewer: user.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", a.id)
          .eq("status", "pending");
        if (error) fail("Review failed");
      }
      return ok();
    }
    if (action === "load" || action === "status") {
      const { data: invites } = await client
        .from("invitations")
        .select("*")
        .eq("email", email)
        .gt("expires", new Date().toISOString());
      for (const i of invites || []) {
        const { error } = await client
          .from("memberships")
          .insert({
            user_id: user.id,
            pharmacy_id: i.pharmacy_id,
            role: i.role,
          });
        if (!error || error.code === "23505")
          await client.from("invitations").delete().eq("id", i.id);
      }
      const { data: member, error } = await client
        .from("memberships")
        .select("pharmacy_id,role")
        .eq("user_id", user.id);
      if (error) fail("Cannot load memberships");
      if (action === "status") {
        const { data: pending } = await client
          .from("applications")
          .select("*")
          .eq("status", "pending")
          .eq(admin ? "status" : "user_id", admin ? "pending" : user.id);
        const accounts = admin
          ? (
              await client
                .from("pharmacies")
                .select("id,ocp,state,trial_end,name:ledger->>name")
            ).data || []
          : [];
        return ok({
          admin,
          accounts,
          access: !!member.length,
          applied: !!pending?.length,
          pending: admin
            ? await Promise.all(
                (pending || []).map(async (a) => ({
                  ...a,
                  url: await signed(a.proof),
                })),
              )
            : [],
        });
      }
      const all = [],
        docs = [];
      for (const m of member) {
        const { data: p } = await client
          .from("pharmacies")
          .select("ledger")
          .eq("id", m.pharmacy_id)
          .neq("state", "suspended")
          .single();
        if (!p) continue;
        all.push({
          ...project(p.ledger, m.role),
          role: m.role,
          version: p.ledger.audit.length,
        });
        const { data: files } = await client
          .from("documents")
          .select("*")
          .eq("pharmacy_id", m.pharmacy_id)
          .order("created_at", { ascending: false });
        if (m.role !== "staff")
          for (const f of files || [])
            docs.push({ ...f, url: await signed(f.path) });
      }
      return ok({ all, docs });
    }
    const id = z.uuid().parse(input.id);
    const { data: m } = await client
      .from("memberships")
      .select("role")
      .eq("user_id", user.id)
      .eq("pharmacy_id", id)
      .single();
    if (!m) fail("Access denied");
    const { data: p } = await client
      .from("pharmacies")
      .select("*")
      .eq("id", id)
      .neq("state", "suspended")
      .single();
    if (!p) fail("Access denied");
    const owner = m.role === "administrator";
    if (action === "info") {
      const { data: mail } = await client
        .from("mailboxes")
        .select("last_sync,last_error")
        .eq("pharmacy_id", id)
        .maybeSingle();
      return ok({
        role: m.role,
        connected: !!mail,
        state: p.state,
        trial_end: p.trial_end,
        ...mail,
      });
    }
    if (action === "save") {
      const cmd = commands.parse(input.cmd);
      if (!authorized(m.role, cmd) || input.version !== p.version)
        fail(
          "Insufficient permissions or outdated records. Refresh and try again.",
        );
      await commit(p.ledger, cmd, email);
    } else if (action === "upload") {
      return ok({ doc: await ingest(id, form!.get("file") as File) });
    } else if (action === "extract" && m.role !== "staff") {
      if (
        !process.env.OPENAI_API_KEY ||
        process.env.PRIVACY_REVIEWED !== "true"
      )
        fail("External processing has not been enabled");
      const { data: f } = await client
        .from("documents")
        .select("id")
        .eq("pharmacy_id", id)
        .eq("posted", false)
        .eq("id", input.doc)
        .single();
      if (!f || input.cleared !== true) fail("Private review required");
      const { error } = await client
        .from("jobs")
        .insert({ pharmacy_id: id, document_id: f.id });
      if (error) fail("Document already queued");
      await client
        .from("documents")
        .update({ status: "Queued for extraction" })
        .eq("id", f.id);
    } else if (action === "invite" && (owner || m.role === "manager")) {
      const role = z.enum(["manager", "accountant", "staff"]).parse(input.role);
      const { error } = await client
        .from("invitations")
        .upsert(
          {
            pharmacy_id: id,
            email: z.email().parse(input.email).toLowerCase(),
            role,
            inviter: user.id,
            expires: new Date(Date.now() + 604800000).toISOString(),
          },
          { onConflict: "pharmacy_id,email" },
        );
      if (error) fail("Invitation failed");
    } else if (action === "disconnect" && owner) {
      await client.from("mailboxes").delete().eq("pharmacy_id", id);
    } else if (action === "connect" && owner) {
      if (
        !process.env.GOOGLE_CLIENT_ID ||
        !process.env.GOOGLE_CLIENT_SECRET ||
        !process.env.MAIL_KEY ||
        !process.env.APP_URL ||
        process.env.PRIVACY_REVIEWED !== "true"
      )
        fail("Gmail requires privacy review and OAuth setup");
      const senders = z
        .array(z.email())
        .min(1)
        .max(30)
        .parse(
          input.senders.split(",").map((s: string) => s.trim().toLowerCase()),
        );
      const since_date = z.iso
        .date()
        .refine((v) => v <= today())
        .parse(input.since);
      const { data: state } = await client
        .from("oauth_states")
        .insert({ pharmacy_id: id, user_id: user.id, senders, since_date })
        .select("id")
        .single();
      if (!state) fail("Could not initiate OAuth");
      const params = new URLSearchParams({
        state: state.id,
        client_id: process.env.GOOGLE_CLIENT_ID,
        redirect_uri: process.env.APP_URL + "/api/mail",
        response_type: "code",
        scope: "https://www.googleapis.com/auth/gmail.readonly",
        access_type: "offline",
        prompt: "consent",
      });
      const response = ok({
        url: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
      });
      response.headers.set(
        "Set-Cookie",
        "ledger-oauth=" +
          state.id +
          "; HttpOnly; SameSite=Lax; Path=/api/mail; Max-Age=600" +
          (process.env.APP_URL.startsWith("https") ? "; Secure" : ""),
      );
      return response;
    } else if (action !== "deletion") fail("Access denied");
    await client
      .from("security_events")
      .insert({ actor: user.id, pharmacy_id: id, event: action });
    return ok();
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : e instanceof Error
              ? e.message
              : "Request failed",
      },
      { status: 400 },
    );
  }
}
