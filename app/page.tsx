"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowRight, BadgeCheck, ChevronDown, ChevronRight, Heart, MapPin,
  Menu, PackageSearch, Search, ShoppingBag, ShoppingCart, SlidersHorizontal,
  Sparkles, Store, Truck, UserRound, X, Zap, Utensils, Wrench, Apple,
  Shirt, Laptop, House, Watch, Bike, CarFront, Plus, Handshake, Warehouse
} from "lucide-react";

type Product = {
  id: string; name: string; category: string; subcategory: string; condition: "New" | "Fairly used" | null;
  price: number; oldPrice?: number; rating: number; reviews: number; image: string; location: string; tag?: string; foodQuantity?: number; foodUnit?: string; wholesalePrice?: number; wholesaleMinimum?: number; saleMode?: string; compatibility?: string;
};

const products: Product[] = [
  { id:"1",name:"Classic leather penny loafers",category:"Fashion",subcategory:"Loafers",condition:"New",price:48500,oldPrice:62000,rating:4.8,reviews:124,image:"https://images.unsplash.com/photo-1531310197839-ccf54634509e?w=800&q=85",location:"Lagos",tag:"Bestseller" },
  { id:"2",name:"Minimal suede penny loafers",category:"Fashion",subcategory:"Loafers",condition:"New",price:39500,rating:4.7,reviews:86,image:"https://images.unsplash.com/photo-1614252369475-531akwa4f3?w=800&q=85",location:"Abuja" },
  { id:"3",name:"Premium black tassel loafers",category:"Fashion",subcategory:"Loafers",condition:"Fairly used",price:22000,rating:4.6,reviews:32,image:"https://images.unsplash.com/photo-1614252369475-531akwa4f3?w=800&q=85",location:"Enugu",tag:"Great condition" },
  { id:"4",name:"Everyday white sneakers",category:"Fashion",subcategory:"Sneakers",condition:"New",price:42000,rating:4.9,reviews:203,image:"https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=85",location:"Lagos" },
  { id:"5",name:"Structured everyday handbag",category:"Fashion",subcategory:"Bags",condition:"New",price:36500,rating:4.7,reviews:65,image:"https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=800&q=85",location:"Port Harcourt" },
  { id:"6",name:"Apple iPhone 13 128GB",category:"Phones & tablets",subcategory:"Smartphones",condition:"Fairly used",price:385000,rating:4.6,reviews:91,image:"https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800&q=85",location:"Lagos",tag:"Verified seller" },
  { id:"7",name:"15-inch performance laptop",category:"Computers",subcategory:"Laptops",condition:"New",price:895000,rating:4.8,reviews:47,image:"https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800&q=85",location:"Abuja" },
  { id:"8",name:"Replacement smartphone display",category:"Spare parts",subcategory:"Phone screens",condition:"New",price:28500,rating:4.5,reviews:18,image:"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&q=85",location:"Onitsha",tag:"Hard to find" },
  { id:"9",name:"Laptop replacement battery",category:"Spare parts",subcategory:"Laptop batteries",condition:"New",price:45000,rating:4.4,reviews:21,image:"https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&q=85",location:"Lagos" },
  { id:"10",name:"Fresh tomatoes — 1 basket",category:"Foodstuffs",subcategory:"Vegetables",condition:null,foodQuantity:1,foodUnit:"basket",price:28000,rating:4.7,reviews:54,image:"https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=800&q=85",location:"Enugu" },
  { id:"11",name:"Premium long-grain rice — 50kg",category:"Foodstuffs",subcategory:"Grains",condition:null,foodQuantity:50,foodUnit:"kg",price:78000,rating:4.8,reviews:112,image:"https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&q=85",location:"Abuja" },
  { id:"12",name:"Assorted meat pepper soup",category:"Bars & restaurants",subcategory:"Meals",condition:"New",price:8500,rating:4.9,reviews:76,image:"https://images.unsplash.com/photo-1547592180-85f173990554?w=800&q=85",location:"Enugu",tag:"Order now" }
];

const departments = [
  { name:"Fashion", detail:"Clothing, shoes, bags & accessories", icon:Shirt },
  { name:"Phones & tablets", detail:"Smartphones and mobile devices", icon:ShoppingBag },
  { name:"Computers", detail:"Laptops, desktops and accessories", icon:Laptop },
  { name:"Spare parts", detail:"Phone, laptop, auto & motorcycle", icon:Wrench },
  { name:"Foodstuffs", detail:"Fresh produce, grains and groceries", icon:Apple },
  { name:"Bars & restaurants", detail:"Menus, meals, drinks and delivery", icon:Utensils },
  { name:"Home & living", detail:"Furniture, appliances and decor", icon:House },
  { name:"Watches & accessories", detail:"Watches, jewellery and more", icon:Watch },
  { name:"Automobiles", detail:"Vehicle parts and accessories", icon:CarFront },
  { name:"Motorcycles", detail:"Motorcycle parts and accessories", icon:Bike }
];

const money = (n:number) => "₦" + n.toLocaleString("en-NG");

export default function HomePage() {
  const [query,setQuery] = useState("");
  const [department,setDepartment] = useState("All products");
  const [condition,setCondition] = useState("All");
  const [selected,setSelected] = useState<Product|null>(null);
  const [cart,setCart] = useState<string[]>([]);
  const [saved,setSaved] = useState<string[]>([]);
  const [showSavedOnly,setShowSavedOnly] = useState(false);
  const [showDepartments,setShowDepartments] = useState(false);
  const [notice,setNotice] = useState("");
  const [catalogue,setCatalogue] = useState<Product[]>([]);
  const [catalogueStatus,setCatalogueStatus] = useState<"loading"|"disconnected"|"error"|"empty"|"loaded">("loading");
  const [shoppingStateReady,setShoppingStateReady] = useState(false);
  const [fitmentVehicleType,setFitmentVehicleType] = useState("automobile");
  const [fitmentMake,setFitmentMake] = useState("");
  const [fitmentModel,setFitmentModel] = useState("");
  const [fitmentYear,setFitmentYear] = useState("");
  const [fitmentVariant,setFitmentVariant] = useState("");
  const [fitmentPartNumber,setFitmentPartNumber] = useState("");
  const [fitmentMessage,setFitmentMessage] = useState("");
  const [fitmentBusy,setFitmentBusy] = useState(false);
  const [fitmentNotice,setFitmentNotice] = useState("");

  useEffect(() => {
    try {
      const storedCart = localStorage.getItem("tobbyshmurda-mall-cart");
      const storedSaved = localStorage.getItem("tobbyshmurda-mall-saved");
      if (storedCart) {
        const parsed = JSON.parse(storedCart);
        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) setCart(parsed);
      }
      if (storedSaved) {
        const parsed = JSON.parse(storedSaved);
        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) setSaved(parsed);
      }
    } catch {
      localStorage.removeItem("tobbyshmurda-mall-cart");
      localStorage.removeItem("tobbyshmurda-mall-saved");
    } finally {
      setShoppingStateReady(true);
    }
  }, []);

  useEffect(() => {
    if (!shoppingStateReady) return;
    localStorage.setItem("tobbyshmurda-mall-cart", JSON.stringify(cart));
    localStorage.setItem("tobbyshmurda-mall-saved", JSON.stringify(saved));
  }, [cart, saved, shoppingStateReady]);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) { setCatalogueStatus("disconnected"); return; }
    let active = true;
    async function loadCatalogue() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.from("products")
          .select("id,name,department_slug,condition,price_kobo,wholesale_price_kobo,wholesale_minimum_quantity,sale_mode,compatibility_details,food_quantity,food_unit,categories(name),product_images(storage_path,sort_order)")
          .eq("status", "active").order("created_at", { ascending: false }).limit(60);
        if (!active) return;
        if (error) { console.error("Mall catalogue query failed", error); setCatalogueStatus("error"); return; }
        if (!data || data.length === 0) { setCatalogue([]); setCatalogueStatus("empty"); return; }
        const mapped: Product[] = data.map((row: any) => {
          const departmentName = departments.find(d => d.name.toLowerCase().replace(/ & /g, "-").replace(/ /g, "-") === row.department_slug)?.name
            || ({ "phones-tablets": "Phones & tablets", "bars-restaurants": "Bars & restaurants", "home-living": "Home & living", "watches-accessories": "Watches & accessories" } as Record<string,string>)[row.department_slug]
            || row.department_slug;
          const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
          const images = [...(row.product_images || [])].sort((a: any,b: any) => a.sort_order - b.sort_order);
          const imagePath = images[0]?.storage_path;
          const image = imagePath ? supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl : "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80";
          return {
            id: row.id, name: row.name, category: departmentName, subcategory: category?.name || "General",
            condition: row.condition === "new" ? "New" : row.condition === "fairly_used" ? "Fairly used" : null,
            price: Math.round(Number(row.price_kobo) / 100), rating: 0, reviews: 0, image, location: "Nigeria",
            foodQuantity: row.food_quantity == null ? undefined : Number(row.food_quantity), foodUnit: row.food_unit || undefined,
            wholesalePrice: row.wholesale_price_kobo == null ? undefined : Math.round(Number(row.wholesale_price_kobo)/100),
            wholesaleMinimum: row.wholesale_minimum_quantity == null ? undefined : Number(row.wholesale_minimum_quantity), saleMode: row.sale_mode,
            compatibility: row.compatibility_details ? [row.compatibility_details.brand,row.compatibility_details.model,row.compatibility_details.year_from&&row.compatibility_details.year_to?`(${row.compatibility_details.year_from}-${row.compatibility_details.year_to})`:null].filter(Boolean).join(" ") : undefined
          };
        });
        setCatalogue(mapped); setCatalogueStatus("loaded");
      } catch (e) { console.error("Mall catalogue could not be loaded", e); if (active) setCatalogueStatus("error"); }
    }
    loadCatalogue();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => catalogue.filter(p =>
    (!showSavedOnly || saved.includes(p.id)) &&
    (department === "All products" || p.category === department) &&
    (condition === "All" || p.condition === condition) &&
    (query.trim() === "" || [p.name,p.category,p.subcategory].join(" ").toLowerCase().includes(query.toLowerCase()))
  ),[catalogue,department,condition,query,showSavedOnly,saved]);

  const suggestions = useMemo(() => {
    if (!selected) return [];
    return catalogue.filter(p => p.id !== selected.id && p.category === selected.category && p.subcategory === selected.subcategory);
  },[catalogue,selected]);

  async function submitFitment(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || catalogueStatus !== "loaded") return;
    setFitmentBusy(true); setFitmentNotice("");
    try {
      const response = await fetch("/api/fitment-requests", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({productId:selected.id,vehicleType:fitmentVehicleType,make:fitmentMake,model:fitmentModel,modelYear:fitmentYear,engineOrVariant:fitmentVariant,partNumber:fitmentPartNumber,message:fitmentMessage})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not submit your enquiry.");
      setFitmentNotice("Your fitment enquiry has been sent to the verified seller.");
      setFitmentVehicleType("automobile");setFitmentMake("");setFitmentModel("");setFitmentYear("");setFitmentVariant("");setFitmentPartNumber("");setFitmentMessage("");
    } catch(e) { setFitmentNotice(e instanceof Error?e.message:"Could not submit your enquiry."); }
    finally { setFitmentBusy(false); }
  }

  function addToCart(id:string) {
    setCart(current => [...current,id]);
    setNotice("Added to your cart");
    window.setTimeout(()=>setNotice(""),2200);
  }

  function viewSavedItems() {
    if (!saved.length) { setNotice("You have not saved any products yet."); return; }
    setDepartment("All products"); setCondition("All"); setQuery(""); setShowSavedOnly(true);
    document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"});
  }

  function chooseDepartment(name:string) {
    setShowSavedOnly(false);
    setDepartment(name);
    setCondition("All");
    setShowDepartments(false);
    window.scrollTo({top:520,behavior:"smooth"});
  }

  return (
    <main>
      <div className="announcement"><span>Welcome to a smarter way to shop</span><span className="announcement-right">Nigeria-wide shopping · More value, more choice <ArrowRight size={13}/></span></div>
      <header className="site-header">
        <div className="header-main wrap">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={()=>setShowDepartments(!showDepartments)}><Menu/></button>
          <a className="brand" href="/" aria-label="Tobbyshmurda Mall home"><span className="brand-mark">T</span><span className="brand-name">tobbyshmurda<span className="brand-accent">mall.</span><small>EVERYTHING. ALL IN ONE PLACE.</small></span></a>
          <div className="search-box"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search products, brands, categories, spare parts..."/><button onClick={()=>document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"})}>Search</button></div>
          <div className="header-actions">
            <a className="header-action account-action" href="/account" aria-label="Sign in or create account"><UserRound/><span>Sign in</span></a>
            <button className="header-action" aria-label={`Saved items, ${saved.length}`} onClick={viewSavedItems}><Heart/><span>Saved</span><b>{saved.length || ""}</b></button>
            <button className="header-action cart-action" aria-label={`Shopping cart, ${cart.length} items`} onClick={()=>{window.location.href="/checkout"}}><ShoppingCart/><span>Cart</span><b>{cart.length}</b></button>
          </div>
        </div>
        <nav className="nav-bar"><div className="wrap nav-inner">
          <button className="all-departments" onClick={()=>setShowDepartments(!showDepartments)}><Menu size={17}/> All departments <ChevronDown size={14}/></button>
          <a href="#new">New arrivals</a><button onClick={()=>{setCondition("New");setDepartment("All products")}}>New products</button><button onClick={()=>{setCondition("Fairly used");setDepartment("All products")}}>Fairly used</button><a href="#spare-parts">Spare parts</a><a href="#food">Food & groceries</a><a href="#hospitality">Bars & restaurants</a><a href="#supply-network">Farm & wholesale</a><span className="nav-promo"><Zap size={14}/> Great finds. Better prices.</span>
        </div></nav>
        {showDepartments && <div className="department-popover wrap"><div className="popover-heading">Shop by department <button onClick={()=>setShowDepartments(false)}><X size={17}/></button></div><div className="department-menu">{departments.map(d=><button key={d.name} onClick={()=>chooseDepartment(d.name)}><d.icon size={19}/><span>{d.name}<small>{d.detail}</small></span><ChevronRight size={15}/></button>)}</div></div>}
      </header>

      <nav className="mobile-quick-nav" aria-label="Quick navigation">
        <a href="/" aria-label="Home"><Store/><span>Home</span></a>
        <button onClick={()=>setShowDepartments(!showDepartments)} aria-label="Browse categories"><Menu/><span>Categories</span></button>
        <a href="/account" aria-label="Sign in or account"><UserRound/><span>Account</span></a>
        <button onClick={viewSavedItems} aria-label="Saved items"><Heart/><span>Saved</span>{saved.length>0&&<b>{saved.length}</b>}</button>
        <a href="/checkout" aria-label="Shopping cart"><ShoppingCart/><span>Cart</span>{cart.length>0&&<b>{cart.length}</b>}</a>
      </nav>

      <section className="hero wrap">
        <div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> THE MARKETPLACE THAT GETS YOU</div><h1>Good finds.<br/><em>Great living.</em></h1><p>From everyday essentials to hard-to-find parts, fresh food and your favourite meals. Discover it all in one place.</p><div className="hero-buttons"><button className="button-primary" onClick={()=>document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"})}>Explore the mall <ArrowRight size={17}/></button><button className="button-quiet" onClick={()=>{setCondition("Fairly used");document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"})}}>Shop fairly used</button></div><div className="hero-trust"><span><BadgeCheck size={16}/> Verified sellers</span><span><Truck size={16}/> Flexible delivery</span><span><PackageSearch size={16}/> More ways to find</span></div></div>
        <div className="hero-visual"><div className="hero-photo"></div><div className="hero-float float-top"><span className="float-icon"><Store size={17}/></span><span><b>One mall, many stores</b><small>Discover trusted vendors</small></span></div><div className="hero-float float-bottom"><span className="float-icon orange"><Zap size={17}/></span><span><b>Find the hard-to-find</b><small>Parts, produce and more</small></span></div><div className="hero-stamp">YOUR<br/>MALL.<br/><b>YOUR WAY.</b></div></div>
      </section>

      <section className="trust-strip"><div className="wrap trust-grid"><div><BadgeCheck/><span><b>Verified vendors</b><small>Shop with more confidence</small></span></div><div><Truck/><span><b>Flexible delivery</b><small>Delivery or seller dispatch</small></span></div><div><PackageSearch/><span><b>Hard-to-find parts</b><small>Search specialist listings</small></span></div><div><ShoppingBag/><span><b>One easy checkout</b><small>Your marketplace, simplified</small></span></div></div></section>

      <section className="section wrap"><div className="section-heading"><div><div className="eyebrow">FIND YOUR SOMETHING</div><h2>Shop by department</h2><p>Explore the things you need, all under one roof.</p></div><button className="text-link" onClick={()=>{setDepartment("All products");setCondition("All");setShowSavedOnly(false)}}>View all products <ArrowRight size={16}/></button></div><div className="department-grid">{departments.map((d,i)=><button className="department-card" key={d.name} onClick={()=>chooseDepartment(d.name)}><span className={"department-icon tone-"+(i%5)}><d.icon size={22}/></span><span><b>{d.name}</b><small>{d.detail}</small></span><ChevronRight size={16}/></button>)}</div></section>

      <section className="feature-banners wrap">
        <button className="feature-card feature-new" onClick={()=>{setCondition("New");setDepartment("All products");document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"})}}><span className="feature-kicker">FRESH FINDS</span><b>New products,<br/>new possibilities.</b><span className="feature-link">Shop new <ArrowRight size={15}/></span></button>
        <button className="feature-card feature-used" onClick={()=>{setCondition("Fairly used");setDepartment("All products");document.getElementById("catalogue")?.scrollIntoView({behavior:"smooth"})}}><span className="feature-kicker">MORE VALUE FOR LESS</span><b>Good things deserve<br/>another round.</b><span className="feature-link">Explore fairly used <ArrowRight size={15}/></span></button>
        <button className="feature-card feature-parts" onClick={()=>chooseDepartment("Spare parts")}><span className="feature-kicker">FOR THE FIXERS & BUILDERS</span><b>The part you need.<br/>The search ends here.</b><span className="feature-link">Find spare parts <ArrowRight size={15}/></span></button>
      </section>

      <section className="section catalogue-section" id="catalogue"><div className="wrap">
        <div className="section-heading"><div><div className="eyebrow">A GOOD PLACE TO START</div><h2>Explore the marketplace</h2><p>Relevant finds, selected for easy discovery.</p></div><div className="catalogue-count">{filtered.length} products shown · {catalogueStatus === "loading" ? "Connecting catalogue" : catalogueStatus === "loaded" ? "Live listings" : catalogueStatus === "empty" ? "No listings yet" : "Catalogue unavailable"}</div></div>
        <div className="filter-row"><div className="filter-tabs">{["All","New","Fairly used"].map(c=><button key={c} className={condition===c?"active":""} onClick={()=>setCondition(c)}>{c==="All"?"All products":c}</button>)}</div><label className="category-select"><SlidersHorizontal size={16}/><select value={department} onChange={e=>setDepartment(e.target.value)}><option>All products</option>{departments.map(d=><option key={d.name}>{d.name}</option>)}</select></label></div>
        {filtered.length ? <div className="product-grid">{filtered.map(p=><article className="product-card" key={p.id}><button className="product-image" onClick={()=>setSelected(p)}><img src={p.image} alt={p.name}/>{p.tag&&<span className="product-tag">{p.tag}</span>}{p.condition && <span className={"condition-tag "+(p.condition==="New"?"is-new":"is-used")}>{p.condition}</span>}{!p.condition && p.foodUnit && <span className="condition-tag is-new">By quantity</span>}</button><button className={"save-button "+(saved.includes(p.id)?"saved":"")} aria-label="Save product" onClick={()=>setSaved(s=>s.includes(p.id)?s.filter(x=>x!==p.id):[...s,p.id])}><Heart size={17} fill={saved.includes(p.id)?"currentColor":"none"}/></button><div className="product-info"><small className="product-category">{p.category} · {p.subcategory}</small><button className="product-name" onClick={()=>setSelected(p)}>{p.name}</button><div className="product-rating">{p.reviews ? <>★ <b>{p.rating}</b> <span>({p.reviews})</span></> : <span>No reviews yet</span>}</div><div className="product-bottom"><b>{p.saleMode==="wholesale"?"Wholesale "+money(p.price):money(p.price)}</b><button aria-label="Add to cart" onClick={()=>addToCart(p.id)}><Plus size={17}/></button></div>{p.wholesalePrice && <div className="product-wholesale">Wholesale {money(p.wholesalePrice)} · min. {p.wholesaleMinimum}</div>}<div className="product-location"><MapPin size={12}/>{p.foodQuantity ? `${p.foodQuantity} ${p.foodUnit} · ` : ""}{p.location}</div></div></article>)}</div> : <div className="empty-state"><PackageSearch size={32}/><b>{showSavedOnly ? "Your saved products" : catalogueStatus === "loading" ? "Connecting to the live catalogue…" : catalogueStatus === "loaded" || catalogueStatus === "empty" ? "No matching live listings" : catalogueStatus === "error" ? "We could not load the live catalogue" : "Catalogue connection is not configured"}</b><span>{showSavedOnly ? "Save products with the heart icon and they will appear here." : catalogueStatus === "loading" ? "Please wait while approved seller listings load." : catalogueStatus === "loaded" || catalogueStatus === "empty" ? "There are currently no approved listings matching these filters." : catalogueStatus === "error" ? "The marketplace could not retrieve listings. Check the preview database connection and catalogue permissions." : "This preview is missing its public Supabase project URL or publishable key. Configure both in Cloudflare Preview build variables, then rebuild the preview."}</span><button onClick={()=>{setQuery("");setDepartment("All products");setCondition("All");setShowSavedOnly(false)}}>Clear filters</button></div>}
      </div></section>

      <section className="special-section wrap" id="spare-parts"><div className="special-copy"><div className="eyebrow">A MARKETPLACE WITH A PURPOSE</div><h2>For the part you need, not just the things you see.</h2><p>Find phone screens, laptop components, vehicle parts and specialist hardware. Can't find it? Post a request and let relevant sellers come to you.</p><button className="button-primary" onClick={()=>chooseDepartment("Spare parts")}>Explore spare parts <ArrowRight size={17}/></button></div><div className="special-visual"><div className="part-orbit orbit-one"></div><div className="part-orbit orbit-two"></div><div className="part-chip"><Wrench size={46}/><span>PARTS & COMPONENTS</span></div><div className="part-note"><BadgeCheck size={16}/> Compatibility-focused listings</div></div></section>

      <section className="section wrap" id="food"><div className="split-heading"><div><div className="eyebrow">FROM MARKET TO YOUR DOOR</div><h2>Fresh food. Fair quantities.</h2><p>Buy by basket, bag, crate, kilogram or the unit that makes sense.</p></div><button className="button-outline" onClick={()=>chooseDepartment("Foodstuffs")}>Shop foodstuffs <ArrowRight size={16}/></button></div><div className="food-units"><span>Basket</span><span>50kg bag</span><span>Crate</span><span>Paint bucket</span><span>Per kilogram</span><span>Wholesale quantities</span></div></section>


      <section className="supply-section" id="supply-network">
        <div className="wrap">
          <div className="section-heading supply-heading"><div><div className="eyebrow">FROM SOURCE TO SHOPPER</div><h2>Connect the people who keep Nigeria supplied.</h2><p>Farmers, fishers, processors, importers, manufacturers, marketers, wholesalers, retailers and households belong in the same marketplace.</p></div><a className="button-primary" href="/account">Join the supply network <ArrowRight size={17}/></a></div>
          <div className="supply-grid">
            <article><span className="supply-icon"><Apple/></span><b>Farm produce & grains</b><p>Yam, cassava, rice, maize, beans, vegetables, fruits, palm produce and other harvests.</p></article>
            <article><span className="supply-icon"><Utensils/></span><b>Fish, seafood & aquaculture</b><p>Fresh and smoked fish, prawns, crayfish, fish feed, fingerlings and fish-farm supplies.</p></article>
            <article><span className="supply-icon"><Store/></span><b>Livestock & poultry</b><p>Eggs, poultry, cattle, goats, sheep, animal feed, day-old chicks and farm services.</p></article>
            <article><span className="supply-icon"><Warehouse/></span><b>Farm inputs & equipment</b><p>Seeds, seedlings, fertiliser, crop protection, irrigation, tools, machinery and repairs.</p></article>
            <article><span className="supply-icon"><Wrench/></span><b>Building & trade materials</b><p>Cement, blocks, roofing, plumbing, electricals, paints, tools and construction services.</p></article>
            <article><span className="supply-icon"><Zap/></span><b>Power, solar & energy</b><p>Solar panels, inverters, batteries, generators, electrical components and installation.</p></article>
            <article><span className="supply-icon"><ShoppingBag/></span><b>Health & personal care</b><p>Everyday pharmacy essentials, hygiene, baby care, beauty and wellness products from authorised sellers.</p></article>
            <article><span className="supply-icon"><PackageSearch/></span><b>Water & sanitation</b><p>Water storage, filtration, treatment, plumbing, cleaning and waste-management supplies.</p></article>
            <article><span className="supply-icon"><Laptop/></span><b>Education & office supplies</b><p>Books, school materials, stationery, computers, printing and workplace essentials.</p></article>
            <article><span className="supply-icon"><Truck/></span><b>Transport & logistics</b><p>Haulage, cold-chain transport, farm-gate pickup, warehousing and last-mile delivery.</p></article>
            <article><span className="supply-icon"><Handshake/></span><b>Wholesale & bulk sourcing</b><p>Connect producers and importers with distributors, market traders, retailers and institutions.</p></article>
            <article><span className="supply-icon"><House/></span><b>Household essentials</b><p>Cooking gas accessories, food storage, kitchenware, furniture and everyday home needs.</p></article>
          </div>
          <div className="supply-note"><b>Built for the whole value chain</b><span>Seller listings can describe location, quantities and wholesale terms. Dedicated recurring availability calendars, buyer requests and supplier matching need a separate live workflow before they can be offered as active features.</span><a href="/account">Register as a producer or supplier <ArrowRight size={15}/></a></div>
        </div>
      </section>

      <section className="hospitality wrap" id="hospitality"><div className="hospitality-image"></div><div className="hospitality-copy"><div className="eyebrow">YOUR TABLE, YOUR TERMS</div><h2>Your favourite spot,<br/><em>without the trip.</em></h2><p>Explore bar and restaurant menus, order your favourites and choose delivery or pickup. Good food and good times, made easier.</p><button className="button-primary" onClick={()=>chooseDepartment("Bars & restaurants")}>Explore menus <ArrowRight size={17}/></button></div></section>

      <section className="vendor-cta wrap"><div><div className="eyebrow">GROW WITH THE MALL</div><h2>Have something to sell?</h2><p>Bring your business, your products and your customers to one growing marketplace.</p></div><button className="button-primary" onClick={()=>{window.location.href="/account"}}>Become a vendor <ArrowRight size={17}/></button></section>

      <footer className="footer"><div className="wrap footer-main"><div className="footer-brand"><a className="brand brand-light" href="#"><span className="brand-mark">T</span><span>tobbyshmurda<span className="brand-accent">mall.</span><small>EVERYTHING. ALL IN ONE PLACE.</small></span></a><p>A better way to discover, shop, sell and connect.</p></div><div><b>Shop</b><a href="#catalogue">New products</a><a href="#catalogue">Fairly used</a><a href="#spare-parts">Spare parts</a><a href="#food">Food & groceries</a><a href="#supply-network">Farm & fisheries</a><a href="#supply-network">Building & solar supplies</a><a href="#supply-network">Wholesale sourcing</a></div><div><b>Sell with us</b><a href="#hospitality">Restaurants & bars</a><a href="#catalogue">Become a vendor</a><a href="#catalogue">Seller support</a><a href="/rider/apply">Become a delivery rider</a><a href="/account">Farmers & producers</a><a href="/account">Wholesalers & distributors</a></div><div><b>Help & information</b><a href="#catalogue">Contact support</a><a href="#catalogue">Delivery information</a><a href="#catalogue">Returns & refunds</a><a href="#catalogue">Privacy & safety</a></div></div><div className="wrap footer-bottom"><span>© {new Date().getFullYear()} Tobbyshmurda Mall. All rights reserved.</span><span>Made for Nigeria, ready for more.</span></div></footer>

      {selected && <div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="product-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)}><X/></button><img src={selected.image} alt={selected.name}/><div className="modal-detail"><span className="eyebrow">{selected.category} · {selected.subcategory}</span><h2>{selected.name}</h2><div className="product-rating">{selected.reviews ? <>★ <b>{selected.rating}</b> <span>({selected.reviews} reviews)</span></> : <span>No reviews yet</span>}</div><h3>{selected.saleMode==="wholesale"?"Wholesale "+money(selected.price):money(selected.price)}</h3>{selected.wholesalePrice&&<p className="product-wholesale">Wholesale {money(selected.wholesalePrice)} · minimum {selected.wholesaleMinimum}</p>}<p>{selected.condition || (selected.foodQuantity ? `Quantity: ${selected.foodQuantity} ${selected.foodUnit}` : "Marketplace listing")} · Seller location: {selected.location}</p>{selected.compatibility&&<p className="product-wholesale">Fits: {selected.compatibility}</p>}<button className="button-primary" onClick={()=>addToCart(selected.id)}>Add to cart <ShoppingCart size={17}/></button>{selected.category==="Spare parts"&&<div className="fitment-enquiry"><h3>Not sure it fits?</h3>{catalogueStatus !== "loaded"?<p>Fitment enquiries are available on approved live spare-parts listings.</p>:<form className="vendor-form" onSubmit={submitFitment}><label>What is this part for?<select value={fitmentVehicleType} onChange={e=>setFitmentVehicleType(e.target.value)}><option value="automobile">Car / automobile</option><option value="motorcycle">Motorcycle</option><option value="phone">Phone</option><option value="laptop">Laptop / computer</option><option value="other">Other equipment</option></select></label><label>Vehicle or device make<input required maxLength={100} value={fitmentMake} onChange={e=>setFitmentMake(e.target.value)} placeholder="e.g. Toyota"/></label><label>Model<input required maxLength={120} value={fitmentModel} onChange={e=>setFitmentModel(e.target.value)} placeholder="e.g. Corolla"/></label><label>Year<input type="number" min="1950" max="2100" value={fitmentYear} onChange={e=>setFitmentYear(e.target.value)} placeholder="Optional"/></label><label>Engine / variant<input maxLength={120} value={fitmentVariant} onChange={e=>setFitmentVariant(e.target.value)} placeholder="e.g. 1.8L petrol"/></label><label>Part number (if known)<input maxLength={120} value={fitmentPartNumber} onChange={e=>setFitmentPartNumber(e.target.value)}/></label><label>Additional details<textarea maxLength={1500} value={fitmentMessage} onChange={e=>setFitmentMessage(e.target.value)} placeholder="Tell the seller anything else needed to confirm compatibility."/></label><button className="button-primary" disabled={fitmentBusy}>{fitmentBusy?"Sending…":"Ask seller to confirm fitment"}</button></form>}{fitmentNotice&&<p role="status">{fitmentNotice}</p>}</div>}{suggestions.length>0&&<div className="similar-products"><b>More like this</b><div>{suggestions.map(s=><button key={s.id} onClick={()=>setSelected(s)}><img src={s.image} alt=""/><span>{s.name}</span></button>)}</div></div>}</div></div></div>}
      {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
    </main>
  );
}