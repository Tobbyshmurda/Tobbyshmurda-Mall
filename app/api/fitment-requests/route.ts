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
  return { user, admin: createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } }) };
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.admin.from("part_fitment_requests")
    .select("id,product_id,vehicle_type,make,model,model_year,engine_or_variant,part_number,message,status,vendor_response,responded_at,created_at,products(name)")
    .eq("customer_id", ctx.user.id).order("created_at", { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: "Could not load your fitment enquiries." }, { status: 500 });
  return NextResponse.json({ requests: data || [] });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid enquiry." }, { status: 400 }); }
  const productId = typeof body.productId === "string" ? body.productId : "";
  const vehicleType = typeof body.vehicleType === "string" ? body.vehicleType : "";
  const make = typeof body.make === "string" ? body.make.trim() : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";
  const year = body.modelYear === "" || body.modelYear == null ? null : Number(body.modelYear);
  const engine = typeof body.engineOrVariant === "string" ? body.engineOrVariant.trim() : "";
  const partNumber = typeof body.partNumber === "string" ? body.partNumber.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!productId || !["automobile","motorcycle","phone","laptop","other"].includes(vehicleType) ||
      make.length < 1 || make.length > 100 || model.length < 1 || model.length > 120 ||
      (year !== null && (!Number.isInteger(year) || year < 1950 || year > 2100)) ||
      engine.length > 120 || partNumber.length > 120 || message.length > 1500) {
    return NextResponse.json({ error: "Check the required fitment details and try again." }, { status: 400 });
  }
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await ctx.admin.from("part_fitment_requests")
    .select("id", { count: "exact", head: true }).eq("customer_id", ctx.user.id).gte("created_at", since);
  if (countError) return NextResponse.json({ error: "Could not validate enquiry limits." }, { status: 500 });
  if ((count || 0) >= 5) return NextResponse.json({ error: "You have reached the enquiry limit. Please try again later." }, { status: 429 });
  const { data: product, error: productError } = await ctx.admin.from("products")
    .select("id,vendor_id,department_slug,status,vendor_profiles!inner(verification_status)")
    .eq("id", productId).eq("department_slug", "spare-parts").eq("status", "active").maybeSingle();
  if (productError || !product || (product as any).vendor_profiles?.verification_status !== "verified") {
    return NextResponse.json({ error: "This spare part is not currently available for enquiries." }, { status: 404 });
  }
  const { data, error } = await ctx.admin.from("part_fitment_requests").insert({
    customer_id: ctx.user.id, product_id: product.id, vendor_id: product.vendor_id,
    vehicle_type: vehicleType, make, model, model_year: year, engine_or_variant: engine || null,
    part_number: partNumber || null, message: message || null
  }).select("id,status,created_at").single();
  if (error) return NextResponse.json({ error: "Could not submit your fitment enquiry." }, { status: 500 });
  return NextResponse.json({ request: data }, { status: 201 });
}
