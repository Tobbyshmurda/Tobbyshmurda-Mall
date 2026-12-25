"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, ImagePlus, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type User = { id: string; email?: string };
type Vendor = { id: string; business_name: string; verification_status: string };
type Category = { id: string; name: string; department_slug: string };
type ProductRow = { id:string; name:string; status:string; price_kobo:number; wholesale_price_kobo:number|null; wholesale_minimum_quantity:number|null; sale_mode:string; created_at:string; stock_quantity:number; condition:string|null; food_quantity:number|null; food_unit:string|null };

const departments = [
  ["fashion","Fashion"],["phones-tablets","Phones & tablets"],["computers","Computers"],
  ["spare-parts","Spare parts"],["foodstuffs","Foodstuffs"],["bars-restaurants","Bars & restaurants"],
  ["home-living","Home & living"],["watches-accessories","Watches & accessories"],
  ["automobiles","Automobiles"],["motorcycles","Motorcycles"]
];

export default function VendorDashboard() {
  const [user,setUser] = useState<User|null>(null);
  const [vendor,setVendor] = useState<Vendor|null>(null);
  const [loading,setLoading] = useState(true);
  const [department,setDepartment] = useState("fashion");
  const [categories,setCategories] = useState<Category[]>([]);
  const [productRows,setProductRows] = useState<ProductRow[]>([]);
  const [deletingId,setDeletingId] = useState("");
  const [categoryId,setCategoryId] = useState("");
  const [name,setName] = useState("");
  const [description,setDescription] = useState("");
  const [price,setPrice] = useState("");
  const [condition,setCondition] = useState("new");
  const [stock,setStock] = useState("1");
  const [foodQuantity,setFoodQuantity] = useState("1");
  const [foodUnit,setFoodUnit] = useState("kg");
  const [saleMode,setSaleMode] = useState("retail");
  const [wholesalePrice,setWholesalePrice] = useState("");
  const [wholesaleMinimum,setWholesaleMinimum] = useState("5");
  const [minimumOrder,setMinimumOrder] = useState("1");
  const [compatibilityType,setCompatibilityType] = useState("automobile");
  const [compatibilityBrand,setCompatibilityBrand] = useState("");
  const [compatibilityModel,setCompatibilityModel] = useState("");
  const [yearFrom,setYearFrom] = useState("");
  const [yearTo,setYearTo] = useState("");
  const [partNumber,setPartNumber] = useState("");
  const [specification,setSpecification] = useState("");
  const [imageFile,setImageFile] = useState<File|null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const isFood = department === "foodstuffs";

  useEffect(() => {
    const supabase=createClient();
    supabase.auth.getUser().then(({data}) => {
      if (data.user) setUser({id:data.user.id,email:data.user.email});
      setLoading(false);
    });
  },[]);

  useEffect(() => {
    if (!user) { setVendor(null); return; }
    const supabase=createClient();
    supabase.from("vendor_profiles").select("id,business_name,verification_status").eq("user_id",user.id).maybeSingle()
      .then(({data}) => setVendor(data as Vendor|null));
  },[user]);

  useEffect(() => {
    if (!vendor) { setProductRows([]); return; }
    const supabase=createClient();
    supabase.from("products").select("id,name,status,price_kobo,wholesale_price_kobo,wholesale_minimum_quantity,sale_mode,created_at,stock_quantity,condition,food_quantity,food_unit").eq("vendor_id",vendor.id).order("created_at",{ascending:false})
      .then(({data}) => setProductRows((data||[]) as ProductRow[]));
  },[vendor]);

  useEffect(() => {
    const supabase=createClient();
    supabase.from("categories").select("id,name,department_slug").eq("department_slug",department).eq("is_active",true).order("sort_order")
      .then(({data}) => {
        const rows=(data||[]) as Category[];
        setCategories(rows); setCategoryId(rows[0]?.id||"");
      });
  },[department]);

  async function submitProduct(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !vendor || vendor.verification_status!=="verified") return;
    if (department==="spare-parts" && yearFrom && yearTo && Number(yearFrom)>Number(yearTo)) { setError("Year to must be the same as or later than year from."); return; }
    if (!imageFile) { setError("Add at least one clear product photo."); return; }
    if (imageFile.size > 5 * 1024 * 1024) { setError("The product photo must be 5 MB or smaller."); return; }
    if (!["image/jpeg","image/png","image/webp","image/avif"].includes(imageFile.type)) { setError("Use a JPG, PNG, WebP or AVIF product photo."); return; }
    setBusy(true); setError(""); setMessage("");
    const supabase=createClient();
    let productId:string|undefined;
    let storagePath:string|undefined;
    try {
      const slugBase=name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);
      const {data:product,error:productError}=await supabase.from("products").insert({
        vendor_id:vendor.id,category_id:categoryId,department_slug:department,
        name,slug:`${slugBase}-${crypto.randomUUID().slice(0,8)}`,description,
        condition:isFood?null:condition,price_kobo:Math.round(Number(price)*100),
        stock_quantity:Math.max(0,Math.floor(Number(stock))),
        food_quantity:isFood?Number(foodQuantity):null,food_unit:isFood?foodUnit:null,
        sale_mode:saleMode,minimum_order_quantity:Number(minimumOrder),
        wholesale_price_kobo:saleMode==="both"?Math.round(Number(wholesalePrice)*100):null,
        wholesale_minimum_quantity:saleMode==="both"?Number(wholesaleMinimum):null,
        compatibility_details:department==="spare-parts"?{type:compatibilityType,brand:compatibilityBrand.trim(),model:compatibilityModel.trim(),year_from:yearFrom?Number(yearFrom):null,year_to:yearTo?Number(yearTo):null,part_number:partNumber.trim()||null,specification:specification.trim()||null}:null,status:"draft"
      }).select("id").single();
      if (productError) throw productError;
      productId=product.id;
      const extension=imageFile.name.split(".").pop()?.toLowerCase()||"jpg";
      storagePath=`${user.id}/${product.id}/${crypto.randomUUID()}.${extension}`;
      const {error:uploadError}=await supabase.storage.from("product-images").upload(storagePath,imageFile,{contentType:imageFile.type,upsert:false});
      if (uploadError) throw uploadError;
      const {error:imageError}=await supabase.from("product_images").insert({product_id:product.id,storage_path:storagePath,alt_text:name,sort_order:0});
      if (imageError) throw imageError;
      const {error:reviewError}=await supabase.from("products").update({status:"pending_review"}).eq("id",product.id);
      if (reviewError) throw reviewError;
      setMessage("Product submitted for review. It will appear in the public catalogue only after the marketplace team approves it.");
      const {data:updatedProducts}=await supabase.from("products").select("id,name,status,price_kobo,wholesale_price_kobo,wholesale_minimum_quantity,sale_mode,created_at,stock_quantity,condition,food_quantity,food_unit").eq("vendor_id",vendor.id).order("created_at",{ascending:false});
      setProductRows((updatedProducts||[]) as ProductRow[]);
      setName("");setDescription("");setPrice("");setStock("1");setFoodQuantity("1");setWholesalePrice("");setWholesaleMinimum("5");setCompatibilityBrand("");setCompatibilityModel("");setYearFrom("");setYearTo("");setPartNumber("");setSpecification("");setImageFile(null);
      const input=document.getElementById("vendor-product-photo") as HTMLInputElement|null;
      if(input) input.value="";
    } catch(e) {
      if (storagePath) await supabase.storage.from("product-images").remove([storagePath]);
      if (productId) await supabase.from("products").delete().eq("id",productId);
      setError(e instanceof Error?e.message:"We couldn't submit this product.");
    } finally { setBusy(false); }
  }

  async function deleteDraft(productId:string) {
    if (!vendor) return;
    setDeletingId(productId);setError("");
    const supabase=createClient();
    const {error:deleteError}=await supabase.from("products").delete().eq("id",productId).eq("vendor_id",vendor.id);
    if (deleteError) setError(deleteError.message);
    else setProductRows(rows=>rows.filter(row=>row.id!==productId));
    setDeletingId("");
  }

  if (loading) return <main className="vendor-page"><p>Loading your seller account...</p></main>;

  return <main className="vendor-page">
    <header className="vendor-top"><Link href="/"><ArrowLeft size={16}/> Back to the mall</Link><span>tobbyshmurda<span>mall.</span></span></header>
    <section className="vendor-wrap">
      <div className="vendor-heading"><div className="vendor-kicker"><Store size={15}/> SELLER STUDIO</div><h1>Your store.<br/><em>Your next sale.</em></h1><p>Manage your marketplace journey and submit products for approval.</p></div>
      {!user ? <div className="vendor-card"><h2>Sign in to continue</h2><p>You need a Mall customer account before you can manage a seller profile.</p><Link className="vendor-primary" href="/account">Open your account <span>→</span></Link></div>
      : !vendor ? <div className="vendor-card"><h2>No vendor application found</h2><p>Apply to become a seller first. All vendors are reviewed before they can publish products.</p><Link className="vendor-primary" href="/account">Apply to become a vendor <span>→</span></Link></div>
      : vendor.verification_status!=="verified" ? <div className="vendor-card vendor-pending"><BadgeCheck size={24}/><h2>Vendor verification: {vendor.verification_status.replace("_"," ")}</h2><p>Your application for <b>{vendor.business_name}</b> is on file. You can submit products after the marketplace team verifies your seller account.</p><Link href="/account">View account details</Link></div>
      : <div className="vendor-card">
        <div className="vendor-welcome"><div><small>VERIFIED STORE</small><h2>{vendor.business_name}</h2></div><div className="vendor-dashboard-links"><Link className="vendor-status-link" href="/vendor/orders">Manage orders →</Link><Link className="vendor-status-link" href="/vendor/fitment-requests">Fitment enquiries →</Link></div><BadgeCheck size={25}/></div>
        {message&&<div className="vendor-message">{message}</div>}{error&&<div className="vendor-error">{error}</div>}
        <h3>Submit a product</h3><p className="vendor-form-intro">New submissions enter review first. Only approved products appear in the public marketplace.</p>
        <form className="vendor-form" onSubmit={submitProduct}>
          <label>Department<select value={department} onChange={e=>setDepartment(e.target.value)}>{departments.map(([slug,label])=><option key={slug} value={slug}>{label}</option>)}</select></label>
          <label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Product name<input required minLength={3} value={name} onChange={e=>setName(e.target.value)} placeholder="Enter a clear product name"/></label>
          <label>Description<textarea required minLength={10} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describe condition, specifications, size, compatibility or key details."/></label>
          {department==="spare-parts"&&<div className="vendor-compatibility"><b>Part compatibility</b><p>Help buyers confirm that this part fits their vehicle or device.</p><div className="vendor-two"><label>Compatible with<select value={compatibilityType} onChange={e=>setCompatibilityType(e.target.value)}><option value="automobile">Automobile</option><option value="motorcycle">Motorcycle</option><option value="phone">Phone</option><option value="computer">Computer</option><option value="equipment">Equipment</option><option value="other">Other</option></select></label><label>Brand / make<input required value={compatibilityBrand} onChange={e=>setCompatibilityBrand(e.target.value)} placeholder="e.g. Toyota, Samsung"/></label></div><div className="vendor-two"><label>Model<input required value={compatibilityModel} onChange={e=>setCompatibilityModel(e.target.value)} placeholder="e.g. Corolla, Galaxy S"/></label><label>Part number <small>(optional)</small><input value={partNumber} onChange={e=>setPartNumber(e.target.value)} placeholder="OEM / reference number"/></label></div><div className="vendor-two"><label>Year from <small>(optional)</small><input type="number" min="1900" max="2100" value={yearFrom} onChange={e=>setYearFrom(e.target.value)} placeholder="e.g. 2012"/></label><label>Year to <small>(optional)</small><input type="number" min="1900" max="2100" value={yearTo} onChange={e=>setYearTo(e.target.value)} placeholder="e.g. 2017"/></label></div><label>Engine / device specification <small>(optional)</small><input value={specification} onChange={e=>setSpecification(e.target.value)} placeholder="Engine size, chipset, generation, etc."/></label></div>}
          <label>{saleMode==="wholesale"?"Wholesale price (₦)":saleMode==="both"?"Retail price (₦)":"Price (₦)"}<input required type="number" min="1" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} placeholder="e.g. 25000"/></label>
          {isFood ? <><div className="vendor-two">
            <label>Quantity per listing<input required type="number" min="0.001" step="0.001" value={foodQuantity} onChange={e=>setFoodQuantity(e.target.value)}/></label>
            <label>Unit<select value={foodUnit} onChange={e=>setFoodUnit(e.target.value)}>{["kg","basket","crate","bag","50kg bag","carton","piece","litre","paint bucket"].map(u=><option key={u}>{u}</option>)}</select></label>
          </div><label>Available stock (number of sale units)<input required type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)}/></label></> : <div className="vendor-two">
            <label>Product condition<select value={condition} onChange={e=>setCondition(e.target.value)}><option value="new">New</option><option value="fairly_used">Fairly Used</option></select></label>
            <label>Stock quantity<input required type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)}/></label>
          </div>}
          <div className="vendor-two">
            <label>Sales mode<select value={saleMode} onChange={e=>setSaleMode(e.target.value)}><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="both">Retail & wholesale</option></select></label>
            <label>{saleMode==="wholesale"?"Minimum wholesale order quantity":"Minimum retail order quantity"}<input required type="number" min="0.001" step="0.001" value={minimumOrder} onChange={e=>setMinimumOrder(e.target.value)}/></label>
          </div>
          {saleMode==="both"&&<div className="vendor-two"><label>Wholesale price (₦)<input required type="number" min="1" step="0.01" value={wholesalePrice} onChange={e=>setWholesalePrice(e.target.value)} placeholder="Wholesale unit price"/></label><label>Minimum wholesale quantity<input required type="number" min="0.001" step="0.001" value={wholesaleMinimum} onChange={e=>setWholesaleMinimum(e.target.value)}/></label></div> }
          <label className="vendor-photo-label">Product photo<input id="vendor-product-photo" required type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&file.size>5*1024*1024){setImageFile(null);setError("The product photo must be 5 MB or smaller.");e.target.value="";return;}if(file&&!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)){setImageFile(null);setError("Use a JPG, PNG, WebP or AVIF product photo.");e.target.value="";return;}setError("");setImageFile(file);}}/><small><ImagePlus size={14}/> JPG, PNG, WebP or AVIF · max 5 MB</small></label>
          <button className="vendor-primary" disabled={busy||!categoryId}>{busy?"Submitting product...":"Submit for review"} <span>→</span></button>
        </form>
        <div className="vendor-listings"><div className="vendor-listings-head"><h3>Your listings</h3><span>{productRows.length} total</span></div>{productRows.length===0?<p className="vendor-list-empty">Your submitted products will appear here.</p>:productRows.map(product=><div className="vendor-list-row" key={product.id}><div><b>{product.name}</b><small>{product.food_quantity?`${product.food_quantity} ${product.food_unit} · `:""}{product.sale_mode==="wholesale"?"Wholesale ":""}₦{(product.price_kobo/100).toLocaleString("en-NG")}{product.wholesale_price_kobo?" · Wholesale ₦"+(product.wholesale_price_kobo/100).toLocaleString("en-NG")+" from "+product.wholesale_minimum_quantity:""} · {new Date(product.created_at).toLocaleDateString("en-NG")}</small></div><span className={"vendor-product-status status-"+product.status}>{product.status.replace("_"," ")}</span>{["draft","rejected"].includes(product.status)&&<button disabled={!!deletingId} onClick={()=>deleteDraft(product.id)}>{deletingId===product.id?"Deleting...":"Delete draft"}</button>}</div>)}</div>
      </div>}
    </section>
    <footer className="vendor-footer">Tobbyshmurda Mall · Seller Studio</footer>
  </main>;
}
