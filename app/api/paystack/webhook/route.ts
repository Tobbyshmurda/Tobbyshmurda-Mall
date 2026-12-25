import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if (!secret || !supabaseUrl || !supabaseSecret) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  const signature = request.headers.get("x-paystack-signature") || "";
  const rawBody = await request.text();
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const suppliedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: {
    event?: string;
    data?: {
      reference?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };
  };
  try { event = JSON.parse(rawBody); }
  catch { return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 }); }

  if (event.event !== "charge.success") {
    return NextResponse.json({ received: true });
  }

  const reference = event.data?.reference;
  const amount = event.data?.amount;
  const currency = event.data?.currency;
  if (!reference || !Number.isSafeInteger(amount) || !currency || event.data?.status !== "success") {
    return NextResponse.json({ error: "Incomplete successful payment event." }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { error } = await admin.rpc("finalize_paystack_payment", {
    p_reference: reference,
    p_amount_kobo: amount,
    p_currency: currency
  });
  if (error) {
    // Non-2xx lets Paystack retry if the database is temporarily unavailable.
    console.error("Paystack reconciliation failed", { reference, message: error.message });
    return NextResponse.json({ error: "Payment reconciliation failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true, reconciled: true });
}
