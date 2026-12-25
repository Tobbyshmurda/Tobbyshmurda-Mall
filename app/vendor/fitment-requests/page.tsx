"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, CarFront, MessageSquare, RefreshCw } from "lucide-react";

type Enquiry = {
  id:string; product_id:string; vehicle_type:string; make:string; model:string; model_year:number|null;
  engine_or_variant:string|null; part_number:string|null; message:string|null; status:string;
  vendor_response:string|null; created_at:string; responded_at:string|null;
  products:{name:string}|{name:string}[]|null;
};

export default function VendorFitmentRequestsPage() {
  const [rows,setRows]=useState<Enquiry[]>([]);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function load() {
    setLoading(true);setError("");
    try {
      const r=await fetch("/api/vendor/fitment-requests",{cache:"no-store"});
      const data=await r.json();
      if(!r.ok) throw new Error(data.error||"Could not load enquiries.");
      setRows(data.requests||[]);
    } catch(e) {setError(e instanceof Error?e.message:"Could not load enquiries.");}
    finally {setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  async function respond(event:FormEvent<HTMLFormElement>,id:string) {
    event.preventDefault();setBusy(id);setError("");setNotice("");
    try {
      const response=drafts[id]||"";
      const r=await fetch("/api/vendor/fitment-requests",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,response})});
      const data=await r.json();
      if(!r.ok) throw new Error(data.error||"Could not save response.");
      setNotice("Your compatibility response has been sent.");
      await load();
    } catch(e) {setError(e instanceof Error?e.message:"Could not save response.");}
    finally {setBusy("");}
  }
  return <main className="account-page"><div className="account-wrap">
    <Link href="/vendor" className="back-link"><ArrowLeft size={16}/> Seller Studio</Link>
    <div className="account-heading"><span className="eyebrow"><CarFront size={14}/> SPARE PARTS SUPPORT</span><h1>Fitment enquiries</h1><p>Help customers confirm whether a part matches their vehicle or device before they buy.</p></div>
    <div className="account-panel">
      <div className="panel-heading"><h2>Customer enquiries</h2><button className="button-outline" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
      {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="form-success" role="status">{notice}</p>}
      {loading?<p>Loading enquiries…</p>:rows.length===0?<div className="empty-state"><MessageSquare size={28}/><b>No fitment enquiries yet</b><span>New customer questions about your spare-parts listings will appear here.</span></div>:<div className="fitment-list">{rows.map(row=>{
        const product=Array.isArray(row.products)?row.products[0]:row.products;
        return <article className="fitment-card" key={row.id}>
          <div className="fitment-card-head"><div><span className="admin-status">{row.status.replace("_"," ")}</span><h3>{product?.name||"Spare-parts listing"}</h3></div><small>{new Date(row.created_at).toLocaleString()}</small></div>
          <p><b>{row.vehicle_type}</b> · {row.make} {row.model}{row.model_year?" ("+row.model_year+")":""}</p>
          {row.engine_or_variant&&<p>Engine / variant: {row.engine_or_variant}</p>}
          {row.part_number&&<p>Part number: {row.part_number}</p>}
          {row.message&&<p>Customer details: {row.message}</p>}
          {row.vendor_response?<div className="vendor-status"><b>Your response</b><p>{row.vendor_response}</p></div>:<form className="vendor-form" onSubmit={e=>respond(e,row.id)}><label>Confirm compatibility or ask for more information<textarea required minLength={2} maxLength={2000} value={drafts[row.id]||""} onChange={e=>setDrafts(v=>({...v,[row.id]:e.target.value}))} placeholder="Explain whether it fits, any limitations, and what else you need to confirm."/></label><button className="button-primary" disabled={busy===row.id}>{busy===row.id?"Sending…":"Send response"}</button></form>}
        </article>;
      })}</div>}
    </div>
  </div></main>;
}
