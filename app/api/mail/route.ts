import { type NextRequest } from "next/server";
import { db, exchange, seal } from "../../../lib/server";
export async function GET(req: NextRequest) {
  try {
    const state = req.nextUrl.searchParams.get("state"),
      code = req.nextUrl.searchParams.get("code");
    if (!state || !code || state !== req.cookies.get("ledger-oauth")?.value)
      throw Error();
    const client = db();
    const { data: s } = await client
      .from("oauth_states")
      .delete()
      .eq("id", state)
      .gt("expires", new Date().toISOString())
      .select()
      .single();
    if (!s) throw Error();
    const { data: m } = await client
      .from("memberships")
      .select("role")
      .eq("pharmacy_id", s.pharmacy_id)
      .eq("user_id", s.user_id)
      .single();
    if (m?.role !== "administrator") throw Error();
    const r = await exchange({
      code,
      grant_type: "authorization_code",
      redirect_uri: process.env.APP_URL + "/api/mail",
    });
    if (!r.refresh_token) throw Error();
    const { error } = await client
      .from("mailboxes")
      .upsert({
        pharmacy_id: s.pharmacy_id,
        token: seal(r.refresh_token),
        senders: s.senders,
        since_date: s.since_date,
        last_error: null,
        last_sync: null,
      });
    if (error) throw Error();
    return Response.redirect(process.env.APP_URL!);
  } catch {
    return new Response("Connection failed. Return to Settings to reconnect.", {
      status: 400,
    });
  }
}
