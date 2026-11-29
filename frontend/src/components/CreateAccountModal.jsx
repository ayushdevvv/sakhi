import React, { useState } from "react";
import { ArrowRight, CheckCircle2, X } from "lucide-react";
import { api } from "../lib/api.js";

const initial = {
  full_name: "",
  email: "",
  phone: "",
  requested_role: "leader",
  organization_name: "",
  group_name: "",
  state: "",
  district: "",
  message: "",
};

export default function CreateAccountModal({ onClose, notify, initialRole = "leader" }) {
  const [form, setForm] = useState(() => ({ ...initial, requested_role: initialRole }));
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      const organisationName = form.organization_name.trim();
      await api("/onboarding/requests", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          organization_name: organisationName || null,
          group_name: ["leader", "member"].includes(form.requested_role) ? (organisationName || null) : null,
          email: form.email.trim().toLowerCase(),
        }),
      });
      setSubmitted(true);
      notify?.("Your account request has been received.", "success");
    } catch (error) {
      notify?.(error.message || "We could not submit your request.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop account-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
        <div className="account-modal-head">
          <span className="account-modal-kicker">SANGATH ACCESS</span>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X size={18}/></button>
        </div>
        {submitted ? (
          <div className="account-success">
            <span><CheckCircle2 size={28}/></span>
            <h2 id="account-modal-title">You’re on your way.</h2>
            <p>Your request is with the Sangath team. A coordinator will reach out to verify your group or organisation before access is activated.</p>
            <button className="landing-primary-button" type="button" onClick={onClose}>Done <ArrowRight size={16}/></button>
          </div>
        ) : (
          <>
            <h2 id="account-modal-title">Create your Sangath account</h2>
            <p className="account-modal-intro">Tell us a little about yourself. We’ll connect you with the right group or partner workspace.</p>
            <form className="account-form" onSubmit={submit}>
              <div className="account-form-grid">
                <label>Full name<input required minLength="2" maxLength="160" value={form.full_name} onChange={e => update("full_name", e.target.value)} placeholder="Your name"/></label>
                <label>Email address<input required type="email" value={form.email} onChange={e => update("email", e.target.value)} placeholder="you@example.com"/></label>
                <label>Phone number<input value={form.phone} onChange={e => update("phone", e.target.value)} placeholder="Mobile number"/></label>
                <label>Join as<select value={form.requested_role} onChange={e => update("requested_role", e.target.value)}><option value="leader">SHG Leader</option><option value="member">SHG Member</option><option value="buyer">Buyer</option><option value="federation">Federation / NGO</option></select></label>
                <label>{["leader", "member"].includes(form.requested_role) ? "SHG group name" : "Organisation name"}<input value={form.organization_name} onChange={e => update("organization_name", e.target.value)} placeholder="Enter the group or organisation name"/></label>
                <label>State<input value={form.state} onChange={e => update("state", e.target.value)} placeholder="State"/></label>
              </div>
              <label>Anything we should know?<textarea rows="3" maxLength="1000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="Tell us how you plan to use Sangath (optional)"/></label>
              <div className="account-form-foot">
                <p>Access is activated after your group or organisation is verified.</p>
                <button className="landing-primary-button" disabled={saving} type="submit">{saving ? "Sending request…" : "Send account request"}<ArrowRight size={16}/></button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
