"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ClipboardList, ShieldCheck } from "lucide-react";

type Order = {
  id: string;
  order_number: string;
  customer_id: string;
  delivery_address: { recipient_name?: string; phone?: string; state?: string; city?: string; address_line?: string; landmark?: string; delivery_instructions?: string };
  subtotal_kobo: number;
  delivery_fee_kobo: number;
  platform_fee_kobo: number;
  total_kobo: number;
  status: string;
  created_at: string;
  order_items: Array<{ product_name_snapshot: string; quantity: number; unit_price_kobo: number; line_total_kobo: number; vendor_profiles?: { business_name?: string } | null }>;
  payments: Array<{ provider: string; provider_reference: string; status: string; amount_kobo: number; verified_at: string | null; refunds?: Array<{ id: string; provider_refund_reference: string; status: string; amount_kobo: number; reason: string }> }>;
  fulfilments: Array<{ id: string; delivery_mode: string; status: string; carrier_name: string | null; tracking_reference: string | null; proof_url: string | null; dispatched_at: string | null; delivered_at: string | null; vendor_profiles?: { business_name?: string } | null }>;
};

const money = (kobo: number) => "₦" + Math.round(kobo / 100).toLocaleString("en-NG");

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refundBusy, setRefundBusy] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/orders", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load orders.");
      setOrders(body.orders || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load orders.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function issueRefund(order: Order) {
    if (!window.confirm("Issue a full refund for " + order.order_number + "? This sends a real refund request to Paystack.")) return;
    setRefundBusy(order.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/admin/refunds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id, reason: "Stock unavailable after payment confirmation" }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not initiate refund.");
      setMessage(body.message || "Refund request submitted.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not initiate refund."); }
    finally { setRefundBusy(""); }
  }

  return (
    <main className="admin-page">
      <header className="admin-top"><Link href="/"><ArrowLeft size={16}/> Back to the mall</Link><span>tobbyshmurda<span>mall.</span></span></header>
      <section className="admin-wrap">
        <div className="admin-heading">
          <div className="admin-kicker"><ShieldCheck size={15}/> MARKETPLACE OPERATIONS</div>
          <h1>Order management</h1>
          <p>Review customer orders, payment reconciliation and delivery details. Do not fulfil disputed or unpaid orders.</p>
          <nav className="admin-switch"><Link href="/admin/vendors">Vendor applications</Link><Link href="/admin/products">Product review</Link><span>Orders</span><Link href="/admin/deliveries">Rider deliveries</Link></nav>
        </div>
        {error && <div className="admin-error">{error}</div>}
        {message && <div className="admin-message">{message}</div>}
        {loading ? <p className="admin-empty">Loading marketplace orders...</p> : orders.length ? (
          <div className="admin-vendor-list">
            {orders.map(order => (
              <article className="admin-vendor-card" key={order.id}>
                <div className="admin-vendor-head">
                  <div><small>{order.order_number}</small><h2>{order.delivery_address?.recipient_name || "Customer order"}</h2></div>
                  <span className={`admin-status ${order.status === "paid" || order.status === "delivered" ? "status-verified" : order.status === "disputed" || order.status === "cancelled" ? "status-rejected" : ""}`}>{order.status.replaceAll("_", " ")}</span>
                </div>
                <div className="admin-vendor-details">
                  <span>{new Date(order.created_at).toLocaleString("en-NG")}</span>
                  <span>{order.delivery_address?.phone || "No phone"}</span>
                  <strong>{money(order.total_kobo)}</strong>
                </div>
                <p className="admin-product-description">{[order.delivery_address?.address_line, order.delivery_address?.landmark, order.delivery_address?.city, order.delivery_address?.state].filter(Boolean).join(", ")}</p>
                <div className="vendor-listings">
                  {order.order_items?.map((item, index) => (
                    <div className="vendor-list-row" key={index}>
                      <div><b>{item.product_name_snapshot}</b><small>{item.vendor_profiles?.business_name || "Seller"} · Qty {item.quantity} · {money(item.unit_price_kobo)} each</small></div>
                      <strong>{money(item.line_total_kobo)}</strong>
                    </div>
                  ))}
                </div>
                <div className="admin-vendor-details">
                  {order.payments?.map(payment => <span key={payment.provider_reference}>Payment: {payment.provider} · {payment.status} · {payment.provider_reference}</span>)}
                </div>
                {order.fulfilments?.length > 0 && <div className="vendor-listings"><b>Delivery fulfilments</b>{order.fulfilments.map(delivery => <div className="vendor-list-row" key={delivery.id}><div><b>{delivery.vendor_profiles?.business_name || "Seller"} · {delivery.delivery_mode.replaceAll("_"," ")} · {delivery.status.replaceAll("_"," ")}</b><small>{delivery.carrier_name || "Carrier pending"}{delivery.tracking_reference ? " · Tracking: " + delivery.tracking_reference : ""}{delivery.dispatched_at ? " · Dispatched " + new Date(delivery.dispatched_at).toLocaleString("en-NG") : ""}{delivery.delivered_at ? " · Delivered " + new Date(delivery.delivered_at).toLocaleString("en-NG") : ""}</small>{delivery.proof_url && <p className="admin-document"><a href={delivery.proof_url} target="_blank" rel="noreferrer">View private proof of delivery ↗</a></p>}</div></div>)}</div>}
                {order.status === "disputed" && <div className="admin-error">Action required: payment captured but stock could not be deducted. Review and refund this order.</div>}
                {order.payments?.flatMap(payment => payment.refunds || []).map(refund => <div className="admin-document" key={refund.id}>Refund {refund.provider_refund_reference}: {refund.status} · {money(refund.amount_kobo)}</div>)}
                {order.status === "disputed" && order.payments?.some(payment => payment.status === "successful" && (!payment.refunds?.length || payment.refunds.every(refund => refund.status === "failed"))) && <div className="admin-actions"><button className="reject" disabled={!!refundBusy} onClick={() => issueRefund(order)}>{refundBusy === order.id ? "Submitting refund..." : "Issue full refund"}</button></div>}
                {order.status === "awaiting_payment" && <div className="admin-document">Awaiting verified payment. Do not dispatch goods.</div>}
              </article>
            ))}
          </div>
        ) : <div className="admin-empty"><ClipboardList size={28}/><b>No orders have been placed</b><span>Customer orders will appear here after checkout.</span><button onClick={load}>Refresh</button></div>}
      </section>
      <footer className="vendor-footer">Access is restricted to the server-side MALL_ADMIN_EMAILS allowlist.</footer>
    </main>
  );
}
