"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { ArrowLeft,CarFront,RefreshCw } from "lucide-react";

type RequestRow={id:string;vehicle_type:string;make:string;model:string;model_year:number|null;engine_or_variant:string|null;part_number:string|null;message:string|null;status:string;vendor_response:string|null;responded_at:string|null;created_at:string;products:{name:string}|{name:string}[]|null};

export default function CustomerFitmentRequestsPage(){
 const [rows,setRows]=useState<RequestRow[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 async function load(){setLoading(true);setError("");try{const r=await fetch("/api/fitment-requests",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not load enquiries.");setRows(d.requests||[]);}catch(e){setError(e instanceof Error?e.message:"Could not load enquiries.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 return <main className="account-page"><div className="account-wrap"><Link href="/account" className="back-link"><ArrowLeft size={16}/> My account</Link><div className="account-heading"><span className="eyebrow"><CarFront size={14}/> SPARE PARTS SUPPORT</span><h1>My fitment enquiries</h1><p>Track seller replies to your spare-parts compatibility questions.</p></div><div className="account-panel"><div className="panel-heading"><h2>Enquiry history</h2><button className="button-outline" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>{error&&<p role="alert">{error}</p>}{loading?<p>Loading…</p>:rows.length===0?<div className="empty-state"><CarFront size={26}/><b>No enquiries yet</b><span>Open a live spare-parts listing and ask the seller to confirm compatibility.</span></div>:<div className="fitment-list">{rows.map(row=>{const product=Array.isArray(row.products)?row.products[0]:row.products;return <article className="fitment-card" key={row.id}><div className="fitment-card-head"><div><span className="admin-status">{row.status}</span><h3>{product?.name||"Spare-parts listing"}</h3></div><small>{new Date(row.created_at).toLocaleString()}</small></div><p>{row.make} {row.model}{row.model_year?" ("+row.model_year+")":""}{row.engine_or_variant?" · "+row.engine_or_variant:""}</p>{row.part_number&&<p>Part number: {row.part_number}</p>}{row.vendor_response?<div className="vendor-status"><b>Seller response</b><p>{row.vendor_response}</p>{row.responded_at&&<small>{new Date(row.responded_at).toLocaleString()}</small>}</div>:<p>The seller has not responded yet.</p>}</article>;})}</div>}</div></div></main>;
}
