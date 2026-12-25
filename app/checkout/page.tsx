"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, LockKeyhole, ShoppingBag, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  price_kobo: number;
  stock_quantity: number;
  minimum_order_quantity: number;
  sale_mode: string;
  wholesale_price_kobo: number | null;
  wholesale_minimum_quantity: number | null;
  condition: string | null;
  food_quantity: number | null;
  food_unit: string | null;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = (kobo: number) => "₦" + Math.round(kobo / 100).toLocaleString("en-NG");

export default function CheckoutPage() {
  const [cartIds, setCartIds] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [address, setAddress] = useState({
    recipient_name: "", phone: "", state: "", city: "", address_line: "",
    landmark: "", delivery_instructions: ""
  });

  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
    try {
      const stored = JSON.parse(localStorage.getItem("tobbyshmurda-mall-cart") || "[]");
      setCartIds(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : []);
    } catch {
      setCartIds([]);
    }
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email || ""));
  }, []);

  useEffect(() => {
    const validIds = [...new Set(cartIds.filter(id => uuidPattern.test(id)))];
    if (validIds.length === 0) {
      setProducts([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    createClient().from("products")
      .select("id,name,price_kobo,stock_quantity,minimum_order_quantity,sale_mode,wholesale_price_kobo,wholesale_minimum_quantity,condition,food_quantity,food_unit")
      .in("id", validIds).eq("status", "active")
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError("We could not load your live cart. Please refresh and try again.");
        setProducts((data || []) as Product[]);
        setLoading(false);
      });
    return () => { active = false; };
  }, [cartIds]);

  const quantities = useMemo(() => cartIds.reduce<Record<string, number>>((all, id) => {
    all[id] = (all[id] || 0) + 1;
    return all;
  }, {}), [cartIds]);
  const invalidIds = cartIds.filter(id => !uuidPattern.test(id) || !products.some(product => product.id === id));
  const lineItems = products.map(product => {
    const quantity = quantities[product.id] || 0;
    const wholesale = product.sale_mode !== "retail"
      && product.wholesale_price_kobo != null
      && product.wholesale_minimum_quantity != null
      && quantity >= product.wholesale_minimum_quantity;
    const unitPrice = wholesale ? product.wholesale_price_kobo! : product.price_kobo;
    return { product, quantity, unitPrice, total: unitPrice * quantity };
  }).filter(item => item.quantity > 0);
  const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);

  function removeUnavailable() {
    const remaining = cartIds.filter(id => !invalidIds.includes(id));
    setCartIds(remaining);
    localStorage.setItem("tobbyshmurda-mall-cart", JSON.stringify(remaining));
    setError("");
  }

  function updateAddress(field: keyof typeof address, value: string) {
    setAddress(current => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!email) {
      setError("Sign in to your Mall account before checkout.");
      return;
    }
    if (invalidIds.length) {
      setError("Remove unavailable or preview-only products before continuing.");
      return;
    }
    if (!lineItems.length) {
      setError("Your cart is empty. Add a live marketplace product first.");
      return;
    }
    for (const item of lineItems) {
      if (item.quantity < item.product.minimum_order_quantity || item.quantity > item.product.stock_quantity) {
        setError(`${item.product.name} does not have enough stock for the quantity in your cart.`);
        return;
      }
    }

    setBusy(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lineItems.map(item => ({ product_id: item.product.id, quantity: item.quantity })),
          delivery_address: address,
          idempotency_key: idempotencyKey
        })
      });
      const result = await response.json();
      if (!response.ok || !result.authorization_url) {
        throw new Error(result.error || "We could not start your payment.");
      }
      localStorage.setItem("tobbyshmurda-mall-cart", "[]");
      window.location.assign(result.authorization_url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout could not be completed.");
      setBusy(false);
    }
  }

  return (
    <main className="account-page">
      <header className="account-top">
        <Link className="account-back" href="/"><ArrowLeft size={16}/> Back to the mall</Link>
        <Link className="account-brand" href="/">tobbyshmurda<span>mall.</span></Link>
      </header>
      <section className="account-shell">
        <div className="account-intro">
          <div className="account-kicker"><ShoppingBag size={15}/> SECURE CHECKOUT</div>
          <h1>Your order.<br/><em>Almost yours.</em></h1>
          <p>Review live listings, provide your delivery details and continue to Paystack's secure payment page.</p>
          <div className="account-benefit"><LockKeyhole size={20}/><span><b>Protected payment</b><small>Your card or bank details are entered only on Paystack. Tobbyshmurda Mall does not collect them.</small></span></div>
        </div>
        <div className="account-panel">
          <h2>Checkout details</h2>
          <p className="account-panel-copy">{email ? `Signed in as ${email}` : "Sign in is required to place an order."}</p>
          {error && <div className="account-error" role="alert">{error}</div>}
          {message && <div className="account-message" role="status">{message}</div>}
          <div className="vendor-listings">
            <div className="vendor-listings-head"><h3>Your cart</h3><span>{cartIds.length} item(s)</span></div>
            {loading ? <p className="vendor-list-empty">Loading your cart...</p> : lineItems.length ? lineItems.map(({ product, quantity, unitPrice, total }) => (
              <div className="vendor-list-row" key={product.id}>
                <div><b>{product.name}</b><small>{quantity} × {money(unitPrice)} · {product.condition || (product.food_quantity ? `${product.food_quantity} ${product.food_unit}` : "Marketplace item")}</small></div>
                <strong>{money(total)}</strong>
              </div>
            )) : <p className="vendor-list-empty">Your cart has no purchasable live listings yet.</p>}
            {invalidIds.length > 0 && <div className="account-error">
              {invalidIds.length} item(s) are preview-only, unavailable or no longer active.
              <button type="button" className="vendor-status-link" onClick={removeUnavailable}>Remove unavailable items</button>
            </div>}
            <div className="vendor-list-row"><div><b>Estimated subtotal</b><small>Delivery charges, if any, are confirmed before launch of the payment flow.</small></div><strong>{money(subtotal)}</strong></div>
          </div>
          <form className="account-form" onSubmit={submit}>
            <label>Recipient's full name<input required minLength={2} value={address.recipient_name} onChange={e=>updateAddress("recipient_name",e.target.value)} autoComplete="name"/></label>
            <label>Phone number<input required minLength={7} value={address.phone} onChange={e=>updateAddress("phone",e.target.value)} autoComplete="tel" placeholder="e.g. 080..."/></label>
            <div className="account-two">
              <label>State<input required value={address.state} onChange={e=>updateAddress("state",e.target.value)} autoComplete="address-level1"/></label>
              <label>City / town<input required value={address.city} onChange={e=>updateAddress("city",e.target.value)} autoComplete="address-level2"/></label>
            </div>
            <label>Delivery address<textarea required minLength={5} value={address.address_line} onChange={e=>updateAddress("address_line",e.target.value)} autoComplete="street-address"/></label>
            <label>Landmark (optional)<input value={address.landmark} onChange={e=>updateAddress("landmark",e.target.value)}/></label>
            <label>Delivery instructions (optional)<textarea value={address.delivery_instructions} onChange={e=>updateAddress("delivery_instructions",e.target.value)}/></label>
            <button className="account-submit" type="submit" disabled={busy || loading || !email || !lineItems.length || invalidIds.length > 0}>
              {busy ? "Connecting to Paystack..." : "Continue to secure payment"} <span>→</span>
            </button>
          </form>
          <p className="account-small">By continuing, you confirm that your delivery details are accurate. Payment is subject to provider confirmation and stock revalidation.</p>
        </div>
      </section>
      <footer className="account-footer">© {new Date().getFullYear()} Tobbyshmurda Mall.</footer>
    </main>
  );
}
