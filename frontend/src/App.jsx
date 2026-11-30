import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronRight, ChevronDown, Clock3, Download,
  FileCheck2, Filter, HeartHandshake, IndianRupee, Languages, Leaf, LayoutDashboard, Mic, Package,
  Plus, RefreshCw, Search, ShieldCheck, Sparkles, Target, TrendingUp, Users, WifiOff,
  Wallet, X, AlertTriangle, CalendarDays, Boxes, CircleHelp, Volume2, ClipboardCheck,
  WandSparkles, Siren, ChartNoAxesCombined, ShoppingBag, Activity, FileText, UsersRound, BriefcaseBusiness, Play, ClipboardList,
  MicOff, Send, MessageCircle, Pause, LoaderCircle, Sun, Moon
} from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import Topbar from "./components/Topbar.jsx";
import LandingPage, { DemoWorkspaceCards } from "./components/LandingPage.jsx";
import CreateAccountModal from "./components/CreateAccountModal.jsx";
import AgentStudioPage from "./components/AgentStudioPage.jsx";
import CommunityPage from "./components/CommunityPage.jsx";
import SuppliersPage from "./components/SuppliersPage.jsx";
import { BuyerPortal, FederationPortal } from "./components/RolePortals.jsx";
import { api, clearToken, getToken, money, rupees, setToken } from "./lib/api.js";
import { beginAudioCapture, transcribeWithAws, playAwsSpeech } from "./lib/awsVoice.js";
import { queueMutation, flushOfflineQueue, queuedCount, rejectedMutations, removeQueuedMutation, cacheMemberTasks, getCachedMemberTasks, clearCachedMemberTasks } from "./lib/offline.js";
import { parseAppRoute, roleForUser, workspacePath } from "./lib/routes.js";
import { useDocumentLanguage } from "./lib/i18n.js";
import { offlineGuideReply } from "./lib/assistant.js";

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
  const [language, setLanguage] = useState(() => localStorage.getItem("sakhisarthi_language") || "en");
  const [theme, setTheme] = useState(() => localStorage.getItem("sakhisarthi_theme") === "dark" ? "dark" : "light");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [loginLoading, setLoginLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState(null);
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

  const changeLanguage = value => {
    const safe = ["en", "hi", "kn"].includes(value) ? value : "en";
    setLanguage(safe);
    localStorage.setItem("sakhisarthi_language", safe);
    if (user?.id && token) {
      api("/auth/preferences", { method: "PATCH", body: JSON.stringify({ preferred_language: safe }) })
        .catch(error => notify(error.message || "Language preference could not be saved.", "error"));
    }
  };
  useDocumentLanguage(language);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem("sakhisarthi_theme", theme);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#101a15" : "#f5f8f6");
  }, [theme]);

  const login = async (email, password) => {
    setLoginLoading(true);
    try {
      const result = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      setToken(result.access_token);
      setTokenState(result.access_token);
      setUser(result.user);
      setLanguage(result.user.preferred_language || localStorage.getItem("sakhisarthi_language") || "en");
      localStorage.setItem("sakhisarthi_language", result.user.preferred_language || "en");
      setMemberMode(result.user.role === "member");
      setWorkspaceStarted(true);
      setActive(result.user.role === "member" ? "member" : "overview");
      window.history.pushState({}, "", workspacePath(result.user.role));
    } catch (error) { notify(error.message, "error"); }
    finally { setLoginLoading(false); }
  };

  const loginDemo = async role => {
    const allowedRoles = ["leader", "member"];
    const nextRole = allowedRoles.includes(role) ? role : "leader";
    setDemoLoadingRole(nextRole);
    try {
      const result = await api("/auth/demo-login", { method: "POST", body: JSON.stringify({ role: nextRole }) });
      setToken(result.access_token);
      setTokenState(result.access_token);
      setUser(result.user);
      setLanguage(result.user.preferred_language || "en");
      localStorage.setItem("sakhisarthi_language", result.user.preferred_language || "en");
      setMemberMode(result.user.role === "member");
      setWorkspaceStarted(true);
      setActive(result.user.role === "member" ? "member" : "overview");
      window.history.pushState({}, "", workspacePath(result.user.role));
      notify(`Sample ${nextRole} workspace opened. You are viewing synthetic demo data.`, "success");
    } catch (error) {
      notify(error.message || "Sample workspace is not enabled on this deployment yet.", "error");
    } finally { setDemoLoadingRole(null); }
  };

  const registered = result => {
    setToken(result.access_token);
    setTokenState(result.access_token);
    setUser(result.user);
    setLanguage(result.user.preferred_language || localStorage.getItem("sakhisarthi_language") || "en");
      localStorage.setItem("sakhisarthi_language", result.user.preferred_language || "en");
    setMemberMode(result.user.role === "member");
    setWorkspaceStarted(true);
    setActive(result.user.role === "member" ? "member" : "overview");
    setCreateAccountOpen(false);
    window.history.pushState({}, "", workspacePath(result.user.role));
    notify("Your SakhiSarthi account is ready. Welcome to your workspace.", "success");
  };

  const enterWorkspace = async role => {
    const allowedRoles = ["leader", "member"];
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
      setLanguage(actor.preferred_language || localStorage.getItem("sakhisarthi_language") || "en");
      localStorage.setItem("sakhisarthi_language", actor.preferred_language || "en");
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
          setLanguage(actor.preferred_language || localStorage.getItem("sakhisarthi_language") || "en");
      localStorage.setItem("sakhisarthi_language", actor.preferred_language || "en");
          setMemberMode(actor.role === "member");
          setActive(actor.role === "member" ? "member" : (route.kind === "workspace" ? route.section : "overview"));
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
        setLanguage(data.preferred_language || localStorage.getItem("sakhisarthi_language") || "en");
        localStorage.setItem("sakhisarthi_language", data.preferred_language || "en");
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
      content = <LoginScreen onLogin={login} loading={loginLoading} notify={notify} onCreateAccount={createAccountButton} onDemoLogin={loginDemo} demoLoadingRole={demoLoadingRole} theme={theme} setTheme={setTheme}/>;
    } else {
      content = <LandingPage onJoin={enterWorkspace} loadingRole={enteringRole} error={joinError} directEntry={DIRECT_ROLE_ENTRY} language={language} setLanguage={changeLanguage} theme={theme} setTheme={setTheme} onDemoLogin={loginDemo} demoLoadingRole={demoLoadingRole}/>;
    }
  } else if (user?.role === "buyer") {
    content = <BuyerPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify} theme={theme} setTheme={setTheme}/>;
  } else if (user?.role === "federation_admin") {
    content = <FederationPortal user={user} onSwitchWorkspace={switchWorkspace} onCreateAccount={createAccountButton} notify={notify} theme={theme} setTheme={setTheme}/>;
    } else if (memberMode || user?.role === "member") {
    content = <MemberPortal user={user} language={language} setLanguage={changeLanguage} onLeaderMode={switchMemberMode} onSwitchWorkspace={switchWorkspace} notify={notify} online={online} theme={theme} setTheme={setTheme}/>;
  } else {
    content = <div className="app-shell">
      <Sidebar active={active} onNavigate={navigateSection} user={user} onSwitchWorkspace={switchWorkspace} mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)}/>
      <main className="main-shell">
        <Topbar user={user} language={language} setLanguage={changeLanguage} online={online} onSignOut={switchWorkspace} onMenuToggle={() => setMobileNavOpen(true)} active={active} theme={theme} setTheme={setTheme}/>
        <div className="page-content">
          {active === "overview" && <Dashboard onNavigate={navigateSection} notify={notify} user={user} language={language}/>}
          {active === "orders" && <OrdersPage notify={notify}/>}
          {active === "members" && <MembersPage notify={notify}/>}
          {active === "allocation" && <AllocationPage notify={notify}/>}
          {active === "rescue" && <RescuePage notify={notify} onNavigate={navigateSection}/>}
          {active === "inventory" && <InventoryPage notify={notify}/>}
          {active === "templates" && <TemplatesPage notify={notify}/>}
          {active === "suppliers" && <SuppliersPage notify={notify}/>}
          {active === "quality" && <QualityPage notify={notify}/>}
          {active === "earnings" && <EarningsPage notify={notify} user={user}/>}
          {active === "community" && <CommunityPage user={user} notify={notify} onBack={() => navigateSection("overview")} theme={theme}/>}
          {active === "reports" && <ReportsPage notify={notify}/>}
          {active === "intelligence" && <AgentStudioPage notify={notify}/>}
          {active === "order-intelligence" && <AgentStudioPage notify={notify} initialWorkflow="order_intake"/>}
          {active === "costing" && <AgentStudioPage notify={notify} initialWorkflow="costing"/>}
        </div>
        <footer className="app-footer"><span>© 2026 SakhiSarthi</span><span>Collective work. Fair earnings.</span></footer>
      </main>
    </div>;
  }

  return <>
    {content}
    {user && <SakhiGuide user={user} language={language} online={online} notify={notify}/>}
    {createAccountOpen && <CreateAccountModal key={accountInitialRole} onClose={() => setCreateAccountOpen(false)} notify={notify} initialRole={accountInitialRole} onRegistered={registered}/>}
    {toast && <div className={`toast toast-${toast.tone}`} role="status"><span>{toast.tone === "error" ? <AlertTriangle size={17}/> : <CheckCircle2 size={17}/>}</span>{toast.message}<button onClick={() => setToast(null)} aria-label="Dismiss"><X size={14}/></button></div>}
  </>;
}

function SakhiGuide({ user, language, online, notify }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState(language === "hi" ? "hi-IN" : language === "kn" ? "kn-IN" : "en-IN");
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscribing, setVoiceTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingIndex, setSpeakingIndex] = useState(null);
  const audioCaptureRef = useRef(null);
  const speechAudioRef = useRef(null);
  const speechRequestRef = useRef(0);
  const [messages, setMessages] = useState(() => [{ role: "assistant", text: offlineGuideReply("help", language), mode: "offline" }]);

  useEffect(() => {
    setMessages(rows => rows.length === 1 && rows[0].role === "assistant"
      ? [{ role: "assistant", text: offlineGuideReply("help", language), mode: "offline" }]
      : rows);
    setVoiceLanguage(language === "hi" ? "hi-IN" : language === "kn" ? "kn-IN" : "en-IN");
  }, [language]);

  useEffect(() => () => {
    try { audioCaptureRef.current?.stop(); } catch { /* capture already stopped */ }
    speechRequestRef.current += 1;
    speechAudioRef.current?.stop?.();
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  }, []);

  const speakText = async (text, index = null, languageCode = voiceLanguage) => {
    if (typeof window === "undefined") return;
    if (speakingIndex === index) {
      speechRequestRef.current += 1;
      speechAudioRef.current?.stop?.();
      speechAudioRef.current = null;
      window.speechSynthesis?.cancel();
      setSpeakingIndex(null);
      return;
    }
    const requestId = ++speechRequestRef.current;
    speechAudioRef.current?.stop?.();
    speechAudioRef.current = null;
    window.speechSynthesis?.cancel();
    setSpeakingIndex(index ?? "auto");

    // Use hosted Hindi / Indian-English audio when available. Kannada uses a
    // matching voice installed on the current browser/device.
    if (online && languageCode !== "kn-IN") {
      try {
        const playback = await playAwsSpeech(text, languageCode);
        if (requestId !== speechRequestRef.current) { playback.stop(); return; }
        speechAudioRef.current = playback;
        playback.audio.addEventListener("ended", () => {
          if (speechAudioRef.current === playback) speechAudioRef.current = null;
          setSpeakingIndex(null);
        }, { once: true });
        playback.audio.addEventListener("error", () => {
          if (speechAudioRef.current === playback) speechAudioRef.current = null;
          setSpeakingIndex(null);
        }, { once: true });
        return;
      } catch { /* use a device voice if the hosted speech service is unavailable */ }
    }

    const synthesis = window.speechSynthesis;
    if (!synthesis || typeof SpeechSynthesisUtterance === "undefined") {
      setSpeakingIndex(null);
      notify("Spoken replies are not available in this browser. The written reply is still here.", "warning");
      return;
    }
    const voices = synthesis.getVoices?.() || [];
    const languagePrefix = languageCode.split("-")[0].toLowerCase();
    const exactVoice = voices.find(voice => voice.lang?.toLowerCase() === languageCode.toLowerCase());
    const matchingVoice = exactVoice || voices.find(voice => voice.lang?.toLowerCase().startsWith(`${languagePrefix}-`));
    if (!matchingVoice) {
      setSpeakingIndex(null);
      const languageName = languageCode === "kn-IN" ? "Kannada" : languageCode === "hi-IN" ? "Hindi" : "English";
      notify(`No ${languageName} speech voice is available on this device right now. The written reply is still here.`, "warning");
      return;
    }
    if (requestId !== speechRequestRef.current) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = languageCode;
    if (matchingVoice) utterance.voice = matchingVoice;
    utterance.rate = 0.96;
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => {
      setSpeakingIndex(null);
      notify("The device could not play this spoken reply. The written response is available.", "warning");
    };
    synthesis.speak(utterance);
  };

  const submitQuestion = async (rawQuestion, speakOnReply = false) => {
    const question = String(rawQuestion || "").trim();
    if (!question || sending) return;
    setMessages(rows => [...rows, { role: "user", text: question }]);
    setDraft("");
    setSending(true);
    let answer = "";
    let answerMode = "offline";
    const responseLanguage = speakOnReply ? voiceLanguage.slice(0, 2) : language;
    try {
      if (!online) throw new Error("offline");
      const result = await api("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message: question, language: responseLanguage }),
        timeoutMs: 18000,
      });
      answer = result.reply || offlineGuideReply(question, responseLanguage);
      answerMode = result.reply ? "online" : "offline";
    } catch {
      answer = offlineGuideReply(question, responseLanguage);
      answerMode = "offline";
    } finally {
      setMessages(rows => [...rows, { role: "assistant", text: answer, mode: answerMode }]);
      setSending(false);
      if (speakOnReply || autoSpeak) {
        const spokenLanguage = speakOnReply ? voiceLanguage : language === "hi" ? "hi-IN" : language === "kn" ? "kn-IN" : "en-IN";
        void speakText(answer, "auto", spokenLanguage);
      }
    }
  };

  const send = async event => {
    event?.preventDefault?.();
    await submitQuestion(draft, false);
  };

  const toggleVoiceInput = async () => {
    if (voiceListening && audioCaptureRef.current) {
      const capture = audioCaptureRef.current;
      audioCaptureRef.current = null;
      setVoiceListening(false);
      setVoiceTranscribing(true);
      capture.stop();
      try {
        const blob = await capture.blobPromise;
        const transcript = await transcribeWithAws(blob, voiceLanguage);
        if (!transcript?.trim()) throw new Error("No clear speech was recognised. Please try again or type your question.");
        await submitQuestion(transcript, true);
      } catch (error) {
        notify(error.message || "Voice input could not be processed. Please try again.", "error");
      } finally {
        setVoiceTranscribing(false);
      }
      return;
    }
    if (!online) {
      notify("Connect to the internet to use voice questions. Written offline help remains available.", "warning");
      return;
    }
    try {
      const capture = await beginAudioCapture();
      audioCaptureRef.current = capture;
      setVoiceListening(true);
    } catch (error) {
      notify(error.message || "Microphone access is unavailable.", "error");
    }
  };

  const title = language === "hi" ? "सखी सहायता" : language === "kn" ? "ಸಖಿ ಸಹಾಯ" : "Sakhi Assist";
  const voiceLabel = voiceLanguage === "hi-IN" ? "हिन्दी" : voiceLanguage === "kn-IN" ? "ಕನ್ನಡ" : "English";
  return <>
    <button className="guide-launcher" type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={title}>
      <span className="guide-launcher-icon"><MessageCircle size={18}/></span><span>{title}</span><i className={online ? "guide-status-online" : "guide-status-offline"}/>
    </button>
    {open && <section className="guide-panel" aria-label={title}>
      <header className="guide-head">
        <span className="guide-avatar"><HeartHandshake size={18}/></span>
        <div className="guide-head-copy"><strong>{title}</strong><small>{online ? (language === "hi" ? "ऑनलाइन सहायता उपलब्ध" : language === "kn" ? "ಆನ್‌ಲೈನ್ ಸಹಾಯ ಲಭ್ಯ" : "Here to help, in your language") : (language === "hi" ? "ऑफ़लाइन सहायता" : language === "kn" ? "ಆಫ್‌ಲೈನ್ ಸಹಾಯ" : "Offline help available")}</small></div>
        <select className="guide-language-select" value={voiceLanguage} onChange={event => setVoiceLanguage(event.target.value)} aria-label="Voice language">
          <option value="en-IN">English</option><option value="hi-IN">हिन्दी</option><option value="kn-IN">ಕನ್ನಡ</option>
        </select>
        <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Close help"><X size={17}/></button>
      </header>
      <div className="guide-voice-toolbar"><span><span className={online ? "voice-status-dot" : "voice-status-dot offline"}/>{online ? "Voice ready" : "Text help available offline"} · {voiceLabel}</span><button type="button" className={`guide-auto-speak ${autoSpeak ? "is-on" : ""}`} onClick={() => setAutoSpeak(value => !value)}><Volume2 size={14}/>{autoSpeak ? "Spoken replies on" : "Spoken replies off"}</button></div>
      <div className="guide-messages" aria-live="polite">
        {messages.map((message, index) => <div className={`guide-message guide-${message.role}`} key={`${index}-${message.role}`}>
          <span>{message.text}</span>
          {message.role === "assistant" && <div className="guide-message-meta"><small className="guide-reply-mode">{message.mode === "online" ? (language === "hi" ? "ऑनलाइन सहायता" : language === "kn" ? "ಆನ್‌ಲೈನ್ ಸಹಾಯ" : "Sakhi Assist") : (language === "hi" ? "ऑफ़लाइन मार्गदर्शन" : language === "kn" ? "ಆಫ್‌ಲೈನ್ ಮಾರ್ಗದರ್ಶನ" : "Helpful guide")}</small><button type="button" className={`guide-speak-button ${speakingIndex === index ? "is-speaking" : ""}`} onClick={() => void speakText(message.text, index)} aria-label={speakingIndex === index ? "Stop speaking" : "Speak reply"} title={speakingIndex === index ? "Stop speaking" : "Speak reply"}>{speakingIndex === index ? <Pause size={13}/> : <Volume2 size={13}/>}</button></div>}
        </div>)}
        {sending && <div className="guide-message guide-assistant guide-thinking"><span className="spinner-ring"/> {language === "hi" ? "जवाब तैयार हो रहा है…" : language === "kn" ? "ಉತ್ತರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…" : "Preparing a reply…"}</div>}
        {voiceListening && <div className="guide-listening-state"><span className="guide-listening-wave"><i/><i/><i/><i/><i/></span><strong>Listening in {voiceLabel}</strong><span>Tap the microphone again when you finish.</span></div>}
      </div>
      <form className="guide-compose" onSubmit={send}>
        <button type="button" className={`guide-voice-button ${voiceListening ? "is-listening" : ""}`} onClick={toggleVoiceInput} disabled={voiceTranscribing || sending || !online} aria-label={voiceListening ? "Stop voice question" : "Ask by voice"} title={voiceListening ? "Stop and send" : "Ask by voice"}>
          {voiceTranscribing ? <span className="button-spinner"/> : voiceListening ? <MicOff size={17}/> : <Mic size={17}/>}
        </button>
        <input value={draft} onChange={event => setDraft(event.target.value)} placeholder={language === "hi" ? "अपना सवाल लिखें…" : language === "kn" ? "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ…" : "Ask Sakhi anything about your work…"} aria-label="Ask a question"/>
        <button type="submit" disabled={!draft.trim() || sending} aria-label="Send question">{sending ? <span className="button-spinner"/> : <Send size={16}/>}</button>
      </form>
      <p className="guide-footnote">{language === "hi" ? "हिन्दी, ಕನ್ನಡ और English में आवाज़ से सवाल पूछें।" : language === "kn" ? "ಕನ್ನಡ, हिन्दी ಮತ್ತು English ನಲ್ಲಿ ಧ್ವನಿಯಿಂದ ಕೇಳಿ." : "Ask by voice in Hindi, Kannada or English. Spoken replies use the available language voice on this device."}</p>
    </section>}
  </>;
}

function WorkspaceConnectionScreen({ role, error, onRetry, onBack, retrying }) {
  const roleNames = { leader: "Group leader", member: "Group member", buyer: "Buyer", federation: "Federation" };
  return <main className="workspace-connection-page">
    <div className="workspace-connection-brand"><span className="landing-brand-mark"><span>SS</span></span><strong>SakhiSarthi</strong></div>
    <section className="workspace-connection-card">
      <div className="connection-icon"><WifiOff size={23}/></div>
      <div className="landing-eyebrow">{roleNames[role] || "SakhiSarthi"}</div>
      <h1>We could not open your workspace.</h1>
      <p className="connection-lede">Your account is safe. The workspace is not responding right now. Check your internet connection and try again.</p>
      <div className="connection-diagnostic"><strong>What you can do</strong><p>Your saved information remains safe. Check your connection and try again.</p><ul><li>Check that your phone or computer is connected to the internet.</li><li>Try again in a moment.</li><li>Ask your group coordinator for help if the problem continues.</li></ul></div>
      <div className="connection-actions"><button className="landing-primary-button" type="button" onClick={onRetry} disabled={retrying}>{retrying ? "Connecting…" : "Try again"}<ArrowRight size={17}/></button><button className="connection-back-button" type="button" onClick={onBack}>Back to SakhiSarthi</button></div>
    </section>
  </main>;
}

function LoginScreen({ onLogin, loading, notify, onCreateAccount, onDemoLogin, demoLoadingRole, theme = "light", setTheme }) {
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
    <button type="button" className="theme-toggle-button login-theme-toggle" onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === "dark" ? "Light mode" : "Dark mode"}</span></button>
    <div className="login-visual"><div className="login-visual-top"><div className="brand-mark"><HeartHandshake size={22}/></div><span>SAKHISARTHI</span></div>
      <div className="login-copy"><div className="eyebrow eyebrow-light">COLLECTIVE WORK. FAIR EARNINGS.</div><h1>One order.<br/><em>Every contribution</em><br/>accounted for.</h1><p>The operating system for women led collective enterprises. Coordinate production, protect trust and make every earning explainable.</p><div className="login-feature-list"><span><Check size={15}/> Fair work allocation</span><span><Check size={15}/> Stage wise quality</span><span><Check size={15}/> Transparent earnings</span></div></div>
      <div className="login-visual-bottom"><span>VOICE FIRST · MULTILINGUAL · OFFLINE READY</span><span>BUILT FOR SHG ENTERPRISES</span></div>
    </div>
    <div className="login-panel"><div className="login-form-wrap">
      {inviteToken ? <><div className="login-form-top"><div className="eyebrow">MEMBER INVITATION</div><h2>Set up your account</h2><p>Create a private password to access your work and earnings.</p></div>
        <form onSubmit={acceptInvite} className="form-stack"><label>New password<input type="password" minLength="12" autoComplete="new-password" value={invitePassword} onChange={e=>setInvitePassword(e.target.value)} required/></label><label>Confirm password<input type="password" minLength="12" autoComplete="new-password" value={inviteConfirm} onChange={e=>setInviteConfirm(e.target.value)} required/></label><Button type="submit" disabled={inviteLoading}>{inviteLoading?"Activating account…":"Accept invitation"}<ArrowRight size={16}/></Button></form>
        <p className="small-note">This one time invitation expires after three days. Do not forward the link.</p>
      </> : <><div className="login-form-top"><div className="eyebrow">WELCOME</div><h2>Sign in to SakhiSarthi</h2><p>Access your group's production workspace.</p></div>
        <form onSubmit={e=>{e.preventDefault();onLogin(email,password);}} className="form-stack"><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><Button type="submit" disabled={loading}>{loading ? <><span className="button-spinner"/> Signing in…</> : <>Continue to workspace<ArrowRight size={16}/></>}</Button></form>
        <p className="login-signup-prompt">New to SakhiSarthi? <button type="button" onClick={onCreateAccount}>Create an account</button></p><DemoWorkspaceCards onEnter={onDemoLogin} loadingRole={demoLoadingRole}/>
      </>}
    </div></div>
  </div>;
}


function Dashboard({ onNavigate, notify, user, language = "en" }) {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true);
  const refresh = () => { setLoading(true); api("/dashboard").then(setData).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false)); };
  useEffect(refresh, []);
  const m = data?.metrics || {};
  const orders = data?.orders || [];
  const openTasks = data?.tasks_at_risk || [];
  const atRisk = Number(m.orders_at_risk || 0);
  const firstName = user?.full_name?.split(" ")[0] || (language === "hi" ? "सखी" : language === "kn" ? "ಸಖಿ" : "there");
  const greeting = language === "hi" ? <>नमस्ते, {firstName} जी</> : language === "kn" ? <>ನಮಸ್ಕಾರ, {firstName}</> : `Namaste, ${firstName} Ji`;
  const overviewDescription = language === "hi" ? "आपके समूह के ऑर्डर, उत्पादन और कमाई एक ही जगह।" : language === "kn" ? "ನಿಮ್ಮ ಗುಂಪಿನ ಆದೇಶಗಳು, ಉತ್ಪಾದನೆ ಮತ್ತು ಆದಾಯ ಒಂದೇ ಸ್ಥಳದಲ್ಲಿ." : "Your group’s real orders, production and earnings in one place.";
  const availabilityNote = language === "hi" ? `${m.available_today ?? 0} आज उपलब्ध` : language === "kn" ? `${m.available_today ?? 0} ಇಂದು ಲಭ್ಯ` : `${m.available_today ?? 0} available today`;
  return <>
    <PageHeading eyebrow="GROUP OVERVIEW" title={greeting} description={overviewDescription} action={<Button icon={Plus} onClick={()=>onNavigate("orders")}>Create an order</Button>}/>
    <div className="stat-grid stat-grid-five">
      <Stat label="Active orders" value={loading ? "—" : m.active_orders ?? 0} note="Orders in progress" icon={ShoppingBag} tone="purple"/>
      <Stat label="Total members" value={loading ? "—" : m.total_members ?? 0} note={availabilityNote} icon={Users} tone="teal"/>
      <Stat label="Accepted production" value={loading ? "—" : `${m.accepted_units ?? 0} / ${m.ordered_units ?? 0}`} note={`${m.completion_pct ?? 0}% of order volume`} icon={Boxes} tone="green"/>
      <Stat label="Orders at risk" value={loading ? "—" : atRisk} note="Based on recorded deadlines" icon={AlertTriangle} tone="orange"/>
      <Stat label="Pending earnings" value={loading ? "—" : rupees(m.pending_earnings_rupees)} note="From the group ledger" icon={IndianRupee} tone="mint"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel production-panel"><div className="panel-head"><div><h2>Production overview</h2><p>Accepted progress on recorded orders</p></div><button className="text-link" onClick={()=>onNavigate("orders")}>View orders <ArrowRight size={14}/></button></div>
        {loading ? <div className="skeleton large"/> : orders.length === 0 ? <Empty icon={ShoppingBag} title="No orders yet" text="When your group records its first buyer order, production progress will appear here."/> : <div className="production-content"><div className="donut-wrap"><div className="donut" style={{"--pct": `${m.completion_pct || 0}%`}}><div><strong>{Math.round(m.completion_pct || 0)}%</strong><small>accepted</small></div></div></div><div className="production-bars">{orders.slice(0,3).map(order=><div className="progress-row" key={order.id}><div className="progress-meta"><strong>{order.product}</strong><span>{order.quantity} units</span></div><div className="progress-track"><span style={{width:`${Math.min(100, order.completion_pct || 0)}%`}} className="bar-color"/></div><small>{order.status.replaceAll("_"," ")}</small></div>)}</div></div>}
      </section>
      <section className="rescue-callout"><div className="rescue-orbit orbit-one"/><div className="rescue-orbit orbit-two"/><div className="rescue-tag"><Activity size={13}/> ORDER ATTENTION</div><div className="rescue-icon"><Package size={21}/></div><Badge tone={loading ? "gray" : atRisk ? "warning" : orders.length ? "green" : "gray"}>{loading ? "Checking deadlines" : atRisk ? `${atRisk} order${atRisk === 1 ? "" : "s"} at risk` : orders.length ? "No deadline risks recorded" : "No active orders yet"}</Badge><h2>{atRisk ? <>Protect the promise.<br/>Recover the order.</> : orders.length ? <>Keep every order<br/>on track.</> : <>Start with your<br/>first real order.</>}</h2><p>{atRisk ? "Review the order and share work before its delivery date." : orders.length ? "Check deadlines and member availability to keep production moving." : "Your workspace is ready. Add a buyer order to begin planning, work sharing and quality checks."}</p><Button variant="dark" icon={orders.length ? Activity : ArrowRight} onClick={()=>onNavigate(orders.length ? "rescue" : "orders")}>{orders.length ? "Open Rescue Lab" : "Create first order"}</Button></section>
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
  const refresh = () => { setLoading(true); api("/members").then(setMembers).catch(error => notify(error.message, "error")).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const toggleAvailability = async member => {
    try {
      await api(`/members/${member.id}`, { method: "PATCH", body: JSON.stringify({ available_today: !member.available_today }) });
      notify(`${member.name} marked ${member.available_today ? "unavailable" : "available"} for today.`);
      refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const createInvite = async event => {
    event.preventDefault();
    try {
      const result = await api("/members", { method: "POST", body: JSON.stringify({ ...form, skills: form.skills.split(",").map(skill => skill.trim()).filter(Boolean), capacity_per_day: Number(form.capacity_per_day), available_hours_per_day: Number(form.available_hours_per_day), member_code: form.member_code || null }) });
      setInvitation(result);
      notify(result.delivery === "email" ? "Secure invitation email sent." : "Member added. Copy the one time invitation link to share it.");
      setShowInvite(false);
      setForm(emptyMemberForm);
      refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const filtered = members.filter(member => (member.name + " " + member.member_code + " " + (member.skills || []).join(" ")).toLowerCase().includes(query.toLowerCase()));
  return <>
    <PageHeading eyebrow="YOUR GROUP" title="Member capacity" description="Availability and work capacity stay visible before work is shared." action={<Button icon={Users} onClick={() => { setInvitation(null); setShowInvite(true); }}>Invite member</Button>}/>
    <div className="stat-grid stat-grid-three">
      <Stat label="Group members" value={members.length} note="Member profiles" icon={Users} tone="purple"/>
      <Stat label="Available today" value={members.filter(member => member.available_today).length} note="Ready to take work" icon={CheckCircle2} tone="green"/>
      <Stat label="Skills recorded" value={new Set(members.flatMap(member => member.skills || [])).size} note="Across the group" icon={WandSparkles} tone="orange"/>
    </div>
    <section className="panel member-capacity-panel">
      <div className="panel-head"><div><h2>Member profiles</h2><p>Daily capacity, accepted output and availability</p></div><div className="filter-search compact"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a member"/></div></div>
      {loading ? <div className="member-capacity-loading"><span className="spinner-ring"/><span>Loading member profiles…</span></div> : filtered.length ? <div className="member-capacity-grid">
        {filtered.map((member, index) => {
          const tones = ["purple", "teal", "amber", "blue"];
          const tone = tones[index % tones.length];
          const skills = (member.skills || []).slice(0, 2);
          return <article className="member-capacity-card" key={member.id}>
            <div className="member-capacity-head">
              <span className={`member-capacity-avatar avatar-${tone}`}>{initials(member.name)}</span>
              <div className="member-capacity-name"><strong>{member.name}</strong><small>{member.member_code}</small></div>
              <button className={`availability-toggle ${member.available_today ? "is-available" : ""}`} type="button" role="switch" aria-checked={Boolean(member.available_today)} aria-label={`${member.available_today ? "Mark unavailable" : "Mark available"}: ${member.name}`} onClick={() => toggleAvailability(member)}><span/></button>
            </div>
            <div className="member-capacity-skills">{skills.length ? skills.map(skill => <span key={skill}>{skill}</span>) : <span className="skill-empty">Skills not added</span>}</div>
            <div className="member-capacity-metrics">
              <div><small>Daily capacity</small><strong>{member.capacity_per_day || 0} units</strong></div>
              <div><small>Accepted output</small><strong>{member.accepted_units || 0} units</strong></div>
            </div>
            <div className="member-capacity-foot"><span>Available hours</span><strong>{member.available_hours_per_day || 0} hrs / day</strong></div>
            <div className="member-capacity-status"><div><span>{member.available_today ? "Available for work" : "Not available today"}</span><strong>{member.task_count || 0} work items</strong></div><div className={`availability-track ${member.available_today ? "is-available" : ""}`}><span/></div></div>
          </article>;
        })}
      </div> : <Empty icon={Users} title="No matching members" text="Invite a member or change your search to see group profiles."/>}
    </section>
    {showInvite && <Modal title="Invite an SHG member" subtitle="Create a member profile and share a secure one time password setup link." onClose={() => setShowInvite(false)}>
      <form className="form-stack" onSubmit={createInvite}>
        <label>Full name<input value={form.full_name} onChange={event => setForm({ ...form, full_name: event.target.value })} required/></label>
        <label>Email address<input type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} required/></label>
        <label>Phone (optional)<input value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })}/></label>
        <div className="form-row"><label>Preferred language<select required value={form.preferred_language} onChange={event => setForm({ ...form, preferred_language: event.target.value })}><option value="">Choose language</option><option value="hi">Hindi</option><option value="kn">Kannada</option><option value="en">English</option></select></label><label>Member code<input value={form.member_code} onChange={event => setForm({ ...form, member_code: event.target.value })} placeholder="Auto generated"/></label></div>
        <label>Skills<input value={form.skills} onChange={event => setForm({ ...form, skills: event.target.value })} placeholder="Stitching, finishing, packing"/></label>
        <div className="form-row"><label>Units per day<input type="number" min="1" max="500" required value={form.capacity_per_day} onChange={event => setForm({ ...form, capacity_per_day: event.target.value })}/></label><label>Hours per day<input type="number" min="1" max="12" required value={form.available_hours_per_day} onChange={event => setForm({ ...form, available_hours_per_day: event.target.value })}/></label></div>
        <div className="modal-actions"><Button variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button><Button type="submit">Create and invite</Button></div>
      </form>
    </Modal>}
    {invitation && <Modal title="Invitation created" subtitle="The invitation link is valid for three days." onClose={() => setInvitation(null)}>
      <div className="form-stack"><div className="notice notice-green"><CheckCircle2 size={18}/><div><strong>{invitation.name} has been added</strong><p>{invitation.delivery === "email" ? "An invitation email was sent to the member." : "Copy this secure link and share it with the member."}</p></div></div>
        {invitation.invite_url && <><label>Invitation link<input readOnly value={invitation.invite_url}/></label><Button icon={Download} onClick={() => navigator.clipboard?.writeText(invitation.invite_url).then(() => notify("Invitation link copied."))}>Copy invitation link</Button></>}
      </div>
    </Modal>}
  </>;
}


function AllocationPage({ notify }) {
  const [orders,setOrders]=useState([]);const [selected,setSelected]=useState("");const [days,setDays]=useState(0);const [proposal,setProposal]=useState(null);const [proposalTasks,setProposalTasks]=useState([]);const [loading,setLoading]=useState(false);
  useEffect(()=>{api("/orders").then(rows=>{setOrders(rows);if(rows.length)setSelected(rows[0].id);}).catch(e=>notify(e.message,"error"));},[]);
  const refreshProposal = async () => { if (!selected) return; try { const detail = await api(`/orders/${selected}`); setProposalTasks(detail.tasks || []); } catch (e) { notify(e.message,"error"); } };
  const generate=async()=>{if(!selected)return;setLoading(true);try{const result=await api(`/orders/${selected}/allocations/generate?days_available=${days}`,{method:"POST"});setProposal(result);await refreshProposal();notify("A fair work proposal is ready. Each member must accept before the leader activates it.");}catch(e){notify(e.message,"error");}finally{setLoading(false);}};
  const approve=async()=>{try{const result=await api(`/orders/${selected}/allocations/approve`,{method:"POST"});notify(`${result.tasks_activated} tasks activated after member and leader approval.`);setProposal(null);setProposalTasks([]);}catch(e){notify(e.message,"error");}};
  const order=orders.find(o=>o.id===selected);
  return <><PageHeading eyebrow="WORK SHARING" title="Smart allocation" description="Build a capacity aware starting point. Review every assignment before it becomes active." action={<Button icon={WandSparkles} onClick={generate} disabled={!selected||!days||loading}>{loading?"Calculating…":"Generate allocation"}</Button>}/>
    <div className="notice notice-purple"><ShieldCheck size={20}/><div><strong>Fairness rules are visible and adjustable</strong><p>Skill fit, available hours, capacity, workload and work preferences are considered. Members accept; the leader approves.</p></div><Badge tone="purple">HUMAN APPROVAL REQUIRED</Badge></div>
    <section className="panel allocation-config"><div className="form-row"><label>Order<select value={selected} onChange={e=>{setSelected(e.target.value);setProposal(null);setProposalTasks([]);}}>{orders.map(o=><option value={o.id} key={o.id}>{o.order_code} · {o.product_name} · {o.quantity} {o.unit}</option>)}</select></label><label>Planning window<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={0}>Choose planning window</option><option value={3}>3 days</option><option value={7}>7 days</option><option value={10}>10 days</option><option value={14}>14 days</option><option value={21}>21 days</option></select></label><div className="allocation-order-meta"><small>ORDER VOLUME</small><strong>{order?.quantity || 0} {order?.unit || "units"}</strong></div></div></section>
    {proposal ? <><div className="allocation-result-grid"><div className="panel allocation-table-panel"><div className="panel-head"><div><h2>Proposed member allocation</h2><p>{proposal.proposal_task_count} proposed task assignments · {proposal.member_count} members</p></div><Badge tone={proposal.feasible?"green":"warning"}>{proposal.feasible?"Capacity covered":"Capacity gap"}</Badge></div><div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>OPERATION</th><th>PLANNED UNITS</th><th>EST. EARNINGS</th><th>SKILL MATCH</th></tr></thead><tbody>{proposal.allocations?.map((a,i)=><tr key={i}><td><strong>{a.member_name}</strong></td><td>{a.operation}</td><td>{a.planned_quantity}</td><td>{money(a.estimated_earnings_paise)}</td><td><Badge tone={a.skill_match?"green":"warning"}>{a.skill_match?"Verified skill":"Review skill"}</Badge></td></tr>)}</tbody></table></div>{proposal.warnings?.map((w,i)=><div className="inline-warning" key={i}><AlertTriangle size={14}/>{w}</div>)}</div><div className="panel allocation-summary"><div className="summary-ring"><strong>{proposal.feasible?"100%":"Review"}</strong><small>capacity check</small></div><h3>Allocation review</h3><p>{proposal.feasible?"The proposed plan fits the selected capacity window.":"The order has a capacity gap. Review and resolve before approval."}</p><div className="summary-line"><span>Members involved</span><strong>{proposal.member_count}</strong></div><div className="summary-line"><span>Est. labour cost</span><strong>{money(proposal.total_estimated_labour_paise)}</strong></div><div className="summary-line"><span>Days available</span><strong>{proposal.days_available}</strong></div><div className="summary-line"><span>Members accepted</span><strong>{proposalTasks.filter(t=>t.member_accepted).length} / {proposalTasks.length}</strong></div><Button variant="secondary" icon={RefreshCw} onClick={refreshProposal}>Refresh member acceptance</Button><Button icon={Check} onClick={approve} disabled={!proposal.feasible || !proposalTasks.length || proposalTasks.some(t=>!t.member_accepted)}>Approve & activate</Button><small className="muted">Every assigned member must accept. The leader then approves the full allocation.</small></div></div></> : <div className="allocation-empty panel"><div className="allocation-illustration"><WandSparkles size={32}/></div><h2>Build the fairest workable plan</h2><p>Choose an order and planning window, then generate a proposed task split using verified skills and member capacity.</p><Button icon={WandSparkles} onClick={generate} disabled={!selected||!days||loading}>Generate smart allocation</Button></div>}
  </>;
}

function RescuePage({ notify, onNavigate }) {
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState("");
  const [days, setDays] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    api("/orders")
      .then(rows => {
        if (!current) return;
        setOrders(rows);
        const activeOrder = rows.find(order => order.status === "in_production") || rows[0];
        if (activeOrder) setSelected(activeOrder.id);
      })
      .catch(error => { if (current) notify(error.message, "error"); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [notify]);

  const run = async () => {
    if (!selected || !days || running) return;
    setRunning(true);
    setResult(null);
    try {
      const simulation = await api(`/rescue/simulate?order_id=${encodeURIComponent(selected)}&days_remaining=${days}`, { method: "POST" });
      setResult(simulation);
      notify("Recovery simulation is ready. Review the plan before making any changes.", "success");
    } catch (error) {
      notify(error.message || "The recovery simulation could not be completed.", "error");
    } finally {
      setRunning(false);
    }
  };

  const selectedOrder = orders.find(order => order.id === selected);
  const remaining = Math.max(0, Number(result?.remaining_quantity) || 0);
  const capacity = Math.max(0, Number(result?.available_capacity) || 0);
  const capacityCoverage = remaining === 0 ? 100 : Math.min(100, Math.round((capacity / remaining) * 100));
  const riskLabel = result?.risk_level === "high" ? "High risk" : result?.risk_level === "medium" ? "Needs attention" : "On track";

  return <div className="rescue-lab-page">
    <PageHeading
      eyebrow="PRODUCTION RECOVERY"
      title="Rescue Lab"
      description="Test a delivery disruption against real order progress and member capacity. Review recovery options without silently reassigning anyone’s work."
      action={<Button icon={Sparkles} onClick={run} disabled={!selected || !days || running || loading}>{running ? <><span className="button-spinner"/> Running simulation…</> : "Run simulation"}</Button>}
    />

    <section className="rescue-hero rescue-lab-hero">
      <div className="rescue-hero-copy">
        <Badge tone="warning">SCENARIO SIMULATION</Badge>
        <h2>One delay should not<br/><em>derail the whole order.</em></h2>
        <p>Explore the impact of a production delay, see whether the group has enough capacity, and identify the tasks that need a human-reviewed recovery plan.</p>
        <div className="rescue-hero-points"><span><ShieldCheck size={15}/> No automatic reassignment</span><span><Users size={15}/> Member consent stays in control</span></div>
      </div>
      <div className="rescue-hero-art" aria-hidden="true"><div className="radar-circle"><div/><div/><div/><Siren size={28}/></div><span className="rescue-orbit-label">LIVE SCENARIO</span></div>
    </section>

    <section className="panel rescue-scenario-card">
      <div className="rescue-scenario-heading"><div><div className="eyebrow">BUILD A SCENARIO</div><h2>What happens if production falls behind?</h2><p>Choose an existing order and the number of days left before delivery.</p></div><div className="rescue-scenario-icon"><Activity size={21}/></div></div>
      {loading ? <div className="rescue-loading-grid"><div className="skeleton"/><div className="skeleton"/><div className="skeleton"/></div> : orders.length ? <div className="rescue-controls rescue-controls-premium">
        <label>Order to protect<select value={selected} onChange={event => { setSelected(event.target.value); setResult(null); }}><option value="">Choose an order</option>{orders.map(order => <option value={order.id} key={order.id}>{order.order_code} · {order.product_name} · {order.status.replaceAll("_", " ")}</option>)}</select></label>
        <label>Days remaining<select value={days} onChange={event => { setDays(Number(event.target.value)); setResult(null); }}><option value={0}>Choose a time window</option><option value={1}>1 day</option><option value={2}>2 days</option><option value={3}>3 days</option><option value={5}>5 days</option><option value={7}>7 days</option><option value={10}>10 days</option><option value={14}>14 days</option></select></label>
        <Button icon={running ? LoaderCircle : Play} onClick={run} disabled={!selected || !days || running}>{running ? <><span className="button-spinner"/> Simulating</> : "Simulate disruption"}</Button>
      </div> : <div className="rescue-no-orders"><Empty icon={ShoppingBag} title="No recorded orders to simulate" text="Rescue Lab uses your group’s real order and production records. Create an order first; sample data is never inserted into your workspace."/><Button icon={Plus} onClick={() => onNavigate?.("orders")}>Create an order</Button></div>}
      {selectedOrder && <div className="rescue-selected-order"><span className="rescue-selected-dot"/><span><strong>{selectedOrder.order_code}</strong> · {selectedOrder.product_name}</span><small>{selectedOrder.quantity} {selectedOrder.unit} · {selectedOrder.status.replaceAll("_", " ")}</small></div>}
    </section>

    {running && <section className="rescue-running-state" role="status"><span className="rescue-running-orbit"><span/></span><div><strong>Testing the recovery scenario</strong><p>Checking unfinished work, available member capacity and delivery risk…</p></div><span className="button-spinner"/></section>}

    {result && <div className="rescue-result rescue-result-premium">
      <div className={`risk-banner risk-${result.risk_level} rescue-risk-banner`}>
        <div className="rescue-risk-copy"><span className="rescue-risk-kicker"><Activity size={14}/> DELIVERY OUTLOOK</span><h2>{riskLabel}</h2><p>{result.note || "This estimate is based on the selected order and recorded member capacity."}</p></div>
        <div className="risk-metric"><strong>{result.capacity_gap}</strong><small>unit capacity gap</small></div>
      </div>
      <div className="stat-grid stat-grid-three rescue-result-stats">
        <Stat label="Remaining production" value={remaining.toLocaleString("en-IN")} note="Units not yet completed" icon={Package} tone="purple"/>
        <Stat label="Available capacity" value={capacity.toLocaleString("en-IN")} note={`${result.days_remaining} day${result.days_remaining === 1 ? "" : "s"} × available group capacity`} icon={Users} tone="teal"/>
        <Stat label="Recovery options" value={result.suggestions?.length || 0} note="Tasks that may need a review" icon={RefreshCw} tone="green"/>
      </div>
      <section className="panel rescue-capacity-panel">
        <div className="panel-head"><div><h2>Capacity coverage</h2><p>How much of the remaining production fits into the selected window?</p></div><Badge tone={capacityCoverage >= 100 ? "green" : "warning"}>{capacityCoverage}% covered</Badge></div>
        <div className="rescue-capacity-body"><div className="rescue-capacity-track"><span style={{ width: `${capacityCoverage}%` }}/></div><div className="rescue-capacity-legend"><span><i className="capacity-dot available"/> Available capacity <strong>{capacity.toLocaleString("en-IN")}</strong></span><span><i className="capacity-dot needed"/> Remaining work <strong>{remaining.toLocaleString("en-IN")}</strong></span></div></div>
      </section>
      <section className="panel rescue-recommendations-panel">
        <div className="panel-head"><div><h2>Recovery actions to review</h2><p>Suggested next steps from the unfinished production tasks.</p></div><Badge tone="warning">Leader + member approval</Badge></div>
        {result.suggestions?.length ? <div className="rescue-recommendations-list">{result.suggestions.map((suggestion, index) => <article className="recovery-row rescue-recommendation-row" key={suggestion.task_id || index}><div className="recovery-index">{String(index + 1).padStart(2, "0")}</div><div className="rescue-recommendation-copy"><strong>{suggestion.operation?.replaceAll("_", " ") || "Production task"}</strong><p>{suggestion.recommendation}</p></div><Badge tone="blue">{suggestion.remaining_quantity} remaining</Badge></article>)}</div> : <Empty icon={CheckCircle2} title="No unfinished production tasks" text="The selected order has no remaining task quantities in the current record."/>}
        <div className="rescue-result-footer"><span><ShieldCheck size={16}/> {result.disclaimer || "Simulation only. No tasks are reassigned until the member and authorised leader approve."}</span><Button variant="secondary" icon={ClipboardList} onClick={() => onNavigate?.("allocation")}>Review work allocation</Button></div>
      </section>
    </div>}
  </div>;
}

function QualityPage({ notify }) {
  const [inspections,setInspections]=useState([]);const [loading,setLoading]=useState(true);const [orders,setOrders]=useState([]);const [tasks,setTasks]=useState([]);const [show,setShow]=useState(false);const [form,setForm]=useState({task_id:"",submitted_quantity:"",remarks:""});
  const [evidenceTask,setEvidenceTask]=useState("");const [evidenceFile,setEvidenceFile]=useState(null);const [imageReview,setImageReview]=useState(null);const [reviewing,setReviewing]=useState(false);
  const refresh=()=>{setLoading(true);Promise.all([api("/quality/inspections"),api("/orders")]).then(([i,o])=>{setInspections(i);setOrders(o);}).catch(e=>notify(e.message,"error")).finally(()=>setLoading(false));};
  useEffect(()=>{refresh();api("/orders").then(async rows=>{const details=await Promise.all(rows.map(o=>api(`/orders/${o.id}`)));setTasks(details.flatMap(d=>d.tasks.map(t=>({...t,order_code:d.order_code,product_name:d.product_name,order_id:d.id}))).filter(t=>t.completed_quantity>t.accepted_quantity));}).catch(()=>{});},[]);
  const create=async e=>{e.preventDefault();try{await api(`/tasks/${form.task_id}/inspections`,{method:"POST",body:JSON.stringify({submitted_quantity:Number(form.submitted_quantity),checklist:{visual_check:true},remarks:form.remarks})});notify("Inspection submitted for human review.");setShow(false);refresh();}catch(e){notify(e.message,"error");}};
  const review=async (inspection,decision)=>{const accepted=decision==="accepted"?inspection.submitted_quantity:0;const rejected=inspection.submitted_quantity-accepted;try{await api(`/quality/inspections/${inspection.id}/review`,{method:"POST",body:JSON.stringify({accepted_quantity:accepted,rejected_quantity:rejected,result:decision==="accepted"?"accepted":"rework",remarks:decision==="accepted"?"Visual and checklist review passed":"Returned for correction"})});notify("Quality decision recorded. Accepted work is now reflected in the earnings ledger.");refresh();}catch(e){notify(e.message,"error");}};
  const runImageReview=async e=>{e.preventDefault();if(!evidenceTask||!evidenceFile)return;setReviewing(true);setImageReview(null);try{const task=tasks.find(t=>t.id===evidenceTask);const formData=new FormData();formData.append("file",evidenceFile);const uploaded=await api(`/files?entity_type=task&entity_id=${encodeURIComponent(evidenceTask)}`,{method:"POST",body:formData});const result=await api("/agents/quality/inspect-image",{method:"POST",body:JSON.stringify({file_id:uploaded.id,order_id:task?.order_id||null,product_context:`${task?.product_name||"Product"} · ${task?.operation||"production"}`,checklist:[]})});setImageReview(result);notify("Photo review completed. An authorised inspector must make the quality decision.");}catch(error){notify(error.message,"error");}finally{setReviewing(false);}};
  return <><PageHeading eyebrow="QUALITY AT SOURCE" title="Quality check" description="Inspect submitted work before accepted quantities enter member earnings." action={<Button icon={Plus} onClick={()=>{setForm({task_id:"",submitted_quantity:"",remarks:""});setShow(true);}} disabled={!tasks.length}>New inspection</Button>}/>
    <div className="notice notice-blue"><ShieldCheck size={19}/><div><strong>Quality decisions stay with your group.</strong><p>Photo notes can help spot concerns, but an authorised inspector makes the final acceptance or rework decision.</p></div></div>
    <section className="panel quality-ai-panel"><div className="panel-head"><div><h2>Photo review</h2><p>Upload a production photo to highlight possible issues for the inspector to check.</p></div><span className="badge">PHOTO CHECK</span></div><form className="quality-evidence-form" onSubmit={runImageReview}><label>Production task<select required value={evidenceTask} onChange={e=>setEvidenceTask(e.target.value)}><option value="">Select task and order context</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.order_code} · {t.operation} · {t.completed_quantity-t.accepted_quantity} units awaiting inspection</option>)}</select></label><label>Product evidence image<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setEvidenceFile(e.target.files?.[0]||null)}/></label><button className="btn btn-primary" type="submit" disabled={reviewing||!evidenceTask||!evidenceFile}>{reviewing?<><span className="button-spinner"/> Analysing image…</>:<><Sparkles size={15}/> Run AI evidence review</>}</button></form>{imageReview&&<div className="quality-ai-result"><div className="quality-ai-result-head"><strong>Visual review · {imageReview.confidence||"unrated"} confidence</strong><span className="badge badge-warning">Human inspection required</span></div><div className="quality-ai-observations"><div><small>Visible observations</small>{(imageReview.visual_observations||[]).map((x,i)=><p key={i}>{typeof x==="string"?x:JSON.stringify(x)}</p>)}</div><div><small>Suspected defects</small>{(imageReview.suspected_defects||[]).length?(imageReview.suspected_defects||[]).map((x,i)=><p key={i}><strong>{x.issue||"Observation"}</strong> · {x.severity||"unrated"}<br/>{x.evidence||"Evidence not specified"}</p>):<p>No suspected defect was returned. This is not a quality pass.</p>}</div></div><p className="small-note">{(imageReview.limitations||[]).join(" · ")}</p></div>}</section>
    <div className="qc-grid">{inspections.map((i,index)=><div className="qc-card panel" key={i.id}><div className={`qc-art qc-art-${index%3}`}><Package size={24}/><strong>{i.order_id.slice(0,7).toUpperCase()}</strong></div><div className="qc-card-head"><div><small>INSPECTION RECORD</small><h3>{i.result.replaceAll("_"," ")}</h3></div><Badge tone={i.result==="pending"?"warning":i.result==="accepted"?"green":"orange"}>{i.result}</Badge></div><div className="qc-stats"><div><small>Submitted</small><strong>{i.submitted_quantity}</strong></div><div><small>Accepted</small><strong>{i.accepted_quantity}</strong></div><div><small>Rejected</small><strong>{i.rejected_quantity}</strong></div></div><p className="qc-remarks">{i.remarks||"No reviewer remarks yet."}</p>{i.result==="pending"&&<div className="qc-actions"><Button variant="secondary" size="sm" onClick={()=>review(i,"rework")}>Flag for rework</Button><Button size="sm" onClick={()=>review(i,"accepted")}>Approve batch</Button></div>}</div>)}</div>
    {!inspections.length&&!loading&&<div className="panel"><Empty icon={ClipboardCheck} title="No inspections submitted" text="Create an inspection from completed member work. Accepted quantities are the only ones that enter earnings."/></div>}
    {show&&<Modal title="Submit a quality inspection" subtitle="Choose completed work that has not yet been accepted." onClose={()=>setShow(false)}><form className="form-stack" onSubmit={create}><label>Production task<select required value={form.task_id} onChange={e=>setForm({...form,task_id:e.target.value})}><option value="">Select task</option>{tasks.map(t=><option value={t.id} key={t.id}>{t.order_code} · {t.operation} · {t.completed_quantity-t.accepted_quantity} awaiting inspection</option>)}</select></label><label>Quantity submitted<input type="number" min="1" required value={form.submitted_quantity} onChange={e=>setForm({...form,submitted_quantity:e.target.value})}/></label><label>Inspector notes<textarea rows="3" value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})} placeholder="Describe the check performed…"/></label><div className="modal-actions"><Button variant="secondary" onClick={()=>setShow(false)}>Cancel</Button><Button type="submit">Submit inspection</Button></div></form></Modal>}
  </>;
}

function EarningsPage({ notify, user }) {
  const [earnings, setEarnings] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const canPrepare = ["leader", "treasurer", "group_admin"].includes(user?.role);
  const canRecordPayment = ["treasurer", "group_admin"].includes(user?.role);

  const refresh = async () => {
    setLoading(true);
    setLoadError("");
    const [ledgerResult, settlementResult, orderResult] = await Promise.allSettled([
      api("/earnings"),
      api("/settlements"),
      api("/orders"),
    ]);
    if (ledgerResult.status === "fulfilled") setEarnings(ledgerResult.value);
    else {
      setEarnings(null);
      setLoadError(ledgerResult.reason?.message || "The earnings ledger could not be loaded.");
    }
    if (settlementResult.status === "fulfilled") setSettlements(settlementResult.value);
    else setSettlements([]);
    if (orderResult.status === "fulfilled") setOrders(orderResult.value);
    else setOrders([]);
    setLoading(false);
  };
  useEffect(() => { void refresh(); }, []);

  const draft = async () => {
    if (!selected || !canPrepare) return;
    try {
      const settlement = await api(`/settlements/draft?order_id=${encodeURIComponent(selected)}`, { method: "POST" });
      notify(`Settlement draft created for ${rupees(settlement.total_rupees)}. Group approval is required.`);
      void refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const approve = async id => {
    if (!canPrepare) return;
    try {
      const result = await api(`/settlements/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({ decision: "approved", comments: "Reviewed against accepted work records." }),
      });
      notify(`Approval recorded. Status: ${result.status}.`);
      void refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const markPaid = async id => {
    if (!canRecordPayment) return;
    const reference = window.prompt("Enter the bank or UPI transaction reference. This records an external payment; it does not initiate one.");
    if (!reference?.trim()) return;
    try {
      await api(`/settlements/${id}/mark-paid`, {
        method: "POST",
        body: JSON.stringify({ payment_reference: reference.trim(), payment_method: "upi" }),
      });
      notify("External payment reference recorded.");
      void refresh();
    } catch (error) { notify(error.message, "error"); }
  };
  const exportStatement = () => {
    const rows = earnings?.entries || [];
    if (!rows.length) { notify("There are no earnings records to export yet.", "info"); return; }
    const fields = user?.role === "member"
      ? ["type", "description", "created_at", "amount_paise"]
      : ["member_name", "type", "description", "created_at", "amount_paise"];
    const escape = value => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [fields.map(escape).join(","), ...rows.map(row => fields.map(field => escape(row[field])).join(","))].join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sakhisarthi-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    notify("Earnings statement downloaded.", "success");
  };

  return <>
    <PageHeading
      eyebrow="GROUP ACCOUNTS"
      title="Earnings and payments"
      description="Clear records of accepted work, agreed rates and group payments."
      action={<Button icon={Download} variant="secondary" onClick={exportStatement} disabled={loading || !earnings?.entries?.length}>Download statement</Button>}
    />
    {loadError && <div className="notice notice-amber"><Wallet size={18}/><div><strong>Earnings could not be refreshed</strong><p>{loadError}</p><Button size="sm" variant="secondary" onClick={() => void refresh()}>Try again</Button></div></div>}
    <div className="earnings-hero">
      <div>
        <div className="eyebrow eyebrow-light">{user?.role === "member" ? "MY EARNINGS" : "GROUP EARNINGS"}</div>
        <h2>{loading && !earnings ? "—" : rupees((earnings?.total_earned_paise || 0) / 100)}</h2>
        <p>{user?.role === "member" ? "Your approved earnings from accepted work." : "Total recorded earnings across members in this group."}</p>
      </div>
      <div className="earnings-hero-metrics">
        <div><small>Paid</small><strong>{loading && !earnings ? "—" : rupees((earnings?.total_paid_paise || 0) / 100)}</strong></div>
        <div><small>Pending</small><strong>{loading && !earnings ? "—" : rupees((earnings?.pending_paise || 0) / 100)}</strong></div>
      </div>
    </div>
    <div className="earnings-grid">
      <section className="panel">
        <div className="panel-head">
          <div><h2>{user?.role === "member" ? "My passbook" : "Member earnings"}</h2><p>{user?.role === "member" ? "Your private earnings record" : "Earnings created from accepted production"}</p></div>
          <Badge tone="success">Recorded work</Badge>
        </div>
        {loading && !earnings ? <div className="member-loading-state"><span className="spinner-ring"/><span>Loading earnings…</span></div> : <div className="table-wrap"><table>
          <thead><tr><th>ENTRY</th>{user?.role !== "member" && <th>MEMBER</th>}<th>DESCRIPTION</th><th>DATE</th><th>AMOUNT</th></tr></thead>
          <tbody>{(earnings?.entries || []).map(entry => <tr key={entry.id}>
            <td><Badge tone={entry.type === "payout" ? "blue" : "success"}>{entry.type}</Badge></td>
            {user?.role !== "member" && <td>{entry.member_name || "Group member"}</td>}
            <td>{entry.description}</td><td>{formatDate(entry.created_at)}</td>
            <td className={entry.amount_paise < 0 ? "amount-negative" : "amount-positive"}>{money(entry.amount_paise)}</td>
          </tr>)}</tbody>
        </table></div>}
        {!loading && !earnings?.entries?.length && <Empty icon={Wallet} title="No earnings recorded yet" text="Once completed work passes inspection, its approved amount will appear here."/>}
      </section>
      {canPrepare && <section className="panel settlement-create">
        <div className="panel-head"><div><h2>Prepare a payment</h2><p>Create a draft from accepted work.</p></div><ShieldCheck size={19} className="muted-icon"/></div>
        <label>Completed order<select value={selected} onChange={event => setSelected(event.target.value)}><option value="">Choose an order</option>{orders.map(order => <option value={order.id} key={order.id}>{order.order_code} · {order.product_name}</option>)}</select></label>
        <Button icon={FileCheck2} onClick={draft} disabled={!selected}>Prepare payment draft</Button>
        <p className="small-note">The group reviews and approves the draft before a payment is recorded.</p>
      </section>}
    </div>
    {canPrepare && <section className="panel settlement-panel">
      <div className="panel-head"><div><h2>Group payments</h2><p>Approval and payment history</p></div><Badge tone="warning">Group approval</Badge></div>
      {settlements.length ? <div className="table-wrap"><table>
        <thead><tr><th>REFERENCE</th><th>ORDER</th><th>MEMBERS</th><th>TOTAL</th><th>APPROVALS</th><th>STATUS</th><th>ACTION</th></tr></thead>
        <tbody>{settlements.map(settlement => <tr key={settlement.id}>
          <td><strong>{settlement.id.slice(0, 8).toUpperCase()}</strong></td><td>{settlement.order_code}</td><td>{settlement.member_count}</td><td><strong>{money(settlement.total_paise)}</strong></td>
          <td>{settlement.approval_count} / {settlement.approval_quorum}</td><td><Badge tone={settlement.status === "paid" ? "success" : settlement.status === "approved" ? "blue" : "warning"}>{settlement.status.replaceAll("_", " ")}</Badge></td>
          <td>{settlement.status === "pending_approval" ? <Button size="sm" onClick={() => approve(settlement.id)}>Approve</Button> : settlement.status === "approved" && canRecordPayment ? <Button size="sm" onClick={() => markPaid(settlement.id)}>Record payment</Button> : <button className="text-link" onClick={() => api(`/settlements/${settlement.id}`).then(setDetail).catch(error => notify(error.message, "error"))}>Details <ChevronRight size={14}/></button>}</td>
        </tr>)}</tbody>
      </table></div> : <Empty icon={FileCheck2} title="No group payments yet" text="Payment drafts will appear after the group records accepted work and prepares a settlement."/>}
    </section>}
    {detail && <Modal title="Payment details" subtitle="Member amounts and approval record" onClose={() => setDetail(null)} wide>
      <div className="table-wrap"><table><thead><tr><th>MEMBER</th><th>ACCEPTED</th><th>RATE</th><th>GROSS</th><th>ADJUSTMENT</th><th>NET PAYABLE</th></tr></thead>
        <tbody>{detail.lines.map((line, index) => <tr key={index}><td>{line.member_name}</td><td>{line.accepted_quantity}</td><td>{money(line.rate_paise)}</td><td>{money(line.gross_paise)}</td><td>{money(line.adjustment_paise)}</td><td><strong>{money(line.net_paise)}</strong></td></tr>)}</tbody>
      </table></div>
      <h3 className="subsection-title">Approvals</h3>{detail.approvals.map((approval, index) => <div className="approval-row" key={index}><span>{approval.approver}</span><Badge tone={approval.decision === "approved" ? "success" : "warning"}>{approval.decision}</Badge><small>{approval.comments}</small></div>)}
    </Modal>}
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
  return <><PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings & data" description="Manage workspace capabilities, data handling and the safeguards that keep group operations clear and accountable."/><div className="settings-grid"><section className="panel"><div className="panel-head"><div><h2>Product capabilities</h2><p>Services that support your group’s day-to-day work</p></div><ShieldCheck size={19} className="muted-icon"/></div><div className="integration-row"><div className="integration-icon integration-blue">AI</div><div><strong>Guided intelligence</strong><p>Order extraction, context-aware risk analysis, quality evidence review and workflow recommendations. Financial calculations and consequential actions remain rule-based or human-approved.</p><small>Recommendations are clearly separated from approved records and actions.</small></div><Badge tone="green">Available</Badge></div><div className="integration-row"><div className="integration-icon">ST</div><div><strong>Multilingual voice</strong><p>Hindi, Kannada and Indian-English speech input, with spoken replies where a matching voice is available.</p><small>Voice access follows the same workspace permissions as written updates.</small></div><Badge tone="green">Available</Badge></div><div className="integration-row"><div className="integration-icon integration-gold"><FileText size={17}/></div><div><strong>Secure files & notifications</strong><p>Work evidence and account notifications are handled through protected application services.</p><small>Private files remain separate from public product and catalogue information.</small></div><Badge tone="green">Available</Badge></div><div className="integration-row"><div className="integration-icon integration-blue"><ClipboardList size={17}/></div><div><strong>Operational records & workflow history</strong><p>Group, order, task and earnings records are retained with a history of guided workflow runs.</p><small>Operational records remain the source of truth for the workspace.</small></div><Badge tone="blue">Protected</Badge></div></section><section className="panel"><div className="panel-head"><div><h2>Trust and access controls</h2><p>Application guardrails are enforced in the API and database layer</p></div></div><div className="setting-line"><ShieldCheck size={18}/><div><strong>Role based access</strong><p>Members see their own tasks and earnings. Leaders manage group workflows.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><Wallet size={18}/><div><strong>Group approved payouts</strong><p>Settlement quorum is required before payment reconciliation.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><FileCheck2 size={18}/><div><strong>Immutable financial entries</strong><p>Corrections use adjustments and reversals, not edits to past credits.</p></div><Badge tone="green">Enabled</Badge></div><div className="setting-line"><WifiOff size={18}/><div><strong>Offline progress sync</strong><p>Idempotent task updates can be queued and replayed after reconnection.</p></div><Badge tone="green">Enabled</Badge></div><p className="small-note">External public-programme figures shown in Reports are bundled reference data, not live operational API dependencies. {status?.external_catalogues?.message || "External data connectors are not enabled."}</p></section></div></>;
}

const MEMBER_COPY = {
  en: { workspace:"YOUR WORKSPACE", connected:"CONNECTED", offline:"OFFLINE", greeting:"Namaste", subtitle:"Here is your work for today.", community:"Community", signout:"Sign out", assignment:"TODAY'S ASSIGNMENT", loadingAssignments:"Loading assignments…", noTask:"No active task", completed:"Completed", remaining:"Remaining", accept:"Accept this assignment", waitingLeader:"Accepted by you. Waiting for group leader approval.", update:"Update my progress", earnings:"YOUR APPROVED EARNINGS", paid:"Paid", pending:"Pending", listen:"Listen to my earnings", statement:"Hear my statement", myWork:"My work", assignments:"Assignments and agreed rates", private:"Private record", noWork:"No recorded work yet", noWorkText:"Ask your SHG leader to invite this email address into the group. Your real assignments and agreed rates will appear here after you accept the invitation.", availability:"Today's availability", available:"Available today", unavailable:"Not available today", capacityNotSet:"Capacity not set by your group yet", markAvailable:"Mark available", markUnavailable:"Mark unavailable", help:"Need help with your work?", helpText:"Tell your group leader if materials are short or a task may be delayed.", progressTitle:"Update my progress", completedSoFar:"COMPLETED SO FAR", of:"of", note:"Note or blocker", speak:"Speak update", cancel:"Cancel", save:"Save progress update" },
  hi: { workspace:"आपका कार्यक्षेत्र", connected:"कनेक्टेड", offline:"ऑफ़लाइन", greeting:"नमस्ते", subtitle:"आज के आपके काम का विवरण यहाँ है।", community:"समुदाय", signout:"साइन आउट", assignment:"आज का काम", loadingAssignments:"काम लोड हो रहा है…", noTask:"अभी कोई काम नहीं", completed:"पूरा हुआ", remaining:"बाकी", accept:"यह काम स्वीकार करें", waitingLeader:"आपने स्वीकार कर लिया है। समूह प्रमुख की मंज़ूरी बाकी है।", update:"मेरी प्रगति दर्ज करें", earnings:"आपकी स्वीकृत कमाई", paid:"भुगतान हुआ", pending:"बाकी भुगतान", listen:"मेरी कमाई सुनें", statement:"कमाई का विवरण सुनें", myWork:"मेरा काम", assignments:"काम और तय दरें", private:"निजी रिकॉर्ड", noWork:"अभी कोई काम दर्ज नहीं है", noWorkText:"अपने समूह से जुड़ने के लिए समूह प्रमुख से इस ईमेल पर आमंत्रण भेजने को कहें। आमंत्रण स्वीकार करने के बाद काम यहाँ दिखेगा।", availability:"आज की उपलब्धता", available:"आज उपलब्ध", unavailable:"आज उपलब्ध नहीं", capacityNotSet:"समूह ने अभी क्षमता तय नहीं की है", markAvailable:"उपलब्ध दर्ज करें", markUnavailable:"अनुपलब्ध दर्ज करें", help:"काम में मदद चाहिए?", helpText:"सामग्री कम हो या काम में देरी हो तो समूह प्रमुख को बताएँ।", progressTitle:"मेरी प्रगति दर्ज करें", completedSoFar:"अब तक पूरा", of:"में से", note:"टिप्पणी या समस्या", speak:"बोलकर बताएं", cancel:"रद्द करें", save:"प्रगति सहेजें" },
  kn: { workspace:"ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ", connected:"ಸಂಪರ್ಕದಲ್ಲಿದೆ", offline:"ಆಫ್‌ಲೈನ್", greeting:"ನಮಸ್ಕಾರ", subtitle:"ಇಂದಿನ ನಿಮ್ಮ ಕೆಲಸದ ವಿವರ ಇಲ್ಲಿದೆ.", community:"ಸಮುದಾಯ", signout:"ಸೈನ್ ಔಟ್", assignment:"ಇಂದಿನ ಕೆಲಸ", loadingAssignments:"ಕೆಲಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", noTask:"ಸಕ್ರಿಯ ಕೆಲಸವಿಲ್ಲ", completed:"ಪೂರ್ಣಗೊಂಡಿದೆ", remaining:"ಬಾಕಿ ಇದೆ", accept:"ಈ ಕೆಲಸವನ್ನು ಸ್ವೀಕರಿಸಿ", waitingLeader:"ನೀವು ಸ್ವೀಕರಿಸಿದ್ದೀರಿ. ಗುಂಪಿನ ನಾಯಕಿಯ ಅನುಮೋದನೆ ಬಾಕಿಯಿದೆ.", update:"ನನ್ನ ಪ್ರಗತಿಯನ್ನು ನವೀಕರಿಸಿ", earnings:"ನಿಮ್ಮ ಅನುಮೋದಿತ ಆದಾಯ", paid:"ಪಾವತಿಸಲಾಗಿದೆ", pending:"ಬಾಕಿ", listen:"ನನ್ನ ಆದಾಯವನ್ನು ಕೇಳಿ", statement:"ಆದಾಯದ ವಿವರ ಕೇಳಿ", myWork:"ನನ್ನ ಕೆಲಸ", assignments:"ಕೆಲಸ ಮತ್ತು ಒಪ್ಪಿದ ದರಗಳು", private:"ಖಾಸಗಿ ದಾಖಲೆ", noWork:"ಇನ್ನೂ ಕೆಲಸ ದಾಖಲಾಗಿಲ್ಲ", noWorkText:"ನಿಮ್ಮ ಗುಂಪಿಗೆ ಸೇರಲು ಈ ಇಮೇಲ್‌ಗೆ ಆಹ್ವಾನ ಕಳುಹಿಸಲು ನಾಯಕಿಗೆ ತಿಳಿಸಿ. ಆಹ್ವಾನ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಕೆಲಸ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.", availability:"ಇಂದಿನ ಲಭ್ಯತೆ", available:"ಇಂದು ಲಭ್ಯವಿದೆ", unavailable:"ಇಂದು ಲಭ್ಯವಿಲ್ಲ", capacityNotSet:"ಗುಂಪು ಇನ್ನೂ ಸಾಮರ್ಥ್ಯವನ್ನು ಹೊಂದಿಸಿಲ್ಲ", markAvailable:"ಲಭ್ಯವಿದೆ ಎಂದು ಗುರುತಿಸಿ", markUnavailable:"ಲಭ್ಯವಿಲ್ಲ ಎಂದು ಗುರುತಿಸಿ", help:"ಕೆಲಸದಲ್ಲಿ ಸಹಾಯ ಬೇಕೇ?", helpText:"ಸಾಮಗ್ರಿ ಕಡಿಮೆ ಇದ್ದರೆ ಅಥವಾ ವಿಳಂಬವಾಗುವ ಸಾಧ್ಯತೆ ಇದ್ದರೆ ಗುಂಪಿನ ನಾಯಕಿಗೆ ತಿಳಿಸಿ.", progressTitle:"ನನ್ನ ಪ್ರಗತಿಯನ್ನು ನವೀಕರಿಸಿ", completedSoFar:"ಇದುವರೆಗೆ ಪೂರ್ಣ", of:"ರಲ್ಲಿ", note:"ಟಿಪ್ಪಣಿ ಅಥವಾ ಅಡಚಣೆ", speak:"ಮಾತನಾಡಿ ದಾಖಲಿಸಿ", cancel:"ರದ್ದುಮಾಡಿ", save:"ಪ್ರಗತಿಯನ್ನು ಉಳಿಸಿ" }
};

function MemberPortal({ user, language, setLanguage, onLeaderMode, onSwitchWorkspace, onCreateAccount, onCommunity, notify, online, theme = "light", setTheme }) {
  const copy=MEMBER_COPY[language]||MEMBER_COPY.en;
  const [tasks,setTasks]=useState([]);const [earnings,setEarnings]=useState(null);const [selected,setSelected]=useState(null);const [qty,setQty]=useState("");const [note,setNote]=useState("");const [showProgress,setShowProgress]=useState(false);const [pendingSync,setPendingSync]=useState(0);const [rejectedSync,setRejectedSync]=useState([]);const [loading,setLoading]=useState(true);const [availableToday,setAvailableToday]=useState(null);const [availabilityProfile,setAvailabilityProfile]=useState(null);const [capacityDraft,setCapacityDraft]=useState("8");const [hoursDraft,setHoursDraft]=useState("4");const [savingAvailability,setSavingAvailability]=useState(false);const [voiceRecording,setVoiceRecording]=useState(false);const [voiceTranscribing,setVoiceTranscribing]=useState(false);const memberAudioRef=useRef(null);
  const refresh=()=>{setLoading(true);if(!navigator.onLine){return Promise.all([getCachedMemberTasks(user.id),queuedCount(user.id),rejectedMutations(user.id)]).then(([cached,q,r])=>{setTasks(cached?.tasks||[]);setEarnings(null);setPendingSync(q);setRejectedSync(r);if(!cached)notify("No offline task snapshot is saved on this device yet. Connect once to sync your assignments.","info");}).finally(()=>setLoading(false));}return Promise.allSettled([api("/tasks/mine"),api("/earnings"),queuedCount(user.id),rejectedMutations(user.id)]).then(async results=>{const [taskResult,earningResult,queueResult,rejectedResult]=results;if(taskResult.status==="fulfilled"){setTasks(taskResult.value);void cacheMemberTasks(user.id,taskResult.value);}else{const cached=await getCachedMemberTasks(user.id);if(cached)setTasks(cached.tasks||[]);else notify(taskResult.reason?.message||"Your assignments could not be loaded.","error");}if(earningResult.status==="fulfilled")setEarnings(earningResult.value);else{setEarnings(null);notify(earningResult.reason?.message||"Earnings need a live connection.","info");}setPendingSync(queueResult.status==="fulfilled"?queueResult.value:0);setRejectedSync(rejectedResult.status==="fulfilled"?rejectedResult.value:[]);}).finally(()=>setLoading(false));};
  useEffect(() => { refresh(); }, [online]);
  useEffect(() => { api("/members/me/availability").then(result => { setAvailableToday(Boolean(result.available_today)); setAvailabilityProfile(result); }).catch(error => notify(error.message, "error")); }, [user.id]);
  useEffect(() => { const handler=()=>refresh();window.addEventListener("sakhisarthi-sync-complete",handler);return()=>window.removeEventListener("sakhisarthi-sync-complete",handler); }, []);
  const clearReviewedMutation=async id=>{await removeQueuedMutation(id,user.id);setRejectedSync(await rejectedMutations(user.id));notify("Local conflict record cleared. Confirm the work update with your group leader.","info");};
  const save=async e=>{e.preventDefault();const mutationId=crypto.randomUUID();const payload={quantity:Number(qty),note,mutation_id:mutationId};try{const result=await api(`/tasks/${selected.id}/progress`,{method:"POST",body:JSON.stringify(payload)});notify(`Progress saved. ${result.remaining_quantity} units remain.`);setShowProgress(false);setSelected(null);refresh();}catch(error){const connectionFailure=!navigator.onLine||/could not be reached|did not respond|network|failed to fetch|load failed/i.test(error.message||"");if(connectionFailure){try{await queueMutation({mutation_id:mutationId,mutation_type:"task_progress",entity_id:selected.id,payload:{quantity:Number(qty),note}},user.id,user.role);notify("Saved on this device. It will sync when the connection returns.","info");setPendingSync(await queuedCount(user.id));setShowProgress(false);setSelected(null);setTasks(rows=>{const updated=rows.map(t=>t.id===selected.id?{...t,completed_quantity:t.completed_quantity+Number(qty)}:t);void cacheMemberTasks(user.id,updated);return updated;});}catch(queueError){notify(queueError.message,"error");}}else{notify(error.message,"error");}}};
  const acceptAssignment = async task => {
    try { await api(`/tasks/${task.id}/accept`, { method: "POST" }); notify("Your acceptance is recorded. The leader will approve the allocation."); refresh(); }
    catch (error) { notify(error.message, "error"); }
  };
  const saveCapacityProfile = async event => {
    event.preventDefault();
    const capacity = Number(capacityDraft);
    const hours = Number(hoursDraft);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500 || !Number.isInteger(hours) || hours < 1 || hours > 12) {
      notify("Enter daily capacity from 1 to 500 and available hours from 1 to 12.", "error");
      return;
    }
    setSavingAvailability(true);
    try {
      await api(`/members/${user.id}`, { method: "PATCH", body: JSON.stringify({ capacity_per_day: capacity, available_hours_per_day: hours }) });
      const profile = await api("/members/me/availability");
      setAvailabilityProfile(profile);
      setAvailableToday(Boolean(profile.available_today));
      notify("Your work capacity has been saved.", "success");
    } catch (error) { notify(error.message, "error"); }
    finally { setSavingAvailability(false); }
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
  const updateLanguage = value => setLanguage(value);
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
        notify("Voice note ready. Review the quantity and note before saving.", "success");
      } catch (error) { notify(error.message, "error"); }
      finally { setVoiceTranscribing(false); }
      return;
    }
    try { memberAudioRef.current = await beginAudioCapture(); setVoiceRecording(true); notify("Recording started. Stop when you have finished describing your progress.", "info"); }
    catch (error) { notify(error.message, "error"); }
  };
  const speak=async()=>{if(!earnings)return;if(language==="kn"){notify("Kannada earnings are available as text. Voice playback is available in Hindi and English.","info");return;}const earned=Math.round((earnings.total_earned_paise||0)/100);const pending=Math.round((earnings.pending_paise||0)/100);const text=language==="hi"?`आपकी कुल स्वीकृत कमाई ${earned} रुपये है। बाकी भुगतान ${pending} रुपये है।`:`Your total approved earnings are ${earned} rupees. Pending payout is ${pending} rupees.`;try{await playAwsSpeech(text,language==="hi"?"hi-IN":"en-IN");}catch{notify("Spoken earnings are unavailable right now. Your earnings statement is still available as text.","info");}};
  useEffect(()=>()=>{try{memberAudioRef.current?.stop();memberAudioRef.current?.stream?.getTracks().forEach(track=>track.stop());}catch{/* already stopped */}},[]);
  if (memberSection === "community") return <CommunityPage user={user} notify={notify} onBack={() => setMemberSection("home")} theme={theme}/>;
  return <div className="member-portal" data-theme={theme}><header className="member-top"><div className="member-brand"><div className="brand-mark"><span>SS</span></div><strong>SakhiSarthi</strong><small>MEMBER WORKSPACE</small></div><div className="member-top-actions"><button type="button" className="theme-toggle-button" onClick={()=>setTheme?.(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>{theme === "dark" ? <Sun size={18}/> : <Moon size={18}/>}<span>{theme === "dark" ? "Light" : "Dark"}</span></button><label className="member-language-control"><Languages size={15}/><select value={language} onChange={e=>updateLanguage(e.target.value)} aria-label="Choose language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select><ChevronDown size={13}/></label><button className="member-switch-workspace" onClick={onSwitchWorkspace}>{copy.signout}</button><button className="avatar" aria-label={user.full_name}>{initials(user.full_name)}</button></div></header>
    <div className="member-workspace-layout">
      <aside className="member-primary-nav" aria-label="Member workspace navigation">
        <div className="member-nav-label">MY WORKSPACE</div>
        <button className={memberSection === "home" ? "active" : ""} onClick={() => setMemberSection("home")}><LayoutDashboard size={18}/><span>Overview</span></button>
        <button className={memberSection === "work" ? "active" : ""} onClick={() => setMemberSection("work")}><ShoppingBag size={18}/><span>My work</span><i>{tasks.length}</i></button>
        <button className={memberSection === "passbook" ? "active" : ""} onClick={() => setMemberSection("passbook")}><Wallet size={18}/><span>My passbook</span></button>
        <button className={memberSection === "community" ? "active" : ""} onClick={() => setMemberSection("community")}><UsersRound size={18}/><span>Join community</span></button>
        <div className="member-nav-spacer"/>
        <div className="member-nav-account"><span className="avatar">{initials(user.full_name)}</span><div><strong>{user.full_name}</strong><small>Member account</small></div></div>
      </aside>
      <main className="member-main-area">
    <div className="member-body" id="member-home" data-section={memberSection}>
      {memberSection === "home" && <>
      <div className="member-page-intro"><div className="eyebrow">{copy.workspace} · {online?copy.connected:copy.offline}</div><h1>{copy.greeting}, {user.full_name.split(" ")[0]}!</h1><p className="member-subtitle">{copy.subtitle}</p></div>
      {availabilityProfile && (!availabilityProfile.capacity_per_day || !availabilityProfile.available_hours_per_day) ? <form className="member-availability-setup" onSubmit={saveCapacityProfile}><div><strong>{language === "hi" ? "अपनी काम की क्षमता बताएँ" : language === "kn" ? "ನಿಮ್ಮ ಕೆಲಸದ ಸಾಮರ್ಥ್ಯ ತಿಳಿಸಿ" : "Set your work capacity"}</strong><p>{language === "hi" ? "इससे समूह प्रमुख आपके लिए उचित काम चुन सकती हैं।" : language === "kn" ? "ಇದರಿಂದ ಗುಂಪಿನ ನಾಯಕಿ ನಿಮಗೆ ಸೂಕ್ತ ಕೆಲಸ ಹಂಚಬಹುದು." : "This helps your group leader plan suitable work for you."}</p></div><label>{language === "hi" ? "प्रतिदिन इकाइयाँ" : language === "kn" ? "ದಿನದ ಘಟಕಗಳು" : "Units per day"}<input type="number" min="1" max="500" value={capacityDraft} onChange={event=>setCapacityDraft(event.target.value)} required/></label><label>{language === "hi" ? "प्रतिदिन घंटे" : language === "kn" ? "ದಿನದ ಗಂಟೆಗಳು" : "Hours per day"}<input type="number" min="1" max="12" value={hoursDraft} onChange={event=>setHoursDraft(event.target.value)} required/></label><Button size="sm" type="submit" disabled={savingAvailability}>{savingAvailability ? "Saving…" : (language === "hi" ? "क्षमता सहेजें" : language === "kn" ? "ಸಾಮರ್ಥ್ಯ ಉಳಿಸಿ" : "Save capacity")}</Button></form> : <div className="member-availability-control"><div><small>{copy.availability}</small><strong>{availableToday === null ? "—" : availableToday ? copy.available : copy.unavailable}</strong></div><Button size="sm" variant="secondary" onClick={toggleAvailability} disabled={availableToday === null || savingAvailability}>{savingAvailability ? "Saving…" : availableToday ? copy.markUnavailable : copy.markAvailable}</Button></div>}
      {pendingSync>0&&<div className="notice notice-purple"><RefreshCw size={17}/><div><strong>{pendingSync} update(s) saved on this phone</strong><p>They will synchronise automatically when the connection returns.</p></div></div>}
      {rejectedSync.length>0&&<div className="notice notice-amber"><AlertTriangle size={17}/><div><strong>{rejectedSync.length} offline update(s) need review</strong><p>They were not added to the official work record. Speak with your group leader and confirm the correct quantity before clearing each local record.</p><div className="rejected-sync-list">{rejectedSync.map(row=><div key={row.mutation_id}><span>{row.rejection_reason || "Needs review"}</span><Button size="sm" variant="secondary" onClick={()=>clearReviewedMutation(row.id)}>Clear after review</Button></div>)}</div></div></div>}
      <div className="member-feature-grid"><section className="member-card member-task-card"><div className="member-card-head"><div className="member-task-icon"><ShoppingBag size={19}/></div><div><small>{copy.assignment}</small><strong>{loading ? copy.loadingAssignments : tasks[0]?.product_name || copy.noTask}</strong></div>{!loading && tasks[0]&&<Badge tone="warning">{tasks[0].status.replaceAll("_"," ")}</Badge>}</div>{loading ? <div className="member-loading-state"><span className="spinner-ring"/><span>Fetching your assigned work…</span></div> : tasks[0]?<><div className="member-progress-numbers"><div className="member-donut" style={{"--pct":`${Math.min(100,tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%`}}><strong>{Math.round(tasks[0].completed_quantity/Math.max(1,tasks[0].planned_quantity)*100)}%</strong></div><div><strong>{tasks[0].completed_quantity}</strong><small>{copy.completed}</small></div><div><strong>{tasks[0].planned_quantity-tasks[0].completed_quantity}</strong><small>{copy.remaining}</small></div></div>{tasks[0].approval_status === "pending" && !tasks[0].member_accepted ? <Button icon={Check} onClick={()=>acceptAssignment(tasks[0])}>{copy.accept}</Button> : tasks[0].approval_status === "pending" ? <div className="notice notice-purple"><Clock3 size={16}/><span>{copy.waitingLeader}</span></div> : tasks[0].member_accepted ? <Button icon={Plus} onClick={()=>{setSelected(tasks[0]);setQty("");setShowProgress(true);}}>{copy.update}</Button> : <Badge tone="warning">Acceptance required</Badge>}<button className="listen-button" onClick={speak}><Volume2 size={15}/> {copy.listen}</button></>:<Empty icon={CheckCircle2} title={copy.noTask} text={copy.noWorkText}/>}</section>
        <section className="member-earning-card" id="member-earnings"><div className="member-card-head"><div className="earning-icon"><IndianRupee size={20}/></div><div><small>{copy.earnings}</small><strong>{loading ? "—" : earnings ? rupees((earnings.total_earned_paise||0)/100) : "—"}</strong></div></div><div className="member-earning-split"><div><small>Paid</small><strong>{loading ? "—" : earnings ? rupees((earnings.total_paid_paise||0)/100) : "—"}</strong></div><div><small>Pending</small><strong>{loading ? "—" : earnings ? rupees((earnings.pending_paise||0)/100) : "—"}</strong></div></div>{!loading && !earnings && <p className="member-earnings-offline">{language === "hi" ? "कमाई अपडेट करने के लिए इंटरनेट से जुड़ें।" : language === "kn" ? "ಆದಾಯವನ್ನು ನವೀಕರಿಸಲು ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕಿಸಿ." : "Connect to refresh your earnings."}</p>}<Button variant="secondary" icon={Volume2} onClick={speak} disabled={loading || !earnings}>{copy.statement}</Button></section></div>
      </>}
      {(memberSection === "home" || memberSection === "work") && <>
      {memberSection === "work" && <div className="member-page-intro"><div className="eyebrow">YOUR ASSIGNMENTS</div><h1>My work</h1><p className="member-subtitle">Review your assigned operations, update progress and follow approvals.</p></div>}
      <section className="panel member-work-list" id="member-work"><div className="panel-head"><div><h2>{copy.myWork}</h2><p>{copy.assignments}</p></div><Badge tone="green">{copy.private}</Badge></div>{loading ? <div className="member-loading-state"><span className="spinner-ring"/><span>Loading work history…</span></div> : tasks.length ? tasks.map(t=><div className="member-task-row" key={t.id}><div><strong>{t.operation}</strong><small>{t.order_code} · {t.product_name}</small></div><div><strong>{t.completed_quantity} / {t.planned_quantity}</strong><small>{money(t.rate_paise)} per accepted unit</small></div>{t.approval_status === "pending" && !t.member_accepted ? <Button size="sm" onClick={()=>acceptAssignment(t)}>Accept</Button> : t.approval_status === "pending" ? <Badge tone="warning">Awaiting leader</Badge> : t.member_accepted ? <Button size="sm" variant="secondary" onClick={()=>{setSelected(t);setQty("");setShowProgress(true);}}>Update</Button> : <Badge tone="gray">Not accepted</Badge>}</div>) : <Empty icon={BriefcaseBusiness} title={copy.noWork} text={copy.noWorkText}/>}</section>
      </>}
      {memberSection === "passbook" && <>
        <div className="member-page-intro"><div className="eyebrow">YOUR EARNINGS RECORD</div><h1>My passbook</h1><p className="member-subtitle">A clear record of accepted work, earnings and payments.</p></div>
        <div className="member-passbook-summary">
          <article className="member-passbook-total"><small>TOTAL APPROVED EARNINGS</small><strong>{loading ? "—" : rupees((earnings?.total_earned_paise || 0) / 100)}</strong><span>Earned from accepted work</span></article>
          <article><small>Paid</small><strong>{loading ? "—" : rupees((earnings?.total_paid_paise || 0) / 100)}</strong><span>Recorded payouts</span></article>
          <article><small>Pending</small><strong>{loading ? "—" : rupees((earnings?.pending_paise || 0) / 100)}</strong><span>Awaiting settlement</span></article>
        </div>
        <section className="panel member-passbook-table"><div className="panel-head"><div><h2>Transaction history</h2><p>Your private earnings record</p></div><Badge tone="green">Recorded entries</Badge></div>
          {loading ? <div className="member-loading-state"><span className="spinner-ring"/><span>Loading your passbook…</span></div> : earnings?.entries?.length ? <div className="table-wrap"><table><thead><tr><th>ENTRY</th><th>DESCRIPTION</th><th>DATE</th><th>AMOUNT</th></tr></thead><tbody>{earnings.entries.map(entry=><tr key={entry.id}><td><Badge tone={entry.type === "payout" ? "blue" : "success"}>{entry.type}</Badge></td><td>{entry.description}</td><td>{formatDate(entry.created_at)}</td><td className={entry.amount_paise < 0 ? "amount-negative" : "amount-positive"}>{money(entry.amount_paise)}</td></tr>)}</tbody></table></div> : <Empty icon={Wallet} title="Your passbook is ready" text="Approved earnings and recorded payouts will appear here."/>}
        </section>
      </>}
      {memberSection === "home" && <div className="member-help" id="member-help"><CircleHelp size={18}/><div><strong>{copy.help}</strong><p>{copy.helpText}</p><small>{language === "hi" ? "नीचे दिए गए सखी सहायता बटन से सवाल पूछें।" : language === "kn" ? "ಕೆಳಗಿನ ಸಖಿ ಸಹಾಯ ಬಟನ್ ಬಳಸಿ ಪ್ರಶ್ನೆ ಕೇಳಿ." : "Use the Sakhi help button to ask a question."}</small></div></div>}
    </div>
      </main>
    </div>
    <nav className="member-bottom-nav" aria-label="Member sections"><button className={memberSection === "home" ? "active" : ""} type="button" onClick={()=>setMemberSection("home")}><LayoutDashboard size={19}/><span>Home</span></button><button className={memberSection === "work" ? "active" : ""} type="button" onClick={()=>setMemberSection("work")}><ShoppingBag size={19}/><span>My work</span></button><button className={memberSection === "passbook" ? "active" : ""} type="button" onClick={()=>setMemberSection("passbook")}><Wallet size={19}/><span>Passbook</span></button><button className={memberSection === "community" ? "active" : ""} type="button" onClick={()=>setMemberSection("community")}><UsersRound size={19}/><span>Community</span></button></nav>
    {showProgress&&selected&&<Modal title={copy.progressTitle} subtitle={`${selected.order_code} · ${selected.operation}`} onClose={()=>setShowProgress(false)}><form className="form-stack" onSubmit={save}><div className="progress-entry"><small>{copy.completedSoFar}</small><strong>{selected.completed_quantity}</strong><span>{copy.of} {selected.planned_quantity} units</span></div><div className="quantity-stepper"><button type="button" onClick={()=>setQty(Math.max(1,Number(qty)-1))}>−</button><input type="number" min="1" max={selected.planned_quantity-selected.completed_quantity} value={qty} onChange={e=>setQty(e.target.value)}/><button type="button" onClick={()=>setQty(Math.min(selected.planned_quantity-selected.completed_quantity,Number(qty)+1))}>+</button></div><label>{copy.note}<textarea rows="2" value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional: report a material shortage or delay"/></label><div className="voice-capture-row"><Button variant="secondary" size="sm" icon={Mic} onClick={startVoiceUpdate} disabled={voiceTranscribing}>{voiceRecording?"Stop and transcribe":voiceTranscribing?"Transcribing…":copy.speak}</Button><small>Your voice note is processed securely. Review before saving.</small></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setShowProgress(false)}>{copy.cancel}</Button><Button type="submit">{copy.save}</Button></div></form></Modal>}
    </div>;
}
