"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, ShieldCheck, Store } from "lucide-react";

type Vendor = {
  id:string; business_name:string; business_type:string; phone:string; state:string; city:string;
  address:string|null; verification_status:string; verification_notes:string|null; verification_document_name:string|null; verification_document_url:string|null; created_at:string;
};

export default function VendorReviewPage() {
  const [vendors,setVendors]=useState<Vendor[]>([]);
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [notes,setNotes]=useState<Record<string,string>>({});

  async function load() {
    setLoading(true);setError("");
    try {
      const response=await fetch("/api/admin/vendors",{cache:"no-store"});
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||"Could not load applications.");
      setVendors(body.vendors||[]);
    } catch(e) { setError(e instanceof Error?e.message:"Could not load applications."); }
    finally { setLoading(false); }
  }

  useEffect(()=>{load();},[]);

  async function review(vendorId:string,status:"under_review"|"verified"|"rejected") {
    setBusyId(vendorId);setError("");setMessage("");
    try {
      const response=await fetch("/api/admin/vendors",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({vendorId,status,notes:notes[vendorId]||""})});
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||"Could not update this application.");
      setVendors(current=>current.map(v=>v.id===vendorId?{...v,...body.vendor}:v));
      setMessage(`${body.vendor.business_name} marked ${status.replace("_"," ")}.`);
    } catch(e) { setError(e instanceof Error?e.message:"Could not update this application."); }
    finally { setBusyId(""); }
  }

  return <main className="admin-page">
    <header className="admin-top"><Link href="/"><ArrowLeft size={16}/> Back to the mall</Link><span>tobbyshmurda<span>mall.</span></span></header>
    <section className="admin-wrap">
      <div className="admin-heading"><div className="admin-kicker"><ShieldCheck size={15}/> MARKETPLACE OPERATIONS</div><h1>Vendor review</h1><p>Review seller applications and approve only businesses that meet marketplace requirements.</p><nav className="admin-switch"><span>Vendor applications</span><Link href="/admin/products">Product review</Link><Link href="/admin/orders">Orders</Link></nav></div>
      {message&&<div className="admin-message">{message}</div>}{error&&<div className="admin-error">{error}</div>}
      {loading?<p className="admin-empty">Loading vendor applications...</p>:vendors.length===0?<div className="admin-empty"><Store size={28}/><b>No vendor applications found</b><span>New applications will appear here once customers apply to sell.</span><button onClick={load}>Refresh</button></div>:
      <div className="admin-vendor-list">{vendors.map(v=><article className="admin-vendor-card" key={v.id}>
        <div className="admin-vendor-head"><div><small>{v.business_type==="registered_business"?"REGISTERED BUSINESS":"INDIVIDUAL SELLER"}</small><h2>{v.business_name}</h2></div><span className={"admin-status status-"+v.verification_status}>{v.verification_status.replace("_"," ")}</span></div>
        <div className="admin-vendor-details"><span>{v.phone}</span><span>{v.city}, {v.state}</span>{v.address&&<span>{v.address}</span>}<span>Applied {new Date(v.created_at).toLocaleDateString("en-NG")}</span></div>
        <div className="admin-document">{v.verification_document_url?<a href={v.verification_document_url} target="_blank" rel="noreferrer">View private verification document: {v.verification_document_name||"Open file"} ↗</a>:<span>No verification document uploaded</span>}</div>
        <label className="admin-notes">Review notes<textarea value={notes[v.id]??v.verification_notes??""} onChange={e=>setNotes(current=>({...current,[v.id]:e.target.value}))} placeholder="Optional notes for the review record"/></label>
        <div className="admin-actions"><button disabled={!!busyId} onClick={()=>review(v.id,"under_review")}>Mark under review</button><button className="approve" disabled={!!busyId} onClick={()=>review(v.id,"verified")}><BadgeCheck size={15}/> Approve vendor</button><button className="reject" disabled={!!busyId} onClick={()=>review(v.id,"rejected")}>Reject</button></div>
      </article>)}</div>}
    </section>
    <footer className="vendor-footer">Admin access is restricted to addresses configured in MALL_ADMIN_EMAILS.</footer>
  </main>;
}
