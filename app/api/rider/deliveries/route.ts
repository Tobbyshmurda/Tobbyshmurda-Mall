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
    const ext=proof.name.split(".").pop()?.toLowerCase()||"pdf";
    proofPath=`${ctx.user.id}/rider/${current.id}/${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await ctx.admin.storage.from("delivery-proofs").upload(proofPath,proof,{contentType:proof.type,upsert:false});
    if(uploadError)return NextResponse.json({error:"Could not store delivery proof."},{status:500});
  }
  const now=new Date().toISOString();
  const update:Record<string,unknown>={status,rider_note:note||null,updated_at:now};
  if(status==="picked_up")update.picked_up_at=now;
  if(status==="in_transit")update.dispatched_at=now;
  if(status==="delivered"){update.delivered_at=now;update.proof_of_delivery_path=proofPath;}
  const {data:updated,error:updateError}=await ctx.admin.from("delivery_assignments").update(update).eq("id",current.id).eq("rider_id",ctx.rider.id).eq("status",current.status).select("id,status,picked_up_at,dispatched_at,delivered_at").maybeSingle();
  if(updateError||!updated){if(proofPath)await ctx.admin.storage.from("delivery-proofs").remove([proofPath]);return NextResponse.json({error:"Delivery changed in another request. Refresh and try again."},{status:409});}
  const fulfilmentStatus=status==="picked_up"?"ready_for_pickup":status==="in_transit"?"in_transit":status==="delivered"?"delivered":status;
  const fulfilmentUpdate:Record<string,unknown>={status:fulfilmentStatus};
  if(status==="in_transit")fulfilmentUpdate.dispatched_at=now;
  if(status==="delivered"){fulfilmentUpdate.delivered_at=now;fulfilmentUpdate.proof_of_delivery_path=proofPath;}
  const {error:fulfilmentUpdateError}=await ctx.admin.from("fulfilments").update(fulfilmentUpdate).eq("id",current.fulfilment_id).eq("delivery_mode","platform");
  if(fulfilmentUpdateError)return NextResponse.json({error:"Delivery status saved but order status sync failed. Contact support."},{status:500});
  const {data:fulfilment}=await ctx.admin.from("fulfilments").select("order_id").eq("id",current.fulfilment_id).single();
  if(fulfilment){
    const {data:all}=await ctx.admin.from("fulfilments").select("status").eq("order_id",fulfilment.order_id);
    const statuses=(all||[]).map(x=>x.status);
    let orderStatus:string|null=null;
    if(statuses.length&&statuses.every(x=>x==="delivered"))orderStatus="delivered";
    else if(statuses.length&&statuses.every(x=>x==="in_transit"||x==="delivered"))orderStatus="shipped";
    else if(statuses.some(x=>x==="in_transit"||x==="delivered"))orderStatus="partially_fulfilled";
    if(orderStatus)await ctx.admin.from("orders").update({status:orderStatus,updated_at:now}).eq("id",fulfilment.order_id);
  }
  return NextResponse.json({assignment:updated});
}
