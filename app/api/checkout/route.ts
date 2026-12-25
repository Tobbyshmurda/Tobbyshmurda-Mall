import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CheckoutBody = {
  items?: Array<{ product_id: string; quantity: number }>;
  delivery_address?: {
    recipient_name?: string;
    phone?: string;
    state?: string;
    city?: string;
    address_line?: string;
    landmark?: string;
    delivery_instructions?: string;
  };
  idempotency_key?: string;
};

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if (!paystackSecret || !supabaseUrl || !supabaseSecret) {
    return NextResponse.json({ error: "Secure checkout is not configured yet." }, { status: 503 });
  }

  const requestClient = await createRequestClient();
  const { data: { user }, error: authError } = await requestClient.auth.getUser();
  if (authError || !user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Sign in with a confirmed email before checkout." }, { status: 401 });
  }

  let body: CheckoutBody;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 }); }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30
    || !body.delivery_address || !body.idempotency_key
    || typeof body.idempotency_key !== "string") {
    return NextResponse.json({ error: "Your cart and delivery details are required." }, { status: 400 });
  }

  const admin = createSupabaseClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: orderId, error: orderError } = await admin.rpc("create_checkout_order", {
    p_customer_id: user.id,
    p_items: body.items,
    p_delivery_address: body.delivery_address,
    p_idempotency_key: body.idempotency_key
  });
  if (orderError || !orderId) {
    return NextResponse.json({ error: orderError?.message || "We could not create your order. Please review your cart." }, { status: 400 });
  }

  const { data: order, error: readError } = await admin.from("orders")
    .select("id,order_number,total_kobo,currency,status")
    .eq("id", orderId).eq("customer_id", user.id).maybeSingle();
  if (readError || !order) {
    return NextResponse.json({ error: "Your order was created but could not be loaded for payment. Contact support with your order reference." }, { status: 500 });
  }
  const amountKobo = Number(order.total_kobo);
  if (order.status !== "awaiting_payment" || !Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    return NextResponse.json({ error: "This order is not available for payment." }, { status: 409 });
  }

  // Resume an existing payment attempt on retries. This prevents a customer
  // from accidentally opening two payable transactions for the same order.
  const { data: existingPayment } = await admin.from("payments")
    .select("provider_reference,provider_payload")
    .eq("order_id", order.id).eq("provider", "paystack")
    .in("status", ["initialized", "pending"]).maybeSingle();
  if (existingPayment) {
    const payload = existingPayment.provider_payload as { authorization_url?: string } | null;
    const existingUrl = payload?.authorization_url;
    if (existingUrl && existingUrl.startsWith("https://checkout.paystack.com/")) {
      return NextResponse.json({
        order: { id: order.id, order_number: order.order_number, total_kobo: order.total_kobo },
        authorization_url: existingUrl,
        reference: existingPayment.provider_reference,
        resumed: true
      });
    }
    return NextResponse.json({
      error: "A payment attempt already exists for this order, but its checkout link is unavailable. Please contact support before retrying."
    }, { status: 409 });
  }

  const reference = `TSM-${order.id.slice(0, 8)}-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const callbackUrl = `${new URL(request.url).origin}/checkout/complete`;
  let providerResponse: { status?: boolean; message?: string; data?: { authorization_url?: string; access_code?: string; reference?: string } };
  try {
    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: user.email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          order_id: order.id,
          order_number: order.order_number,
          customer_id: user.id
        }
      }),
      cache: "no-store"
    });
    providerResponse = await response.json();
    if (!response.ok || !providerResponse.status || !providerResponse.data?.authorization_url) {
      return NextResponse.json({ error: "Paystack could not initialise this payment. You can safely try again." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "The payment provider could not be reached. Please try again." }, { status: 502 });
  }

  const { error: paymentError } = await admin.from("payments").insert({
    order_id: order.id,
    provider: "paystack",
    provider_reference: reference,
    amount_kobo: order.total_kobo,
    currency: "NGN",
    status: "pending",
    provider_payload: {
      access_code: providerResponse.data?.access_code || null,
      authorization_url: providerResponse.data.authorization_url,
      initialized_at: new Date().toISOString()
    }
  });
  if (paymentError) {
    // A concurrent checkout request may have won the one-active-attempt index.
    const { data: activePayment } = await admin.from("payments")
      .select("provider_reference,provider_payload")
      .eq("order_id", order.id).eq("provider", "paystack")
      .in("status", ["initialized", "pending"]).maybeSingle();
    const payload = activePayment?.provider_payload as { authorization_url?: string } | null;
    if (activePayment && payload?.authorization_url?.startsWith("https://checkout.paystack.com/")) {
      return NextResponse.json({
        order: { id: order.id, order_number: order.order_number, total_kobo: order.total_kobo },
        authorization_url: payload.authorization_url,
        reference: activePayment.provider_reference,
        resumed: true
      });
    }
    return NextResponse.json({ error: "Payment was initialised but could not be safely recorded. Do not pay again; contact support with reference " + reference + "." }, { status: 500 });
  }

  return NextResponse.json({
    order: { id: order.id, order_number: order.order_number, total_kobo: order.total_kobo },
    authorization_url: providerResponse.data.authorization_url,
    reference
  });
}
