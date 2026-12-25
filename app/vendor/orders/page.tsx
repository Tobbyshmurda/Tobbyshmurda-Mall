"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, PackageCheck, Truck } from "lucide-react";

type VendorOrder = {
  id: string;
  order_id: string;
  delivery_mode: string;
  status: string;
  carrier_name: string | null;
  tracking_reference: string | null;
  proof_url: string | null;
  order: {
    order_number: string;
    delivery_address: { recipient_name?: string; phone?: string; address_line?: string; landmark?: string; city?: string; state?: string };
    status: string;
    created_at: string;
  } | null;
  items: Array<{ product_name_snapshot: string; quantity: number; unit_price_kobo: number; line_total_kobo: number }>;
};

const money = (kobo: number) => "₦" + Math.round(kobo / 100).toLocaleString("en-NG");

export default function VendorOrdersPage() {
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [carrier, setCarrier] = useState<Record<string,string>>({});
  const [tracking, setTracking] = useState<Record<string,string>>({});
  const [proof, setProof] = useState<Record<string,File|null>>({});

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/vendor/orders", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load your orders.");
      setOrders(body.orders || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your orders.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function updateDelivery(order: VendorOrder, status: string) {
    setBusyId(order.id); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.set("fulfilmentId", order.id);
      form.set("status", status);
      form.set("carrierName", carrier[order.id] ?? order.carrier_name ?? "");
      form.set("trackingReference", tracking[order.id] ?? order.tracking_reference ?? "");
      if (proof[order.id]) form.set("proof", proof[order.id]!);
      const response = await fetch("/api/vendor/orders", { method: "PATCH", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not update delivery.");
      setMessage(`${order.order?.order_number || "Order"} updated to ${status.replaceAll("_"," ")}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update delivery.");
    } finally { setBusyId(""); }
  }

  function actions(order: VendorOrder) {
    if (order.delivery_mode !== "seller") return null;
    if (order.status === "pending") return <>
      <button disabled={!!busyId} onClick={() => updateDelivery(order,"ready_for_pickup")}>Ready for pickup</button>
      <button className="approve" disabled={!!busyId} onClick={() => updateDelivery(order,"in_transit")}>Dispatch order</button>
    </>;
    if (order.status === "ready_for_pickup" || order.status === "failed") {
      return <button className="approve" disabled={!!busyId} onClick={() => updateDelivery(order,"in_transit")}>Dispatch order</button>;
    }
    if (order.status === "in_transit") return <>
      <label className="admin-notes">Proof of delivery<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setProof(current=>({...current,[order.id]:e.target.files?.[0]||null}))}/></label>
      <button className="approve" disabled={!!busyId || !proof[order.id]} onClick={() => updateDelivery(order,"delivered")}>Confirm delivery</button>
      <button className="reject" disabled={!!busyId} onClick={() => updateDelivery(order,"failed")}>Delivery failed</button>
      <button className="reject" disabled={!!busyId} onClick={() => updateDelivery(order,"returned")}>Mark returned</button>
    </>;
    return null;
  }

  return (
    <main className="admin-page">
      <header className="admin-top"><Link href="/vendor"><ArrowLeft size={16}/> Seller Studio</Link><span>tobbyshmurda<span>mall.</span></span></header>
      <section className="admin-wrap">
        <div className="admin-heading"><div className="admin-kicker"><Truck size={15}/> SELLER OPERATIONS</div><h1>Your orders</h1><p>Manage seller-handled deliveries. Dispatch requires carrier details, and delivery completion requires private proof.</p></div>
        {error && <div className="admin-error">{error}</div>}
        {message && <div className="admin-message">{message}</div>}
        {loading ? <p className="admin-empty">Loading your orders...</p> : orders.length ? <div className="admin-vendor-list">
          {orders.map(order => <article className="admin-vendor-card" key={order.id}>
            <div className="admin-vendor-head"><div><small>{order.order?.order_number || "Marketplace order"} · {order.delivery_mode === "platform" ? "MARKETPLACE DELIVERY" : "SELLER DELIVERY"}</small><h2>{order.order?.delivery_address?.recipient_name || "Customer"}</h2></div><span className="admin-status">{order.status.replaceAll("_"," ")}</span></div>
            <div className="admin-vendor-details"><span>{order.order?.delivery_address?.phone}</span><span>{order.order?.delivery_address?.city}, {order.order?.delivery_address?.state}</span><strong>{money(order.items.reduce((sum, item) => sum + item.line_total_kobo, 0))}</strong></div>
            <p className="admin-product-description">{[order.order?.delivery_address?.address_line,order.order?.delivery_address?.landmark].filter(Boolean).join(", ")}</p>
            <div className="vendor-listings">{order.items.map((item,index)=><div className="vendor-list-row" key={index}><div><b>{item.product_name_snapshot}</b><small>Quantity {item.quantity} · {money(item.unit_price_kobo)} each</small></div><strong>{money(item.line_total_kobo)}</strong></div>)}</div>
            <div className="vendor-listings">
              <label className="admin-notes">Delivery carrier<input value={carrier[order.id] ?? order.carrier_name ?? ""} onChange={e=>setCarrier(current=>({...current,[order.id]:e.target.value}))} placeholder="e.g. Your dispatch rider"/></label>
              <label className="admin-notes">Tracking / dispatch reference<input value={tracking[order.id] ?? order.tracking_reference ?? ""} onChange={e=>setTracking(current=>({...current,[order.id]:e.target.value}))} placeholder="Enter tracking reference"/></label>
              {order.proof_url && <p className="admin-document"><a href={order.proof_url} target="_blank" rel="noreferrer">View proof of delivery ↗</a></p>}
              <div className="admin-actions">{actions(order)}</div>
            </div>
          </article>)}
        </div> : <div className="admin-empty"><PackageCheck size={28}/><b>No paid orders assigned yet</b><span>New orders containing your products will appear here after payment is confirmed.</span><button onClick={load}>Refresh</button></div>}
      </section>
      <footer className="vendor-footer">Customer address details are private. Use them only to fulfil this order.</footer>
    </main>
  );
}
