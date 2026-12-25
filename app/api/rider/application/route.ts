import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function context() {
  const client = await createRequestClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user?.email_confirmed_at) return { response: NextResponse.json({ error: "Sign in with a confirmed account." }, { status: 401 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return { response: NextResponse.json({ error: "Marketplace service is not configured." }, { status: 503 }) };
  return { admin: createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } }), user };
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.admin.from("rider_profiles")
    .select("id,full_name,phone,state,city,vehicle_type,verification_status,verification_notes,created_at")
    .eq("user_id", ctx.user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Could not load rider application." }, { status: 500 });
  return NextResponse.json({ rider: data });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid application." }, { status: 400 }); }
  const full_name = typeof body.full_name === "string" ? body.full_name.trim().slice(0,120) : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0,30) : "";
  const state = typeof body.state === "string" ? body.state.trim().slice(0,80) : "";
  const city = typeof body.city === "string" ? body.city.trim().slice(0,80) : "";
  const vehicle_type = typeof body.vehicle_type === "string" ? body.vehicle_type : "";
  if (!full_name || !phone || !state || !city || !["motorcycle","car","van","bicycle","other"].includes(vehicle_type)) {
    return NextResponse.json({ error: "Complete all required rider application fields." }, { status: 400 });
  }
  const { data: existing } = await ctx.admin.from("rider_profiles").select("verification_status").eq("user_id",ctx.user.id).maybeSingle();
  if (existing && existing.verification_status !== "rejected") return NextResponse.json({ error: "Your rider application is already on file." }, { status: 409 });
  const { data, error } = await ctx.admin.from("rider_profiles").upsert({
    user_id:ctx.user.id,full_name,phone,state,city,vehicle_type,verification_status:"pending",
    verification_notes:null,verified_at:null,updated_at:new Date().toISOString()
  },{onConflict:"user_id"}).select("id,full_name,verification_status").single();
  if (error) return NextResponse.json({ error: "Could not submit rider application." }, { status: 500 });
  return NextResponse.json({ rider:data }, { status: 201 });
}
