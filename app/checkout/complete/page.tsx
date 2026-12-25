"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, ShieldAlert } from "lucide-react";

type Result = {
  order?: { order_number?: string; status?: string; total_kobo?: number };
  payment_status?: string;
  error?: string;
};

export default function CheckoutCompletePage() {
  const [result, setResult] = useState<Result|null>(null);
  const [loading, setLoading] = useState(true);

  async function verify() {
    setLoading(true);
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference) {
      setResult({ error: "We could not find a payment reference in the return link." });
      setLoading(false);
      return;
    }
    try {
      const response = await fetch(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`, { cache: "no-store" });
      const data = await response.json();
      setResult(response.ok || response.status === 202 ? data : { error: data.error || "We could not confirm your payment yet." });
    } catch {
      setResult({ error: "We could not reach the payment verification service. Please try again." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void verify(); }, []);

  const disputed = result?.order?.status === "disputed";
  const paid = result?.order?.status === "paid";

  return (
    <main className="account-page">
      <header className="account-top">
        <Link className="account-back" href="/">← Back to the mall</Link>
        <Link className="account-brand" href="/">tobbyshmurda<span>mall.</span></Link>
      </header>
      <section className="account-shell">
        <div className="account-intro">
          <div className="account-kicker">PAYMENT CONFIRMATION</div>
          <h1>Thank you.<br/><em>We’re checking.</em></h1>
          <p>We confirm payments directly with Paystack. A successful redirect alone is not treated as proof of payment.</p>
        </div>
        <div className="account-panel">
          {loading ? <>
            <Clock3 size={32}/>
            <h2>Verifying your payment</h2>
            <p className="account-panel-copy">Please keep this page open while we check the transaction securely.</p>
          </> : disputed ? <>
            <ShieldAlert size={34}/>
            <h2>Payment received — order needs attention</h2>
            <div className="account-error">Your payment was confirmed, but one or more items became unavailable before stock could be secured. The order has been flagged for support and refund review. Do not pay again.</div>
          </> : paid ? <>
            <CheckCircle2 size={34}/>
            <h2>Your order is confirmed</h2>
            <div className="account-message">Paystack confirmed your payment and your order is now marked as paid.</div>
          </> : result?.payment_status === "failed" || result?.payment_status === "abandoned" ? <>
            <ShieldAlert size={34}/>
            <h2>Payment wasn't completed</h2>
            <div className="account-error">Paystack reports that this payment attempt {result.payment_status === "abandoned" ? "was abandoned" : "failed"}. You have not been charged successfully for this attempt. Return to checkout to try again.</div>
            <Link className="account-submit" href="/checkout">Return to checkout <span>→</span></Link>
          </> : <>
            <Clock3 size={34}/>
            <h2>{result?.error ? "Confirmation is delayed" : "Payment not yet confirmed"}</h2>
            <div className="account-error">{result?.error || "The provider has not reported a successful payment. If you completed payment, wait briefly and check again."}</div>
            <button className="account-submit" type="button" onClick={verify} disabled={loading}>Check payment again <span>↻</span></button>
          </>}
          {result?.order?.order_number && <p className="account-panel-copy">Order reference: <b>{result.order.order_number}</b></p>}
          <Link className="account-submit" href="/">Return to the mall <span>→</span></Link>
        </div>
      </section>
      <footer className="account-footer">© {new Date().getFullYear()} Tobbyshmurda Mall.</footer>
    </main>
  );
}
