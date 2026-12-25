import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function context() {
  const request = await createRequestClient();
  const { data: { user }, error } = await request.auth.getUser();
  if (error || !user?.email_confirmed_at) return { response: NextResponse.json({ error: "Sign in with a confirmed account." }, { status: 401 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return { response: NextResponse.json({ error: "Marketplace service is not configured." }, { status: 503 }) };
  const admin = createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: vendor, error: vendorError } = await admin.from("vendor_profiles")
    .select("id,verification_status").eq("user_id", user.id).maybeSingle();
  if (vendorError || !vendor || vendor.verification_status !== "verified") return { response: NextResponse.json({ error: "A verified vendor account is required." }, { status: 403 }) };
  return { admin, vendor };
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.admin.from("part_fitment_requests")
    .select("id,product_id,vehicle_type,make,model,model_year,engine_or_variant,part_number,message,status,vendor_response,created_at,responded_at,products(name)")
    .eq("vendor_id", ctx.vendor.id).order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load fitment enquiries." }, { status: 500 });
  return NextResponse.json({ requests: data || [] });
}

export async function PATCH(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid response." }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  const response = typeof body.response === "string" ? body.response.trim() : "";
  if (!id || response.length < 2 || response.length > 2000) return NextResponse.json({ error: "Write a response of 2 to 2,000 characters." }, { status: 400 });
  const { data, error } = await ctx.admin.from("part_fitment_requests").update({
    status: "answered", vendor_response: response, responded_at: new Date().toISOString(), updated_at: new Date().toISOString()
  }).eq("id", id).eq("vendor_id", ctx.vendor.id).eq("status", "open")
    .select("id,status,vendor_response,responded_at").maybeSingle();
  if (error) return NextResponse.json({ error: "Could not save your response." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "This enquiry is no longer open or does not belong to your store." }, { status: 409 });
  return NextResponse.json({ request: data });
}
