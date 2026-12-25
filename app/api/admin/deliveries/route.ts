import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getAdmin() {
  const client = await createRequestClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user?.email || !user.email_confirmed_at) return { response: NextResponse.json({ error: "Sign in with a confirmed admin account." }, { status: 401 }) };
  const allowed = (process.env.MALL_ADMIN_EMAILS || "").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(user.email.toLowerCase())) return { response: NextResponse.json({ error: "Not authorised." }, { status: 403 }) };
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, secret=process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return { response: NextResponse.json({ error: "Marketplace service is not configured." }, { status: 503 }) };
  return { admin:createSupabaseClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}}), user };
}

export async function GET() {
  const ctx=await getAdmin(); if("response" in ctx) return ctx.response;
  const [{data:riders,error:riderError},{data:fulfilments,error:fulfilmentError}]=await Promise.all([
    ctx.admin.from("rider_profiles").select("id,full_name,phone,state,city,vehicle_type,verification_status,verification_document_path").order("created_at",{ascending:false}),
    ctx.admin.from("fulfilments").select("id,order_id,vendor_id,delivery_mode,status,created_at,orders(order_number,delivery_address),vendor_profiles(business_name),delivery_assignments(id,rider_id,status,rider_profiles(full_name))").order("created_at",{ascending:false}).limit(100)
  ]);
  if(riderError||fulfilmentError) return NextResponse.json({error:"Could not load delivery operations."},{status:500});
  const safeRiders = await Promise.all((riders||[]).map(async rider => {
    const {verification_document_path: path,...safe} = rider;
    if (!path) return {...safe,verification_document_url:null};
    const {data:signed} = await ctx.admin.storage.from("vendor-verification").createSignedUrl(path,300);
    return {...safe,verification_document_url:signed?.signedUrl||null};
  }));
  const safeFulfilments = (fulfilments||[]).map(row => ({
    ...row,
    delivery_assignments: (Array.isArray(row.delivery_assignments) ? row.delivery_assignments : row.delivery_assignments ? [row.delivery_assignments] : []).map(assignment => ({
      ...assignment,
      rider_profiles: Array.isArray(assignment.rider_profiles) ? assignment.rider_profiles[0] || null : assignment.rider_profiles
    }))
  }));
  return NextResponse.json({riders:safeRiders,fulfilments:safeFulfilments});
}

export async function PATCH(request:Request) {
  if(request.headers.get("origin")!==new URL(request.url).origin) return NextResponse.json({error:"Cross-origin request blocked."},{status:403});
  const ctx=await getAdmin(); if("response" in ctx) return ctx.response;
  let body:{action?:string;riderId?:string;status?:string;fulfilmentId?:string};
  try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
  if(body.action==="review") {
    if(!body.riderId||!["under_review","verified","rejected","suspended"].includes(body.status||"")) return NextResponse.json({error:"Invalid rider review."},{status:400});
    const {data,error}=await ctx.admin.from("rider_profiles").update({verification_status:body.status,verified_at:body.status==="verified"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",body.riderId).select("id,full_name,verification_status").single();
    if(error)return NextResponse.json({error:"Could not update rider review."},{status:500});
    return NextResponse.json({rider:data});
  }
  if(body.action==="assign") {
    if(!body.riderId||!body.fulfilmentId)return NextResponse.json({error:"Choose a rider and fulfilment."},{status:400});
    const [{data:rider,error:riderError},{data:fulfilment,error:fulfilmentError}]=await Promise.all([
      ctx.admin.from("rider_profiles").select("id,verification_status").eq("id",body.riderId).maybeSingle(),
      ctx.admin.from("fulfilments").select("id,order_id,delivery_mode,status").eq("id",body.fulfilmentId).maybeSingle()
    ]);
    if(riderError||!rider||rider.verification_status!=="verified")return NextResponse.json({error:"Only verified riders can receive assignments."},{status:409});
    if(fulfilmentError||!fulfilment)return NextResponse.json({error:"Fulfilment not found."},{status:404});
    if(!["pending","ready_for_pickup","failed","returned"].includes(fulfilment.status))return NextResponse.json({error:"This fulfilment is no longer available for rider assignment."},{status:409});
    const {data:existingAssignment,error:assignmentLookupError}=await ctx.admin.from("delivery_assignments")
      .select("id,status").eq("fulfilment_id",fulfilment.id).maybeSingle();
    if(assignmentLookupError)return NextResponse.json({error:"Could not check the current rider assignment."},{status:500});
    if(existingAssignment&&!["failed","returned"].includes(existingAssignment.status))
      return NextResponse.json({error:"This delivery already has an active or completed rider assignment."},{status:409});
    const {data:assignment,error}=await ctx.admin.from("delivery_assignments").upsert({
      fulfilment_id:fulfilment.id,rider_id:rider.id,assigned_by:ctx.user.id,status:"assigned",
      assigned_at:new Date().toISOString(),picked_up_at:null,dispatched_at:null,delivered_at:null,
      proof_of_delivery_path:null,rider_note:null,updated_at:new Date().toISOString()
    },{onConflict:"fulfilment_id"}).select("id,fulfilment_id,rider_id,status").single();
    if(error)return NextResponse.json({error:"Could not assign this delivery."},{status:500});
    const {error:updateError}=await ctx.admin.from("fulfilments").update({delivery_mode:"platform",status:"pending"}).eq("id",fulfilment.id);
    if(updateError)return NextResponse.json({error:"Assignment was saved but fulfilment mode could not be updated. Contact support."},{status:500});
    return NextResponse.json({assignment});
  }
  return NextResponse.json({error:"Unsupported delivery operation."},{status:400});
}
