"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, PackageCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  order_number: string;
  status: string;
  total_kobo: number;
  created_at: string;
  order_items: Array<{ product_name_snapshot: string; quantity: number; unit_price_kobo: number; line_total_kobo: number }>;
  fulfilments: Array<{ delivery_mode: string; status: string; carrier_name: string | null; tracking_reference: string | null; dispatched_at: string | null; delivered_at: string | null }>;
};

const money = (kobo: number) => "₦" + Math.round(kobo / 100).toLocaleString("en-NG");

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    async function load() {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !user) {
        setError("Sign in to view your orders.");
        setLoading(false);
        return;
      }
      const { data, error: queryError } = await supabase.from("orders")
        .select("id,order_number,status,total_kobo,created_at,order_items(product_name_snapshot,quantity,unit_price_kobo,line_total_kobo),fulfilments(delivery_mode,status,carrier_name,tracking_reference,dispatched_at,delivered_at)")
        .eq("customer_id", user.id).order("created_at", { ascending: false }).limit(50);
      if (!active) return;
      if (queryError) setError("We could not load your order history. Please try again.");
      setOrders((data || []) as Order[]);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <main className="account-page">
      <header className="account-top">
        <Link className="account-back" href="/account"><ArrowLeft size={16}/> Account</Link>
        <Link className="account-brand" href="/">tobbyshmurda<span>mall.</span></Link>
      </header>
      <section className="admin-wrap">
        <div className="admin-heading">
          <div className="admin-kicker"><PackageCheck size={15}/> CUSTOMER ACCOUNT</div>
          <h1>My orders</h1>
          <p>Track your marketplace purchases and payment status.</p>
        </div>
        {error && <div className="account-error">{error} <Link href="/account">Sign in</Link></div>}
        {loading ? <p className="vendor-list-empty">Loading your orders...</p> : orders.length ? (
          <div className="admin-vendor-list">
            {orders.map(order => (
              <article className="admin-vendor-card" key={order.id}>
                <div className="admin-vendor-head">
                  <div><small>ORDER REFERENCE</small><h2>{order.order_number}</h2></div>
                  <span className={`admin-status ${order.status === "paid" || order.status === "delivered" ? "status-verified" : order.status === "disputed" || order.status === "cancelled" ? "status-rejected" : ""}`}>{order.status.replaceAll("_", " ")}</span>
                </div>
                <div className="admin-vendor-details">
                  <span>{new Date(order.created_at).toLocaleString("en-NG")}</span>
                  <strong>{money(order.total_kobo)}</strong>
                </div>
                <div className="vendor-listings">
                  {order.order_items?.map((item, index) => (
                    <div className="vendor-list-row" key={index}>
                      <div><b>{item.product_name_snapshot}</b><small>Quantity: {item.quantity} · {money(item.unit_price_kobo)} each</small></div>
                      <strong>{money(item.line_total_kobo)}</strong>
                    </div>
                  ))}
                </div>
                {order.fulfilments?.length > 0 && <div className="vendor-listings"><b>Delivery updates</b>{order.fulfilments.map((delivery,index)=><div className="vendor-list-row" key={index}><div><b>{delivery.delivery_mode === "seller" ? "Seller delivery" : "Marketplace delivery"} · {delivery.status.replaceAll("_"," ")}</b><small>{delivery.carrier_name || "Carrier pending"}{delivery.tracking_reference ? " · Tracking: "+delivery.tracking_reference : ""}{delivery.delivered_at ? " · Delivered "+new Date(delivery.delivered_at).toLocaleDateString("en-NG") : ""}</small></div></div>)}</div>}
                {order.status === "disputed" && <p className="account-error">This order needs support review. Please do not make another payment for it.</p>}
              </article>
            ))}
          </div>
        ) : <div className="admin-empty"><b>No orders yet</b><span>Your purchases will appear here after checkout.</span><Link href="/" className="vendor-status-link">Explore the mall →</Link></div>}
      </section>
      <footer className="account-footer">© {new Date().getFullYear()} Tobbyshmurda Mall.</footer>
    </main>
  );
}
