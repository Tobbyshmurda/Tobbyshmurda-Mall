import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getVendorContext() {
  const requestClient = await createRequestClient();
  const { data: { user }, error } = await requestClient.auth.getUser();
  if (error || !user?.email_confirmed_at) {
    return { response: NextResponse.json({ error: "Sign in with a confirmed account." }, { status: 401 }) };
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return { response: NextResponse.json({ error: "Marketplace service is not configured." }, { status: 503 }) };
  const admin = createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: vendor, error: vendorError } = await admin.from("vendor_profiles")
    .select("id,business_name,verification_status").eq("user_id", user.id).maybeSingle();
  if (vendorError || !vendor || vendor.verification_status !== "verified") {
    return { response: NextResponse.json({ error: "A verified vendor account is required." }, { status: 403 }) };
  }
  return { admin, user, vendor };
}

export async function GET() {
  const context = await getVendorContext();
  if ("response" in context) return context.response;
  const { data: fulfilments, error } = await context.admin.from("fulfilments")
    .select("id,order_id,delivery_mode,status,carrier_name,tracking_reference,dispatched_at,delivered_at,created_at")
    .eq("vendor_id", context.vendor.id).order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load your orders." }, { status: 500 });

  const orders = await Promise.all((fulfilments || []).map(async fulfilment => {
    const [{ data: order }, { data: items }] = await Promise.all([
      context.admin.from("orders").select("order_number,delivery_address,total_kobo,status,created_at")
        .eq("id", fulfilment.order_id).maybeSingle(),
      context.admin.from("order_items").select("product_name_snapshot,quantity,unit_price_kobo,line_total_kobo")
        .eq("order_id", fulfilment.order_id).eq("vendor_id", context.vendor.id)
    ]);
    return { ...fulfilment, order, items: items || [] };
  }));
  return NextResponse.json({ vendor: context.vendor, orders });
}

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const context = await getVendorContext();
  if ("response" in context) return context.response;

  let body: { fulfilmentId?: string; status?: string; carrierName?: string; trackingReference?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid fulfilment update." }, { status: 400 }); }
  const allowed = ["ready_for_pickup", "in_transit", "delivered", "failed", "returned"];
  if (!body.fulfilmentId || !allowed.includes(body.status || "")) {
    return NextResponse.json({ error: "A fulfilment ID and valid delivery status are required." }, { status: 400 });
  }

  const { data: current, error: currentError } = await context.admin.from("fulfilments")
    .select("id,order_id,delivery_mode,status,carrier_name,tracking_reference")
    .eq("id", body.fulfilmentId).eq("vendor_id", context.vendor.id).maybeSingle();
  if (currentError || !current) return NextResponse.json({ error: "Fulfilment not found." }, { status: 404 });
  if (current.delivery_mode !== "seller") {
    return NextResponse.json({ error: "This delivery is managed by the marketplace team." }, { status: 403 });
  }

  const transitions: Record<string, string[]> = {
    pending: ["ready_for_pickup", "in_transit"],
    ready_for_pickup: ["in_transit"],
    in_transit: ["delivered", "failed", "returned"],
    failed: ["in_transit"],
    returned: []
  };
  if (!transitions[current.status]?.includes(body.status!)) {
    return NextResponse.json({ error: "That delivery status transition is not allowed." }, { status: 409 });
  }

  const carrierName = (body.carrierName || current.carrier_name || "").trim().slice(0, 100);
  const trackingReference = (body.trackingReference || current.tracking_reference || "").trim().slice(0, 120);
  if (body.status === "in_transit" && (!carrierName || !trackingReference)) {
    return NextResponse.json({ error: "Enter the delivery carrier and tracking reference before dispatch." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = {
    status: body.status,
    carrier_name: carrierName || null,
    tracking_reference: trackingReference || null
  };
  if (body.status === "in_transit" && !current.tracking_reference) update.dispatched_at = now;
  if (body.status === "delivered") update.delivered_at = now;

  const { data: updated, error: updateError } = await context.admin.from("fulfilments")
    .update(update).eq("id", current.id).eq("vendor_id", context.vendor.id)
    .select("id,status,carrier_name,tracking_reference,dispatched_at,delivered_at").single();
  if (updateError) return NextResponse.json({ error: "Could not update delivery status." }, { status: 500 });

  const { data: allFulfilments } = await context.admin.from("fulfilments")
    .select("status").eq("order_id", current.order_id);
  const statuses = (allFulfilments || []).map(row => row.status);
  let orderStatus: string | null = null;
  if (statuses.length && statuses.every(status => status === "delivered")) orderStatus = "delivered";
  else if (statuses.length && statuses.every(status => status === "in_transit" || status === "delivered")) orderStatus = "shipped";
  else if (statuses.some(status => status === "in_transit" || status === "delivered")) orderStatus = "partially_fulfilled";
  if (orderStatus) {
    await context.admin.from("orders").update({ status: orderStatus, updated_at: now }).eq("id", current.order_id);
  }

  return NextResponse.json({ fulfilment: updated, order_status: orderStatus });
}
