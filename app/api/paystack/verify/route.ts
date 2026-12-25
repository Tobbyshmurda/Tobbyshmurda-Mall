import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const requestClient = await createRequestClient();
  const { data: { user }, error: authError } = await requestClient.auth.getUser();
  if (authError || !user?.email_confirmed_at) {
    return NextResponse.json({ error: "Sign in to verify your order." }, { status: 401 });
  }

  const reference = new URL(request.url).searchParams.get("reference");
  if (!reference || reference.length > 100) {
    return NextResponse.json({ error: "A valid payment reference is required." }, { status: 400 });
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if (!paystackSecret || !supabaseUrl || !supabaseSecret) {
    return NextResponse.json({ error: "Payment verification is not configured." }, { status: 503 });
  }

  const admin = createSupabaseClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: payment, error: paymentError } = await admin.from("payments")
    .select("id,order_id,provider_reference,amount_kobo,currency,status")
    .eq("provider", "paystack").eq("provider_reference", reference).maybeSingle();
  if (paymentError || !payment) {
    return NextResponse.json({ error: "Payment reference was not found." }, { status: 404 });
  }

  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,order_number,customer_id,status,total_kobo")
    .eq("id", payment.order_id).maybeSingle();
  if (orderError || !order || order.customer_id !== user.id) {
    return NextResponse.json({ error: "You are not authorised to view this order." }, { status: 403 });
  }

  if (payment.status !== "successful") {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${paystackSecret}` },
      cache: "no-store"
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Paystack could not verify the payment yet. Please refresh shortly." }, { status: 502 });
    }
    const verification = await response.json() as {
      status?: boolean;
      data?: { status?: string; reference?: string; amount?: number; currency?: string };
    };
    const data = verification.data;
    if (!verification.status || !data || data.reference !== reference) {
      return NextResponse.json({ error: "Payment verification is pending. Please refresh shortly." }, { status: 202 });
    }
    if (data.status !== "success") {
      // A terminal failed/abandoned transaction must release the order's active
      // payment slot so the customer can safely start a fresh attempt.
      if (data.status === "failed" || data.status === "abandoned") {
        const { error: failedUpdateError } = await admin.from("payments")
          .update({ status: "failed" })
          .eq("id", payment.id)
          .in("status", ["initialized", "pending"]);
        if (failedUpdateError) {
          console.error("Paystack failed-payment reconciliation failed", { reference, message: failedUpdateError.message });
          return NextResponse.json({ error: "The payment failed, but we could not update its status. Please contact support before retrying." }, { status: 500 });
        }
        // A success webhook may have won the race while this request was
        // reconciling a stale failed/abandoned verification response.
        const { data: latestPayment, error: latestPaymentError } = await admin.from("payments")
          .select("status").eq("id", payment.id).maybeSingle();
        if (latestPaymentError) {
          return NextResponse.json({ error: "We could not confirm the latest payment status. Please refresh shortly." }, { status: 503 });
        }
        if (latestPayment?.status !== "successful") {
          return NextResponse.json({
            order: { order_number: order.order_number, status: order.status },
            payment_status: data.status || "pending"
          });
        }
      } else {
        return NextResponse.json({
          order: { order_number: order.order_number, status: order.status },
          payment_status: data.status || "pending"
        });
      }
    }
    if (data.amount !== payment.amount_kobo || data.currency !== payment.currency) {
      return NextResponse.json({ error: "The verified payment amount does not match this order." }, { status: 409 });
    }

    const { error: reconcileError } = await admin.rpc("finalize_paystack_payment", {
      p_reference: reference,
      p_amount_kobo: data.amount,
      p_currency: data.currency
    });
    if (reconcileError) {
      console.error("Paystack return verification reconciliation failed", { reference, message: reconcileError.message });
      return NextResponse.json({ error: "Payment was received but order confirmation is delayed. Please contact support if this persists." }, { status: 500 });
    }
  }

  const { data: updatedOrder } = await admin.from("orders")
    .select("order_number,status,total_kobo").eq("id", order.id).maybeSingle();
  return NextResponse.json({
    order: updatedOrder || { order_number: order.order_number, status: order.status, total_kobo: order.total_kobo },
    payment_status: "success"
  });
}
