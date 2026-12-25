import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function context() {
  const client = await createRequestClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user?.email_confirmed_at) return { response: NextResponse.json({ error: "Sign in with a confirmed account." }, { status: 401 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return { response: NextResponse.json({ error: "Marketplace service is not configured." }, { status: 503 }) };
  return { admin: createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } }), user };
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.admin.from("rider_profiles")
    .select("id,full_name,phone,state,city,vehicle_type,verification_status,verification_notes,verification_document_path,created_at")
    .eq("user_id", ctx.user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Could not load rider application." }, { status: 500 });
  if (!data) return NextResponse.json({ rider: null });
  const {verification_document_path:path,...safeRider}=data;
  const {data:signed}=path?await ctx.admin.storage.from("vendor-verification").createSignedUrl(path,300):{data:null};
  return NextResponse.json({ rider:{...safeRider,verification_document_url:signed?.signedUrl||null} });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "Invalid application." }, { status: 400 }); }
  const full_name = String(form.get("full_name") || "").trim().slice(0,120);
  const phone = String(form.get("phone") || "").trim().slice(0,30);
  const state = String(form.get("state") || "").trim().slice(0,80);
  const city = String(form.get("city") || "").trim().slice(0,80);
  const vehicle_type = String(form.get("vehicle_type") || "");
  const documentValue = form.get("document");
  const document = documentValue instanceof File ? documentValue : null;
  if (!full_name || !phone || !state || !city || !["motorcycle","car","van","bicycle","other"].includes(vehicle_type) || !document) {
    return NextResponse.json({ error: "Complete all fields and upload a valid identity document." }, { status: 400 });
  }
  const { data: existing, error: existingError } = await ctx.admin.from("rider_profiles").select("verification_status,verification_document_path").eq("user_id",ctx.user.id).maybeSingle();
  if (existingError) return NextResponse.json({ error: "Could not verify your existing rider application." }, { status: 500 });
  if (existing && existing.verification_status !== "rejected") return NextResponse.json({ error: "Your rider application is already on file." }, { status: 409 });
  if (document.size > 10 * 1024 * 1024 || !["image/jpeg","image/png","image/webp","application/pdf"].includes(document.type)) {
    return NextResponse.json({ error: "Identity document must be JPG, PNG, WebP or PDF up to 10 MB." }, { status: 400 });
  }
  const bytes = new Uint8Array(await document.arrayBuffer());
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  const isPdf = bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-";
  const validContent = (document.type === "image/jpeg" && isJpeg) ||
    (document.type === "image/png" && isPng) ||
    (document.type === "image/webp" && isWebp) ||
    (document.type === "application/pdf" && isPdf);
  if (!validContent) return NextResponse.json({ error: "The identity document content does not match its file type." }, { status: 400 });
  const extension = document.type === "image/jpeg" ? "jpg" : document.type === "image/png" ? "png" : document.type === "image/webp" ? "webp" : "pdf";
  const documentPath = `${ctx.user.id}/rider/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await ctx.admin.storage.from("vendor-verification")
    .upload(documentPath, document, { contentType: document.type, upsert: false });
  if (uploadError) return NextResponse.json({ error: "Could not securely store your identity document." }, { status: 500 });
  const { data, error } = await ctx.admin.from("rider_profiles").upsert({
    user_id:ctx.user.id,full_name,phone,state,city,vehicle_type,verification_status:"pending",
    verification_notes:null,verification_document_path:documentPath,verified_at:null,updated_at:new Date().toISOString()
  },{onConflict:"user_id"}).select("id,full_name,verification_status").single();
  if (error) {
    await ctx.admin.storage.from("vendor-verification").remove([documentPath]);
    return NextResponse.json({ error: "Could not submit rider application." }, { status: 500 });
  }
  if (existing?.verification_document_path && existing.verification_document_path !== documentPath) {
    const { error: cleanupError } = await ctx.admin.storage.from("vendor-verification").remove([existing.verification_document_path]);
    if (cleanupError) console.error("Rider application replaced but old private document cleanup failed.", cleanupError);
  }
  return NextResponse.json({ rider:data }, { status: 201 });
}
