import React, { useEffect, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Building2, CalendarDays, CheckCircle2,
  CircleHelp, Clock3, FileText, HeartHandshake, Package, Plus,
  RefreshCw, ShieldCheck, ShoppingBag, Users, Wallet, Sun, Moon
} from "lucide-react";
import { api, money } from "../lib/api.js";

function Header({ roleLabel, user, onSwitchWorkspace, onCreateAccount, theme = "light", setTheme }) {
  return <header className="role-portal-header">
    <a className="landing-brand" href="#workspace">
      <span className="landing-brand-mark"><HeartHandshake size={20}/></span>
      <span className="landing-brand-copy"><strong>SakhiSarthi</strong><small>WORK · TRUST · GROWTH</small></span>
    </a>
    <div className="role-header-center"><span>{roleLabel}</span><small>{user?.full_name || "Workspace"}</small></div>
    <div className="role-header-actions">
      <button type="button" className="theme-toggle-button" onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === "dark" ? "Light" : "Dark"}</span></button>
      <button className="role-switch-workspace" onClick={onSwitchWorkspace}>Switch workspace</button>
    </div>
  </header>;
}

function SummaryTile({ icon: Icon, label, value, note, tone = "green" }) {
  return <div className="role-summary-tile">
    <span className={`role-summary-icon tone-${tone}`}><Icon size={19}/></span>
    <small>{label}</small>
    <strong>{value}</strong>
    {note && <em>{note}</em>}
  </div>;
}

export function BuyerPortal({ user, onSwitchWorkspace, onCreateAccount, notify, theme = "light", setTheme }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = () => {
    setLoading(true);
    api("/buyer/workspace").then(result => { setData(result); setError(""); })
      .catch(err => { setError(err.message); notify?.(err.message, "error"); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { refresh(); }, []);
  const rows = data?.orders || [];

  return <div className="role-portal-shell" id="workspace">
    <Header roleLabel="Buyer workspace" user={user} onSwitchWorkspace={onSwitchWorkspace} onCreateAccount={onCreateAccount} theme={theme} setTheme={setTheme}/>
    <main className="role-portal-content">
      <div className="role-portal-welcome">
        <div>
          <div className="landing-eyebrow">BUYER RELATIONSHIPS</div>
          <h1>Good morning, {data?.buyer?.name || user?.full_name || "there"}.</h1>
          <p>Keep your orders, production updates and delivery commitments in one place.</p>
        </div>
        <button className="role-refresh-button" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? "spin-animation" : ""}/> Refresh</button>
      </div>
      <div className="role-summary-grid">
        <SummaryTile icon={ShoppingBag} label="Total orders" value={loading ? "—" : data?.summary?.orders ?? 0} note="Orders placed with SHG enterprises" tone="purple"/>
        <SummaryTile icon={Clock3} label="In production" value={loading ? "—" : data?.summary?.active_orders ?? 0} note="Currently being fulfilled" tone="teal"/>
        <SummaryTile icon={CheckCircle2} label="Delivered" value={loading ? "—" : data?.summary?.delivered_orders ?? 0} note="Completed orders" tone="green"/>
        <SummaryTile icon={Package} label="Units ordered" value={loading ? "—" : (data?.summary?.units_ordered ?? 0).toLocaleString("en-IN")} note="Across all orders" tone="orange"/>
      </div>
      <section className="role-portal-panel">
        <div className="role-panel-heading"><div><span className="role-panel-kicker">ORDER TRACKING</span><h2>Your orders</h2><p>Follow production status and promised delivery dates.</p></div><span className="role-panel-count">{rows.length} records</span></div>
        {error && <div className="role-empty-state"><CircleHelp size={22}/><strong>Workspace data is unavailable</strong><p>{error}</p><button onClick={refresh}>Try again</button></div>}
        {!error && !loading && rows.length === 0 && <div className="role-empty-state"><ShoppingBag size={25}/><strong>No orders yet</strong><p>Orders placed with participating SHG enterprises will appear here.</p></div>}
        {rows.length > 0 && <div className="role-table-wrap"><table className="role-table"><thead><tr><th>ORDER</th><th>PRODUCT</th><th>QUANTITY</th><th>DELIVERY</th><th>PRODUCTION</th><th>STATUS</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.order_code}</strong></td><td>{row.product_name}</td><td>{row.quantity.toLocaleString("en-IN")} {row.unit}</td><td>{row.deadline ? new Date(row.deadline).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "To be confirmed"}</td><td><div className="role-progress"><span style={{ width: `${row.completion_pct}%` }}/></div><small>{row.completion_pct}% accepted</small></td><td><span className={`role-status status-${row.status}`}>{row.status.replaceAll("_", " ")}</span></td></tr>)}</tbody></table></div>}
      </section>
      <div className="role-portal-footnote"><ShieldCheck size={17}/><span>Order details are shared by the fulfilling group. Quality acceptance and delivery confirmation remain recorded against each order.</span></div>
    </main>
  </div>;
}

export function FederationPortal({ user, onSwitchWorkspace, onCreateAccount, notify, theme = "light", setTheme }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = () => {
    setLoading(true);
    api("/federation/workspace").then(result => { setData(result); setError(""); })
      .catch(err => { setError(err.message); notify?.(err.message, "error"); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { refresh(); }, []);
  const summary = data?.summary || {};

  return <div className="role-portal-shell" id="workspace">
    <Header roleLabel="Federation workspace" user={user} onSwitchWorkspace={onSwitchWorkspace} onCreateAccount={onCreateAccount} theme={theme} setTheme={setTheme}/>
    <main className="role-portal-content">
      <div className="role-portal-welcome">
        <div>
          <div className="landing-eyebrow">COLLECTIVE ENTERPRISES</div>
          <h1>One view across the network.</h1>
          <p>Follow group level activity, production commitments and enterprise capacity.</p>
        </div>
        <button className="role-refresh-button" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? "spin-animation" : ""}/> Refresh</button>
      </div>
      <div className="role-summary-grid">
        <SummaryTile icon={Building2} label="SHG groups" value={loading ? "—" : summary.groups ?? 0} note="Groups in this organisation" tone="purple"/>
        <SummaryTile icon={Users} label="Members" value={loading ? "—" : summary.members ?? 0} note="Registered group members" tone="teal"/>
        <SummaryTile icon={ShoppingBag} label="Orders" value={loading ? "—" : summary.orders ?? 0} note="Across participating groups" tone="green"/>
        <SummaryTile icon={Package} label="Units ordered" value={loading ? "—" : (summary.units_ordered ?? 0).toLocaleString("en-IN")} note={`${summary.active_orders ?? 0} active orders`} tone="orange"/>
      </div>
      <section className="role-portal-panel">
        <div className="role-panel-heading"><div><span className="role-panel-kicker">GROUP DIRECTORY</span><h2>Enterprise network</h2><p>Group level records only. Member level earnings remain private.</p></div><span className="role-panel-count">{data?.groups?.length || 0} groups</span></div>
        {error && <div className="role-empty-state"><CircleHelp size={22}/><strong>Network data is unavailable</strong><p>{error}</p><button onClick={refresh}>Try again</button></div>}
        {!error && !loading && !(data?.groups || []).length && <div className="role-empty-state"><Building2 size={24}/><strong>No groups connected yet</strong><p>Groups will appear here after they are linked to the federation.</p></div>}
        {(data?.groups || []).length > 0 && <div className="role-table-wrap"><table className="role-table"><thead><tr><th>SHG GROUP</th><th>LOCATION</th><th>MEMBERS</th><th>ORDERS</th><th>ACTIVE</th><th>UNITS</th></tr></thead><tbody>{data.groups.map(group => <tr key={group.id}><td><strong>{group.name}</strong></td><td>{[group.village, group.district, group.state].filter(Boolean).join(", ")}</td><td>{group.members}</td><td>{group.orders}</td><td>{group.active_orders}</td><td>{group.units_ordered.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>}
      </section>
      <div className="role-portal-footnote"><ShieldCheck size={17}/><span>{data?.scope || "Only aggregated group level information is available in this workspace."}</span></div>
    </main>
  </div>;
}
