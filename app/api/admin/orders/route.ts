import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createRequestClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestClient = await createRequestClient();
  const { data: { user }, error: authError } = await requestClient.auth.getUser();
  if (authError || !user?.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Sign in with a confirmed admin account." }, { status: 401 });
  }
  const allowlist = (process.env.MALL_ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(user.email.toLowerCase())) {
    return NextResponse.json({ error: "You are not authorised to manage the marketplace." }, { status: 403 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return NextResponse.json({ error: "Marketplace admin service is not configured." }, { status: 503 });

  const admin = createSupabaseClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.from("orders")
    .select("id,order_number,customer_id,delivery_address,subtotal_kobo,delivery_fee_kobo,platform_fee_kobo,total_kobo,status,created_at,order_items(product_name_snapshot,quantity,unit_price_kobo,line_total_kobo,vendor_profiles(business_name)),payments(provider,provider_reference,status,amount_kobo,verified_at,refunds(id,provider_refund_reference,status,amount_kobo,reason)),fulfilments(id,delivery_mode,status,carrier_name,tracking_reference,proof_of_delivery_path,dispatched_at,delivered_at,vendor_profiles(business_name))")
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Could not load marketplace orders." }, { status: 500 });
  const orders = await Promise.all((data || []).map(async order => ({
    ...order,
    fulfilments: await Promise.all((order.fulfilments || []).map(async fulfilment => {
      let proof_url: string | null = null;
      if (fulfilment.proof_of_delivery_path) {
        const { data: signed } = await admin.storage.from("delivery-proofs")
          .createSignedUrl(fulfilment.proof_of_delivery_path, 300);
        proof_url = signed?.signedUrl || null;
      }
      return { ...fulfilment, proof_url };
    }))
  })));
  return NextResponse.json({ orders });
}
