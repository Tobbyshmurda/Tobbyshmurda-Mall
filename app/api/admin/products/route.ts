import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getAdminContext() {
  const requestClient = await createRequestClient();
  const { data: { user }, error } = await requestClient.auth.getUser();
  if (error || !user?.email || !user.email_confirmed_at) {
    return { response: NextResponse.json({ error: "Sign in with a confirmed admin account." }, { status: 401 }) };
  }
  const allowlist = (process.env.MALL_ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(user.email.toLowerCase())) {
    return { response: NextResponse.json({ error: "You are not authorised to manage the marketplace." }, { status: 403 }) };
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    return { response: NextResponse.json({ error: "Marketplace admin service is not configured." }, { status: 503 }) };
  }
  const admin = createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  return { admin, user };
}

export async function GET() {
  const result = await getAdminContext();
  if ("response" in result) return result.response;
  const { data, error } = await result.admin.from("products")
    .select("id,name,description,department_slug,condition,price_kobo,wholesale_price_kobo,wholesale_minimum_quantity,sale_mode,compatibility_details,food_quantity,food_unit,status,created_at,vendor_profiles(business_name,phone),categories(name),product_images(storage_path,alt_text)")
    .eq("status", "pending_review").order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Could not load products awaiting review." }, { status: 500 });
  const products = (data || []).map(product => {
    const images = Array.isArray(product.product_images) ? product.product_images : [];
    const path = images[0]?.storage_path;
    const imageUrl = path ? result.admin.storage.from("product-images").getPublicUrl(path).data.publicUrl : null;
    const { product_images: _images, ...safeProduct } = product;
    return { ...safeProduct, image_url: imageUrl };
  });
  return NextResponse.json({ products });
}

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const result = await getAdminContext();
  if ("response" in result) return result.response;
  let body: { productId?: string; status?: string; notes?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!body.productId || !["active", "rejected"].includes(body.status || "") || (body.notes !== undefined && typeof body.notes !== "string")) {
    return NextResponse.json({ error: "A product ID and valid review decision are required." }, { status: 400 });
  }
  const { data, error } = await result.admin.from("products").update({
    status: body.status,
    moderation_notes: (body.notes || "").slice(0, 1000) || null,
    reviewed_at: new Date().toISOString(),
    reviewed_by: result.user.id,
    updated_at: new Date().toISOString()
  }).eq("id", body.productId).eq("status", "pending_review").select("id,name,status,moderation_notes,reviewed_at").maybeSingle();
  if (error) return NextResponse.json({ error: "Could not update this product." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "This listing is no longer awaiting review." }, { status: 409 });
  return NextResponse.json({ product: data });
}
