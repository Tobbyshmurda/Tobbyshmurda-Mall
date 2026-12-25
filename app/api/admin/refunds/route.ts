import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }

  const requestClient = await createRequestClient();
  const { data: { user }, error: authError } = await requestClient.auth.getUser();
  if (authError || !user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Sign in with a confirmed admin account." }, { status: 401 });
  }
  const allowlist = (process.env.MALL_ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(user.email.toLowerCase())) {
    return NextResponse.json({ error: "You are not authorised to issue refunds." }, { status: 403 });
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if (!paystackSecret || !supabaseUrl || !supabaseSecret) {
    return NextResponse.json({ error: "Refund service is not configured." }, { status: 503 });
  }

  let body: { orderId?: string; reason?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid refund request." }, { status: 400 }); }
  if (!body.orderId || typeof body.reason !== "string" || body.reason.trim().length < 5) {
    return NextResponse.json({ error: "An order ID and refund reason are required." }, { status: 400 });
  }

  const admin = createSupabaseClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,order_number,status,total_kobo").eq("id", body.orderId).maybeSingle();
  if (orderError || !order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.status !== "disputed") {
    return NextResponse.json({ error: "Only disputed orders can be refunded through this recovery action." }, { status: 409 });
  }

  const { data: payment, error: paymentError } = await admin.from("payments")
    .select("id,provider_reference,amount_kobo,currency,status")
    .eq("order_id", order.id).eq("provider", "paystack").eq("status", "successful").maybeSingle();
  if (paymentError || !payment) {
    return NextResponse.json({ error: "No successful Paystack payment was found for this order." }, { status: 409 });
  }
  if (payment.amount_kobo !== order.total_kobo) {
    return NextResponse.json({ error: "The payment amount does not match the order total. Manual review is required." }, { status: 409 });
  }

  const { data: existing } = await admin.from("refunds")
    .select("id,provider_refund_reference,status,amount_kobo")
    .eq("payment_id", payment.id).maybeSingle();
  const refundReference = `TSMREF-${crypto.randomUUID().replace(/-/g, "")}`;
  const reason = body.reason.trim().slice(0, 500);
  let refund: { id: string; provider_refund_reference: string; status: string; amount_kobo: number } | null = null;
  let insertError: { message: string } | null = null;
  if (existing) {
    if (existing.status !== "failed") {
      return NextResponse.json({
        error: "A refund request already exists for this payment. Check its status before taking further action.",
        refund: existing
      }, { status: 409 });
    }
    const updated = await admin.from("refunds").update({
      provider_refund_reference: refundReference,
      status: "requested",
      reason,
      initiated_by: user.id,
      updated_at: new Date().toISOString(),
      processed_at: null
    }).eq("id", existing.id).select("id,provider_refund_reference,status,amount_kobo").single();
    refund = updated.data;
    insertError = updated.error;
  } else {
    const inserted = await admin.from("refunds").insert({
      payment_id: payment.id,
      provider_refund_reference: refundReference,
      amount_kobo: payment.amount_kobo,
      currency: payment.currency,
      status: "requested",
      reason,
      initiated_by: user.id
    }).select("id,provider_refund_reference,status,amount_kobo").single();
    refund = inserted.data;
    insertError = inserted.error;
  }
  if (insertError || !refund) {
    return NextResponse.json({ error: "Could not record the refund request. No refund was sent." }, { status: 500 });
  }

  let provider: {
    status?: boolean;
    message?: string;
    data?: { reference?: string; amount?: number; currency?: string; status?: string; id?: number };
  };
  try {
    const response = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: { Authorization: `Bearer ${paystackSecret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction: payment.provider_reference,
        amount: payment.amount_kobo,
        reference: refundReference,
        customer_note: `Refund for order ${order.order_number}`,
        merchant_note: reason
      }),
      cache: "no-store"
    });
    provider = await response.json();
    if (!response.ok || !provider.status || !provider.data) {
      await admin.from("refunds").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", refund.id);
      return NextResponse.json({ error: provider.message || "Paystack rejected the refund request." }, { status: 502 });
    }
  } catch {
    // Keep the row in requested state: a timeout may occur after Paystack accepted it.
    return NextResponse.json({ error: "Paystack did not respond. Check the refund reference before retrying; do not create another refund." , refund }, { status: 502 });
  }

  const providerStatus = provider.data.status || "pending";
  const { error: reconcileError } = await admin.rpc("update_paystack_refund_status", {
    p_transaction_reference: payment.provider_reference,
    p_refund_reference: provider.data.reference || refundReference,
    p_status: providerStatus,
    p_amount_kobo: Number(provider.data.amount ?? payment.amount_kobo),
    p_currency: provider.data.currency || payment.currency
  });
  if (reconcileError) {
    console.error("Paystack refund reconciliation failed", { refundReference, message: reconcileError.message });
    return NextResponse.json({ error: "Refund was accepted by Paystack but its status update is delayed. Do not submit another refund.", refund }, { status: 500 });
  }

  return NextResponse.json({
    refund: { ...refund, status: providerStatus, provider_refund_id: provider.data.id || null },
    message: "Refund request submitted. The order will be marked refunded only after Paystack confirms processing."
  });
}
