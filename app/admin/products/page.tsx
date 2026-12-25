"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, PackageCheck, ShieldCheck } from "lucide-react";

type Product = {
  id:string; name:string; description:string; department_slug:string; condition:string|null;
  price_kobo:number; wholesale_price_kobo:number|null; wholesale_minimum_quantity:number|null; sale_mode:string; compatibility_details:{brand:string;model:string;year_from:number|null;year_to:number|null;part_number:string|null;specification:string|null}|null; food_quantity:number|null; food_unit:string|null; status:string;
  created_at:string; image_url:string|null;
  vendor_profiles:{business_name:string;phone:string}|null;
  categories:{name:string}|null;
};

export default function ProductReviewPage() {
  const [products,setProducts]=useState<Product[]>([]);
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState("");
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function load() {
    setLoading(true);setError("");
    try {
      const response=await fetch("/api/admin/products",{cache:"no-store"});
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||"Could not load products.");
      setProducts(body.products||[]);
    } catch(e) { setError(e instanceof Error?e.message:"Could not load products."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{load();},[]);

  async function review(productId:string,status:"active"|"rejected") {
    setBusyId(productId);setError("");setMessage("");
    try {
      const response=await fetch("/api/admin/products",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId,status,notes:notes[productId]||""})});
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||"Could not update product.");
      setProducts(current=>current.filter(p=>p.id!==productId));
      setMessage(body.product.name + (status==="active"?" approved and published.":" rejected."));
    } catch(e) { setError(e instanceof Error?e.message:"Could not update product."); }
    finally { setBusyId(""); }
  }

  return <main className="admin-page">
    <header className="admin-top"><Link href="/"><ArrowLeft size={16}/> Back to the mall</Link><span>tobbyshmurda<span>mall.</span></span></header>
    <section className="admin-wrap">
      <div className="admin-heading"><div className="admin-kicker"><ShieldCheck size={15}/> MARKETPLACE OPERATIONS</div><h1>Product moderation</h1><p>Check product details, condition, pricing and photos before publishing a listing.</p><nav className="admin-switch"><Link href="/admin/vendors">Vendor applications</Link><span>Product review</span><Link href="/admin/orders">Orders</Link></nav></div>
      {message&&<div className="admin-message">{message}</div>}{error&&<div className="admin-error">{error}</div>}
      {loading?<p className="admin-empty">Loading products for review...</p>:products.length===0?<div className="admin-empty"><PackageCheck size={28}/><b>No products waiting for review</b><span>New vendor submissions will appear here.</span><button onClick={load}>Refresh</button></div>:
      <div className="admin-product-list">{products.map(p=><article className="admin-product-card" key={p.id}>
        <div className="admin-product-main">{p.image_url?<a href={p.image_url} target="_blank" rel="noreferrer"><img src={p.image_url} alt={p.name}/></a>:<div className="admin-product-placeholder"><PackageCheck size={24}/></div>}
          <div className="admin-product-info"><small>{p.department_slug.replaceAll("-"," ").toUpperCase()} · {p.categories?.name||"General"}</small><h2>{p.name}</h2><b>{p.sale_mode==="wholesale"?"Wholesale ":""}₦{(p.price_kobo/100).toLocaleString("en-NG")}{p.wholesale_price_kobo?" · Wholesale ₦"+(p.wholesale_price_kobo/100).toLocaleString("en-NG")+" from "+p.wholesale_minimum_quantity:""}</b><p>{p.condition?"Condition: "+p.condition.replace("_"," "):"Quantity: "+(p.food_quantity||"—")+" "+(p.food_unit||"")}</p>{p.compatibility_details&&<p>Fits: {p.compatibility_details.brand} {p.compatibility_details.model} {p.compatibility_details.year_from&&p.compatibility_details.year_to?"("+p.compatibility_details.year_from+"-"+p.compatibility_details.year_to+")":""} {p.compatibility_details.part_number?"· Part no. "+p.compatibility_details.part_number:""}</p>}<span>Seller: {p.vendor_profiles?.business_name||"Unknown"} · {p.vendor_profiles?.phone||""}</span></div>
        </div>
        <p className="admin-product-description">{p.description}</p>
        <label className="admin-notes">Review notes<textarea value={notes[p.id]||""} onChange={e=>setNotes(current=>({...current,[p.id]:e.target.value}))} placeholder="Optional moderation notes"/></label>
        <div className="admin-actions"><button className="approve" disabled={!!busyId} onClick={()=>review(p.id,"active")}><BadgeCheck size={15}/> Approve & publish</button><button className="reject" disabled={!!busyId} onClick={()=>review(p.id,"rejected")}>Reject listing</button></div>
      </article>)}</div>}
    </section>
    <footer className="vendor-footer">Only authorised marketplace administrators can publish or reject listings.</footer>
  </main>;
}
