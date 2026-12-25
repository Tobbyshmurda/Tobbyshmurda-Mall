import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getAdminClient() {
  const requestClient = await createRequestClient();
  const { data: { user }, error } = await requestClient.auth.getUser();
  if (error || !user?.email || !user.email_confirmed_at) {
    return { response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  }

  const allowedEmails = (process.env.MALL_ADMIN_EMAILS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!allowedEmails.includes(user.email.toLowerCase())) {
    return { response: NextResponse.json({ error: "You are not authorised to manage the marketplace." }, { status: 403 }) };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    return { response: NextResponse.json({ error: "Marketplace admin service is not configured." }, { status: 503 }) };
  }

  const admin = createSupabaseClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  return { admin };
}

export async function GET() {
  const result = await getAdminClient();
  if ("response" in result) return result.response;

  const { data, error } = await result.admin
    .from("vendor_profiles")
    .select("id,business_name,business_type,phone,state,city,address,verification_status,verification_notes,verification_document_path,verification_document_name,created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Could not load vendor applications." }, { status: 500 });
  const vendors = await Promise.all((data || []).map(async vendor => {
    const { verification_document_path: documentPath, ...safeVendor } = vendor;
    if (!documentPath) return { ...safeVendor, verification_document_url: null };
    const { data: signed } = await result.admin.storage.from("vendor-verification").createSignedUrl(documentPath, 300);
    return { ...safeVendor, verification_document_url: signed?.signedUrl || null };
  }));
  return NextResponse.json({ vendors });
}

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }

  const result = await getAdminClient();
  if ("response" in result) return result.response;

  let body: { vendorId?: string; status?: string; notes?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  const allowedStatuses = ["under_review", "verified", "rejected", "suspended"];
  if (!body.vendorId || !allowedStatuses.includes(body.status || "") || (body.notes !== undefined && typeof body.notes !== "string")) {
    return NextResponse.json({ error: "A vendor ID and valid review status are required." }, { status: 400 });
  }

  const { data, error } = await result.admin
    .from("vendor_profiles")
    .update({
      verification_status: body.status,
      verification_notes: (body.notes || "").slice(0, 1000) || null,
      verified_at: body.status === "verified" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString()
    })
    .eq("id", body.vendorId)
    .select("id,business_name,verification_status,verified_at,verification_notes")
    .single();

  if (error) return NextResponse.json({ error: "Could not update this vendor application." }, { status: 500 });
  return NextResponse.json({ vendor: data });
}
