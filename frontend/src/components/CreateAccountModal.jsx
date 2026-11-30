import React, { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, X, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "../lib/api.js";

const initial = {
  full_name: "", email: "", password: "", phone: "", requested_role: "member",
  organization_name: "", group_name: "", state: "", district: "", message: "",
};

export default function CreateAccountModal({ onClose, notify, initialRole = "member", onRegistered }) {
  const isPartnerRequest = useMemo(() => ["buyer", "federation"].includes(initialRole), [initialRole]);
  const [form, setForm] = useState(() => ({ ...initial, requested_role: ["leader", "member"].includes(initialRole) ? initialRole : "member" }));
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const email = form.email.trim().toLowerCase();
      if (isPartnerRequest) {
        await api("/onboarding/requests", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name.trim(), email, phone: form.phone.trim() || null,
            requested_role: initialRole, organization_name: form.organization_name.trim() || null,
            group_name: null, state: form.state.trim() || null,
            district: form.district.trim() || null, message: form.message.trim() || null,
          }),
          timeoutMs: 25000,
        });
        setSubmitted(true);
        notify?.("Your partner access request has been submitted for review.", "success");
      } else {
        const result = await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name.trim(), email, password: form.password,
            phone: form.phone.trim() || null, role: form.requested_role,
            preferred_language: localStorage.getItem("sakhisarthi_language") || "en",
            organization_name: form.requested_role === "leader" ? form.organization_name.trim() : null,
            group_name: form.requested_role === "leader" ? (form.group_name.trim() || form.organization_name.trim()) : null,
            state: form.state.trim() || null, district: form.district.trim() || null,
          }),
          timeoutMs: 25000,
        });
        onRegistered?.(result);
      }
    } catch (error) {
      const message = error.message || "We could not complete your request.";
      const mayHaveTimedOut = /did not respond|did not finish responding|could not be reached|incomplete response/i.test(message);
      notify?.(
        mayHaveTimedOut
          ? `${message} If you were creating an account, try signing in before submitting again.`
          : message,
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop account-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="account-modal account-modal-premium" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
        <div className="account-modal-head">
          <span className="account-modal-kicker"><span className="account-modal-mark"><ShieldCheck size={14}/></span> SAKHISARTHI ACCESS</span>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X size={18}/></button>
        </div>
        {submitted ? (
          <div className="account-success">
            <span><CheckCircle2 size={28}/></span>
            <h2 id="account-modal-title">Request received.</h2>
            <p>A SakhiSarthi coordinator will review your partner details and contact you about workspace access.</p>
            <button className="landing-primary-button" type="button" onClick={onClose}>Done <ArrowRight size={16}/></button>
          </div>
        ) : (
          <>
            <div className="account-form-intro">
              <div className="account-modal-kicker"><Sparkles size={13}/> YOUR NEXT CHAPTER STARTS HERE</div>
              <h2 id="account-modal-title">{isPartnerRequest ? "Connect your organisation" : form.requested_role === "leader" ? "Create your group leader account" : "Create your member account"}</h2>
              <p>{isPartnerRequest ? "Buyer and federation access is reviewed before commercial or network records are shared." : "Set up your account and open your workspace. You can complete your profile and invite your people after signup."}</p>
            </div>
            <form className="account-form" onSubmit={submit}>
              <div className="account-form-grid">
                <label>Full name<input required minLength="2" maxLength="160" value={form.full_name} onChange={e => update("full_name", e.target.value)} placeholder="Your full name" autoComplete="name"/></label>
                <label>Email address<input required type="email" value={form.email} onChange={e => update("email", e.target.value)} placeholder="you@example.com" autoComplete="email"/></label>
                <label>Phone number <span className="field-optional">Optional</span><input value={form.phone} onChange={e => update("phone", e.target.value)} placeholder="Mobile number" autoComplete="tel"/></label>
                {!isPartnerRequest && form.requested_role === "leader" && <label className="account-form-wide">SHG or organisation name<input required minLength="2" value={form.organization_name} onChange={e => update("organization_name", e.target.value)} placeholder="Enter your group or enterprise name"/></label>}
                {!isPartnerRequest && form.requested_role === "leader" && <label>Group name <span className="field-optional">Optional</span><input value={form.group_name} onChange={e => update("group_name", e.target.value)} placeholder="Defaults to organisation name"/></label>}
                <label>State <span className="field-optional">Optional</span><input value={form.state} onChange={e => update("state", e.target.value)} placeholder="State" autoComplete="address-level1"/></label>
                <label>District <span className="field-optional">Optional</span><input value={form.district} onChange={e => update("district", e.target.value)} placeholder="District"/></label>
                {!isPartnerRequest && <label className="account-form-wide">Password<div className="account-password-input"><input required type={passwordVisible ? "text" : "password"} minLength="8" maxLength="128" value={form.password} onChange={e => update("password", e.target.value)} placeholder="At least 8 characters" autoComplete="new-password"/><button type="button" className="account-password-toggle" onClick={() => setPasswordVisible(value => !value)} aria-label={passwordVisible ? "Hide password" : "Show password"}>{passwordVisible ? "Hide" : "Show"}</button></div></label>}
              </div>
              {isPartnerRequest && <label>How would you like to work with SakhiSarthi?<textarea rows="3" maxLength="1000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="Share a little about your organisation or partnership (optional)"/></label>}
              {!isPartnerRequest && form.requested_role === "member" && <p className="account-form-security"><ShieldCheck size={15}/> After creating your profile, ask your group leader to invite this same email. Accept the invitation link to connect your account to your group.</p>}
              {!isPartnerRequest && <p className="account-form-security"><ShieldCheck size={15}/> Your password is securely protected. You will enter your workspace after signup.</p>}
              <div className="account-form-foot">
                <p>{isPartnerRequest ? "Access is activated after organisation review." : "By continuing, you agree to use SakhiSarthi responsibly and keep member information private."}</p>
                <button className="landing-primary-button" disabled={saving} type="submit">
                  {saving ? <><span className="button-spinner"/> {isPartnerRequest ? "Submitting…" : "Creating account…"}</> : <>{isPartnerRequest ? "Send access request" : "Create account"}<ArrowRight size={16}/></>}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
