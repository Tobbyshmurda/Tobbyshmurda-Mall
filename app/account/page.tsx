"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type User = { id: string; email?: string };

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [vendorStatus, setVendorStatus] = useState<string | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("individual");
  const [phone, setPhone] = useState("");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [verificationFile, setVerificationFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ? { id: data.user.id, email: data.user.email } : null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) { setVendorStatus(null); return; }
    const supabase = createClient();
    supabase.from("vendor_profiles").select("verification_status").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setVendorStatus(data?.verification_status ?? null));
  }, [user]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createClient();
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/account` }
        });
        if (authError) throw authError;
        if (data.user && !data.session) {
          setMessage("Account created. Check your email to confirm your address, then return here to sign in.");
        } else {
          setMessage("Your account is ready. You can now apply to become a vendor.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        setMessage("You are signed in.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't complete that request.");
    } finally { setBusy(false); }
  }

  async function applyAsVendor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setError(""); setMessage("");
    let verificationPath: string | undefined;
    try {
      const supabase = createClient();
      if (verificationFile) {
        if (verificationFile.size > 10 * 1024 * 1024) throw new Error("The verification file must be 10 MB or smaller.");
        const extension = verificationFile.name.split(".").pop()?.toLowerCase() || "pdf";
        verificationPath = `${user.id}/verification/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("vendor-verification").upload(verificationPath, verificationFile, { contentType: verificationFile.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error: insertError } = await supabase.from("vendor_profiles").insert({
        user_id: user.id,
        business_name: businessName,
        business_type: businessType,
        phone,
        state,
        city,
        address: address || null,
        verification_document_path: verificationPath || null,
        verification_document_name: verificationFile?.name || null
      });
      if (insertError) throw insertError;
      setVendorStatus("pending");
      setMessage("Your vendor application has been submitted. Your account is pending verification; you cannot publish products until approved.");
      setBusinessName(""); setPhone(""); setState(""); setCity(""); setAddress(""); setVerificationFile(null);
      const input = document.getElementById("vendor-verification-file") as HTMLInputElement | null;
      if (input) input.value = "";
    } catch (e) {
      if (verificationPath) await createClient().storage.from("vendor-verification").remove([verificationPath]);
      setError(e instanceof Error ? e.message : "We couldn't submit your vendor application.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMessage("You have signed out.");
  }

  return (
    <main className="account-page">
      <div className="account-top"><Link href="/" className="account-back"><ArrowLeft size={16}/> Back to the mall</Link><span className="account-brand">tobbyshmurda<span>mall.</span></span></div>
      <div className="account-shell">
        <div className="account-intro"><div className="account-kicker"><BadgeCheck size={15}/> YOUR MARKETPLACE ACCOUNT</div><h1>Shop with confidence.<br/><em>Grow with us.</em></h1><p>Create your customer account, manage your shopping journey and apply to sell on Tobbyshmurda Mall.</p><div className="account-benefit"><Store size={19}/><span><b>One account, two possibilities</b><small>Shop as a customer and apply to become a verified vendor.</small></span></div></div>
        <section className="account-panel">
          {message && <div className="account-message">{message}</div>}
          {error && <div className="account-error">{error}</div>}
          {!user ? <>
            <div className="account-tabs"><button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Create account</button><button className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>Sign in</button></div>
            <form className="account-form" onSubmit={submitAuth}>
              {mode === "signup" && <label>Full name<input required value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" placeholder="Your full name"/></label>}
              <label>Email address<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label>
              <label>Password<input required minLength={8} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="At least 8 characters"/></label>
              <button className="account-submit" disabled={busy}>{busy ? "Please wait..." : mode === "signup" ? "Create my account" : "Sign in"} <span>→</span></button>
            </form>
            <p className="account-small">By continuing, you agree to use the marketplace responsibly. Keep your password private.</p>
          </> : <>
            <div className="account-signed"><BadgeCheck size={20}/><div><b>Signed in</b><small>{user.email}</small></div><button onClick={signOut}>Sign out</button></div>\n            <Link className="vendor-status-link" href="/account/orders">View my orders →</Link>
            <Link className="vendor-status-link" href="/account/fitment-requests">View fitment enquiries →</Link>
            {vendorStatus ? <div className="vendor-status"><BadgeCheck size={22}/><b>Vendor application: {vendorStatus.replace("_", " ")}</b><p>{vendorStatus === "verified" ? "Your seller account is approved. You can now submit products for review." : "Your seller profile is on file. Product publishing becomes available after the marketplace team verifies your account."}</p>{vendorStatus === "verified" && <a className="vendor-status-link" href="/vendor">Open Seller Studio →</a>}</div> : <><h2>Apply to become a vendor</h2><p className="account-panel-copy">Applications are reviewed before a seller can publish products or accept orders.</p>
            <form className="account-form" onSubmit={applyAsVendor}>
              <label>Business / store name<input required value={businessName} onChange={e => setBusinessName(e.target.value)} placeholder="Your shop or business name"/></label>
              <label>Business type<select value={businessType} onChange={e => setBusinessType(e.target.value)}><option value="individual">Individual seller</option><option value="registered_business">Registered business</option></select></label>
              <label>Phone number<input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+234..."/></label>
              <div className="account-two"><label>State<input required value={state} onChange={e => setState(e.target.value)} placeholder="e.g. Enugu"/></label><label>City<input required value={city} onChange={e => setCity(e.target.value)} placeholder="e.g. Enugu"/></label></div>
              <label>Business address <small>(optional)</small><textarea value={address} onChange={e => setAddress(e.target.value)} placeholder="Street, area and landmark"/></label>
              <label>Verification document <small>(optional at application stage)</small><input id="vendor-verification-file" type="file" accept="image/jpeg,image/png,application/pdf" onChange={e => setVerificationFile(e.target.files?.[0] || null)}/><small>Government ID or CAC document · private upload · maximum 10 MB</small></label>
              <button className="account-submit" disabled={busy}>{busy ? "Submitting..." : "Submit vendor application"} <span>→</span></button>
            </form></>}
          </>}
        </section>
      </div>
      <footer className="account-footer">Tobbyshmurda Mall · A Tobbyshmurda Tech marketplace</footer>
    </main>
  );
}
