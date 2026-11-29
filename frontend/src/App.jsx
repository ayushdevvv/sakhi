import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronRight, ChevronDown, Clock3, Download,
  FileCheck2, Filter, HeartHandshake, IndianRupee, Languages, Leaf, LayoutDashboard, Mic, Package,
  Plus, RefreshCw, Search, ShieldCheck, Sparkles, Target, TrendingUp, Users, WifiOff,
  Wallet, X, AlertTriangle, CalendarDays, Boxes, CircleHelp, Volume2, ClipboardCheck,
  WandSparkles, Siren, ChartNoAxesCombined, ShoppingBag, Activity, FileText
} from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import Topbar from "./components/Topbar.jsx";
import LandingPage from "./components/LandingPage.jsx";
import CreateAccountModal from "./components/CreateAccountModal.jsx";
import { BuyerPortal, FederationPortal } from "./components/RolePortals.jsx";
import { api, clearToken, getToken, money, rupees, setToken } from "./lib/api.js";
import { queueMutation, flushOfflineQueue, queuedCount, rejectedMutations, removeQueuedMutation } from "./lib/offline.js";
import { parseAppRoute, roleForUser, workspacePath } from "./lib/routes.js";

const DIRECT_ROLE_ENTRY = import.meta.env.VITE_WORKSPACE_ENTRY_MODE !== "account";

function Button({ children, variant = "primary", size = "md", icon: Icon, onClick, disabled, type = "button" }) {
  return <button type={type} className={`btn btn-${variant} btn-${size}`} onClick={onClick} disabled={disabled}>{Icon && <Icon size={size === "sm" ? 14 : 16}/ >}{children}</button>;
}
function Badge({ children, tone = "gray" }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
function Stat({ label, value, note, icon: Icon, tone = "green", trend }) {
  return <div className="stat-card"><div className={`stat-icon tone-${tone}`}><Icon size={19}/></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-note">{trend && <span className="trend-up"><TrendingUp size={12}/>{trend}</span>}{note}</div></div>;
}
function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="page-heading-action">{action}</div>}</div>;
}
function Empty({ icon: Icon = Package, title, text }) { return <div className="empty-state"><div className="empty-icon"><Icon size={22}/></div><strong>{title}</strong><span>{text}</span></div>; }
function Modal({ title, subtitle, onClose, children, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className={`modal ${wide ? "modal-wide" : ""}`}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={onClose}><X size={18}/></button></div>{children}</div></div>;
}
function formatDate(value) { if (!value) return "Not set"; return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }
function initials(name = "Member") { return name.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase(); }

export default function App() {
  const [token, setTokenState] = useState(DIRECT_ROLE_ENTRY ? null : getToken());
  const [user, setUser] = useState(null);
  const [active, setActive] = useState("overview");
  const [language, setLanguage] = useState("en");
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [loginLoading, setLoginLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [memberMode, setMemberMode] = useState(false);
  const [workspaceStarted, setWorkspaceStarted] = useState(false);
  const [enteringRole, setEnteringRole] = useState(null);
  const [joinError, setJoinError] = useState("");
  const [workspaceError, setWorkspaceError] = useState(null);
  const [createAccountOpen, setCreateAccountOpen] = useState(false);
  const [accountInitialRole, setAccountInitialRole] = useState("leader");

  const notify = useCallback((message, tone = "success") => {
    setToast({ message, tone });
    window.clearTimeout(window.__sangathToast);
    window.__sangathToast = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const login = async (email, password) => {
    setLoginLoading(true);
    try {
      const result = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      setToken(result.access_token);
      setTokenState(result.access_token);
      setUser(result.user);
      setLanguage(result.user.preferred_language || "en");
      setMemberMode(result.user.role === "member");
      setWorkspaceStarted(true);
      setActive(result.user.role === "member" ? "member" : "overview");
      window.history.pushState({}, "", workspacePath(result.user.role));
    } catch (error) { notify(error.message, "error"); }
    finally { setLoginLoading(false); }
  };

  const enterWorkspace = async role => {
    const allowedRoles = ["leader", "member", "buyer", "federation"];
    const nextRole = allowedRoles.includes(role) ? role : "leader";
    setJoinError("");

    // When direct workspace entry is disabled, the role button opens the
    // verified account-request flow instead of exposing an unauthenticated API.
    if (!DIRECT_ROLE_ENTRY) {
      setAccountInitialRole(nextRole);
      setCreateAccountOpen(true);
      return;
    }

    setEnteringRole(nextRole);
    setWorkspaceError(null);
    setJoinError("");
    // Move to the requested workspace immediately. If the API is unavailable,
    // show a recoverable connection screen at this URL instead of silently
    // leaving the visitor on the landing page.
    const nextPath = workspacePath(nextRole);
    if (window.location.pathname !== nextPath) window.history.pushState({}, "", nextPath);
    try {
      const actor = await api(`/workspace/session?role=${encodeURIComponent(nextRole)}`, { workspaceRole: nextRole, timeoutMs: 12000 });
      localStorage.setItem("sangath_workspace_role", nextRole);
      setUser(actor);
      setLanguage(actor.preferred_language || "en");
      setMemberMode(actor.role === "member");
      setActive(actor.role === "member" ? "member" : "overview");
      setWorkspaceStarted(true);
      setWorkspaceError(null);
    } catch (error) {
      localStorage.removeItem("sangath_workspace_role");
      setUser(null);
      setWorkspaceStarted(false);
      setWorkspaceError({ role: nextRole, message: error.message || "The workspace service could not be reached." });
    } finally { setEnteringRole(null); }
  };

  const navigateSection = section => {
    setActive(section);
    if (user) {
      window.history.pushState({}, "", workspacePath(roleForUser(user), section));
    }
  };

  const switchWorkspace = () => {
    if (!DIRECT_ROLE_ENTRY) {
      notify("Workspace access is managed by your organisation. Contact your coordinator to change roles.", "info");
      return;
    }
    clearToken();
    setTokenState(null);
    setUser(null);
    setMemberMode(false);
    setWorkspaceStarted(false);
    setActive("overview");
    setJoinError("");
    setWorkspaceError(null);
    setCreateAccountOpen(false);
    localStorage.removeItem("sangath_workspace_role");
    window.history.pushState({}, "", "/");
  };

  useEffect(() => {
    let cancelled = false;
    const initialise = async () => {
      setChecking(true);
      if (DIRECT_ROLE_ENTRY) {
        clearToken();
        const route = parseAppRoute(window.location.pathname);
        // The public root is always the landing page. A workspace is restored
        // only when its explicit URL is opened or refreshed.
        const savedRole = route.kind === "workspace" ? route.role : null;
        if (!savedRole) {
          if (!cancelled) setChecking(false);
          return;
        }
        try {
          const actor = await api(`/workspace/session?role=${encodeURIComponent(savedRole)}`, { workspaceRole: savedRole, timeoutMs: 12000 });
          if (cancelled) return;
          // Restore the role header used by subsequent read-only public workspace
          // API requests. The session endpoint itself is not an auth token.
          localStorage.setItem("sangath_workspace_role", savedRole);
          setUser(actor);
          setLanguage(actor.preferred_language || "en");
          setMemberMode(actor.role === "member");
          setActive(actor.role === "member" ? "member" : (route.kind === "workspace" ? route.section : "overview"));
          setWorkspaceStarted(true);
          if (route.kind !== "workspace") window.history.replaceState({}, "", workspacePath(savedRole));
        } catch (error) {
          localStorage.removeItem("sangath_workspace_role");
          setUser(null);
          setWorkspaceStarted(false);
          setWorkspaceError({ role: savedRole, message: error.message || "The workspace service could not be reached." });
        } finally {
          if (!cancelled) setChecking(false);
        }
        return;
      }
      if (!token) {
        if (!cancelled) setChecking(false);
        return;
      }
      api("/auth/me").then(data => {
        if (cancelled) return;
        setUser(data);
        setLanguage(data.preferred_language || "en");
        setMemberMode(data.role === "member");
        const currentRoute = parseAppRoute(window.location.pathname);
        setActive(data.role === "member" ? "member" : (currentRoute.kind === "workspace" ? currentRoute.section : "overview"));
        setWorkspaceStarted(true);
        if (currentRoute.kind !== "workspace") window.history.replaceState({}, "", workspacePath(data.role));
      }).catch(() => {
        clearToken();
        setTokenState(null);
        setUser(null);
      }).finally(() => { if (!cancelled) setChecking(false); });
    };
    initialise();
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    const onPopState = () => {
      const route = parseAppRoute(window.location.pathname);
      if (route.kind === "workspace" && user) {
        setActive(user.role === "member" ? "member" : route.section);
      } else if (route.kind === "workspace" && !user && DIRECT_ROLE_ENTRY) {
        void enterWorkspace(route.role);
      } else if (route.kind === "not-found") {
        window.history.replaceState({}, "", "/");
      }
      if (route.kind === "landing" && DIRECT_ROLE_ENTRY) {
        setWorkspaceError(null);
        setJoinError("");
      }
      if (route.kind === "landing" && DIRECT_ROLE_ENTRY && user) {
        clearToken();
        setTokenState(null);
        setUser(null);
        setMemberMode(false);
        setWorkspaceStarted(false);
        localStorage.removeItem("sangath_workspace_role");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user]);

  useEffect(() => {
    const onOnline = async () => {
      setOnline(true);
      if (getToken() || DIRECT_ROLE_ENTRY) {
        try {
          const result = await flushOfflineQueue();
          if (result.sent) notify(`${result.sent} offline update(s) synchronised.`, "success");
          if (result.rejected) notify(`${result.rejected} offline update(s) need review. They were kept on this device.`, "error");
          window.dispatchEvent(new Event("sangath-sync-complete"));
        } catch (error) { notify(`Offline sync could not complete: ${error.message}`, "error"); }
      }
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, [notify]);

  const switchMemberMode = async () => {
    if (DIRECT_ROLE_ENTRY && user) {
      await enterWorkspace(user.role === "member" ? "leader" : "member");
      return;
    }
    setAccountInitialRole(user?.role === "member" ? "leader" : "member");
    setCreateAccountOpen(true);
  };

  const createAccountButton = () => {
    setAccountInitialRole(user?.role === "federation_admin" ? "federation" : (user?.role || "leader"));
    setCreateAccountOpen(true);
  };
  let content;

  if (checking || enteringRole) {
    content = <div className="boot-screen"><div className="brand-mark"><HeartHandshake/></div><strong>Preparing your workspace</strong><span>Connecting to Sangath services…</span></div>;
  } else if (workspaceError) {
    content = <WorkspaceConnectionScreen
      role={workspaceError.role}
      error={workspaceError.message}
      onRetry={() => enterWorkspace(workspaceError.role)}
      onBack={() => switchWorkspace()}
      retrying={Boolean(enteringRole)}
    />;
  } else if ((!DIRECT_ROLE_ENTRY && !token) || !user) {
    // Public workspace sessions intentionally have no bearer token. Once the
    // role session resolves, render its workspace instead of falling back to
    // the landing page solely because token is null.
    const currentRoute = parseAppRoute(window.location.pathname);
    const isInvitation = new URLSearchParams(window.location.search).has("invite");
    if (currentRoute.kind === "signin" || isInvitation) {
      content = <LoginScreen onLogin={login} loading={loginLoading} notify={notify}/>;
    } else {
      content = <LandingPage onJoin={enterWorkspace} loadingRole={enteringRole} error={joinError} directEntry={DIRECT_ROLE_ENTRY}/>;
    }
  } else if (user?.role === "buyer") {
    content = <BuyerPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify}/>;
  } else if (user?.role === "federation_admin") {
    content = <FederationPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify}/>;
  } else if (memberMode || user?.role === "member") {
    content = <MemberPortal user={user} language={language} setLanguage={setLanguage} onLeaderMode={switchMemberMode} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify} online={online}/>;
  } else {
    content = <div className="app-shell">
      <Sidebar active={active} onNavigate={navigateSection} user={user} onSwitchWorkspace={switchWorkspace}/>
      <main className="main-shell">
        <Topbar user={user} language={language} setLanguage={setLanguage} online={online} onCreateAccount={createAccountButton}/>
        <div className="page-content">
          {active === "overview" && <Dashboard onNavigate={navigateSection} notify={notify} user={user}/>}
          {active === "orders" && <OrdersPage notify={notify}/>}
          {active === "members" && <MembersPage notify={notify}/>}
          {active === "allocation" && <AllocationPage notify={notify}/>}
          {active === "rescue" && <RescuePage notify={notify}/>}
          {active === "quality" && <QualityPage notify={notify}/>}
          {active === "earnings" && <EarningsPage notify={notify}/>}
          {active === "inventory" && <InventoryPage notify={notify}/>}
          {active === "templates" && <TemplatesPage notify={notify}/>}
          {active === "reports" && <ReportsPage notify={notify}/>}
          {active === "settings" && <SettingsPage notify={notify}/>}
        </div>
        <footer className="app-footer"><span>© 2026 Sangath · Work, trust and growth.</span><span>Designed for collective enterprise operations <span className="footer-dot">●</span></span></footer>
      </main>
    </div>;
  }

  return <>
    {content}
    {createAccountOpen && <CreateAccountModal onClose={() => setCreateAccountOpen(false)} notify={notify} initialRole={accountInitialRole}/>}
    {toast && <div className={`toast toast-${toast.tone}`} role="status"><span>{toast.tone === "error" ? <AlertTriangle size={17}/> : <CheckCircle2 size={17}/>}</span>{toast.message}<button onClick={() => setToast(null)} aria-label="Dismiss"><X size={14}/></button></div>}
  </>;
}

function WorkspaceConnectionScreen({ role, error, onRetry, onBack, retrying }) {
  const roleNames = { leader: "SHG Leader", member: "SHG Member", buyer: "Buyer", federation: "Federation / NGO" };
  const apiConfigured = Boolean((import.meta.env.VITE_API_BASE || "").trim());
  return <main className="workspace-connection-page">
    <div className="workspace-connection-brand">
      <span className="landing-brand-mark"><HeartHandshake size={21}/></span>
      <strong>Sangath</strong>
    </div>
    <section className="workspace-connection-card">
      <div className="connection-icon"><WifiOff size={23}/></div>
      <div className="landing-eyebrow">{roleNames[role] || "Sangath workspace"}</div>
      <h1>We couldn’t connect to your workspace.</h1>
      <p className="connection-lede">Your entry is ready, but the Sangath workspace service did not respond. This is a connection issue, not an account or role issue.</p>
      <div className="connection-diagnostic">
        <strong>What needs attention</strong>
        <p>{error}</p>
        <ul>
          <li>{apiConfigured ? "Confirm the FastAPI service is running and reachable." : "Set VITE_API_BASE in Vercel to your deployed FastAPI URL ending in /api/v1, then redeploy the frontend."}</li>
          <li>Allow https://sakhixsetu.vercel.app in the backend CORS_ORIGINS setting.</li>
          <li>Confirm the backend is running with the seeded workspace data enabled for this shared preview.</li>
        </ul>
      </div>
      <div className="connection-actions">
        <button className="landing-primary-button" type="button" onClick={onRetry} disabled={retrying}>{retrying ? "Connecting…" : "Try again"}<ArrowRight size={17}/></button>
        <button className="connection-back-button" type="button" onClick={onBack}>Back to Sangath</button>
      </div>
      <small className="connection-footnote">If you manage this deployment, check the backend /health endpoint and the Vercel production environment variables.</small>
    </section>
  </main>;
}

function LoginScreen({ onLogin, loading, notify }) {
  const inviteToken = new URLSearchParams(window.location.search).get("invite");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteConfirm, setInviteConfirm] = useState("");
  const [inviteLoading, setInviteLoading] = useState(false);
  const acceptInvite = async e => {
    e.preventDefault();
    if (invitePassword.length < 12) return notify("Choose a password with at least 12 characters.", "error");
    if (invitePassword !== inviteConfirm) return notify("The passwords do not match.", "error");
    setInviteLoading(true);
    try {
      await api("/auth/accept-invite", { method: "POST", body: JSON.stringify({ token: inviteToken, password: invitePassword }) });
      window.history.replaceState({}, "", window.location.pathname);
      notify("Invitation accepted. Sign in with your email and new password.");
      setInvitePassword(""); setInviteConfirm("");
    } catch (error) { notify(error.message, "error"); }
    finally { setInviteLoading(false); }
  };
  return <div className="login-page">
    <div className="login-visual"><div className="login-visual-top"><div className="brand-mark"><HeartHandshake size={22}/></div><span>SANGATH</span></div>
      <div className="login-copy"><div className="eyebrow eyebrow-light">COLLECTIVE WORK. FAIR EARNINGS.</div><h1>One order.<br/><em>Every contribution</em><br/>accounted for.</h1><p>The operating system for women led collective enterprises. Coordinate production, protect trust and make every earning explainable.</p><div className="login-feature-list"><span><Check size={15}/> Fair work allocation</span><span><Check size={15}/> Stage wise quality</span><span><Check size={15}/> Transparent earnings</span></div></div>
      <div className="login-visual-bottom"><span>VOICE FIRST · MULTILINGUAL · OFFLINE READY</span><span>TECH4BHARAT 2026</span></div>
    </div>
    <div className="login-panel"><div className="login-form-wrap">
      {inviteToken ? <><div className="login-form-top"><div className="eyebrow">MEMBER INVITATION</div><h2>Set up your account</h2><p>Create a private password to access your work and earnings.</p></div>
        <form onSubmit={acceptInvite} className="form-stack"><label>New password<input type="password" minLength="12" autoComplete="new-password" value={invitePassword} onChange={e=>setInvitePassword(e.target.value)} required/></label><label>Confirm password<input type="password" minLength="12" autoComplete="new-password" value={inviteConfirm} onChange={e=>setInviteConfirm(e.target.value)} required/></label><Button type="submit" disabled={inviteLoading}>{inviteLoading?"Activating account…":"Accept invitation"}<ArrowRight size={16}/></Button></form>
        <p className="small-note">This one time invitation expires after three days. Do not forward the link.</p>
      </> : <><div className="login-form-top"><div className="eyebrow">WELCOME</div><h2>Sign in to Sangath</h2><p>Access your group's production workspace.</p></div>
        <form onSubmit={e=>{e.preventDefault();onLogin(email,password);}} className="form-stack"><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><Button type="submit" disabled={loading}>{loading ? "Signing in…" : "Continue to workspace"}<ArrowRight size={16}/></Button></form>
        
        
      </>}
    </div></div>
  </div>;
}


function Dashboard({ onNavigate, notify, user }) {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true);
  const refresh = () => { setLoading(true); api("/dashboard").then(setData).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false)); };
  useEffect(refresh, []);
  const m = data?.metrics || {};
  return <>
    <PageHeading eyebrow="GROUP OVERVIEW" title={`Namaste, ${user?.full_name?.split(" ")[0] || "there"} Ji`} description="Here is what needs your attention across the group today." action={<Button icon={WandSparkles} onClick={()=>onNavigate("allocation")}>Smart allocate work</Button>}/>
    <div className="stat-grid stat-grid-five">
      <Stat label="Active orders" value={loading ? "—" : m.active_orders ?? 0} note="Orders in progress" icon={ShoppingBag} tone="purple"/>
      <Stat label="Total members" value={loading ? "—" : m.total_members ?? 0} note={`${m.available_today ?? 0} available today`} icon={Users} tone="teal"/>
      <Stat label="Accepted production" value={loading ? "—" : `${m.accepted_units ?? 0} / ${m.ordered_units ?? 0}`} note={`${m.completion_pct ?? 0}% of order volume`} icon={Boxes} tone="green"/>
      <Stat label="Orders at risk" value={loading ? "—" : m.orders_at_risk ?? 0} note="Review delivery outlook" icon={AlertTriangle} tone="orange"/>
      <Stat label="Pending earnings" value={loading ? "—" : rupees(m.pending_earnings_rupees)} note="Awaiting group approval" icon={IndianRupee} tone="mint"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel production-panel"><div className="panel-head"><div><h2>Production overview</h2><p>Current order progress</p></div><button className="text-link" onClick={()=>onNavigate("orders")}>View all <ArrowRight size={14}/></button></div>
        {loading ? <div className="skeleton large"/> : <div className="production-content"><div className="donut-wrap"><div className="donut" style={{"--pct": `${m.completion_pct || 0}%`}}><div><strong>{Math.round(m.completion_pct || 0)}%</strong><small>accepted</small></div></div></div><div className="production-bars">{(data?.orders || []).slice(0,3).map((order, i)=><div className="progress-row" key={order.id}><div className="progress-meta"><strong>{order.product}</strong><span>{order.quantity} {order.product.toLowerCase().includes("bag")?"bags":"units"}</span></div><div className="progress-track"><span style={{width:`${Math.min(100, m.completion_pct || 0)}%`}} className={`bar-color bar-${i}`}/></div><small>{order.status.replaceAll("_"," ")}</small></div>)}</div></div>}
      </section>
      <section className="rescue-callout"><div className="rescue-orbit orbit-one"/><div className="rescue-orbit orbit-two"/><div className="rescue-tag"><Sparkles size={13}/> SANGATH INTELLIGENCE</div><div className="rescue-icon"><Siren size={21}/></div><Badge tone="warning">ATTENTION REQUIRED</Badge><h2>Protect the promise.<br/>Recover the order.</h2><p>Run the rescue centre to model capacity gaps and recovery options before the delivery deadline.</p><Button variant="dark" icon={ArrowRight} onClick={()=>onNavigate("rescue")}>Open rescue centre</Button></section>
      <section className="panel orders-panel"><div className="panel-head"><div><h2>Recent orders</h2><p>Buyer commitments and delivery progress</p></div><button className="text-link" onClick={()=>onNavigate("orders")}>All orders <ArrowRight size={14}/></button></div>
        <div className="table-wrap"><table><thead><tr><th>ORDER</th><th>BUYER</th><th>QUANTITY</th><th>DEADLINE</th><th>STATUS</th></tr></thead><tbody>{(data?.orders || []).slice(0,5).map(o=><tr key={o.id}><td><strong>{o.code}</strong><small>{o.product}</small></td><td>Aarohan Retail</td><td>{o.quantity}</td><td>{formatDate(o.deadline)}</td><td><Badge tone={o.status === "in_production" ? "blue" : "green"}>{o.status.replaceAll("_"," ")}</Badge></td></tr>)}</tbody></table></div>
      </section>
      <section className="panel insight-panel"><div className="panel-head"><div><h2>Today’s priorities</h2><p>Signals from the workflow</p></div><Activity size={19} className="muted-icon"/></div>
        <div className="priority-list"><div className="priority-item"><span className="priority-marker marker-orange"/><div><strong>Review delivery risk</strong><p>Check remaining work against available capacity.</p></div><button onClick={()=>onNavigate("rescue")}><ChevronRight size={16}/></button></div><div className="priority-item"><span className="priority-marker marker-purple"/><div><strong>Verify accepted quantities</strong><p>Only approved work should enter the earnings ledger.</p></div><button onClick={()=>onNavigate("quality")}><ChevronRight size={16}/></button></div><div className="priority-item"><span className="priority-marker marker-green"/><div><strong>Review member earnings</strong><p>Keep agreed rates and adjustments visible.</p></div><button onClick={()=>onNavigate("earnings")}><ChevronRight size={16}/></button></div></div>
      </section>
    </div>
  </>;
}

function OrdersPage({ notify }) {
  const [orders, setOrders] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [show, setShow] = useState(false);
  const [costingOrder, setCostingOrder] = useState(null);
  const [costingResult, setCostingResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ buyer_name: "", product_name: "", category: "textile", quantity: 500, unit: "pieces", deadline: "", template_id: "", source: "manual" });
  const [costForm, setCostForm] = useState({ materials: 12000, labour: 7500, packaging: 1500, transport: 1000, overheads: 1000, wastage: 1000, margin: 20 });
  const refresh = () => {
    setLoading(true);
    Promise.all([api("/orders"), api("/templates")]).then(([o,t]) => { setOrders(o); setTemplates(t); })
      .catch(e => notify(e.message, "error")).finally(() => setLoading(false));
  };
  useEffect(() => { refresh(); }, []);
  const create = async e => {
    e.preventDefault();
    try {
      await api("/orders", { method: "POST", body: JSON.stringify({ ...form, quantity: Number(form.quantity), deadline: form.deadline ? new Date(form.deadline).toISOString() : null, template_id: form.template_id || null }) });
      notify("Draft order created. Calculate the true cost before sending a quote."); setShow(false);
      setForm({ ...form, buyer_name: "", product_name: "" }); refresh();
    } catch (e) { notify(e.message, "error"); }
  };
  const calculateCost = async e => {
    e.preventDefault();
    try {
      const payload = {
        materials_paise: Math.round(Number(costForm.materials) * 100),
        labour_paise: Math.round(Number(costForm.labour) * 100),
        packaging_paise: Math.round(Number(costForm.packaging) * 100),
        transport_paise: Math.round(Number(costForm.transport) * 100),
        overheads_paise: Math.round(Number(costForm.overheads) * 100),
        wastage_paise: Math.round(Number(costForm.wastage) * 100),
        target_margin_bps: Math.round(Number(costForm.margin) * 100),
      };
      const result = await api(`/orders/${costingOrder.id}/costing`, { method: "POST", body: JSON.stringify(payload) });
      setCostingResult(result); notify("TrueCost calculation saved as a new quote version."); refresh();
    } catch (e) { notify(e.message, "error"); }
  };
  const acceptQuote = async order => {
    try { await api(`/orders/${order.id}/accept-quote`, { method: "POST" }); notify("Quote accepted. You can now prepare the production allocation."); refresh(); }
    catch (e) { notify(e.message, "error"); }
  };
  const openCosting = order => {
    setCostingOrder(order); setCostingResult(null);
    if (order.total_cost_paise > 0) {
      setCostForm({ materials: 0, labour: 0, packaging: 0, transport: 0, overheads: 0, wastage: 0, margin: Math.max(0, order.target_margin_bps / 100) });
    } else {
      setCostForm({ materials: 12000, labour: 7500, packaging: 1500, transport: 1000, overheads: 1000, wastage: 1000, margin: 20 });
    }
  };
  return <>
    <PageHeading eyebrow="ORDER MANAGEMENT" title="Orders" description="Turn buyer demand into a costed, feasible and accountable production plan." action={<Button icon={Plus} onClick={() => setShow(true)}>Create order</Button>}/>
    <div className="filter-bar"><div className="filter-search"><Search size={16}/><input placeholder="Search by order, product or buyer" aria-label="Search orders"/></div><div className="filter-note">{orders.length} recorded orders · quote before allocation</div></div>
    <section className="panel"><div className="panel-head"><div><h2>Order register</h2><p>Buyer commitments and production readiness</p></div><Badge tone="green">Group workspace</Badge></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>ORDER / PRODUCT</th><th>BUYER</th><th>VOLUME</th><th>DEADLINE</th><th>PRODUCTION</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
        {orders.map(o => <tr key={o.id}><td><strong>{o.order_code}</strong><small>{o.product_name}</small></td><td>{o.buyer_name}</td><td><strong>{o.quantity.toLocaleString("en-IN")}</strong> {o.unit}</td><td>{formatDate(o.deadline)}</td><td><div className="mini-progress"><span style={{ width: `${Math.min(100, o.completion_pct || 0)}%` }}/></div><small>{o.completion_pct || 0}% accepted</small></td><td><Badge tone={o.status === "in_production" ? "blue" : o.status === "draft" ? "gray" : o.status === "quoted" ? "warning" : "green"}>{o.status.replaceAll("_", " ")}</Badge></td><td><div className="table-actions">{["draft", "quoted"].includes(o.status) && <Button size="sm" variant="secondary" onClick={() => openCosting(o)}>TrueCost</Button>}{o.status === "quoted" && <Button size="sm" onClick={() => acceptQuote(o)}>Accept quote</Button>}</div></td></tr>)}
      </tbody></table>{!orders.length && !loading && <Empty icon={ShoppingBag} title="No orders yet" text="Create the first buyer order to start the production workflow."/>}{loading && <div className="skeleton large"/>}</div>
    </section>
    {show && <Modal title="Create a buyer order" subtitle="Capture the requirement. The leader reviews feasibility and pricing before commitment." onClose={() => setShow(false)}><form onSubmit={create} className="form-stack"><label>Buyer / organisation<input required value={form.buyer_name} onChange={e => setForm({ ...form, buyer_name: e.target.value })} placeholder="e.g. Aarohan Retail"/></label><label>Product name<input required value={form.product_name} onChange={e => setForm({ ...form, product_name: e.target.value })} placeholder="e.g. Reusable cotton bags"/></label><div className="form-row"><label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="textile">Garments & textiles</option><option value="food">Food processing</option><option value="handicraft">Handicrafts</option><option value="other">Other</option></select></label><label>Quantity<input type="number" min="1" required value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}/></label></div><label>Production template<select value={form.template_id} onChange={e => { const t = templates.find(x => x.id === e.target.value); setForm({ ...form, template_id: e.target.value, unit: t?.unit || form.unit, category: t?.category || form.category, product_name: form.product_name || t?.name || "" }); }}><option value="">Choose later</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select></label><div className="form-row"><label>Unit<input value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })}/></label><label>Delivery deadline<input type="date" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })}/></label></div><label>Specifications<textarea rows="2" value={form.specifications?.notes || ""} onChange={e => setForm({ ...form, specifications: { notes: e.target.value } })} placeholder="Material, size, quality, packaging or delivery terms"/></label><div className="modal-actions"><Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button><Button type="submit">Create draft order</Button></div></form></Modal>}
    {costingOrder && <Modal title={`TrueCost · ${costingOrder.order_code}`} subtitle={`${costingOrder.quantity} ${costingOrder.unit} · Enter rupee costs from supplier quotes and agreed labour rates.`} onClose={() => { setCostingOrder(null); setCostingResult(null); }}><form className="form-stack" onSubmit={calculateCost}><div className="form-grid-two">{[["materials","Raw materials"],["labour","Member labour"],["packaging","Packaging"],["transport","Transport"],["overheads","Overheads"],["wastage","Wastage reserve"]].map(([key,label]) => <label key={key}>{label} (₹)<input type="number" min="0" step="0.01" value={costForm[key]} onChange={e => setCostForm({ ...costForm, [key]: e.target.value })} required/></label>)}</div><label>Target gross margin (%)<input type="number" min="0" max="80" step="0.5" value={costForm.margin} onChange={e => setCostForm({ ...costForm, margin: e.target.value })} required/></label><Button type="submit">Calculate and save quote</Button></form>{costingResult && <div className="costing-result"><div className="summary-line"><span>Total production cost</span><strong>{money(costingResult.total_cost_paise)}</strong></div><div className="summary-line"><span>Cost per unit</span><strong>{money(costingResult.per_unit_cost_paise)}</strong></div><div className="summary-line"><span>Recommended quote</span><strong>{money(costingResult.quote_paise)}</strong></div><div className="summary-line"><span>Contribution at target margin</span><strong className="amount-positive">{money(costingResult.contribution_paise)}</strong></div><p className="small-note">Quote saved as version {costingOrder.quote_version ? costingOrder.quote_version + 1 : 1}. Confirm supplier and labour inputs before sending the quote to the buyer.</p></div>}</Modal>}
  </>;
}


function MembersPage({ notify }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [invitation, setInvitation] = useState(null);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", preferred_language: "hi", member_code: "", skills: "", capacity_per_day: 30, available_hours_per_day: 4 });
  const refresh = () => { setLoading(true); api("/members").then(setMembers).catch(e => notify(e.message, "error")).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const createInvite = async e => {
    e.preventDefault();
    try {
      const result = await api("/members", { method: "POST", body: JSON.stringify({ ...form, skills: form.skills.split(",").map(s => s.trim()).filter(Boolean), capacity_per_day: Number(form.capacity_per_day), available_hours_per_day: Number(form.available_hours_per_day), member_code: form.member_code || null }) });
      setInvitation(result); notify(result.delivery === "email" ? "Secure invitation email sent." : "Member created. Copy the one time invitation link.");
      setShowInvite(false); setForm({ full_name: "", email: "", phone: "", preferred_language: "hi", member_code: "", skills: "", capacity_per_day: 30, available_hours_per_day: 4 }); refresh();
    } catch (e) { notify(e.message, "error"); }
  };
  const filtered = members.filter(m => (m.name + " " + m.member_code + " " + m.skills.join(" ")).toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="PEOPLE & CAPACITY" title="Members" description="Skills, availability and earning opportunities across the group." action={<Button icon={Users} onClick={() => { setInvitation(null); setShowInvite(true); }}>Invite member</Button>}/>
    <div className="stat-grid stat-grid-three"><Stat label="Registered members" value={members.length} note="Group member profiles" icon={Users} tone="purple"/><Stat label="Available today" value={members.filter(m => m.available_today).length} note="Ready for assignments" icon={CheckCircle2} tone="green"/><Stat label="Skills recorded" value={new Set(members.flatMap(m => m.skills)).size} note="Across the group" icon={WandSparkles} tone="teal"/></div>
    <section className="panel"><div className="panel-head"><div><h2>Member directory</h2><p>Capacity and skill profiles used by FairWork</p></div><div className="filter-search compact"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a member"/></div></div><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>SKILLS</th><th>HOURS / DAY</th><th>CAPACITY / DAY</th><th>LANGUAGE</th><th>AVAILABILITY</th></tr></thead><tbody>{filtered.map(m => <tr key={m.id}><td><div className="member-cell"><span className="avatar avatar-soft">{initials(m.name)}</span><div><strong>{m.name}</strong><small>{m.member_code}</small></div></div></td><td><div className="chip-list">{m.skills.slice(0, 3).map(s => <span className="skill-chip" key={s}>{s}</span>)}</div></td><td>{m.available_hours_per_day} hrs</td><td>{m.capacity_per_day} units</td><td>{({ hi: "Hindi", kn: "Kannada", en: "English" }[m.preferred_language] || m.preferred_language)}</td><td><Badge tone={m.available_today ? "green" : "gray"}>{m.available_today ? "Available" : "Unavailable"}</Badge></td></tr>)}</tbody></table>{loading && <div className="skeleton large"/>}</div></section>
    {showInvite && <Modal title="Invite an SHG member" subtitle="Create a member profile and send a one time password setup link." onClose={() => setShowInvite(false)}><form className="form-stack" onSubmit={createInvite}><label>Full name<input value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required/></label><label>Email address<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required/></label><label>Phone (optional)<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}/></label><div className="form-row"><label>Preferred language<select value={form.preferred_language} onChange={e => setForm({ ...form, preferred_language: e.target.value })}><option value="hi">Hindi</option><option value="kn">Kannada</option><option value="en">English</option></select></label><label>Member code<input value={form.member_code} onChange={e => setForm({ ...form, member_code: e.target.value })} placeholder="Auto generated"/></label></div><label>Skills (comma separated)<input value={form.skills} onChange={e => setForm({ ...form, skills: e.target.value })} placeholder="stitching, finishing, packing"/></label><div className="form-row"><label>Units per day<input type="number" min="1" max="500" value={form.capacity_per_day} onChange={e => setForm({ ...form, capacity_per_day: e.target.value })}/></label><label>Hours per day<input type="number" min="1" max="12" value={form.available_hours_per_day} onChange={e => setForm({ ...form, available_hours_per_day: e.target.value })}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button><Button type="submit">Create and invite</Button></div></form></Modal>}
    {invitation && <Modal title="Invitation created" subtitle="Share this secure link with the member. It expires in three days." onClose={() => setInvitation(null)}><div className="form-stack"><div className="notice notice-green"><CheckCircle2 size={18}/><div><strong>{invitation.name} has been added</strong><p>{invitation.delivery === "email" ? "An invitation email was sent to the member." : "Copy the secure invitation link and share it with the invited member."}</p></div></div>{invitation.invite_url && <><label>One time invitation link<input readOnly value={invitation.invite_url}/></label><Button icon={Download} onClick={() => navigator.clipboard?.writeText(invitation.invite_url).then(() => notify("Invitation link copied."))}>Copy invitation link</Button></>}</div></Modal>}
  </>;
}


function AllocationPage({ notify }) {
  const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [days,setDays]=useState(7);const [proposal,setProposal]=useState(null);const [proposalTasks,setProposalTasks]=useState([]);const [loading,setLoading]=useState(false);
  useEffect(()=>{api("/orders").then(rows=>{setOrders(rows);if(rows.length)setSelected(rows[0].id);}).catch(e=>notify(e.message,"error"));},[]);
  const refreshProposal = async () => { if (!selected) return; try { const detail = await api(`/orders/${selected}`); setProposalTasks(detail.tasks || []); } catch (e) { notify(e.message,"error"); } };
  const generate=async()=>{if(!selected)return;setLoading(true);try{const result=await api(`/orders/${selected}/allocations/generate?days_available=${days}`,{method:"POST"});setProposal(result);await refreshProposal();notify("FairWork generated a proposal. Each member must accept before the leader activates it.");}catch(e){notify(e.message,"error");}finally{setLoading(false);}};
  const approve=async()=>{try{const result=await api(`/orders/${selected}/allocations/approve`,{method:"POST"});notify(`${result.tasks_activated} tasks activated after member and leader approval.`);setProposal(null);setProposalTasks([]);}catch(e){notify(e.message,"error");}};
  const order=orders.find(o=>o.id===selected);
  return <><PageHeading eyebrow="FAIRWORK ENGINE" title="Smart allocation" description="Build a capacity aware starting point. Review every assignment before it becomes active." action={<Button icon={WandSparkles} onClick={generate} disabled={!selected||loading}>{loading?"Calculating…":"Generate allocation"}</Button>}/>
    <div className="notice notice-purple"><ShieldCheck size={20}/><div><strong>Fairness rules are visible and adjustable</strong><p>Skill fit, available hours, capacity, workload and work preferences are considered. Members accept; the leader approves.</p></div><Badge tone="purple">HUMAN APPROVAL REQUIRED</Badge></div>
    <section className="panel allocation-config"><div className="form-row"><label>Order<select value={selected} onChange={e=>{setSelected(e.target.value);setProposal(null);setProposalTasks([]);}}>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name} · {o.quantity} {o.unit}</option>)}</select></label><label>Planning window<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={3}>3 days</option><option value={7}>7 days</option><option value={10}>10 days</option><option value={14}>14 days</option><option value={21}>21 days</option></select></label><div className="allocation-order-meta"><small>ORDER VOLUME</small><strong>{order?.quantity || 0} {order?.unit || "units"}</strong></div></div></section>
    {proposal ? <><div className="allocation-result-grid"><div className="panel allocation-table-panel"><div className="panel-head"><div><h2>Proposed member allocation</h2><p>{proposal.proposal_task_count} proposed task assignments · {proposal.member_count} members</p></div><Badge tone={proposal.feasible?"green":"warning"}>{proposal.feasible?"Capacity covered":"Capacity gap"}</Badge></div><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>OPERATION</th><th>PLANNED UNITS</th><th>EST. EARNINGS</th><th>SKILL MATCH</th></tr></thead><tbody>{proposal.allocations?.map((a,i)=><tr key={i}><td><strong>{a.member_name}</strong></td><td>{a.operation}</td><td>{a.planned_quantity}</td><td>{money(a.estimated_earnings_paise)}</td><td><Badge tone={a.skill_match?"green":"warning"}>{a.skill_match?"Verified skill":"Review skill"}</Badge></td></tr>)}</tbody></table></div>{proposal.warnings?.map((w,i)=><div className="inline-warning" key={i}><AlertTriangle size={14}/>{w}</div>)}</div><div className="panel allocation-summary"><div className="summary-ring"><strong>{proposal.feasible?"100%":"Review"}</strong><small>capacity check</small></div><h3>Allocation review</h3><p>{proposal.feasible?"The proposed plan fits the selected capacity window.":"The order has a capacity gap. Review and resolve before approval."}</p><div className="summary-line"><span>Members involved</span><strong>{proposal.member_count}</strong></div><div className="summary-line"><span>Est. labour cost</span><strong>{money(proposal.total_estimated_labour_paise)}</strong></div><div className="summary-line"><span>Days available</span><strong>{proposal.days_available}</strong></div><div className="summary-line"><span>Members accepted</span><strong>{proposalTasks.filter(t=>t.member_accepted).length} / {proposalTasks.length}</strong></div><Button variant="secondary" icon={RefreshCw} onClick={refreshProposal}>Refresh member acceptance</Button><Button icon={Check} onClick={approve} disabled={!proposal.feasible || !proposalTasks.length || proposalTasks.some(t=>!t.member_accepted)}>Approve & activate</Button><small className="muted">Every assigned member must accept. The leader then approves the full allocation.</small></div></div></> : <div className="allocation-empty panel"><div className="allocation-illustration"><WandSparkles size={32}/></div><h2>Build the fairest workable plan</h2><p>Choose an order and planning window, then generate a proposed task split using verified skills and member capacity.</p><Button icon={WandSparkles} onClick={generate} disabled={!selected||loading}>Generate smart allocation</Button></div>}
  </>;
}

function RescuePage({ notify }) {
  const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [days,setDays]=useState(3);const [result,setResult]=useState(null);const [loading,setLoading]=useState(false);
  useEffect(()=>{api("/orders").then(rows=>{setOrders(rows);const active=rows.find(o=>o.status==="in_production")||rows[0];if(active)setSelected(active.id);}).catch(e=>notify(e.message,"error"));},[]);
  const run=async()=>{setLoading(true);try{setResult(await api(`/rescue/simulate?order_id=${selected}&days_remaining=${days}`,{method:"POST"}));}catch(e){notify(e.message,"error");}finally{setLoading(false);}};
  return <><PageHeading eyebrow="PRODUCTION RECOVERY" title="AI rescue center" description="Detect delays, protect deadlines and recover production without silently moving anyone's work." action={<Button icon={Sparkles} onClick={run} disabled={!selected||loading}>{loading?"Simulating…":"Simulate disruption"}</Button>}/>
    <div className="rescue-hero"><div className="rescue-hero-copy"><Badge tone="warning">SCENARIO SIMULATION</Badge><h2>When a member falls behind,<br/>the order should not fail.</h2><p>Model remaining production, capacity and potential bottlenecks. Sangath recommends recovery steps, while members and leaders retain control.</p></div><div className="rescue-hero-art"><div className="radar-circle"><div/><div/><div/><Siren size={28}/></div></div></div>
    <div className="panel rescue-controls"><label>Order<select value={selected} onChange={e=>{setSelected(e.target.value);setResult(null);}}>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name}</option>)}</select></label><label>Days remaining<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={1}>1 day</option><option value={2}>2 days</option><option value={3}>3 days</option><option value={5}>5 days</option><option value={7}>7 days</option></select></label><Button icon={Sparkles} onClick={run} disabled={!selected||loading}>Run recovery simulation</Button></div>
    {result && <div className="rescue-result"><div className={`risk-banner risk-${result.risk_level}`}><div><small>DELIVERY RISK</small><h2>{result.risk_level.toUpperCase()}</h2><p>{result.note}</p></div><div className="risk-metric"><strong>{result.capacity_gap}</strong><small>unit capacity gap</small></div></div><div className="stat-grid stat-grid-three"><Stat label="Remaining production" value={result.remaining_quantity} note="Units not yet completed" icon={Package} tone="purple"/><Stat label="Available capacity" value={result.available_capacity} note={`${result.days_remaining} days × group capacity`} icon={Users} tone="teal"/><Stat label="Recovery options" value={result.suggestions.length} note="Tasks requiring review" icon={RefreshCw} tone="green"/></div><section className="panel"><div className="panel-head"><div><h2>Recommended recovery actions</h2><p>These are proposals, not automatic reassignment.</p></div><Badge tone="warning">Approval required</Badge></div>{result.suggestions.map((s,i)=><div className="recovery-row" key={i}><div className="recovery-index">0{i+1}</div><div><strong>{s.operation}</strong><p>{s.recommendation}</p></div><Badge tone="blue">{s.remaining_quantity} remaining</Badge></div>)}</section></div>}
  </>;
}

function QualityPage({ notify }) {
  const [inspections,setInspections]=useState([]);const [loading,setLoading]=useState(true);const [orders,setOrders]=useState([]);const [tasks,setTasks]=useState([]);const [show,setShow]=useState(false);const [form,setForm]=useState({task_id:"",submitted_quantity:1,remarks:""});
  const refresh=()=>{setLoading(true);Promise.all([api("/quality/inspections"),api("/orders")]).then(([i,o])=>{setInspections(i);setOrders(o);const taskRows=o.flatMap(()=>[]);}).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false));};
  useEffect(()=>{refresh();api("/orders").then(async rows=>{const details=await Promise.all(rows.slice(0,5).map(o=>api(`/orders/${o.id}`)));setTasks(details.flatMap(d=>d.tasks.map(t=>({...t,order_code:d.order_code,product_name:d.product_name}))).filter(t=>t.completed_quantity>t.accepted_quantity));}).catch(()=>{});},[]);
  const create=async e=>{e.preventDefault();try{await api(`/tasks/${form.task_id}/inspections`,{method:"POST",body:JSON.stringify({submitted_quantity:Number(form.submitted_quantity),checklist:{visual_check:true},remarks:form.remarks})});notify("Inspection submitted for human review.");setShow(false);refresh();}catch(e){notify(e.message,"error");}};
  const review=async (inspection,decision)=>{const accepted=decision==="accepted"?inspection.submitted_quantity:0;const rejected=inspection.submitted_quantity-accepted;try{await api(`/quality/inspections/${inspection.id}/review`,{method:"POST",body:JSON.stringify({accepted_quantity:accepted,rejected_quantity:rejected,result:decision==="accepted"?"accepted":"rework",remarks:decision==="accepted"?"Visual and checklist review passed":"Returned for correction"})});notify("Quality decision recorded. Accepted work is now reflected in the earnings ledger.");refresh();}catch(e){notify(e.message,"error");}};
  return <><PageHeading eyebrow="QUALITY AT SOURCE" title="Quality check" description="Inspect submitted work before accepted quantities enter member earnings." action={<Button icon={Plus} onClick={()=>setShow(true)} disabled={!tasks.length}>New inspection</Button>}/>
    <div className="notice notice-blue"><ShieldCheck size={19}/><div><strong>Quality decisions remain with the group.</strong><p>Sangath stores evidence and recommendations. An authorised inspector makes the final acceptance or rework decision.</p></div></div>
    <div className="qc-grid">{inspections.map((i,index)=><div className="qc-card panel" key={i.id}><div className={`qc-art qc-art-${index%3}`}><Package size={24}/><strong>{i.order_id.slice(0,7).toUpperCase()}</strong></div><div className="qc-card-head"><div><small>INSPECTION RECORD</small><h3>{i.result.replaceAll("_"," ")}</h3></div><Badge tone={i.result==="pending"?"warning":i.result==="accepted"?"green":"orange"}>{i.result}</Badge></div><div className="qc-stats"><div><small>Submitted</small><strong>{i.submitted_quantity}</strong></div><div><small>Accepted</small><strong>{i.accepted_quantity}</strong></div><div><small>Rejected</small><strong>{i.rejected_quantity}</strong></div></div><p className="qc-remarks">{i.remarks||"No reviewer remarks yet."}</p>{i.result==="pending"&&<div className="qc-actions"><Button variant="secondary" size="sm" onClick={()=>review(i,"rework")}>Flag for rework</Button><Button size="sm" onClick={()=>review(i,"accepted")}>Approve batch</Button></div>}</div>)}</div>
    {!inspections.length&&!loading&&<div className="panel"><Empty icon={ClipboardCheck} title="No inspections submitted" text="Create an inspection from completed member work. Accepted quantities are the only ones that enter earnings."/></div>}
    {show&&<Modal title="Submit a quality inspection" subtitle="Choose completed work that has not yet been accepted." onClose={()=>setShow(false)}><form className="form-stack" onSubmit={create}><label>Production task<select required value={form.task_id} onChange={e=>setForm({...form,task_id:e.target.value})}><option value="">Select task</option>{tasks.map(t=><option value={t.id} key={t.id}>{t.order_code} · {t.operation} · {t.completed_quantity-t.accepted_quantity} awaiting inspection</option>)}</select></label><label>Quantity submitted<input type="number" min="1" required value={form.submitted_quantity} onChange={e=>setForm({...form,submitted_quantity:e.target.value})}/></label><label>Inspector notes<textarea rows="3" value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})} placeholder="Describe the check performed…"/></label><div className="modal-actions"><Button variant="secondary" onClick={()=>setShow(false)}>Cancel</Button><Button type="submit">Submit inspection</Button></div></form></Modal>}
  </>;
}

function EarningsPage({ notify }) {
  const [earnings,setEarnings]=useState(null);const [settlements,setSettlements]=useState([]);const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [detail,setDetail]=useState(null);const [loading,setLoading]=useState(true);
  const refresh=()=>{setLoading(true);Promise.all([api("/earnings"),api("/settlements"),api("/orders")]).then(([e,s,o])=>{setEarnings(e);setSettlements(s);setOrders(o);}).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false));};useEffect(() => { refresh(); }, []);
  const draft=async()=>{try{const s=await api(`/settlements/draft?order_id=${selected}`,{method:"POST"});notify(`Settlement draft created for ${rupees(s.total_rupees)}. Group approval required.`);refresh();}catch(e){notify(e.message,"error");}};
  const approve=async id=>{try{const res=await api(`/settlements/${id}/approve`,{method:"POST",body:JSON.stringify({decision:"approved",comments:"Reviewed against accepted work records."})});notify(`Approval recorded. Status: ${res.status}.`);refresh();}catch(e){notify(e.message,"error");}};
  const markPaid=async id=>{const ref=prompt("Enter bank or UPI transaction reference. This records a completed external payment; it does not initiate one.");if(!ref)return;try{await api(`/settlements/${id}/mark-paid`,{method:"POST",body:JSON.stringify({payment_reference:ref,payment_method:"upi"})});notify("External payment reference reconciled.");refresh();}catch(e){notify(e.message,"error");}};
  return <><PageHeading eyebrow="TRUST & FINANCIAL TRANSPARENCY" title="Earnings & payments" description="Every rupee links back to accepted production and a disclosed rate." action={<Button icon={FileText} variant="secondary" onClick={()=>notify("Export can be generated from the ledger API in a future deployment integration.","info")}>Export statement</Button>}/>
    <div className="earnings-hero"><div><div className="eyebrow eyebrow-light">GROUP EARNINGS LEDGER</div><h2>{rupees((earnings?.total_earned_paise||0)/100)}</h2><p>Total earned in the current member view. Group settlements remain separately governed.</p></div><div className="earnings-hero-metrics"><div><small>Paid</small><strong>{rupees((earnings?.total_paid_paise||0)/100)}</strong></div><div><small>Pending</small><strong>{rupees((earnings?.pending_paise||0)/100)}</strong></div></div></div>
    <div className="earnings-grid"><section className="panel"><div className="panel-head"><div><h2>My earning passbook</h2><p>Private member record · Accepted work only</p></div><Badge tone="green">Formula based</Badge></div><div className="table-wrap"><table><thead><tr><th>ENTRY</th><th>DESCRIPTION</th><th>DATE</th><th>AMOUNT</th></tr></thead><tbody>{(earnings?.entries||[]).map(e=><tr key={e.id}><td><Badge tone={e.type==="payout"?"blue":"green"}>{e.type}</Badge></td><td>{e.description}</td><td>{formatDate(e.created_at)}</td><td className={e.amount_paise<0?"amount-negative":"amount-positive"}>{money(e.amount_paise)}</td></tr>)}</tbody></table></div>{!earnings?.entries?.length&&<Empty icon={Wallet} title="No ledger entries" text="Accepted task quantities will appear here after inspection."/>}</section>
      <section className="panel settlement-create"><div className="panel-head"><div><h2>Prepare settlement</h2><p>Draft payout statements from accepted work.</p></div><ShieldCheck size={19} className="muted-icon"/></div><label>Completed order<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose order</option>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name}</option>)}</select></label><Button icon={FileCheck2} onClick={draft} disabled={!selected}>Generate settlement draft</Button><p className="small-note">The group must reach its configured approval quorum before a payment reference can be recorded.</p></section></div>
    <section className="panel settlement-panel"><div className="panel-head"><div><h2>Group settlements</h2><p>Approval and payment reconciliation history</p></div><Badge tone="warning">Approval governed</Badge></div><div className="table-wrap"><table><thead><tr><th>SETTLEMENT</th><th>ORDER</th><th>MEMBERS</th><th>TOTAL</th><th>APPROVALS</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{settlements.map(s=><tr key={s.id}><td><strong>{s.id.slice(0,8).toUpperCase()}</strong></td><td>{s.order_code}</td><td>{s.member_count}</td><td><strong>{money(s.total_paise)}</strong></td><td>{s.approval_count} / {s.approval_quorum}</td><td><Badge tone={s.status==="paid"?"green":s.status==="approved"?"blue":"warning"}>{s.status.replaceAll("_"," ")}</Badge></td><td>{s.status==="pending_approval"?<Button size="sm" onClick={()=>approve(s.id)}>Approve</Button>:s.status==="approved"?<Button size="sm" onClick={()=>markPaid(s.id)}>Record payment</Button>:<button className="text-link" onClick={()=>api(`/settlements/${s.id}`).then(setDetail).catch(e=>notify(e.message,"error"))}>Details <ChevronRight size={14}/></button>}</td></tr>)}</tbody></table></div></section>
    {detail&&<Modal title="Settlement detail" subtitle="Individual earnings and approval trail" onClose={()=>setDetail(null)} wide><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>ACCEPTED</th><th>RATE</th><th>GROSS</th><th>ADJUSTMENT</th><th>NET PAYABLE</th></tr></thead><tbody>{detail.lines.map((l,i)=><tr key={i}><td>{l.member_name}</td><td>{l.accepted_quantity}</td><td>{money(l.rate_paise)}</td><td>{money(l.gross_paise)}</td><td>{money(l.adjustment_paise)}</td><td><strong>{money(l.net_paise)}</strong></td></tr>)}</tbody></table></div><h3 className="subsection-title">Approvals</h3>{detail.approvals.map((a,i)=><div className="approval-row" key={i}><span>{a.approver}</span><Badge tone={a.decision==="approved"?"green":"orange"}>{a.decision}</Badge><small>{a.comments}</small></div>)}</Modal>}
  </>;
}

function InventoryPage({ notify }) {
  const [items,setItems]=useState([]);const [movement,setMovement]=useState(null);const [qty,setQty]=useState(1);const [notes,setNotes]=useState("");const refresh=()=>api("/inventory").then(setItems).catch(e=>notify(e.message,"error"));useEffect(() => { refresh(); }, []);
  const save=async e=>{e.preventDefault();try{await api("/inventory/movements",{method:"POST",body:JSON.stringify({item_id:movement.id,movement_type:movement.type,quantity_milli:Math.round(Number(qty)*1000),notes})});notify("Stock movement recorded.");setMovement(null);refresh();}catch(e){notify(e.message,"error");}};
  return <><PageHeading eyebrow="MATERIAL CUSTODY" title="Materials & stock" description="Track what was purchased, issued, returned, consumed and lost." action={<Button icon={RefreshCw} variant="secondary" onClick={refresh}>Refresh stock</Button>}/><div className="stat-grid stat-grid-three"><Stat label="Material lines" value={items.length} note="Tracked stock items" icon={Package} tone="purple"/><Stat label="Low stock alerts" value={items.filter(x=>x.low_stock).length} note="At or below reorder level" icon={AlertTriangle} tone="orange"/><Stat label="Movement control" value="Enabled" note="Every change has an actor" icon={ShieldCheck} tone="green"/></div><section className="panel"><div className="panel-head"><div><h2>Inventory register</h2><p>Available stock and reorder thresholds</p></div></div><div className="table-wrap"><table><thead><tr><th>MATERIAL</th><th>AVAILABLE</th><th>REORDER LEVEL</th><th>UNIT COST</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td><strong>{i.name}</strong></td><td>{i.quantity.toLocaleString("en-IN")} {i.unit}</td><td>{i.reorder_level} {i.unit}</td><td>{money(i.unit_cost_paise)} / {i.unit}</td><td><Badge tone={i.low_stock?"warning":"green"}>{i.low_stock?"Reorder":"Healthy"}</Badge></td><td><button className="text-link" onClick={()=>{setMovement({...i,type:"receive"});setQty(1);}}>Record movement <ChevronRight size={14}/></button></td></tr>)}</tbody></table></div></section>{movement&&<Modal title={`Record ${movement.name} movement`} subtitle="This action updates stock and creates an auditable inventory movement." onClose={()=>setMovement(null)}><form className="form-stack" onSubmit={save}><label>Movement type<select value={movement.type} onChange={e=>setMovement({...movement,type:e.target.value})}><option value="receive">Receive stock</option><option value="issue">Issue to production</option><option value="return">Return unused stock</option><option value="waste">Record wastage</option></select></label><label>Quantity ({movement.unit})<input type="number" min="0.001" step="0.001" value={qty} onChange={e=>setQty(e.target.value)} required/></label><label>Reference / note<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows="2"/></label><div className="modal-actions"><Button variant="secondary" onClick={()=>setMovement(null)}>Cancel</Button><Button type="submit">Save movement</Button></div></form></Modal>}</>;
}

function TemplatesPage({ notify }) {
  const [templates,setTemplates]=useState([]);const [show,setShow]=useState(false);const [name,setName]=useState("");const [category,setCategory]=useState("textile");const [unit,setUnit]=useState("pieces");const refresh=()=>api("/templates").then(setTemplates).catch(e=>notify(e.message,"error"));useEffect(() => { refresh(); }, []);
  const create=async e=>{e.preventDefault();try{await api("/templates",{method:"POST",body:JSON.stringify({name,category,unit,operations:[{name:"production",skill:category,rate_paise:1000}],materials:[],qc_checks:[{name:"Final visual check",stage:"production"}],instructions:{}})});notify("Production template created.");setShow(false);setName("");refresh();}catch(e){notify(e.message,"error");}};
  return <><PageHeading eyebrow="CONFIGURABLE ENTERPRISE ENGINE" title="Production templates" description="One platform for garments, food processing, handicrafts and other products." action={<Button icon={Plus} onClick={()=>setShow(true)}>New template</Button>}/><div className="template-grid">{templates.map(t=><div className="template-card panel" key={t.id}><div className={`template-icon template-${t.category}`}><Package size={22}/></div><div className="template-category">{t.category.toUpperCase()} · VERSION {t.version}</div><h2>{t.name}</h2><p>{t.operations.length} production stages · {t.materials.length} materials · {t.qc_checks.length} quality checks</p><div className="template-stages">{t.operations.map((o,i)=><span key={i}>{o.name}</span>)}</div><div className="template-footer"><span>Unit: {t.unit}</span><Badge tone="green">Active</Badge></div></div>)}</div>{show&&<Modal title="Create production template" subtitle="Define a reusable category template. You can configure detailed stages after creation." onClose={()=>setShow(false)}><form className="form-stack" onSubmit={create}><label>Template name<input value={name} onChange={e=>setName(e.target.value)} required/></label><div className="form-row"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="textile">Textile</option><option value="food">Food processing</option><option value="handicraft">Handicraft</option><option value="other">Other</option></select></label><label>Unit<input value={unit} onChange={e=>setUnit(e.target.value)}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setShow(false)}>Cancel</Button><Button type="submit">Create template</Button></div></form></Modal>}</>;
}

function ReportsPage({ notify }) {
  const [summary,setSummary]=useState(null);const [publicData,setPublicData]=useState(null);const [stateData,setStateData]=useState(null);
  const refresh=()=>Promise.all([api("/reports/summary"),api("/public-data/status"),api("/public-data/state-enterprises")]).then(([s,p,st])=>{setSummary(s);setPublicData(p);setStateData(st);}).catch(e=>notify(e.message,"error"));
  useEffect(()=>{refresh();},[]);
  const leadingStates=(stateData?.records||[]).slice().sort((a,b)=>b.number_of_shg_enterprises-a.number_of_shg_enterprises).slice(0,10);
  return <><PageHeading eyebrow="ENTERPRISE INTELLIGENCE" title="Reports & insights" description="Measure performance using group records. Keep national context separate from local operating data." action={<Button icon={RefreshCw} variant="secondary" onClick={refresh}>Refresh reports</Button>}/>
    <section className="panel"><div className="panel-head"><div><h2>Group operating summary</h2><p>Current records in the selected SHG workspace</p></div><Badge tone="green">Current workspace</Badge></div><div className="stat-grid stat-grid-four"><Stat label="Orders" value={summary?.order_count??"—"} icon={ShoppingBag} tone="purple"/><Stat label="Units ordered" value={(summary?.units_ordered??0).toLocaleString("en-IN")} icon={Package} tone="teal"/><Stat label="Units accepted" value={(summary?.units_accepted??0).toLocaleString("en-IN")} icon={CheckCircle2} tone="green"/><Stat label="Earned" value={money(summary?.earned_paise||0)} icon={Wallet} tone="mint"/></div><div className="report-status-list">{Object.entries(summary?.orders_by_status||{}).map(([k,v])=><div key={k}><span>{k.replaceAll("_"," ")}</span><strong>{v}</strong></div>)}</div></section>
    <section className="panel public-context"><div className="panel-head"><div><h2>National SHG programme context</h2><p>Official programme figures. These are not records of this group.</p></div><Badge tone="blue">PUBLIC SOURCES</Badge></div><div className="public-stats">{(publicData?.official_context||[]).map(m=><div className="public-stat" key={m.metric}><small>{m.metric}</small><strong>{m.value}</strong><span>As of {formatDate(m.as_of)}</span><a href={m.url} target="_blank" rel="noreferrer">Source <ArrowUpRight size={12}/></a></div>)}</div>
      <div className="public-state-section"><div className="panel-head"><div><h2>SHG enterprises registered on SHE-LEAPS</h2><p>State and UT distribution from the Ministry annexure · 4 August 2026</p></div><strong className="public-total">{(stateData?.total||0).toLocaleString("en-IN")}</strong></div><div className="table-wrap"><table className="public-state-table"><thead><tr><th>State / Union Territory</th><th>Registered enterprises</th></tr></thead><tbody>{leadingStates.map(r=><tr key={r.state_or_ut}><td>{r.state_or_ut}</td><td>{r.number_of_shg_enterprises.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div><p className="small-note">These are registered enterprises as reported in the SHE-LEAPS annexure. They are not member counts, do not prove that an enterprise is active or order-ready, and are not Sangath customers. <a href={stateData?.source_url} target="_blank" rel="noreferrer">Open Ministry source <ArrowUpRight size={12}/></a></p></div>
      <div className="data-connector-note"><div><strong>Village-level data connector</strong><p>{publicData?.ogd_dataset?.availability || "Checking OGD catalogue…"}</p><small>Dataset: {publicData?.ogd_dataset?.title}</small></div><Badge tone={publicData?.ogd_dataset?.connector_ready?"green":"warning"}>{publicData?.ogd_dataset?.connector_ready?"Configured":"Needs resource access"}</Badge></div><p className="small-note">{publicData?.operational_data}</p></section>
  </>;
}

function SettingsPage({ notify }) {
  const [status,setStatus]=useState(null);useEffect(()=>{api("/public-data/status").then(setStatus).catch(e=>notify(e.message,"error"));},[]);
  return <><PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings & data" description="Manage access, integrations and the provenance of every dataset."/><div className="settings-grid"><section className="panel"><div className="panel-head"><div><h2>Data integrations</h2><p>Connect providers only after receiving approved credentials.</p></div><ShieldCheck size={19} className="muted-icon"/></div><div className="integration-row"><div className="integration-icon">BH</div><div><strong>BHASHINI language services</strong><p>Optional text translation. Speech input and playback use supported browser APIs until provider ASR and TTS pipelines are configured.</p><small>Configure BHASHINI_INFERENCE_KEY in backend .env</small></div><Badge tone="warning">Optional</Badge></div><div className="integration-row"><div className="integration-icon integration-blue">OG</div><div><strong>Open Government Data Platform</strong><p>The OGD catalogue lists a village-wise SHG and member count dataset, but the reviewed public metadata does not expose a confirmed download URL or resource ID.</p><small>Configure DATA_GOV_API_KEY and the verified resource identifier.</small></div><Badge tone="warning">Needs access</Badge></div><div className="integration-row"><div className="integration-icon integration-gold">DB</div><div><strong>PostgreSQL + LangGraph checkpoints</strong><p>Durable workflow state for production deployments.</p><small>Configure DATABASE_URL and LANGGRAPH_CHECKPOINT_URL.</small></div><Badge tone="blue">Production</Badge></div></section><section className="panel"><div className="panel-head"><div><h2>Trust and access controls</h2><p>Controls built into the operational workflows</p></div></div><div className="setting-line"><ShieldCheck size={18}/><div><strong>Role based access</strong><p>Members see their own tasks and earnings. Leaders manage group workflows.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><Wallet size={18}/><div><strong>Group approved payouts</strong><p>Settlement quorum is required before payment reconciliation.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><FileCheck2 size={18}/><div><strong>Immutable financial entries</strong><p>Corrections use adjustments and reversals, not edits to past credits.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><WifiOff size={18}/><div><strong>Offline progress sync</strong><p>Idempotent task updates can be queued and replayed after reconnection.</p></div><Badge tone="green">Enabled</Badge></div></section></div></>;
}

function MemberPortal({ user, language, setLanguage, onLeaderMode, onSwitchWorkspace, onCreateAccount, notify, online }) {
  const [tasks,setTasks]=useState([]);const [earnings,setEarnings]=useState(null);const [selected,setSelected]=useState(null);const [qty,setQty]=useState(1);const [note,setNote]=useState("");const [showProgress,setShowProgress]=useState(false);const [pendingSync,setPendingSync]=useState(0);const [rejectedSync,setRejectedSync]=useState([]);
  const refresh=()=>Promise.all([api("/tasks/mine"),api("/earnings"),queuedCount(),rejectedMutations()]).then(([t,e,q,r])=>{setTasks(t);setEarnings(e);setPendingSync(q);setRejectedSync(r);}).catch(e=>notify(e.message,"error"));
  useEffect(() => { refresh(); }, [online]);
  useEffect(() => { const handler=()=>refresh();window.addEventListener("sangath-sync-complete",handler);return()=>window.removeEventListener("sangath-sync-complete",handler); }, []);
  const clearReviewedMutation=async id=>{await removeQueuedMutation(id);setRejectedSync(await rejectedMutations());notify("Local conflict record cleared. Confirm the work update with your group leader.","info");};
  const save=async e=>{e.preventDefault();const mutationId=crypto.randomUUID();const payload={quantity:Number(qty),note,mutation_id:mutationId};try{const result=await api(`/tasks/${selected.id}/progress`,{method:"POST",body:JSON.stringify(payload)});notify(`Progress saved. ${result.remaining_quantity} units remain.`);setShowProgress(false);setSelected(null);refresh();}catch(error){if(!navigator.onLine){try{await queueMutation({mutation_id:mutationId,mutation_type:"task_progress",entity_id:selected.id,payload:{quantity:Number(qty),note}});notify("Saved on this device. It will sync when internet returns.","info");setPendingSync(await queuedCount());setShowProgress(false);setSelected(null);setTasks(rows=>rows.map(t=>t.id===selected.id?{...t,completed_quantity:t.completed_quantity+Number(qty)}:t));}catch(queueError){notify(queueError.message,"error");}}else{notify(error.message,"error");}}};
  const acceptAssignment = async task => {
    try { await api(`/tasks/${task.id}/accept`, { method: "POST" }); notify("Your acceptance is recorded. The leader will approve the allocation."); refresh(); }
    catch (error) { notify(error.message, "error"); }
  };
  const updateLanguage = async value => {
    setLanguage(value);
    try { await api(`/members/${user.id}`, { method: "PATCH", body: JSON.stringify({ preferred_language: value }) }); }
    catch (error) { notify(error.message, "error"); }
  };
  const startVoiceUpdate = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { notify("Voice input is not supported in this browser. You can type the update instead.", "info"); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = language === "hi" ? "hi-IN" : language === "kn" ? "kn-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = async event => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (!transcript) return;
      setNote(transcript);
      try {
        const parsed = await api("/voice/command", { method: "POST", body: JSON.stringify({ text: transcript, language, task_id: selected?.id || null }) });
        if (parsed.extracted_quantity && selected) {
          setQty(Math.min(selected.planned_quantity - selected.completed_quantity, parsed.extracted_quantity));
        }
        notify(`Heard: “${transcript}”. Review the quantity and note before saving.`, "info");
      } catch { notify(`Heard: “${transcript}”. Review it before saving.`, "info"); }
    };
    recognition.onerror = event => notify(`Voice input failed: ${event.error || "please try again"}.`, "error");
    recognition.start();
  };
  const speak=()=>{const text=`Your total approved earnings are ${Math.round((earnings?.total_earned_paise||0)/100)} rupees. Pending payout is ${Math.round((earnings?.pending_paise||0)/100)} rupees.`;if("speechSynthesis" in window){const utterance=new SpeechSynthesisUtterance(text);utterance.lang=language==="hi"?"hi-IN":language==="kn"?"kn-IN":"en-IN";window.speechSynthesis.speak(utterance);}else notify("Audio playback is not available in this browser.","info");};
  return <div className="member-portal"><header className="member-top"><div className="member-brand"><div className="brand-mark"><HeartHandshake size={20}/></div><strong>Sangath</strong></div><div className="member-top-actions"><select value={language} onChange={e=>updateLanguage(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select><button className="member-create-account" onClick={onCreateAccount}>Create account</button><button className="member-switch-workspace" onClick={onSwitchWorkspace}>Switch workspace</button><button className="avatar">{initials(user.full_name)}</button><button className="text-link" onClick={onLeaderMode}>Group workspace</button></div></header>
    <div className="member-body"><div className="eyebrow">YOUR WORKSPACE · {online?"CONNECTED":"OFFLINE"}</div><h1>Namaste, {user.full_name.split(" ")[0]} Ji!</h1><p className="member-subtitle">Here is your work for today.</p>
      {pendingSync>0&&<div className="notice notice-purple"><RefreshCw size={17}/><div><strong>{pendingSync} update(s) saved on this phone</strong><p>They will synchronise automatically when the connection returns.</p></div></div>}
      {rejectedSync.length>0&&<div className="notice notice-amber"><AlertTriangle size={17}/><div><strong>{rejectedSync.length} offline update(s) need review</strong><p>They were not added to the official work record. Speak with your group leader and confirm the correct quantity before clearing each local record.</p><div className="rejected-sync-list">{rejectedSync.map(row=><div key={row.mutation_id}><span>{row.rejection_reason || "Needs review"}</span><Button size="sm" variant="secondary" onClick={()=>clearReviewedMutation(row.id)}>Clear after review</Button></div>)}</div></div></div>}
      <div className="member-feature-grid"><section className="member-card member-task-card"><div className="member-card-head"><div className="member-task-icon"><ShoppingBag size={19}/></div><div><small>TODAY'S ASSIGNMENT</small><strong>{tasks[0]?.product_name || "No active task"}</strong></div>{tasks[0]&&<Badge tone="warning">{tasks[0].status.replaceAll("_"," ")}</Badge>}</div>{tasks[0]?<><div className="member-progress-numbers"><div className="member-donut" style={{"--pct":`${Math.min(100,tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%`}}><strong>{Math.round(tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%</strong></div><div><strong>{tasks[0].completed_quantity}</strong><small>Completed</small></div><div><strong>{tasks[0].planned_quantity-tasks[0].completed_quantity}</strong><small>Remaining</small></div></div>{tasks[0].approval_status === "pending" && !tasks[0].member_accepted ? <Button icon={Check} onClick={()=>acceptAssignment(tasks[0])}>Accept this assignment</Button> : tasks[0].approval_status === "pending" ? <div className="notice notice-purple"><Clock3 size={16}/><span>Accepted by you. Waiting for group leader approval.</span></div> : tasks[0].member_accepted ? <Button icon={Plus} onClick={()=>{setSelected(tasks[0]);setQty(1);setShowProgress(true);}}>Update my progress</Button> : <Badge tone="warning">Acceptance required</Badge>}<button className="listen-button" onClick={speak}><Volume2 size={15}/> Listen to my earnings</button></>:<Empty icon={CheckCircle2} title="All caught up" text="New tasks will appear here after they are assigned."/>}</section>
        <section className="member-earning-card"><div className="member-card-head"><div className="earning-icon"><IndianRupee size={20}/></div><div><small>YOUR APPROVED EARNINGS</small><strong>{rupees((earnings?.total_earned_paise||0)/100)}</strong></div></div><div className="member-earning-split"><div><small>Paid</small><strong>{rupees((earnings?.total_paid_paise||0)/100)}</strong></div><div><small>Pending</small><strong>{rupees((earnings?.pending_paise||0)/100)}</strong></div></div><Button variant="secondary" icon={Volume2} onClick={speak}>Hear my statement</Button></section></div>
      <section className="panel member-work-list"><div className="panel-head"><div><h2>My work</h2><p>Assignments and agreed rates</p></div><Badge tone="green">Private record</Badge></div>{tasks.map(t=><div className="member-task-row" key={t.id}><div><strong>{t.operation}</strong><small>{t.order_code} · {t.product_name}</small></div><div><strong>{t.completed_quantity} / {t.planned_quantity}</strong><small>{money(t.rate_paise)} per accepted unit</small></div>{t.approval_status === "pending" && !t.member_accepted ? <Button size="sm" onClick={()=>acceptAssignment(t)}>Accept</Button> : t.approval_status === "pending" ? <Badge tone="warning">Awaiting leader</Badge> : t.member_accepted ? <Button size="sm" variant="secondary" onClick={()=>{setSelected(t);setQty(1);setShowProgress(true);}}>Update</Button> : <Badge tone="gray">Not accepted</Badge>}</div>)}</section>
      <div className="member-help"><CircleHelp size={18}/><div><strong>Need help with your work?</strong><p>Tell your group leader if materials are short or a task may be delayed.</p></div></div>
    </div>
    <nav className="member-bottom-nav"><span className="active"><LayoutDashboard size={20}/>Home</span><span><ShoppingBag size={20}/>My Work</span><button onClick={()=>tasks[0]&&(setSelected(tasks[0]),setShowProgress(true))}><Plus size={23}/></button><span><Wallet size={20}/>My Earnings</span><span><CircleHelp size={20}/>Help</span></nav>
    {showProgress&&selected&&<Modal title="Update my progress" subtitle={`${selected.order_code} · ${selected.operation}`} onClose={()=>setShowProgress(false)}><form className="form-stack" onSubmit={save}><div className="progress-entry"><small>COMPLETED SO FAR</small><strong>{selected.completed_quantity}</strong><span>of {selected.planned_quantity} units</span></div><div className="quantity-stepper"><button type="button" onClick={()=>setQty(Math.max(1,Number(qty)-1))}>−</button><input type="number" min="1" max={selected.planned_quantity-selected.completed_quantity} value={qty} onChange={e=>setQty(e.target.value)}/><button type="button" onClick={()=>setQty(Math.min(selected.planned_quantity-selected.completed_quantity,Number(qty)+1))}>+</button></div><label>Note or blocker<textarea rows="2" value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional: report a material shortage or delay"/></label><div className="voice-capture-row"><Button variant="secondary" size="sm" icon={Mic} onClick={startVoiceUpdate}>Speak update</Button><small>Voice input uses the browser speech service when available. Review before saving.</small></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setShowProgress(false)}>Cancel</Button><Button type="submit">Save progress update</Button></div></form></Modal>}
    </div>;
}
