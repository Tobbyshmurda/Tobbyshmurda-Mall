import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeHexEqual(expectedHex: string, suppliedHex: string) {
  if (!/^[0-9a-f]{128}$/i.test(suppliedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const supplied = Buffer.from(suppliedHex, "hex");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function verifySigningSecret(header: string, rawBody: string, secret: string) {
  const parts = header.split(",");
  let timestamp: number | undefined;
  const signatures: string[] = [];
  for (const part of parts) {
    const [key, ...rest] = part.trim().split("=");
    const value = rest.join("=").trim();
    if (key === "t" && /^\\d+$/.test(value)) timestamp = Number(value);
    if (key === "v1") {
      const separator = value.indexOf(":");
      if (separator >= 0) signatures.push(value.slice(separator + 1));
    }
  }
  if (!timestamp || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) return false;
  const expected = createHmac("sha512", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return signatures.some(signature => safeHexEqual(expected, signature));
}

function verifyLegacySignature(header: string, rawBody: string, secret: string) {
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  return safeHexEqual(expected, header.trim());
}

export async function POST(request: Request) {
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  const apiSecret = process.env.PAYSTACK_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if ((!webhookSecret && !apiSecret) || !supabaseUrl || !supabaseSecret) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signingHeader = request.headers.get("paystack-signature");
  const legacyHeader = request.headers.get("x-paystack-signature");
  const valid = signingHeader && webhookSecret
    ? verifySigningSecret(signingHeader, rawBody, webhookSecret)
    : Boolean(legacyHeader && apiSecret && verifyLegacySignature(legacyHeader, rawBody, apiSecret));
  if (!valid) {
    return NextResponse.json({ error: "Invalid or expired webhook signature." }, { status: 401 });
  }

  let event: {
    event?: string;
    data?: {
      reference?: string;
      transaction_reference?: string;
      refund_reference?: string | null;
      amount?: number | string;
      currency?: string;
      status?: string;
    };
  };
  try { event = JSON.parse(rawBody); }
  catch { return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 }); }

  const admin = createClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  if (event.event?.startsWith("refund.")) {
    const transactionReference = event.data?.transaction_reference;
    const amount = Number(event.data?.amount);
    const currency = event.data?.currency;
    const refundStatus = event.data?.status || event.event.slice("refund.".length);
    if (!transactionReference || !Number.isSafeInteger(amount) || !currency) {
      return NextResponse.json({ error: "Incomplete refund event." }, { status: 400 });
    }
    const { error } = await admin.rpc("update_paystack_refund_status", {
      p_transaction_reference: transactionReference,
      p_refund_reference: event.data?.refund_reference || null,
      p_status: refundStatus,
      p_amount_kobo: amount,
      p_currency: currency
    });
    if (error) {
      console.error("Paystack refund reconciliation failed", { transactionReference, message: error.message });
      return NextResponse.json({ error: "Refund reconciliation failed." }, { status: 500 });
    }
    return NextResponse.json({ received: true, refund_reconciled: true });
  }

  if (event.event !== "charge.success") return NextResponse.json({ received: true });

  const reference = event.data?.reference;
  const amount = Number(event.data?.amount);
  const currency = event.data?.currency;
  if (!reference || !Number.isSafeInteger(amount) || !currency || event.data?.status !== "success") {
    return NextResponse.json({ error: "Incomplete successful payment event." }, { status: 400 });
  }

  const { error } = await admin.rpc("finalize_paystack_payment", {
    p_reference: reference,
    p_amount_kobo: amount,
    p_currency: currency
  });
  if (error) {
    console.error("Paystack reconciliation failed", { reference, message: error.message });
    return NextResponse.json({ error: "Payment reconciliation failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true, reconciled: true });
}
