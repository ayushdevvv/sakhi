import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronRight, ChevronDown, Clock3, Download,
  FileCheck2, Filter, HeartHandshake, IndianRupee, Languages, Leaf, LayoutDashboard, Mic, Package,
  Plus, RefreshCw, Search, ShieldCheck, Sparkles, Target, TrendingUp, Users, WifiOff,
  Wallet, X, AlertTriangle, CalendarDays, Boxes, CircleHelp, Volume2, ClipboardCheck,
  WandSparkles, Siren, ChartNoAxesCombined, ShoppingBag, Activity, FileText, UsersRound, BriefcaseBusiness
} from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import Topbar from "./components/Topbar.jsx";
import LandingPage from "./components/LandingPage.jsx";
import CreateAccountModal from "./components/CreateAccountModal.jsx";
import { BuyerPortal, FederationPortal } from "./components/RolePortals.jsx";
import CommunityPage from "./components/CommunityPage.jsx";
import AgentStudioPage from "./components/AgentStudioPage.jsx";
import SuppliersPage from "./components/SuppliersPage.jsx";
import { api, clearToken, getToken, money, rupees, setToken } from "./lib/api.js";
import { beginAudioCapture, transcribeWithAws, playAwsSpeech } from "./lib/awsVoice.js";
import { queueMutation, flushOfflineQueue, queuedCount, rejectedMutations, removeQueuedMutation, cacheMemberTasks, getCachedMemberTasks, clearCachedMemberTasks } from "./lib/offline.js";
import { parseAppRoute, roleForUser, workspacePath } from "./lib/routes.js";

const DIRECT_ROLE_ENTRY = import.meta.env.DEV && import.meta.env.VITE_WORKSPACE_ENTRY_MODE === "direct";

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
    window.clearTimeout(window.__sakhisarthiToast);
    window.__sakhisarthiToast = window.setTimeout(() => setToast(null), 3600);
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

  const registered = result => {
    setToken(result.access_token);
    setTokenState(result.access_token);
    setUser(result.user);
    setLanguage(result.user.preferred_language || "en");
    setMemberMode(result.user.role === "member");
    setWorkspaceStarted(true);
    setActive(result.user.role === "member" ? "member" : "overview");
    setCreateAccountOpen(false);
    window.history.pushState({}, "", workspacePath(result.user.role));
    notify("Your SakhiSarthi account is ready. Welcome to your workspace.", "success");
  };

  const enterWorkspace = async role => {
    const allowedRoles = ["leader", "member", "buyer", "federation"];
    const nextRole = allowedRoles.includes(role) ? role : "leader";
    setJoinError("");

    // Production always uses account creation; direct role entry is limited to
    // local development previews.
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
      localStorage.setItem("sakhisarthi_workspace_role", nextRole);
      setUser(actor);
      setLanguage(actor.preferred_language || "en");
      setMemberMode(actor.role === "member");
      setActive(actor.role === "member" ? "member" : "overview");
      setWorkspaceStarted(true);
      setWorkspaceError(null);
    } catch (error) {
      localStorage.removeItem("sakhisarthi_workspace_role");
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
    if (user?.id) void clearCachedMemberTasks(user.id);
    clearToken();
    setTokenState(null);
    setUser(null);
    setMemberMode(false);
    setWorkspaceStarted(false);
    setActive("overview");
    setJoinError("");
    setWorkspaceError(null);
    setCreateAccountOpen(false);
    localStorage.removeItem("sakhisarthi_workspace_role");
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
          localStorage.setItem("sakhisarthi_workspace_role", savedRole);
          setUser(actor);
          setLanguage(actor.preferred_language || "en");
          setMemberMode(actor.role === "member");
          setActive(actor.role === "member" ? (route.section === "community" ? "community" : "member") : (route.kind === "workspace" ? route.section : "overview"));
          setWorkspaceStarted(true);
          if (route.kind !== "workspace") window.history.replaceState({}, "", workspacePath(savedRole));
        } catch (error) {
          localStorage.removeItem("sakhisarthi_workspace_role");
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
        setActive(data.role === "member" ? (currentRoute.section === "community" ? "community" : "member") : (currentRoute.kind === "workspace" ? currentRoute.section : "overview"));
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
        setActive(user.role === "member" ? (route.section === "community" ? "community" : "member") : route.section);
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
        localStorage.removeItem("sakhisarthi_workspace_role");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user]);

  useEffect(() => {
    const onOnline = async () => {
      setOnline(true);
      if ((getToken() || DIRECT_ROLE_ENTRY) && user?.id) {
        try {
          const result = await flushOfflineQueue(user?.id, user?.role);
          if (result.sent) notify(`${result.sent} offline update(s) synchronised.`, "success");
          if (result.rejected) notify(`${result.rejected} offline update(s) need review. They were kept on this device.`, "error");
          window.dispatchEvent(new Event("sakhisarthi-sync-complete"));
        } catch (error) { notify(`Offline sync could not complete: ${error.message}`, "error"); }
      }
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, [notify, user?.id, user?.role]);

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
    content = <div className="boot-screen"><div className="brand-mark"><HeartHandshake/></div><strong>Preparing your workspace</strong><span>Connecting to SakhiSarthi services…</span></div>;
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
      content = <LoginScreen onLogin={login} loading={loginLoading} notify={notify} onCreateAccount={createAccountButton}/>;
    } else {
      content = <LandingPage onJoin={enterWorkspace} loadingRole={enteringRole} error={joinError} directEntry={DIRECT_ROLE_ENTRY}/>;
    }
  } else if (user?.role === "buyer") {
    content = <BuyerPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify}/>;
  } else if (user?.role === "federation_admin") {
    content = <FederationPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify}/>;
    } else if (memberMode || user?.role === "member") {
    content = active === "community"
      ? <CommunityPage user={user} notify={notify} onBack={() => navigateSection("member")}/>
      : <MemberPortal user={user} language={language} setLanguage={setLanguage} onLeaderMode={switchMemberMode} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} onCommunity={() => navigateSection("community")} notify={notify} online={online}/>;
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
          {active === "suppliers" && <SuppliersPage notify={notify}/>}
          {active === "agents" && <AgentStudioPage notify={notify}/>}
          {active === "reports" && <ReportsPage notify={notify}/>}
          {active === "settings" && <SettingsPage notify={notify}/>}
          {active === "community" && <CommunityPage user={user} notify={notify} onBack={() => navigateSection("overview")}/>}
        </div>
        <footer className="app-footer"><span>© 2026 SakhiSarthi · Work, trust and growth.</span><span>Designed for collective enterprise operations <span className="footer-dot">●</span></span></footer>
      </main>
    </div>;
  }

  return <>
    {content}
    {createAccountOpen && <CreateAccountModal key={accountInitialRole} onClose={() => setCreateAccountOpen(false)} notify={notify} initialRole={accountInitialRole} onRegistered={registered}/>}
    {toast && <div className={`toast toast-${toast.tone}`} role="status"><span>{toast.tone === "error" ? <AlertTriangle size={17}/> : <CheckCircle2 size={17}/>}</span>{toast.message}<button onClick={() => setToast(null)} aria-label="Dismiss"><X size={14}/></button></div>}
  </>;
}

function WorkspaceConnectionScreen({ role, error, onRetry, onBack, retrying }) {
  const roleNames = { leader: "SHG Leader", member: "SHG Member", buyer: "Buyer", federation: "Federation / NGO" };
  const apiConfigured = Boolean((import.meta.env.VITE_API_BASE || "").trim());
  return <main className="workspace-connection-page">
    <div className="workspace-connection-brand">
      <span className="landing-brand-mark"><HeartHandshake size={21}/></span>
      <strong>SakhiSarthi</strong>
    </div>
    <section className="workspace-connection-card">
      <div className="connection-icon"><WifiOff size={23}/></div>
      <div className="landing-eyebrow">{roleNames[role] || "SakhiSarthi workspace"}</div>
      <h1>We couldn’t connect to your workspace.</h1>
      <p className="connection-lede">Your entry is ready, but the SakhiSarthi workspace service did not respond. This is a connection issue, not an account or role issue.</p>
      <div className="connection-diagnostic">
        <strong>What needs attention</strong>
        <p>{error}</p>
        <ul>
          <li>{apiConfigured ? "Confirm the FastAPI service is running and reachable." : "Set VITE_API_BASE in AWS Amplify to your deployed FastAPI URL ending in /api/v1, then redeploy the frontend."}</li>
          <li>Confirm your AWS Amplify HTTPS origin is included in the backend CORS_ORIGINS setting.</li>
          <li>Confirm PostgreSQL migrations completed and the authenticated account has been created. Production seeding is disabled by default.</li>
        </ul>
      </div>
      <div className="connection-actions">
        <button className="landing-primary-button" type="button" onClick={onRetry} disabled={retrying}>{retrying ? "Connecting…" : "Try again"}<ArrowRight size={17}/></button>
        <button className="connection-back-button" type="button" onClick={onBack}>Back to SakhiSarthi</button>
      </div>
      <small className="connection-footnote">If you manage this deployment, check the backend /health endpoint and the Amplify production environment variables.</small>
    </section>
  </main>;
}

function LoginScreen({ onLogin, loading, notify, onCreateAccount }) {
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
    <div className="login-visual"><div className="login-visual-top"><div className="brand-mark"><HeartHandshake size={22}/></div><span>SAKHISARTHI</span></div>
      <div className="login-copy"><div className="eyebrow eyebrow-light">COLLECTIVE WORK. FAIR EARNINGS.</div><h1>One order.<br/><em>Every contribution</em><br/>accounted for.</h1><p>The operating system for women led collective enterprises. Coordinate production, protect trust and make every earning explainable.</p><div className="login-feature-list"><span><Check size={15}/> Fair work allocation</span><span><Check size={15}/> Stage wise quality</span><span><Check size={15}/> Transparent earnings</span></div></div>
      <div className="login-visual-bottom"><span>VOICE FIRST · MULTILINGUAL · OFFLINE READY</span><span>TECH4BHARAT 2026</span></div>
    </div>
    <div className="login-panel"><div className="login-form-wrap">
      {inviteToken ? <><div className="login-form-top"><div className="eyebrow">MEMBER INVITATION</div><h2>Set up your account</h2><p>Create a private password to access your work and earnings.</p></div>
        <form onSubmit={acceptInvite} className="form-stack"><label>New password<input type="password" minLength="12" autoComplete="new-password" value={invitePassword} onChange={e=>setInvitePassword(e.target.value)} required/></label><label>Confirm password<input type="password" minLength="12" autoComplete="new-password" value={inviteConfirm} onChange={e=>setInviteConfirm(e.target.value)} required/></label><Button type="submit" disabled={inviteLoading}>{inviteLoading?"Activating account…":"Accept invitation"}<ArrowRight size={16}/></Button></form>
        <p className="small-note">This one time invitation expires after three days. Do not forward the link.</p>
      </> : <><div className="login-form-top"><div className="eyebrow">WELCOME</div><h2>Sign in to SakhiSarthi</h2><p>Access your group's production workspace.</p></div>
        <form onSubmit={e=>{e.preventDefault();onLogin(email,password);}} className="form-stack"><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><Button type="submit" disabled={loading}>{loading ? <><span className="button-spinner"/> Signing in…</> : <>Continue to workspace<ArrowRight size={16}/></>}</Button></form>
        <p className="login-signup-prompt">New to SakhiSarthi? <button type="button" onClick={onCreateAccount}>Create an account</button></p>
      </>}
    </div></div>
  </div>;
}


function Dashboard({ onNavigate, notify, user }) {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true);
  const refresh = () => { setLoading(true); api("/dashboard").then(setData).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false)); };
  useEffect(refresh, []);
  const m = data?.metrics || {};
  const orders = data?.orders || [];
  const openTasks = data?.tasks_at_risk || [];
  const atRisk = Number(m.orders_at_risk || 0);
  return <>
    <PageHeading eyebrow="GROUP OVERVIEW" title={`Namaste, ${user?.full_name?.split(" ")[0] || "there"} Ji`} description="Your group’s real orders, production and earnings in one place." action={<Button icon={Plus} onClick={()=>onNavigate("orders")}>Create an order</Button>}/>
    <div className="stat-grid stat-grid-five">
      <Stat label="Active orders" value={loading ? "—" : m.active_orders ?? 0} note="Orders in progress" icon={ShoppingBag} tone="purple"/>
      <Stat label="Total members" value={loading ? "—" : m.total_members ?? 0} note={`${m.available_today ?? 0} available today`} icon={Users} tone="teal"/>
      <Stat label="Accepted production" value={loading ? "—" : `${m.accepted_units ?? 0} / ${m.ordered_units ?? 0}`} note={`${m.completion_pct ?? 0}% of order volume`} icon={Boxes} tone="green"/>
      <Stat label="Orders at risk" value={loading ? "—" : atRisk} note="Based on recorded deadlines" icon={AlertTriangle} tone="orange"/>
      <Stat label="Pending earnings" value={loading ? "—" : rupees(m.pending_earnings_rupees)} note="From the group ledger" icon={IndianRupee} tone="mint"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel production-panel"><div className="panel-head"><div><h2>Production overview</h2><p>Accepted progress on recorded orders</p></div><button className="text-link" onClick={()=>onNavigate("orders")}>View orders <ArrowRight size={14}/></button></div>
        {loading ? <div className="skeleton large"/> : orders.length === 0 ? <Empty icon={ShoppingBag} title="No orders yet" text="When your group records its first buyer order, production progress will appear here."/> : <div className="production-content"><div className="donut-wrap"><div className="donut" style={{"--pct": `${m.completion_pct || 0}%`}}><div><strong>{Math.round(m.completion_pct || 0)}%</strong><small>accepted</small></div></div></div><div className="production-bars">{orders.slice(0,3).map(order=><div className="progress-row" key={order.id}><div className="progress-meta"><strong>{order.product}</strong><span>{order.quantity} units</span></div><div className="progress-track"><span style={{width:`${Math.min(100, order.completion_pct || 0)}%`}} className="bar-color"/></div><small>{order.status.replaceAll("_"," ")}</small></div>)}</div></div>}
      </section>
      <section className="rescue-callout"><div className="rescue-orbit orbit-one"/><div className="rescue-orbit orbit-two"/><div className="rescue-tag"><Sparkles size={13}/> OPERATIONS TOOLKIT</div><div className="rescue-icon"><Siren size={21}/></div><Badge tone={loading ? "gray" : atRisk ? "warning" : orders.length ? "green" : "gray"}>{loading ? "Checking deadlines" : atRisk ? `${atRisk} order${atRisk === 1 ? "" : "s"} at risk` : orders.length ? "No deadline risks recorded" : "No active orders yet"}</Badge><h2>{atRisk ? <>Protect the promise.<br/>Recover the order.</> : orders.length ? <>Keep every order<br/>on track.</> : <>Start with your<br/>first real order.</>}</h2><p>{atRisk ? "Review recorded deadlines and capacity gaps to compare recovery options." : orders.length ? "Use the rescue centre when an order needs a closer look at capacity, time or production progress." : "Your workspace is ready. Add a genuine buyer order to begin planning, allocation and quality tracking."}</p><Button variant="dark" icon={ArrowRight} onClick={()=>onNavigate(orders.length ? "rescue" : "orders")}>{orders.length ? "Open rescue centre" : "Create first order"}</Button></section>
      <section className="panel orders-panel"><div className="panel-head"><div><h2>Recent orders</h2><p>Buyer commitments recorded by your group</p></div><button className="text-link" onClick={()=>onNavigate("orders")}>All orders <ArrowRight size={14}/></button></div>
        <div className="table-wrap"><table><thead><tr><th>ORDER</th><th>BUYER</th><th>QUANTITY</th><th>DEADLINE</th><th>STATUS</th></tr></thead><tbody>{loading ? <tr><td colSpan="5">Loading recorded orders…</td></tr> : orders.length === 0 ? <tr><td colSpan="5" className="dashboard-table-empty">No orders recorded yet.</td></tr> : orders.slice(0,5).map(o=><tr key={o.id}><td><strong>{o.code}</strong><small>{o.product}</small></td><td>{o.buyer || "—"}</td><td>{o.quantity}</td><td>{formatDate(o.deadline)}</td><td><Badge tone={o.status === "in_production" ? "blue" : "green"}>{o.status.replaceAll("_"," ")}</Badge></td></tr>)}</tbody></table></div>
      </section>
      <section className="panel insight-panel"><div className="panel-head"><div><h2>Work needing attention</h2><p>Incomplete tasks from your recorded orders</p></div><Activity size={19} className="muted-icon"/></div>
        {loading ? <div className="skeleton"/> : openTasks.length ? <div className="priority-list">{openTasks.map(task=><div className="priority-item" key={task.id}><span className="priority-marker marker-orange"/><div><strong>{task.operation.replaceAll("_"," ")}</strong><p>{task.member} · {task.completed} of {task.planned} units completed</p></div><button onClick={()=>onNavigate("orders")} aria-label="Open orders"><ChevronRight size={16}/></button></div>)}</div> : <Empty icon={CheckCircle2} title="Nothing waiting here" text="Incomplete production tasks will appear when your group has work in progress."/>}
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
  const emptyOrderForm = { buyer_name: "", product_name: "", category: "", quantity: "", unit: "", deadline: "", template_id: "", source: "manual" };
  const [form, setForm] = useState(emptyOrderForm);
  const emptyCostForm = { materials: "", labour: "", packaging: "", transport: "", overheads: "", wastage: "", margin: "" };
  const [costForm, setCostForm] = useState(emptyCostForm);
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
      setForm(emptyOrderForm); refresh();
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
    const recorded = order.total_cost_paise > 0 ? (order.cost_breakdown || {}) : {};
    const rupees = key => recorded[key] == null ? "" : String(Number(recorded[key]) / 100);
    setCostingOrder(order); setCostingResult(null);
    setCostForm({
      materials: rupees("materials_paise"), labour: rupees("labour_paise"),
      packaging: rupees("packaging_paise"), transport: rupees("transport_paise"),
      overheads: rupees("overheads_paise"), wastage: rupees("wastage_paise"),
      margin: order.total_cost_paise > 0 ? String(Number(order.target_margin_bps || 0) / 100) : "",
    });
  };
  return <>
    <PageHeading eyebrow="ORDER MANAGEMENT" title="Orders" description="Turn buyer demand into a costed, feasible and accountable production plan." action={<Button icon={Plus} onClick={() => setShow(true)}>Create order</Button>}/>
    <div className="filter-bar"><div className="filter-search"><Search size={16}/><input placeholder="Search by order, product or buyer" aria-label="Search orders"/></div><div className="filter-note">{orders.length} recorded orders · quote before allocation</div></div>
    <section className="panel"><div className="panel-head"><div><h2>Order register</h2><p>Buyer commitments and production readiness</p></div><Badge tone="green">Group workspace</Badge></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>ORDER / PRODUCT</th><th>BUYER</th><th>VOLUME</th><th>DEADLINE</th><th>PRODUCTION</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
        {orders.map(o => <tr key={o.id}><td><strong>{o.order_code}</strong><small>{o.product_name}</small></td><td>{o.buyer_name}</td><td><strong>{o.quantity.toLocaleString("en-IN")}</strong> {o.unit}</td><td>{formatDate(o.deadline)}</td><td><div className="mini-progress"><span style={{ width: `${Math.min(100, o.completion_pct || 0)}%` }}/></div><small>{o.completion_pct || 0}% accepted</small></td><td><Badge tone={o.status === "in_production" ? "blue" : o.status === "draft" ? "gray" : o.status === "quoted" ? "warning" : "green"}>{o.status.replaceAll("_", " ")}</Badge></td><td><div className="table-actions">{["draft", "quoted"].includes(o.status) && <Button size="sm" variant="secondary" onClick={() => openCosting(o)}>TrueCost</Button>}{o.status === "quoted" && <Button size="sm" onClick={() => acceptQuote(o)}>Accept quote</Button>}</div></td></tr>)}
      </tbody></table>{!orders.length && !loading && <Empty icon={ShoppingBag} title="No orders yet" text="Create the first buyer order to start the production workflow."/>}{loading && <div className="skeleton large"/>}</div>
    </section>
    {show && <Modal title="Create a buyer order" subtitle="Capture the requirement. The leader reviews feasibility and pricing before commitment." onClose={() => setShow(false)}><form onSubmit={create} className="form-stack"><label>Buyer / organisation<input required value={form.buyer_name} onChange={e => setForm({ ...form, buyer_name: e.target.value })} placeholder="e.g. Aarohan Retail"/></label><label>Product name<input required value={form.product_name} onChange={e => setForm({ ...form, product_name: e.target.value })} placeholder="e.g. Reusable cotton bags"/></label><div className="form-row"><label>Category<select required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Choose category</option><option value="textile">Garments & textiles</option><option value="food">Food processing</option><option value="handicraft">Handicrafts</option><option value="other">Other</option></select></label><label>Quantity<input type="number" min="1" required value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}/></label></div><label>Production template<select value={form.template_id} onChange={e => { const t = templates.find(x => x.id === e.target.value); setForm({ ...form, template_id: e.target.value, unit: t?.unit || form.unit, category: t?.category || form.category, product_name: form.product_name || t?.name || "" }); }}><option value="">Choose later</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select></label><div className="form-row"><label>Unit<input required value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} placeholder="pieces, kg, metres…"/></label><label>Delivery deadline<input type="date" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })}/></label></div><label>Specifications<textarea rows="2" value={form.specifications?.notes || ""} onChange={e => setForm({ ...form, specifications: { notes: e.target.value } })} placeholder="Material, size, quality, packaging or delivery terms"/></label><div className="modal-actions"><Button variant="secondary" onClick={() => setShow(false)}>Cancel</Button><Button type="submit">Create draft order</Button></div></form></Modal>}
    {costingOrder && <Modal title={`TrueCost · ${costingOrder.order_code}`} subtitle={`${costingOrder.quantity} ${costingOrder.unit} · Enter rupee costs from supplier quotes and agreed labour rates.`} onClose={() => { setCostingOrder(null); setCostingResult(null); }}><form className="form-stack" onSubmit={calculateCost}><div className="form-grid-two">{[["materials","Raw materials"],["labour","Member labour"],["packaging","Packaging"],["transport","Transport"],["overheads","Overheads"],["wastage","Wastage reserve"]].map(([key,label]) => <label key={key}>{label} (₹)<input type="number" min="0" step="0.01" value={costForm[key]} onChange={e => setCostForm({ ...costForm, [key]: e.target.value })} required/></label>)}</div><label>Target gross margin (%)<input type="number" min="0" max="80" step="0.5" value={costForm.margin} onChange={e => setCostForm({ ...costForm, margin: e.target.value })} required/></label><Button type="submit">Calculate and save quote</Button></form>{costingResult && <div className="costing-result"><div className="summary-line"><span>Total production cost</span><strong>{money(costingResult.total_cost_paise)}</strong></div><div className="summary-line"><span>Cost per unit</span><strong>{money(costingResult.per_unit_cost_paise)}</strong></div><div className="summary-line"><span>Recommended quote</span><strong>{money(costingResult.quote_paise)}</strong></div><div className="summary-line"><span>Contribution at target margin</span><strong className="amount-positive">{money(costingResult.contribution_paise)}</strong></div><p className="small-note">Quote saved as version {costingOrder.quote_version ? costingOrder.quote_version + 1 : 1}. Confirm supplier and labour inputs before sending the quote to the buyer.</p></div>}</Modal>}
  </>;
}


function MembersPage({ notify }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [invitation, setInvitation] = useState(null);
  const emptyMemberForm = { full_name: "", email: "", phone: "", preferred_language: "", member_code: "", skills: "", capacity_per_day: "", available_hours_per_day: "" };
  const [form, setForm] = useState(emptyMemberForm);
  const refresh = () => { setLoading(true); api("/members").then(setMembers).catch(e => notify(e.message, "error")).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const toggleAvailability = async member => {
    try {
      await api(`/members/${member.id}`, { method: "PATCH", body: JSON.stringify({ available_today: !member.available_today }) });
      notify(`${member.name} marked ${member.available_today ? "unavailable" : "available"} for today.`);
      refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const createInvite = async e => {
    e.preventDefault();
    try {
      const result = await api("/members", { method: "POST", body: JSON.stringify({ ...form, skills: form.skills.split(",").map(s => s.trim()).filter(Boolean), capacity_per_day: Number(form.capacity_per_day), available_hours_per_day: Number(form.available_hours_per_day), member_code: form.member_code || null }) });
      setInvitation(result); notify(result.delivery === "email" ? "Secure invitation email sent." : "Member created. Copy the one time invitation link.");
      setShowInvite(false); setForm(emptyMemberForm); refresh();
    } catch (e) { notify(e.message, "error"); }
  };
  const filtered = members.filter(m => (m.name + " " + m.member_code + " " + m.skills.join(" ")).toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="PEOPLE & CAPACITY" title="Members" description="Skills, availability and earning opportunities across the group." action={<Button icon={Users} onClick={() => { setInvitation(null); setShowInvite(true); }}>Invite member</Button>}/>
    <div className="stat-grid stat-grid-three"><Stat label="Registered members" value={members.length} note="Group member profiles" icon={Users} tone="purple"/><Stat label="Available today" value={members.filter(m => m.available_today).length} note="Ready for assignments" icon={CheckCircle2} tone="green"/><Stat label="Skills recorded" value={new Set(members.flatMap(m => m.skills)).size} note="Across the group" icon={WandSparkles} tone="teal"/></div>
    <section className="panel"><div className="panel-head"><div><h2>Member directory</h2><p>Capacity and skill profiles used by FairWork</p></div><div className="filter-search compact"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a member"/></div></div><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>SKILLS</th><th>HOURS / DAY</th><th>CAPACITY / DAY</th><th>LANGUAGE</th><th>AVAILABILITY</th></tr></thead><tbody>{filtered.map(m => <tr key={m.id}><td><div className="member-cell"><span className="avatar avatar-soft">{initials(m.name)}</span><div><strong>{m.name}</strong><small>{m.member_code}</small></div></div></td><td><div className="chip-list">{m.skills.slice(0, 3).map(s => <span className="skill-chip" key={s}>{s}</span>)}</div></td><td>{m.available_hours_per_day} hrs</td><td>{m.capacity_per_day} units</td><td>{({ hi: "Hindi", kn: "Kannada", en: "English" }[m.preferred_language] || m.preferred_language)}</td><td><div className="member-availability-cell"><Badge tone={m.available_today ? "green" : "gray"}>{m.available_today ? "Available" : "Unavailable"}</Badge><button className="text-link" onClick={() => toggleAvailability(m)}>{m.available_today ? "Mark unavailable" : "Mark available"}</button></div></td></tr>)}</tbody></table>{loading && <div className="skeleton large"/>}</div></section>
    {showInvite && <Modal title="Invite an SHG member" subtitle="Create a member profile and send a one time password setup link." onClose={() => setShowInvite(false)}><form className="form-stack" onSubmit={createInvite}><label>Full name<input value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required/></label><label>Email address<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required/></label><label>Phone (optional)<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}/></label><div className="form-row"><label>Preferred language<select required value={form.preferred_language} onChange={e => setForm({ ...form, preferred_language: e.target.value })}><option value="">Choose language</option><option value="hi">Hindi</option><option value="kn">Kannada</option><option value="en">English</option></select></label><label>Member code<input value={form.member_code} onChange={e => setForm({ ...form, member_code: e.target.value })} placeholder="Auto generated"/></label></div><label>Skills (comma separated)<input value={form.skills} onChange={e => setForm({ ...form, skills: e.target.value })} placeholder="stitching, finishing, packing"/></label><div className="form-row"><label>Units per day<input type="number" min="1" max="500" required value={form.capacity_per_day} onChange={e => setForm({ ...form, capacity_per_day: e.target.value })}/></label><label>Hours per day<input type="number" min="1" max="12" required value={form.available_hours_per_day} onChange={e => setForm({ ...form, available_hours_per_day: e.target.value })}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button><Button type="submit">Create and invite</Button></div></form></Modal>}
    {invitation && <Modal title="Invitation created" subtitle="Share this secure link with the member. It expires in three days." onClose={() => setInvitation(null)}><div className="form-stack"><div className="notice notice-green"><CheckCircle2 size={18}/><div><strong>{invitation.name} has been added</strong><p>{invitation.delivery === "email" ? "An invitation email was sent to the member." : "Copy the secure invitation link and share it with the invited member."}</p></div></div>{invitation.invite_url && <><label>One time invitation link<input readOnly value={invitation.invite_url}/></label><Button icon={Download} onClick={() => navigator.clipboard?.writeText(invitation.invite_url).then(() => notify("Invitation link copied."))}>Copy invitation link</Button></>}</div></Modal>}
  </>;
}


function AllocationPage({ notify }) {
  const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [days,setDays]=useState(0);const [proposal,setProposal]=useState(null);const [proposalTasks,setProposalTasks]=useState([]);const [loading,setLoading]=useState(false);
  useEffect(()=>{api("/orders").then(rows=>{setOrders(rows);if(rows.length)setSelected(rows[0].id);}).catch(e=>notify(e.message,"error"));},[]);
  const refreshProposal = async () => { if (!selected) return; try { const detail = await api(`/orders/${selected}`); setProposalTasks(detail.tasks || []); } catch (e) { notify(e.message,"error"); } };
  const generate=async()=>{if(!selected)return;setLoading(true);try{const result=await api(`/orders/${selected}/allocations/generate?days_available=${days}`,{method:"POST"});setProposal(result);await refreshProposal();notify("FairWork generated a proposal. Each member must accept before the leader activates it.");}catch(e){notify(e.message,"error");}finally{setLoading(false);}};
  const approve=async()=>{try{const result=await api(`/orders/${selected}/allocations/approve`,{method:"POST"});notify(`${result.tasks_activated} tasks activated after member and leader approval.`);setProposal(null);setProposalTasks([]);}catch(e){notify(e.message,"error");}};
  const order=orders.find(o=>o.id===selected);
  return <><PageHeading eyebrow="FAIRWORK ENGINE" title="Smart allocation" description="Build a capacity aware starting point. Review every assignment before it becomes active." action={<Button icon={WandSparkles} onClick={generate} disabled={!selected||!days||loading}>{loading?"Calculating…":"Generate allocation"}</Button>}/>
    <div className="notice notice-purple"><ShieldCheck size={20}/><div><strong>Fairness rules are visible and adjustable</strong><p>Skill fit, available hours, capacity, workload and work preferences are considered. Members accept; the leader approves.</p></div><Badge tone="purple">HUMAN APPROVAL REQUIRED</Badge></div>
    <section className="panel allocation-config"><div className="form-row"><label>Order<select value={selected} onChange={e=>{setSelected(e.target.value);setProposal(null);setProposalTasks([]);}}>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name} · {o.quantity} {o.unit}</option>)}</select></label><label>Planning window<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={0}>Choose planning window</option><option value={3}>3 days</option><option value={7}>7 days</option><option value={10}>10 days</option><option value={14}>14 days</option><option value={21}>21 days</option></select></label><div className="allocation-order-meta"><small>ORDER VOLUME</small><strong>{order?.quantity || 0} {order?.unit || "units"}</strong></div></div></section>
    {proposal ? <><div className="allocation-result-grid"><div className="panel allocation-table-panel"><div className="panel-head"><div><h2>Proposed member allocation</h2><p>{proposal.proposal_task_count} proposed task assignments · {proposal.member_count} members</p></div><Badge tone={proposal.feasible?"green":"warning"}>{proposal.feasible?"Capacity covered":"Capacity gap"}</Badge></div><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>OPERATION</th><th>PLANNED UNITS</th><th>EST. EARNINGS</th><th>SKILL MATCH</th></tr></thead><tbody>{proposal.allocations?.map((a,i)=><tr key={i}><td><strong>{a.member_name}</strong></td><td>{a.operation}</td><td>{a.planned_quantity}</td><td>{money(a.estimated_earnings_paise)}</td><td><Badge tone={a.skill_match?"green":"warning"}>{a.skill_match?"Verified skill":"Review skill"}</Badge></td></tr>)}</tbody></table></div>{proposal.warnings?.map((w,i)=><div className="inline-warning" key={i}><AlertTriangle size={14}/>{w}</div>)}</div><div className="panel allocation-summary"><div className="summary-ring"><strong>{proposal.feasible?"100%":"Review"}</strong><small>capacity check</small></div><h3>Allocation review</h3><p>{proposal.feasible?"The proposed plan fits the selected capacity window.":"The order has a capacity gap. Review and resolve before approval."}</p><div className="summary-line"><span>Members involved</span><strong>{proposal.member_count}</strong></div><div className="summary-line"><span>Est. labour cost</span><strong>{money(proposal.total_estimated_labour_paise)}</strong></div><div className="summary-line"><span>Days available</span><strong>{proposal.days_available}</strong></div><div className="summary-line"><span>Members accepted</span><strong>{proposalTasks.filter(t=>t.member_accepted).length} / {proposalTasks.length}</strong></div><Button variant="secondary" icon={RefreshCw} onClick={refreshProposal}>Refresh member acceptance</Button><Button icon={Check} onClick={approve} disabled={!proposal.feasible || !proposalTasks.length || proposalTasks.some(t=>!t.member_accepted)}>Approve & activate</Button><small className="muted">Every assigned member must accept. The leader then approves the full allocation.</small></div></div></> : <div className="allocation-empty panel"><div className="allocation-illustration"><WandSparkles size={32}/></div><h2>Build the fairest workable plan</h2><p>Choose an order and planning window, then generate a proposed task split using verified skills and member capacity.</p><Button icon={WandSparkles} onClick={generate} disabled={!selected||!days||loading}>Generate smart allocation</Button></div>}
  </>;
}

function RescuePage({ notify }) {
  const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [days,setDays]=useState(0);const [result,setResult]=useState(null);const [loading,setLoading]=useState(false);
  useEffect(()=>{api("/orders").then(rows=>{setOrders(rows);const active=rows.find(o=>o.status==="in_production")||rows[0];if(active)setSelected(active.id);}).catch(e=>notify(e.message,"error"));},[]);
  const run=async()=>{setLoading(true);try{setResult(await api(`/rescue/simulate?order_id=${selected}&days_remaining=${days}`,{method:"POST"}));}catch(e){notify(e.message,"error");}finally{setLoading(false);}};
  return <><PageHeading eyebrow="PRODUCTION RECOVERY" title="AI rescue center" description="Detect delays, protect deadlines and recover production without silently moving anyone's work." action={<Button icon={Sparkles} onClick={run} disabled={!selected||!days||loading}>{loading?"Simulating…":"Simulate disruption"}</Button>}/>
    <div className="rescue-hero"><div className="rescue-hero-copy"><Badge tone="warning">SCENARIO SIMULATION</Badge><h2>When a member falls behind,<br/>the order should not fail.</h2><p>Model remaining production, capacity and potential bottlenecks. SakhiSarthi recommends recovery steps, while members and leaders retain control.</p></div><div className="rescue-hero-art"><div className="radar-circle"><div/><div/><div/><Siren size={28}/></div></div></div>
    <div className="panel rescue-controls"><label>Order<select value={selected} onChange={e=>{setSelected(e.target.value);setResult(null);}}>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name}</option>)}</select></label><label>Days remaining<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={0}>Choose remaining days</option><option value={1}>1 day</option><option value={2}>2 days</option><option value={3}>3 days</option><option value={5}>5 days</option><option value={7}>7 days</option></select></label><Button icon={Sparkles} onClick={run} disabled={!selected||!days||loading}>Run recovery simulation</Button></div>
    {result && <div className="rescue-result"><div className={`risk-banner risk-${result.risk_level}`}><div><small>DELIVERY RISK</small><h2>{result.risk_level.toUpperCase()}</h2><p>{result.note}</p></div><div className="risk-metric"><strong>{result.capacity_gap}</strong><small>unit capacity gap</small></div></div><div className="stat-grid stat-grid-three"><Stat label="Remaining production" value={result.remaining_quantity} note="Units not yet completed" icon={Package} tone="purple"/><Stat label="Available capacity" value={result.available_capacity} note={`${result.days_remaining} days × group capacity`} icon={Users} tone="teal"/><Stat label="Recovery options" value={result.suggestions.length} note="Tasks requiring review" icon={RefreshCw} tone="green"/></div><section className="panel"><div className="panel-head"><div><h2>Recommended recovery actions</h2><p>These are proposals, not automatic reassignment.</p></div><Badge tone="warning">Approval required</Badge></div>{result.suggestions.map((s,i)=><div className="recovery-row" key={i}><div className="recovery-index">0{i+1}</div><div><strong>{s.operation}</strong><p>{s.recommendation}</p></div><Badge tone="blue">{s.remaining_quantity} remaining</Badge></div>)}</section></div>}
  </>;
}

function QualityPage({ notify }) {
  const [inspections,setInspections]=useState([]);const [loading,setLoading]=useState(true);const [orders,setOrders]=useState([]);const [tasks,setTasks]=useState([]);const [show,setShow]=useState(false);const [form,setForm]=useState({task_id:"",submitted_quantity:"",remarks:""});
  const [evidenceTask,setEvidenceTask]=useState("");const [evidenceFile,setEvidenceFile]=useState(null);const [imageReview,setImageReview]=useState(null);const [reviewing,setReviewing]=useState(false);
  const refresh=()=>{setLoading(true);Promise.all([api("/quality/inspections"),api("/orders")]).then(([i,o])=>{setInspections(i);setOrders(o);}).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false));};
  useEffect(()=>{refresh();api("/orders").then(async rows=>{const details=await Promise.all(rows.map(o=>api(`/orders/${o.id}`)));setTasks(details.flatMap(d=>d.tasks.map(t=>({...t,order_code:d.order_code,product_name:d.product_name,order_id:d.id}))).filter(t=>t.completed_quantity>t.accepted_quantity));}).catch(()=>{});},[]);
  const create=async e=>{e.preventDefault();try{await api(`/tasks/${form.task_id}/inspections`,{method:"POST",body:JSON.stringify({submitted_quantity:Number(form.submitted_quantity),checklist:{visual_check:true},remarks:form.remarks})});notify("Inspection submitted for human review.");setShow(false);refresh();}catch(e){notify(e.message,"error");}};
  const review=async (inspection,decision)=>{const accepted=decision==="accepted"?inspection.submitted_quantity:0;const rejected=inspection.submitted_quantity-accepted;try{await api(`/quality/inspections/${inspection.id}/review`,{method:"POST",body:JSON.stringify({accepted_quantity:accepted,rejected_quantity:rejected,result:decision==="accepted"?"accepted":"rework",remarks:decision==="accepted"?"Visual and checklist review passed":"Returned for correction"})});notify("Quality decision recorded. Accepted work is now reflected in the earnings ledger.");refresh();}catch(e){notify(e.message,"error");}};
  const runImageReview=async e=>{e.preventDefault();if(!evidenceTask||!evidenceFile)return;setReviewing(true);setImageReview(null);try{const task=tasks.find(t=>t.id===evidenceTask);const formData=new FormData();formData.append("file",evidenceFile);const uploaded=await api(`/files?entity_type=task&entity_id=${encodeURIComponent(evidenceTask)}`,{method:"POST",body:formData});const result=await api("/agents/quality/inspect-image",{method:"POST",body:JSON.stringify({file_id:uploaded.id,order_id:task?.order_id||null,product_context:`${task?.product_name||"Product"} · ${task?.operation||"production"}`,checklist:[]})});setImageReview(result);notify("Bedrock image review completed. An authorised inspector must make the quality decision.");}catch(error){notify(error.message,"error");}finally{setReviewing(false);}};
  return <><PageHeading eyebrow="QUALITY AT SOURCE" title="Quality check" description="Inspect submitted work before accepted quantities enter member earnings." action={<Button icon={Plus} onClick={()=>{setForm({task_id:"",submitted_quantity:"",remarks:""});setShow(true);}} disabled={!tasks.length}>New inspection</Button>}/>
    <div className="notice notice-blue"><ShieldCheck size={19}/><div><strong>Quality decisions remain with the group.</strong><p>SakhiSarthi stores evidence and recommendations. Bedrock can flag visible issues, but an authorised inspector makes the final acceptance or rework decision.</p></div></div>
    <section className="panel quality-ai-panel"><div className="panel-head"><div><h2>AI visual evidence review</h2><p>Upload a production photo. Amazon Bedrock returns suspected observations, never a pass/fail decision.</p></div><span className="badge">BEDROCK VISION</span></div><form className="quality-evidence-form" onSubmit={runImageReview}><label>Production task<select required value={evidenceTask} onChange={e=>setEvidenceTask(e.target.value)}><option value="">Select task and order context</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.order_code} · {t.operation} · {t.completed_quantity-t.accepted_quantity} units awaiting inspection</option>)}</select></label><label>Product evidence image<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setEvidenceFile(e.target.files?.[0]||null)}/></label><button className="btn btn-primary" type="submit" disabled={reviewing||!evidenceTask||!evidenceFile}>{reviewing?<><span className="button-spinner"/> Analysing image…</>:<><Sparkles size={15}/> Run AI evidence review</>}</button></form>{imageReview&&<div className="quality-ai-result"><div className="quality-ai-result-head"><strong>Visual review · {imageReview.confidence||"unrated"} confidence</strong><span className="badge badge-warning">Human inspection required</span></div><div className="quality-ai-observations"><div><small>Visible observations</small>{(imageReview.visual_observations||[]).map((x,i)=><p key={i}>{typeof x==="string"?x:JSON.stringify(x)}</p>)}</div><div><small>Suspected defects</small>{(imageReview.suspected_defects||[]).length?(imageReview.suspected_defects||[]).map((x,i)=><p key={i}><strong>{x.issue||"Observation"}</strong> · {x.severity||"unrated"}<br/>{x.evidence||"Evidence not specified"}</p>):<p>No suspected defect was returned. This is not a quality pass.</p>}</div></div><p className="small-note">{(imageReview.limitations||[]).join(" · ")}</p></div>}</section>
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
    <div className="earnings-hero"><div><div className="eyebrow eyebrow-light">GROUP EARNINGS LEDGER</div><h2>{rupees((earnings?.total_earned_paise||0)/100)}</h2><p>Total earned in the current member view. Group settlements remain separately governed.</p></div><div className="earnings-hero-metrics"><div><small>{copy.paid}</small><strong>{rupees((earnings?.total_paid_paise||0)/100)}</strong></div><div><small>{copy.pending}</small><strong>{rupees((earnings?.pending_paise||0)/100)}</strong></div></div></div>
    <div className="earnings-grid"><section className="panel"><div className="panel-head"><div><h2>My earning passbook</h2><p>Private member record · Accepted work only</p></div><Badge tone="green">Formula based</Badge></div><div className="table-wrap"><table><thead><tr><th>ENTRY</th><th>DESCRIPTION</th><th>DATE</th><th>AMOUNT</th></tr></thead><tbody>{(earnings?.entries||[]).map(e=><tr key={e.id}><td><Badge tone={e.type==="payout"?"blue":"green"}>{e.type}</Badge></td><td>{e.description}</td><td>{formatDate(e.created_at)}</td><td className={e.amount_paise<0?"amount-negative":"amount-positive"}>{money(e.amount_paise)}</td></tr>)}</tbody></table></div>{!earnings?.entries?.length&&<Empty icon={Wallet} title="No ledger entries" text="Accepted task quantities will appear here after inspection."/>}</section>
      <section className="panel settlement-create"><div className="panel-head"><div><h2>Prepare settlement</h2><p>Draft payout statements from accepted work.</p></div><ShieldCheck size={19} className="muted-icon"/></div><label>Completed order<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose order</option>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name}</option>)}</select></label><Button icon={FileCheck2} onClick={draft} disabled={!selected}>Generate settlement draft</Button><p className="small-note">The group must reach its configured approval quorum before a payment reference can be recorded.</p></section></div>
    <section className="panel settlement-panel"><div className="panel-head"><div><h2>Group settlements</h2><p>Approval and payment reconciliation history</p></div><Badge tone="warning">Approval governed</Badge></div><div className="table-wrap"><table><thead><tr><th>SETTLEMENT</th><th>ORDER</th><th>MEMBERS</th><th>TOTAL</th><th>APPROVALS</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{settlements.map(s=><tr key={s.id}><td><strong>{s.id.slice(0,8).toUpperCase()}</strong></td><td>{s.order_code}</td><td>{s.member_count}</td><td><strong>{money(s.total_paise)}</strong></td><td>{s.approval_count} / {s.approval_quorum}</td><td><Badge tone={s.status==="paid"?"green":s.status==="approved"?"blue":"warning"}>{s.status.replaceAll("_"," ")}</Badge></td><td>{s.status==="pending_approval"?<Button size="sm" onClick={()=>approve(s.id)}>Approve</Button>:s.status==="approved"?<Button size="sm" onClick={()=>markPaid(s.id)}>Record payment</Button>:<button className="text-link" onClick={()=>api(`/settlements/${s.id}`).then(setDetail).catch(e=>notify(e.message,"error"))}>Details <ChevronRight size={14}/></button>}</td></tr>)}</tbody></table></div></section>
    {detail&&<Modal title="Settlement detail" subtitle="Individual earnings and approval trail" onClose={()=>setDetail(null)} wide><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>ACCEPTED</th><th>RATE</th><th>GROSS</th><th>ADJUSTMENT</th><th>NET PAYABLE</th></tr></thead><tbody>{detail.lines.map((l,i)=><tr key={i}><td>{l.member_name}</td><td>{l.accepted_quantity}</td><td>{money(l.rate_paise)}</td><td>{money(l.gross_paise)}</td><td>{money(l.adjustment_paise)}</td><td><strong>{money(l.net_paise)}</strong></td></tr>)}</tbody></table></div><h3 className="subsection-title">Approvals</h3>{detail.approvals.map((a,i)=><div className="approval-row" key={i}><span>{a.approver}</span><Badge tone={a.decision==="approved"?"green":"orange"}>{a.decision}</Badge><small>{a.comments}</small></div>)}</Modal>}
  </>;
}

function InventoryPage({ notify }) {
  const [items,setItems]=useState([]);const [movement,setMovement]=useState(null);const [qty,setQty]=useState("");const [notes,setNotes]=useState("");const refresh=()=>api("/inventory").then(setItems).catch(e=>notify(e.message,"error"));useEffect(() => { refresh(); }, []);
  const save=async e=>{e.preventDefault();try{await api("/inventory/movements",{method:"POST",body:JSON.stringify({item_id:movement.id,movement_type:movement.type,quantity_milli:Math.round(Number(qty)*1000),notes})});notify("Stock movement recorded.");setMovement(null);refresh();}catch(e){notify(e.message,"error");}};
  return <><PageHeading eyebrow="MATERIAL CUSTODY" title="Materials & stock" description="Track what was purchased, issued, returned, consumed and lost." action={<Button icon={RefreshCw} variant="secondary" onClick={refresh}>Refresh stock</Button>}/><div className="stat-grid stat-grid-three"><Stat label="Material lines" value={items.length} note="Tracked stock items" icon={Package} tone="purple"/><Stat label="Low stock alerts" value={items.filter(x=>x.low_stock).length} note="At or below reorder level" icon={AlertTriangle} tone="orange"/><Stat label="Movement control" value="Enabled" note="Every change has an actor" icon={ShieldCheck} tone="green"/></div><section className="panel"><div className="panel-head"><div><h2>Inventory register</h2><p>Available stock and reorder thresholds</p></div></div><div className="table-wrap"><table><thead><tr><th>MATERIAL</th><th>AVAILABLE</th><th>REORDER LEVEL</th><th>UNIT COST</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td><strong>{i.name}</strong></td><td>{i.quantity.toLocaleString("en-IN")} {i.unit}</td><td>{i.reorder_level} {i.unit}</td><td>{money(i.unit_cost_paise)} / {i.unit}</td><td><Badge tone={i.low_stock?"warning":"green"}>{i.low_stock?"Reorder":"Healthy"}</Badge></td><td><button className="text-link" onClick={()=>{setMovement({...i,type:"receive"});setQty("");}}>Record movement <ChevronRight size={14}/></button></td></tr>)}</tbody></table></div></section>{movement&&<Modal title={`Record ${movement.name} movement`} subtitle="This action updates stock and creates an auditable inventory movement." onClose={()=>setMovement(null)}><form className="form-stack" onSubmit={save}><label>Movement type<select value={movement.type} onChange={e=>setMovement({...movement,type:e.target.value})}><option value="receive">Receive stock</option><option value="issue">Issue to production</option><option value="return">Return unused stock</option><option value="waste">Record wastage</option></select></label><label>Quantity ({movement.unit})<input type="number" min="0.001" step="0.001" value={qty} onChange={e=>setQty(e.target.value)} required/></label><label>Reference / note<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows="2"/></label><div className="modal-actions"><Button variant="secondary" onClick={()=>setMovement(null)}>Cancel</Button><Button type="submit">Save movement</Button></div></form></Modal>}</>;
}

function TemplatesPage({ notify }) {
  const emptySchema = { operations:[], materials:[], qc_checks:[], instructions:{} };
  const [templates,setTemplates]=useState([]);const [show,setShow]=useState(false);const [editing,setEditing]=useState(null);const [name,setName]=useState("");const [category,setCategory]=useState("");const [unit,setUnit]=useState("");
  const [operationsText,setOperationsText]=useState(JSON.stringify(emptySchema.operations,null,2));const [materialsText,setMaterialsText]=useState("[]");const [checksText,setChecksText]=useState(JSON.stringify(emptySchema.qc_checks,null,2));const [instructionsText,setInstructionsText]=useState("{}");const [history,setHistory]=useState(null);const [saving,setSaving]=useState(false);
  const refresh=()=>api("/templates").then(setTemplates).catch(e=>notify(e.message,"error"));useEffect(()=>{refresh();},[]);
  const openCreate=()=>{setEditing(null);setName("");setCategory("");setUnit("");setOperationsText(JSON.stringify(emptySchema.operations,null,2));setMaterialsText("[]");setChecksText(JSON.stringify(emptySchema.qc_checks,null,2));setInstructionsText("{}");setShow(true);};
  const openVersion=async template=>{try{const detail=await api(`/templates/${template.id}`);const latest=detail.versions?.[0]?.schema||emptySchema;setEditing(template);setName(template.name);setCategory(template.category);setUnit(latest.unit||template.unit);setOperationsText(JSON.stringify(latest.operations||[],null,2));setMaterialsText(JSON.stringify(latest.materials||[],null,2));setChecksText(JSON.stringify(latest.qc_checks||[],null,2));setInstructionsText(JSON.stringify(latest.instructions||{},null,2));setShow(true);}catch(e){notify(e.message,"error");}};
  const save=async e=>{e.preventDefault();let schema;try{schema={unit,operations:JSON.parse(operationsText),materials:JSON.parse(materialsText),qc_checks:JSON.parse(checksText),instructions:JSON.parse(instructionsText)};if(!Array.isArray(schema.operations)||!Array.isArray(schema.materials)||!Array.isArray(schema.qc_checks)||typeof schema.instructions!=="object")throw new Error("Operations, materials and quality checks must be JSON arrays; instructions must be a JSON object.");}catch(error){notify(`Check template JSON: ${error.message}`,"error");return;}setSaving(true);try{if(editing){await api(`/templates/${editing.id}/versions`,{method:"POST",body:JSON.stringify(schema)});notify("New immutable production-template version created. Existing orders retain their snapshot.");}else{await api("/templates",{method:"POST",body:JSON.stringify({name,category,...schema})});notify("Production template created and version 1 recorded.");}setShow(false);refresh();}catch(error){notify(error.message,"error");}finally{setSaving(false);}};
  return <><PageHeading eyebrow="CONFIGURABLE ENTERPRISE ENGINE" title="Production templates" description="Define product-specific materials, work stages, skills, labour rates, QC checkpoints and instructions. Accepted orders keep their original template version." action={<Button icon={Plus} onClick={openCreate}>New template</Button>}/>
    <div className="template-principles"><div><strong>Versioned by design</strong><span>Template edits create a new version, never rewrite an accepted order.</span></div><div><strong>Category-aware</strong><span>Food, textiles, handicrafts and custom enterprise workflows.</span></div><div><strong>Auditable costing</strong><span>Labour rates are stored in paise; material costs can be sourced from supplier quotes.</span></div></div>
    <div className="template-grid">{templates.map(t=><div className="template-card panel" key={t.id}><div className={`template-icon template-${t.category}`}><Package size={22}/></div><div className="template-category">{t.category.toUpperCase()} · VERSION {t.version}</div><h2>{t.name}</h2><p>{t.operations.length} production stages · {t.materials.length} materials · {t.qc_checks.length} quality checks</p><div className="template-stages">{t.operations.map((o,i)=><span key={i}>{o.name||o.operation}</span>)}</div><div className="template-footer"><span>Unit: {t.unit}</span><Badge tone="green">Active</Badge></div><div className="template-card-actions"><Button size="sm" variant="secondary" onClick={()=>api(`/templates/${t.id}`).then(setHistory).catch(e=>notify(e.message,"error"))}>Version history</Button><Button size="sm" onClick={()=>openVersion(t)}>Create version</Button></div></div>)}</div>
    {!templates.length&&<div className="panel"><Empty icon={Boxes} title="No production templates" text="Create a food, textile, handicraft or custom template. New workspaces begin without sample templates."/></div>}
    {show&&<Modal title={editing?`New version · ${editing.name}`:"Create production template"} subtitle="Use JSON arrays so each product category can define its own materials, operations and quality checkpoints." onClose={()=>setShow(false)} wide><form className="form-stack template-editor-form" onSubmit={save}><div className="form-row"><label>Template name<input value={name} onChange={e=>setName(e.target.value)} required disabled={!!editing}/></label><label>Category<select required value={category} onChange={e=>setCategory(e.target.value)} disabled={!!editing}><option value="">Choose category</option><option value="textile">Textile & garments</option><option value="food">Food processing</option><option value="handicraft">Handicrafts</option><option value="other">Other enterprise</option></select></label><label>Output unit<input value={unit} onChange={e=>setUnit(e.target.value)} required placeholder="pieces, kg, packs…"/></label></div><div className="template-json-grid"><label>Production operations<textarea rows="10" value={operationsText} onChange={e=>setOperationsText(e.target.value)} spellCheck="false"/><small>Each operation needs name and positive rate_paise; can include skill and minutes_per_unit.</small></label><label>Bill of materials<textarea rows="10" value={materialsText} onChange={e=>setMaterialsText(e.target.value)} spellCheck="false"/><small>Define material name, unit, quantity_per_unit, wastage_pct and notes.</small></label><label>Quality checkpoints<textarea rows="8" value={checksText} onChange={e=>setChecksText(e.target.value)} spellCheck="false"/><small>Each check can include name, description, stage and acceptance criteria.</small></label><label>Work instructions<textarea rows="8" value={instructionsText} onChange={e=>setInstructionsText(e.target.value)} spellCheck="false"/><small>Can store multilingual instruction text and safety guidance.</small></label></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setShow(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving?"Saving…":editing?"Create immutable version":"Create template"}</Button></div></form></Modal>}
    {history&&<Modal title="Template version history" subtitle={`${history.name} · historical schema snapshots`} onClose={()=>setHistory(null)} wide><div className="template-history-list">{history.versions.map(v=><div key={v.id} className="template-history-row"><div><strong>Version {v.version}</strong><small>{formatDate(v.created_at)} · {v.schema.operations?.length||0} operations · {v.schema.materials?.length||0} materials · {v.schema.qc_checks?.length||0} QC checks</small></div><Badge tone="blue">Immutable</Badge></div>)}</div></Modal>}
  </>;
}

function ReportsPage({ notify }) {
  const [summary,setSummary]=useState(null);const [publicData,setPublicData]=useState(null);const [stateData,setStateData]=useState(null);
  const refresh=()=>Promise.all([api("/reports/summary"),api("/public-data/status"),api("/public-data/state-enterprises")]).then(([s,p,st])=>{setSummary(s);setPublicData(p);setStateData(st);}).catch(e=>notify(e.message,"error"));
  useEffect(()=>{refresh();},[]);
  const leadingStates=(stateData?.records||[]).slice().sort((a,b)=>b.number_of_shg_enterprises-a.number_of_shg_enterprises).slice(0,10);
  return <><PageHeading eyebrow="ENTERPRISE INTELLIGENCE" title="Reports & insights" description="Measure performance using group records. Keep national context separate from local operating data." action={<Button icon={RefreshCw} variant="secondary" onClick={refresh}>Refresh reports</Button>}/>
    <section className="panel"><div className="panel-head"><div><h2>Group operating summary</h2><p>Current records in the selected SHG workspace</p></div><Badge tone="green">Current workspace</Badge></div><div className="stat-grid stat-grid-four"><Stat label="Orders" value={summary?.order_count??"—"} icon={ShoppingBag} tone="purple"/><Stat label="Units ordered" value={(summary?.units_ordered??0).toLocaleString("en-IN")} icon={Package} tone="teal"/><Stat label="Units accepted" value={(summary?.units_accepted??0).toLocaleString("en-IN")} icon={CheckCircle2} tone="green"/><Stat label="Earned" value={money(summary?.earned_paise||0)} icon={Wallet} tone="mint"/></div><div className="report-status-list">{Object.entries(summary?.orders_by_status||{}).map(([k,v])=><div key={k}><span>{k.replaceAll("_"," ")}</span><strong>{v}</strong></div>)}</div></section>
    <section className="panel public-context"><div className="panel-head"><div><h2>National SHG programme context</h2><p>Official programme figures. These are not records of this group.</p></div><Badge tone="blue">PUBLIC SOURCES</Badge></div><div className="public-stats">{(publicData?.official_context||[]).map(m=><div className="public-stat" key={m.metric}><small>{m.metric}</small><strong>{m.value}</strong><span>As of {formatDate(m.as_of)}</span><a href={m.url} target="_blank" rel="noreferrer">Source <ArrowUpRight size={12}/></a></div>)}</div>
      <div className="public-state-section"><div className="panel-head"><div><h2>SHG enterprises registered on SHE-LEAPS</h2><p>State and UT distribution from the Ministry annexure · 4 August 2026</p></div><strong className="public-total">{(stateData?.total||0).toLocaleString("en-IN")}</strong></div><div className="table-wrap"><table className="public-state-table"><thead><tr><th>State / Union Territory</th><th>Registered enterprises</th></tr></thead><tbody>{leadingStates.map(r=><tr key={r.state_or_ut}><td>{r.state_or_ut}</td><td>{r.number_of_shg_enterprises.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div><p className="small-note">These are registered enterprises as reported in the SHE-LEAPS annexure. They are not member counts, do not prove that an enterprise is active or order-ready, and are not SakhiSarthi customers. <a href={stateData?.source_url} target="_blank" rel="noreferrer">Open Ministry source <ArrowUpRight size={12}/></a></p></div>
      <div className="data-connector-note"><div><strong>External catalogue policy</strong><p>{publicData?.external_catalogues?.message || "External government catalogues are reference material only. Operational records are entered and verified by the SHG."}</p></div><Badge tone="blue">Reference only</Badge></div><p className="small-note">{publicData?.operational_data}</p></section>
  </>;
}

function SettingsPage({ notify }) {
  const [status,setStatus]=useState(null);
  useEffect(()=>{api("/public-data/status").then(setStatus).catch(e=>notify(e.message,"error"));},[]);
  return <><PageHeading eyebrow="AWS WORKSPACE CONFIGURATION" title="Settings & data" description="SakhiSarthi runs its application services on AWS. Credentials are supplied through the EC2 instance role, never from the browser."/><div className="settings-grid"><section className="panel"><div className="panel-head"><div><h2>AWS services</h2><p>Production providers used by the application runtime</p></div><ShieldCheck size={19} className="muted-icon"/></div><div className="integration-row"><div className="integration-icon integration-blue">AI</div><div><strong>Amazon Bedrock · Nova Lite</strong><p>Order extraction, contextual risk analysis, quality evidence review and agent recommendations. Financial calculations and consequential actions remain deterministic or human-approved.</p><small>Authenticated through the EC2 instance profile. No Groq or external LLM key.</small></div><Badge tone="green">AWS-native</Badge></div><div className="integration-row"><div className="integration-icon">ST</div><div><strong>Amazon Transcribe + Amazon Polly</strong><p>Hindi, Kannada and Indian-English speech input. Polly voice output is available for Hindi and Indian English; Kannada remains accessible as text.</p><small>Audio is stored privately in S3 and temporary voice objects expire automatically.</small></div><Badge tone="green">AWS-native</Badge></div><div className="integration-row"><div className="integration-icon integration-gold">S3</div><div><strong>Amazon S3 + Amazon SES</strong><p>Private work evidence, audio and backup files use S3. Invitation emails use SES after a verified sender identity and sending access are configured.</p><small>All bucket objects are private; browser clients never receive AWS credentials.</small></div><Badge tone="green">AWS-native</Badge></div><div className="integration-row"><div className="integration-icon integration-blue">PG</div><div><strong>PostgreSQL on EC2 + LangGraph checkpoints</strong><p>Relational application records and durable agent workflow state run on the encrypted EC2 EBS volume.</p><small>Daily database backups are sent to private S3 by the deployment schedule.</small></div><Badge tone="blue">Single instance</Badge></div></section><section className="panel"><div className="panel-head"><div><h2>Trust and access controls</h2><p>Application guardrails are enforced in the API and database layer</p></div></div><div className="setting-line"><ShieldCheck size={18}/><div><strong>Role based access</strong><p>Members see their own tasks and earnings. Leaders manage group workflows.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><Wallet size={18}/><div><strong>Group approved payouts</strong><p>Settlement quorum is required before payment reconciliation.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><FileCheck2 size={18}/><div><strong>Immutable financial entries</strong><p>Corrections use adjustments and reversals, not edits to past credits.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><WifiOff size={18}/><div><strong>Offline progress sync</strong><p>Idempotent task updates can be queued and replayed after reconnection.</p></div><Badge tone="green">Enabled</Badge></div><p className="small-note">External public-programme figures shown in Reports are bundled reference data, not live operational API dependencies. {status?.external_catalogues?.message || "External data connectors are not enabled."}</p></section></div></>;
}

const MEMBER_COPY = {
  en: { workspace:"YOUR WORKSPACE", connected:"CONNECTED", offline:"OFFLINE", greeting:"Namaste", subtitle:"Here is your work for today.", community:"Community", signout:"Sign out", assignment:"TODAY'S ASSIGNMENT", loadingAssignments:"Loading assignments…", noTask:"No active task", completed:"Completed", remaining:"Remaining", accept:"Accept this assignment", waitingLeader:"Accepted by you. Waiting for group leader approval.", update:"Update my progress", earnings:"YOUR APPROVED EARNINGS", paid:"Paid", pending:"Pending", listen:"Listen to my earnings", statement:"Hear my statement", myWork:"My work", assignments:"Assignments and agreed rates", private:"Private record", noWork:"No recorded work yet", noWorkText:"Assignments and agreed rates appear here once your group allocates actual work.", availability:"Today's availability", available:"Available today", unavailable:"Not available today", capacityNotSet:"Capacity not set by your group yet", markAvailable:"Mark available", markUnavailable:"Mark unavailable", help:"Need help with your work?", helpText:"Tell your group leader if materials are short or a task may be delayed.", progressTitle:"Update my progress", completedSoFar:"COMPLETED SO FAR", of:"of", note:"Note or blocker", speak:"Speak update", cancel:"Cancel", save:"Save progress update" },
  hi: { workspace:"आपका कार्यक्षेत्र", connected:"कनेक्टेड", offline:"ऑफ़लाइन", greeting:"नमस्ते", subtitle:"आज के आपके काम का विवरण यहाँ है।", community:"समुदाय", signout:"साइन आउट", assignment:"आज का काम", loadingAssignments:"काम लोड हो रहा है…", noTask:"अभी कोई काम नहीं", completed:"पूरा हुआ", remaining:"बाकी", accept:"यह काम स्वीकार करें", waitingLeader:"आपने स्वीकार कर लिया है। समूह प्रमुख की मंज़ूरी बाकी है।", update:"मेरी प्रगति दर्ज करें", earnings:"आपकी स्वीकृत कमाई", paid:"भुगतान हुआ", pending:"बाकी भुगतान", listen:"मेरी कमाई सुनें", statement:"कमाई का विवरण सुनें", myWork:"मेरा काम", assignments:"काम और तय दरें", private:"निजी रिकॉर्ड", noWork:"अभी कोई काम दर्ज नहीं है", noWorkText:"समूह द्वारा काम बाँटे जाने पर यहाँ दिखाई देगा।", availability:"आज की उपलब्धता", available:"आज उपलब्ध", unavailable:"आज उपलब्ध नहीं", capacityNotSet:"समूह ने अभी क्षमता तय नहीं की है", markAvailable:"उपलब्ध दर्ज करें", markUnavailable:"अनुपलब्ध दर्ज करें", help:"काम में मदद चाहिए?", helpText:"सामग्री कम हो या काम में देरी हो तो समूह प्रमुख को बताएँ।", progressTitle:"मेरी प्रगति दर्ज करें", completedSoFar:"अब तक पूरा", of:"में से", note:"टिप्पणी या समस्या", speak:"बोलकर बताएं", cancel:"रद्द करें", save:"प्रगति सहेजें" },
  kn: { workspace:"ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ", connected:"ಸಂಪರ್ಕದಲ್ಲಿದೆ", offline:"ಆಫ್‌ಲೈನ್", greeting:"ನಮಸ್ಕಾರ", subtitle:"ಇಂದಿನ ನಿಮ್ಮ ಕೆಲಸದ ವಿವರ ಇಲ್ಲಿದೆ.", community:"ಸಮುದಾಯ", signout:"ಸೈನ್ ಔಟ್", assignment:"ಇಂದಿನ ಕೆಲಸ", loadingAssignments:"ಕೆಲಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", noTask:"ಸಕ್ರಿಯ ಕೆಲಸವಿಲ್ಲ", completed:"ಪೂರ್ಣಗೊಂಡಿದೆ", remaining:"ಬಾಕಿ ಇದೆ", accept:"ಈ ಕೆಲಸವನ್ನು ಸ್ವೀಕರಿಸಿ", waitingLeader:"ನೀವು ಸ್ವೀಕರಿಸಿದ್ದೀರಿ. ಗುಂಪಿನ ನಾಯಕಿಯ ಅನುಮೋದನೆ ಬಾಕಿಯಿದೆ.", update:"ನನ್ನ ಪ್ರಗತಿಯನ್ನು ನವೀಕರಿಸಿ", earnings:"ನಿಮ್ಮ ಅನುಮೋದಿತ ಆದಾಯ", paid:"ಪಾವತಿಸಲಾಗಿದೆ", pending:"ಬಾಕಿ", listen:"ನನ್ನ ಆದಾಯವನ್ನು ಕೇಳಿ", statement:"ಆದಾಯದ ವಿವರ ಕೇಳಿ", myWork:"ನನ್ನ ಕೆಲಸ", assignments:"ಕೆಲಸ ಮತ್ತು ಒಪ್ಪಿದ ದರಗಳು", private:"ಖಾಸಗಿ ದಾಖಲೆ", noWork:"ಇನ್ನೂ ಕೆಲಸ ದಾಖಲಾಗಿಲ್ಲ", noWorkText:"ಗುಂಪು ಕೆಲಸ ಹಂಚಿದ ನಂತರ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.", availability:"ಇಂದಿನ ಲಭ್ಯತೆ", available:"ಇಂದು ಲಭ್ಯವಿದೆ", unavailable:"ಇಂದು ಲಭ್ಯವಿಲ್ಲ", capacityNotSet:"ಗುಂಪು ಇನ್ನೂ ಸಾಮರ್ಥ್ಯವನ್ನು ಹೊಂದಿಸಿಲ್ಲ", markAvailable:"ಲಭ್ಯವಿದೆ ಎಂದು ಗುರುತಿಸಿ", markUnavailable:"ಲಭ್ಯವಿಲ್ಲ ಎಂದು ಗುರುತಿಸಿ", help:"ಕೆಲಸದಲ್ಲಿ ಸಹಾಯ ಬೇಕೇ?", helpText:"ಸಾಮಗ್ರಿ ಕಡಿಮೆ ಇದ್ದರೆ ಅಥವಾ ವಿಳಂಬವಾಗುವ ಸಾಧ್ಯತೆ ಇದ್ದರೆ ಗುಂಪಿನ ನಾಯಕಿಗೆ ತಿಳಿಸಿ.", progressTitle:"ನನ್ನ ಪ್ರಗತಿಯನ್ನು ನವೀಕರಿಸಿ", completedSoFar:"ಇದುವರೆಗೆ ಪೂರ್ಣ", of:"ರಲ್ಲಿ", note:"ಟಿಪ್ಪಣಿ ಅಥವಾ ಅಡಚಣೆ", speak:"ಮಾತನಾಡಿ ದಾಖಲಿಸಿ", cancel:"ರದ್ದುಮಾಡಿ", save:"ಪ್ರಗತಿಯನ್ನು ಉಳಿಸಿ" }
};

function MemberPortal({ user, language, setLanguage, onLeaderMode, onSwitchWorkspace, onCreateAccount, onCommunity, notify, online }) {
  const copy=MEMBER_COPY[language]||MEMBER_COPY.en;
  const [tasks,setTasks]=useState([]);const [earnings,setEarnings]=useState(null);const [selected,setSelected]=useState(null);const [qty,setQty]=useState("");const [note,setNote]=useState("");const [showProgress,setShowProgress]=useState(false);const [pendingSync,setPendingSync]=useState(0);const [rejectedSync,setRejectedSync]=useState([]);const [loading,setLoading]=useState(true);const [availableToday,setAvailableToday]=useState(null);const [availabilityProfile,setAvailabilityProfile]=useState(null);const [savingAvailability,setSavingAvailability]=useState(false);const [voiceRecording,setVoiceRecording]=useState(false);const [voiceTranscribing,setVoiceTranscribing]=useState(false);const memberAudioRef=useRef(null);
  const refresh=()=>{setLoading(true);if(!navigator.onLine){return Promise.all([getCachedMemberTasks(user.id),queuedCount(user.id),rejectedMutations(user.id)]).then(([cached,q,r])=>{setTasks(cached?.tasks||[]);setEarnings(null);setPendingSync(q);setRejectedSync(r);if(!cached)notify("No offline task snapshot is saved on this device yet. Connect once to sync your assignments.","info");}).finally(()=>setLoading(false));}return Promise.all([api("/tasks/mine"),api("/earnings"),queuedCount(user.id),rejectedMutations(user.id)]).then(([t,e,q,r])=>{setTasks(t);setEarnings(e);setPendingSync(q);setRejectedSync(r);void cacheMemberTasks(user.id,t);}).catch(async e=>{const cached=await getCachedMemberTasks(user.id);if(cached){setTasks(cached.tasks||[]);setEarnings(null);notify("Showing the last saved task snapshot. Earnings and approvals need a live connection.","info");}else notify(e.message,"error");}).finally(()=>setLoading(false));};
  useEffect(() => { refresh(); }, [online]);
  useEffect(() => { api("/members/me/availability").then(result => { setAvailableToday(Boolean(result.available_today)); setAvailabilityProfile(result); }).catch(error => notify(error.message, "error")); }, [user.id]);
  useEffect(() => { const handler=()=>refresh();window.addEventListener("sakhisarthi-sync-complete",handler);return()=>window.removeEventListener("sakhisarthi-sync-complete",handler); }, []);
  const clearReviewedMutation=async id=>{await removeQueuedMutation(id,user.id);setRejectedSync(await rejectedMutations(user.id));notify("Local conflict record cleared. Confirm the work update with your group leader.","info");};
  const save=async e=>{e.preventDefault();const mutationId=crypto.randomUUID();const payload={quantity:Number(qty),note,mutation_id:mutationId};try{const result=await api(`/tasks/${selected.id}/progress`,{method:"POST",body:JSON.stringify(payload)});notify(`Progress saved. ${result.remaining_quantity} units remain.`);setShowProgress(false);setSelected(null);refresh();}catch(error){if(!navigator.onLine){try{await queueMutation({mutation_id:mutationId,mutation_type:"task_progress",entity_id:selected.id,payload:{quantity:Number(qty),note}},user.id,user.role);notify("Saved on this device. It will sync when internet returns.","info");setPendingSync(await queuedCount(user.id));setShowProgress(false);setSelected(null);setTasks(rows=>{const updated=rows.map(t=>t.id===selected.id?{...t,completed_quantity:t.completed_quantity+Number(qty)}:t);void cacheMemberTasks(user.id,updated);return updated;});}catch(queueError){notify(queueError.message,"error");}}else{notify(error.message,"error");}}};
  const acceptAssignment = async task => {
    try { await api(`/tasks/${task.id}/accept`, { method: "POST" }); notify("Your acceptance is recorded. The leader will approve the allocation."); refresh(); }
    catch (error) { notify(error.message, "error"); }
  };
  const toggleAvailability = async () => {
    if (availableToday === null || !availabilityProfile?.capacity_per_day || !availabilityProfile?.available_hours_per_day || savingAvailability) return;
    setSavingAvailability(true);
    try {
      const result = await api("/members/me/availability", { method: "PATCH", body: JSON.stringify({ available_today: !availableToday }) });
      setAvailableToday(Boolean(result.available_today));
      setAvailabilityProfile(profile => ({ ...(profile || {}), ...result }));
      notify(result.available_today ? "Your availability is visible to your group for today." : "Your group has been informed that you are unavailable today.");
    } catch (error) { notify(error.message, "error"); }
    finally { setSavingAvailability(false); }
  };
  const updateLanguage = async value => {
    setLanguage(value);
    try { await api(`/members/${user.id}`, { method: "PATCH", body: JSON.stringify({ preferred_language: value }) }); }
    catch (error) { notify(error.message, "error"); }
  };
  const startVoiceUpdate = async () => {
    const languageCode = language === "hi" ? "hi-IN" : language === "kn" ? "kn-IN" : "en-IN";
    if (voiceRecording && memberAudioRef.current) {
      const capture = memberAudioRef.current; memberAudioRef.current = null;
      setVoiceRecording(false); setVoiceTranscribing(true); capture.stop();
      try {
        const blob = await capture.blobPromise;
        const transcript = await transcribeWithAws(blob, languageCode);
        setNote(transcript);
        const parsed = await api("/voice/command", { method: "POST", body: JSON.stringify({ text: transcript, language, task_id: selected?.id || null }) });
        if (parsed.extracted_quantity && selected) setQty(Math.min(selected.planned_quantity - selected.completed_quantity, parsed.extracted_quantity));
        notify("Amazon Transcribe finished. Review the quantity and note before saving.", "success");
      } catch (error) { notify(error.message, "error"); }
      finally { setVoiceTranscribing(false); }
      return;
    }
    try { memberAudioRef.current = await beginAudioCapture(); setVoiceRecording(true); notify("Recording started. Stop when you have finished describing your progress.", "info"); }
    catch (error) { notify(error.message, "error"); }
  };
  const speak=async()=>{const earned=Math.round((earnings?.total_earned_paise||0)/100);const pending=Math.round((earnings?.pending_paise||0)/100);const text=language==="hi"?`आपकी कुल स्वीकृत कमाई ${earned} रुपये है। बाकी भुगतान ${pending} रुपये है।`:language==="kn"?`ನಿಮ್ಮ ಒಟ್ಟು ಅನುಮೋದಿತ ಆದಾಯ ${earned} ರೂಪಾಯಿ. ಬಾಕಿ ಪಾವತಿ ${pending} ರೂಪಾಯಿ.`:`Your total approved earnings are ${earned} rupees. Pending payout is ${pending} rupees.`;try{await playAwsSpeech(text,language==="hi"?"hi-IN":language==="kn"?"kn-IN":"en-IN");}catch(error){notify(error.message,"info");}};
  useEffect(()=>()=>{try{memberAudioRef.current?.stop();memberAudioRef.current?.stream?.getTracks().forEach(track=>track.stop());}catch{/* already stopped */}},[]);
  return <div className="member-portal"><header className="member-top"><div className="member-brand"><div className="brand-mark"><HeartHandshake size={20}/></div><strong>SakhiSarthi</strong></div><div className="member-top-actions"><select value={language} onChange={e=>updateLanguage(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select><button className="member-community-link" onClick={onCommunity}><UsersRound size={15}/> {copy.community}</button><button className="member-switch-workspace" onClick={onSwitchWorkspace}>{copy.signout}</button><button className="avatar">{initials(user.full_name)}</button></div></header>
    <div className="member-body"><div className="eyebrow">{copy.workspace} · {online?copy.connected:copy.offline}</div><h1>{copy.greeting}, {user.full_name.split(" ")[0]}!</h1><p className="member-subtitle">{copy.subtitle}</p>
      <div className="member-availability-control"><div><small>{copy.availability}</small><strong>{availableToday === null ? "—" : !availabilityProfile?.capacity_per_day || !availabilityProfile?.available_hours_per_day ? copy.capacityNotSet : availableToday ? copy.available : copy.unavailable}</strong></div><Button size="sm" variant="secondary" onClick={toggleAvailability} disabled={availableToday === null || !availabilityProfile?.capacity_per_day || !availabilityProfile?.available_hours_per_day || savingAvailability}>{savingAvailability ? "Saving…" : availableToday ? copy.markUnavailable : copy.markAvailable}</Button></div>
      {pendingSync>0&&<div className="notice notice-purple"><RefreshCw size={17}/><div><strong>{pendingSync} update(s) saved on this phone</strong><p>They will synchronise automatically when the connection returns.</p></div></div>}
      {rejectedSync.length>0&&<div className="notice notice-amber"><AlertTriangle size={17}/><div><strong>{rejectedSync.length} offline update(s) need review</strong><p>They were not added to the official work record. Speak with your group leader and confirm the correct quantity before clearing each local record.</p><div className="rejected-sync-list">{rejectedSync.map(row=><div key={row.mutation_id}><span>{row.rejection_reason || "Needs review"}</span><Button size="sm" variant="secondary" onClick={()=>clearReviewedMutation(row.id)}>Clear after review</Button></div>)}</div></div></div>}
      <div className="member-feature-grid"><section className="member-card member-task-card"><div className="member-card-head"><div className="member-task-icon"><ShoppingBag size={19}/></div><div><small>{copy.assignment}</small><strong>{loading ? copy.loadingAssignments : tasks[0]?.product_name || copy.noTask}</strong></div>{!loading && tasks[0]&&<Badge tone="warning">{tasks[0].status.replaceAll("_"," ")}</Badge>}</div>{loading ? <div className="member-loading-state"><span className="spinner-ring"/><span>Fetching your assigned work…</span></div> : tasks[0]?<><div className="member-progress-numbers"><div className="member-donut" style={{"--pct":`${Math.min(100,tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%`}}><strong>{Math.round(tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%</strong></div><div><strong>{tasks[0].completed_quantity}</strong><small>{copy.completed}</small></div><div><strong>{tasks[0].planned_quantity-tasks[0].completed_quantity}</strong><small>{copy.remaining}</small></div></div>{tasks[0].approval_status === "pending" && !tasks[0].member_accepted ? <Button icon={Check} onClick={()=>acceptAssignment(tasks[0])}>{copy.accept}</Button> : tasks[0].approval_status === "pending" ? <div className="notice notice-purple"><Clock3 size={16}/><span>{copy.waitingLeader}</span></div> : tasks[0].member_accepted ? <Button icon={Plus} onClick={()=>{setSelected(tasks[0]);setQty("");setShowProgress(true);}}>{copy.update}</Button> : <Badge tone="warning">Acceptance required</Badge>}<button className="listen-button" onClick={speak}><Volume2 size={15}/> {copy.listen}</button></>:<Empty icon={CheckCircle2} title={copy.noTask} text={copy.noWorkText}/>}</section>
        <section className="member-earning-card"><div className="member-card-head"><div className="earning-icon"><IndianRupee size={20}/></div><div><small>{copy.earnings}</small><strong>{loading ? "—" : rupees((earnings?.total_earned_paise||0)/100)}</strong></div></div><div className="member-earning-split"><div><small>Paid</small><strong>{loading ? "—" : rupees((earnings?.total_paid_paise||0)/100)}</strong></div><div><small>Pending</small><strong>{loading ? "—" : rupees((earnings?.pending_paise||0)/100)}</strong></div></div><Button variant="secondary" icon={Volume2} onClick={speak} disabled={loading}>{copy.statement}</Button></section></div>
      <section className="panel member-work-list"><div className="panel-head"><div><h2>{copy.myWork}</h2><p>{copy.assignments}</p></div><Badge tone="green">{copy.private}</Badge></div>{loading ? <div className="member-loading-state"><span className="spinner-ring"/><span>Loading work history…</span></div> : tasks.length ? tasks.map(t=><div className="member-task-row" key={t.id}><div><strong>{t.operation}</strong><small>{t.order_code} · {t.product_name}</small></div><div><strong>{t.completed_quantity} / {t.planned_quantity}</strong><small>{money(t.rate_paise)} per accepted unit</small></div>{t.approval_status === "pending" && !t.member_accepted ? <Button size="sm" onClick={()=>acceptAssignment(t)}>Accept</Button> : t.approval_status === "pending" ? <Badge tone="warning">Awaiting leader</Badge> : t.member_accepted ? <Button size="sm" variant="secondary" onClick={()=>{setSelected(t);setQty("");setShowProgress(true);}}>Update</Button> : <Badge tone="gray">Not accepted</Badge>}</div>) : <Empty icon={BriefcaseBusiness} title={copy.noWork} text={copy.noWorkText}/>}</section>
      <div className="member-help"><CircleHelp size={18}/><div><strong>{copy.help}</strong><p>{copy.helpText}</p></div></div>
    </div>
    <nav className="member-bottom-nav"><span className="active"><LayoutDashboard size={20}/>Home</span><span><ShoppingBag size={20}/>My Work</span><button onClick={()=>tasks[0]&&(setSelected(tasks[0]),setShowProgress(true))}><Plus size={23}/></button><span><Wallet size={20}/>My Earnings</span><span><CircleHelp size={20}/>Help</span></nav>
    {showProgress&&selected&&<Modal title={copy.progressTitle} subtitle={`${selected.order_code} · ${selected.operation}`} onClose={()=>setShowProgress(false)}><form className="form-stack" onSubmit={save}><div className="progress-entry"><small>{copy.completedSoFar}</small><strong>{selected.completed_quantity}</strong><span>{copy.of} {selected.planned_quantity} units</span></div><div className="quantity-stepper"><button type="button" onClick={()=>setQty(Math.max(1,Number(qty)-1))}>−</button><input type="number" min="1" max={selected.planned_quantity-selected.completed_quantity} value={qty} onChange={e=>setQty(e.target.value)}/><button type="button" onClick={()=>setQty(Math.min(selected.planned_quantity-selected.completed_quantity,Number(qty)+1))}>+</button></div><label>{copy.note}<textarea rows="2" value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional: report a material shortage or delay"/></label><div className="voice-capture-row"><Button variant="secondary" size="sm" icon={Mic} onClick={startVoiceUpdate} disabled={voiceTranscribing}>{voiceRecording?"Stop and transcribe":voiceTranscribing?"Transcribing…":copy.speak}</Button><small>Private audio is processed by Amazon Transcribe. Review before saving.</small></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setShowProgress(false)}>{copy.cancel}</Button><Button type="submit">{copy.save}</Button></div></form></Modal>}
    </div>;
}
