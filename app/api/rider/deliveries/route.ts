import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function context() {
  const client=await createRequestClient();
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user?.email_confirmed_at)return {response:NextResponse.json({error:"Sign in with a confirmed account."},{status:401})};
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,secret=process.env.SUPABASE_SECRET_KEY;
  if(!url||!secret)return {response:NextResponse.json({error:"Marketplace service is not configured."},{status:503})};
  const admin=createSupabaseClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:rider,error:riderError}=await admin.from("rider_profiles").select("id,full_name,verification_status").eq("user_id",user.id).maybeSingle();
  if(riderError||!rider||rider.verification_status!=="verified")return {response:NextResponse.json({error:"A verified rider account is required."},{status:403})};
  return {admin,user,rider};
}

export async function GET() {
  const ctx=await context();if("response" in ctx)return ctx.response;
  const {data:assignments,error}=await ctx.admin.from("delivery_assignments")
    .select("id,fulfilment_id,status,assigned_at,picked_up_at,dispatched_at,delivered_at,rider_note,fulfilments(id,order_id,status,delivery_mode,orders(order_number,delivery_address,created_at))")
    .eq("rider_id",ctx.rider.id).order("assigned_at",{ascending:false}).limit(50);
  if(error)return NextResponse.json({error:"Could not load assigned deliveries."},{status:500});
  const deliveries=await Promise.all((assignments||[]).map(async assignment=>{
    const fulfilment=Array.isArray(assignment.fulfilments)?assignment.fulfilments[0]:assignment.fulfilments;
    const order=fulfilment?(Array.isArray(fulfilment.orders)?fulfilment.orders[0]:fulfilment.orders):null;
    const {data:items}=fulfilment?await ctx.admin.from("order_items").select("product_name_snapshot,quantity").eq("order_id",fulfilment.order_id):{data:[]};
    return {...assignment,fulfilment:fulfilment?{id:fulfilment.id,status:fulfilment.status,order}:null,items:items||[]};
  }));
  return NextResponse.json({deliveries});
}

export async function PATCH(request:Request) {
  if(request.headers.get("origin")!==new URL(request.url).origin)return NextResponse.json({error:"Cross-origin request blocked."},{status:403});
  const ctx=await context();if("response" in ctx)return ctx.response;
  let form:FormData;try{form=await request.formData();}catch{return NextResponse.json({error:"Invalid delivery update."},{status:400});}
  const assignmentId=String(form.get("assignmentId")||""),status=String(form.get("status")||"");
  const note=String(form.get("note")||"").trim().slice(0,500);
  const fileValue=form.get("proof"),proof=fileValue instanceof File?fileValue:null;
  if(!assignmentId||!["picked_up","in_transit","delivered","failed","returned"].includes(status))return NextResponse.json({error:"Choose a valid delivery update."},{status:400});
  if(status==="delivered"&&!proof)return NextResponse.json({error:"Proof of delivery is required."},{status:400});
  if(proof&&(proof.size>10*1024*1024||!["image/jpeg","image/png","image/webp","application/pdf"].includes(proof.type)))return NextResponse.json({error:"Proof must be JPG, PNG, WebP or PDF up to 10 MB."},{status:400});
  const {data:current,error}=await ctx.admin.from("delivery_assignments").select("id,fulfilment_id,status").eq("id",assignmentId).eq("rider_id",ctx.rider.id).maybeSingle();
  if(error||!current)return NextResponse.json({error:"Assigned delivery not found."},{status:404});
  const transitions:Record<string,string[]>={assigned:["picked_up"],picked_up:["in_transit"],in_transit:["delivered","failed","returned"],failed:["in_transit","returned"],returned:[]};
  if(!transitions[current.status]?.includes(status))return NextResponse.json({error:"That delivery status transition is not allowed."},{status:409});
  let proofPath:string|null=null;
  if(proof){
    const bytes = new Uint8Array(await proof.arrayBuffer());
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
    const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
    const isPdf = bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-";
    const validContent = (proof.type === "image/jpeg" && isJpeg) ||
      (proof.type === "image/png" && isPng) ||
      (proof.type === "image/webp" && isWebp) ||
      (proof.type === "application/pdf" && isPdf);
    if (!validContent) return NextResponse.json({error:"The proof content does not match its file type."},{status:400});
    const ext=proof.type === "image/jpeg" ? "jpg" : proof.type === "image/png" ? "png" : proof.type === "image/webp" ? "webp" : "pdf";
    proofPath=`${ctx.user.id}/rider/${current.id}/${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await ctx.admin.storage.from("delivery-proofs").upload(proofPath,proof,{contentType:proof.type,upsert:false});
    if(uploadError)return NextResponse.json({error:"Could not store delivery proof."},{status:500});
  }
  const {data:updated,error:updateError}=await ctx.admin.rpc("update_rider_delivery",{
    p_assignment_id:current.id,
    p_rider_id:ctx.rider.id,
    p_expected_status:current.status,
    p_next_status:status,
    p_rider_note:note,
    p_proof_path:proofPath
  });
  if(updateError||!updated){
    if(proofPath)await ctx.admin.storage.from("delivery-proofs").remove([proofPath]);
    console.error("Atomic rider delivery update failed",{assignmentId:current.id,message:updateError?.message});
    return NextResponse.json({error:"Could not update delivery. Refresh and try again."},{status:409});
  }
  return NextResponse.json({assignment:updated});
}
