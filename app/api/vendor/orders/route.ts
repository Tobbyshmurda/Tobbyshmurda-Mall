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
    .select("id,order_id,delivery_mode,status,carrier_name,tracking_reference,dispatched_at,delivered_at,proof_of_delivery_path,created_at")
    .eq("vendor_id", context.vendor.id).order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load your orders." }, { status: 500 });

  const orders = await Promise.all((fulfilments || []).map(async fulfilment => {
    const [{ data: order }, { data: items }] = await Promise.all([
      context.admin.from("orders").select("order_number,delivery_address,status,created_at")
        .eq("id", fulfilment.order_id).maybeSingle(),
      context.admin.from("order_items").select("product_name_snapshot,quantity,unit_price_kobo,line_total_kobo")
        .eq("order_id", fulfilment.order_id).eq("vendor_id", context.vendor.id)
    ]);
    const proofPath = fulfilment.proof_of_delivery_path;
    const { data: signed } = proofPath
      ? await context.admin.storage.from("delivery-proofs").createSignedUrl(proofPath, 300)
      : { data: null };
    return { ...fulfilment, proof_url: signed?.signedUrl || null, order: order && fulfilment.delivery_mode === "platform" ? { ...order, delivery_address: null } : order, items: items || [] };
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

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Invalid fulfilment update." }, { status: 400 }); }
  const fulfilmentId = String(form.get("fulfilmentId") || "");
  const status = String(form.get("status") || "");
  const carrierNameInput = String(form.get("carrierName") || "");
  const trackingReferenceInput = String(form.get("trackingReference") || "");
  const proof = form.get("proof");
  const proofFile = proof instanceof File ? proof : null;
  const allowed = ["ready_for_pickup", "in_transit", "delivered", "failed", "returned"];
  if (!fulfilmentId || !allowed.includes(status)) {
    return NextResponse.json({ error: "A fulfilment ID and valid delivery status are required." }, { status: 400 });
  }
  if (status === "delivered" && !proofFile) {
    return NextResponse.json({ error: "Upload proof of delivery before marking an order delivered." }, { status: 400 });
  }
  if (proofFile && (proofFile.size > 10 * 1024 * 1024 || !["image/jpeg","image/png","image/webp","application/pdf"].includes(proofFile.type))) {
    return NextResponse.json({ error: "Proof of delivery must be a JPG, PNG, WebP or PDF up to 10 MB." }, { status: 400 });
  }

  const { data: current, error: currentError } = await context.admin.from("fulfilments")
    .select("id,order_id,delivery_mode,status,carrier_name,tracking_reference")
    .eq("id", fulfilmentId).eq("vendor_id", context.vendor.id).maybeSingle();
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
  if (!transitions[current.status]?.includes(status)) {
    return NextResponse.json({ error: "That delivery status transition is not allowed." }, { status: 409 });
  }

  const carrierName = (carrierNameInput || current.carrier_name || "").trim().slice(0, 100);
  const trackingReference = (trackingReferenceInput || current.tracking_reference || "").trim().slice(0, 120);
  if (status === "in_transit" && (!carrierName || !trackingReference)) {
    return NextResponse.json({ error: "Enter the delivery carrier and tracking reference before dispatch." }, { status: 400 });
  }

  const now = new Date().toISOString();
  let proofPath: string | null = null;
  if (proofFile) {
    const bytes = new Uint8Array(await proofFile.arrayBuffer());
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
    const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
    const isPdf = bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-";
    const validContent = (proofFile.type === "image/jpeg" && isJpeg) ||
      (proofFile.type === "image/png" && isPng) ||
      (proofFile.type === "image/webp" && isWebp) ||
      (proofFile.type === "application/pdf" && isPdf);
    if (!validContent) return NextResponse.json({ error: "The proof content does not match its file type." }, { status: 400 });
    const extension = proofFile.type === "image/jpeg" ? "jpg" : proofFile.type === "image/png" ? "png" : proofFile.type === "image/webp" ? "webp" : "pdf";
    proofPath = `${context.user.id}/${current.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await context.admin.storage.from("delivery-proofs")
      .upload(proofPath, proofFile, { contentType: proofFile.type, upsert: false });
    if (uploadError) return NextResponse.json({ error: "Could not store proof of delivery." }, { status: 500 });
  }
  const update: Record<string, unknown> = {
    status,
    carrier_name: carrierName || null,
    tracking_reference: trackingReference || null
  };
  if (proofPath) update.proof_of_delivery_path = proofPath;
  if (status === "in_transit" && !current.tracking_reference) update.dispatched_at = now;
  if (status === "delivered") update.delivered_at = now;

  const { data: updated, error: updateError } = await context.admin.from("fulfilments")
    .update(update).eq("id", current.id).eq("vendor_id", context.vendor.id)
    .select("id,status,carrier_name,tracking_reference,dispatched_at,delivered_at").single();
  if (updateError) {
    if (proofPath) await context.admin.storage.from("delivery-proofs").remove([proofPath]);
    return NextResponse.json({ error: "Could not update delivery status." }, { status: 500 });
  }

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
