import React from "react";
import {
  ArrowRight, ArrowUpRight, Building2, HandHeart, HeartHandshake,
  ShieldCheck, Languages, Wifi, ChevronDown, Sun, Moon, UsersRound, BriefcaseBusiness
} from "lucide-react";

const roles = [
  {
    key: "leader",
    title: "Join as a leader",
    description: "Bring your group’s orders, members and earnings into one clear workspace.",
    action: "Create leader account",
    icon: Building2,
    tone: "leader",
  },
  {
    key: "member",
    title: "Join as a member",
    description: "See your assigned work, record progress and follow your own earnings.",
    action: "Create member account",
    icon: HandHeart,
    tone: "member",
  },
];

export function DemoWorkspaceCards({ onEnter, loadingRole }) {
  const demos = [
    { role: "leader", label: "GROUP LEADER", title: "Leader workspace", email: "leader@sakhisarthi.demo", detail: "Buyer orders, production planning, team capacity and group earnings.", icon: BriefcaseBusiness, tone: "leader" },
    { role: "member", label: "GROUP MEMBER", title: "Member workspace", email: "member@sakhisarthi.demo", detail: "Assigned work, progress updates, personal passbook and community.", icon: UsersRound, tone: "member" },
  ];
  return <section className="demo-access-section" aria-label="Sample workspaces">
    <div className="demo-access-heading"><div><span className="demo-access-kicker">TRY THE PRODUCT</span><h3>Explore a sample workspace</h3><p>Use realistic sample orders and earnings. Changes stay inside the sample group.</p></div><span className="demo-access-pill"><ShieldCheck size={14}/> SAMPLE DATA</span></div>
    <div className="demo-access-grid">{demos.map(item => {
      const Icon = item.icon;
      const isLoading = loadingRole === item.role;
      return <article className={`demo-access-card demo-${item.tone}`} key={item.role}>
        <div className="demo-access-card-top"><span className="demo-access-icon"><Icon size={20}/></span><span>{item.label}</span><i/></div>
        <h4>{item.title}</h4><p>{item.detail}</p><div className="demo-access-email">{item.email}</div>
        <button type="button" className="demo-access-button" onClick={() => onEnter?.(item.role)} disabled={Boolean(loadingRole)}>{isLoading ? <><span className="spinner-ring button-inline-spinner"/> Opening sample…</> : <>Open {item.role} demo <ArrowRight size={16}/></>}</button>
      </article>;
    })}</div>
  </section>;
}

export default function LandingPage({ onJoin, loadingRole, error, directEntry = false, language = "en", setLanguage, theme = "light", setTheme, onDemoLogin, demoLoadingRole }) {
  const hi = language === "hi";
  const kn = language === "kn";
  const copy = hi ? {
    signIn: "लॉग इन", join: "सखी सारथी से जुड़ें", eyebrow: "महिला स्वयं सहायता समूहों के लिए साझा कार्यक्षेत्र",
    title: <>अच्छे काम के लिए <em>सही व्यवस्था।</em></>,
    body: "पहले ग्राहक ऑर्डर से लेकर हर सदस्य की कमाई तक, सखी सारथी समूह के काम को एक साफ और भरोसेमंद जगह पर लाता है।",
    promise1: "निष्पक्ष कार्य वितरण", promise2: "अपनी भाषा में सहायता", promise3: "कम इंटरनेट में भी उपयोगी",
    primary: "अपना कार्यक्षेत्र चुनें", joinTitle: "सखी सारथी से जुड़ें", joinDesc: "अपने समूह में अपनी भूमिका चुनें।",
    leader: "लीडर के रूप में जुड़ें", member: "सदस्य के रूप में जुड़ें",
    leaderDesc: "ऑर्डर, सदस्य और समूह का काम संभालें।", memberDesc: "अपना काम, प्रगति और कमाई देखें।",
    footer: "सामूहिक काम। उचित कमाई।", tagline: "महिला समूहों के लिए बनाया गया",
  } : kn ? {
    signIn: "ಲಾಗಿನ್", join: "ಸಖಿಸಾರಥಿಗೆ ಸೇರಿ", eyebrow: "ಮಹಿಳಾ ಸ್ವಸಹಾಯ ಸಂಘಗಳಿಗಾಗಿ ಹಂಚಿದ ಕಾರ್ಯಕ್ಷೇತ್ರ",
    title: <>ಉತ್ತಮ ಕೆಲಸಕ್ಕೆ <em>ಸರಿಯಾದ ವ್ಯವಸ್ಥೆ.</em></>,
    body: "ಮೊದಲ ಖರೀದಿ ಆದೇಶದಿಂದ ಪ್ರತಿಯೊಬ್ಬ ಸದಸ್ಯೆಯ ಆದಾಯದವರೆಗೆ, ಸಖಿಸಾರಥಿ ಗುಂಪಿನ ಕೆಲಸವನ್ನು ಒಂದೇ ಸ್ಪಷ್ಟವಾದ ಸ್ಥಳದಲ್ಲಿ ನಿರ್ವಹಿಸುತ್ತದೆ।",
    promise1: "ನ್ಯಾಯಯುತ ಕೆಲಸ ಹಂಚಿಕೆ", promise2: "ಸ್ಥಳೀಯ ಭಾಷೆಯ ಸಹಾಯ", promise3: "ಕಡಿಮೆ ಸಂಪರ್ಕದಲ್ಲೂ ಬಳಕೆ",
    primary: "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ ಆಯ್ಕೆಮಾಡಿ", joinTitle: "ಸಖಿಸಾರಥಿಗೆ ಸೇರಿ", joinDesc: "ನಿಮ್ಮ ಗುಂಪಿನಲ್ಲಿನ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ।",
    leader: "ನಾಯಕಿಯಾಗಿ ಸೇರಿ", member: "ಸದಸ್ಯೆಯಾಗಿ ಸೇರಿ",
    leaderDesc: "ಆದೇಶಗಳು, ಸದಸ್ಯರು ಮತ್ತು ಗುಂಪಿನ ಕೆಲಸವನ್ನು ನಿರ್ವಹಿಸಿ।", memberDesc: "ನಿಮ್ಮ ಕೆಲಸ, ಪ್ರಗತಿ ಮತ್ತು ಆದಾಯವನ್ನು ನೋಡಿ।",
    footer: "ಸಾಮೂಹಿಕ ಕೆಲಸ. ನ್ಯಾಯಯುತ ಆದಾಯ.", tagline: "ಮಹಿಳಾ ಗುಂಪುಗಳಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ",
  } : {
    signIn: "Sign in", join: "Join SakhiSarthi", eyebrow: "A SHARED WORKSPACE FOR WOMEN LED SELF HELP GROUPS",
    title: <>Good work deserves a system that <em>works.</em></>,
    body: "From the first buyer order to every member’s earnings, SakhiSarthi brings collective work into one clear, dependable workspace.",
    promise1: "Fair work allocation", promise2: "Local language support", promise3: "Works with low connectivity",
    primary: "Choose your workspace", joinTitle: "Join SakhiSarthi", joinDesc: "Choose how you will work with your group.",
    leader: "Join as a leader", member: "Join as a member",
    leaderDesc: "Manage orders, members and group work.", memberDesc: "Follow your assigned work, progress and earnings.",
    footer: "Collective work. Fair earnings.", tagline: "Made for women led groups",
  };

  return <div className="public-landing" data-theme={theme}>
    <header className="landing-nav">
      <a className="landing-brand" href="#home" aria-label="SakhiSarthi home">
        <span className="landing-brand-mark"><span>SS</span></span>
        <span className="landing-brand-copy"><strong>SakhiSarthi</strong><small className="landing-brand-hindi">सखी सारथी</small><small className="landing-brand-caption">WORK · TRUST · GROWTH</small></span>
      </a>
      <nav className="landing-nav-links" aria-label="Main navigation">
        <a href="#how-it-works">{hi ? "यह कैसे काम करता है" : kn ? "ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ" : "How it works"}</a>
        <a href="#join-sakhisarthi">{hi ? "सदस्य बनें" : kn ? "ಸೇರಿಕೊಳ್ಳಿ" : "Join your group"}</a>
      </nav>
      <div className="landing-nav-actions">
        <button type="button" className="theme-toggle-button" onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === "dark" ? "Light" : "Dark"}</span></button>
        <div className="landing-language"><Languages size={15}/><select value={language} onChange={e => setLanguage?.(e.target.value)} aria-label="Language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select><ChevronDown size={12}/></div>
        <a className="landing-signin-link" href="/signin">{copy.signIn}</a>
        <a className="landing-nav-cta" href="#join-sakhisarthi">{copy.join} <ArrowUpRight size={16}/></a>
      </div>
    </header>

    <main id="home">
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><span/> {copy.eyebrow}</div>
          <h1>{copy.title}</h1>
          <p className="landing-lede">{copy.body}</p>
          <div className="landing-promise-list">
            <span><ShieldCheck size={16}/> {copy.promise1}</span>
            <span><Languages size={16}/> {copy.promise2}</span>
            <span><Wifi size={16}/> {copy.promise3}</span>
          </div>
          <a className="landing-primary-button" href="#join-sakhisarthi">{copy.primary}<ArrowRight size={17}/></a>
          <div className="landing-hero-note">{hi ? "हर सदस्य के योगदान की साफ पहचान।" : kn ? "ಪ್ರತಿಯೊಬ್ಬರ ಕೊಡುಗೆಗೂ ಸ್ಪಷ್ಟ ದಾಖಲೆ." : "Built around the people behind every order."}</div>
        </div>
        <div className="landing-hero-visual">
          <div className="landing-photo-frame">
            <img src="/images/collective-workshop.jpg" alt="Women working together in a small production workshop" />
            <div className="landing-photo-shade"/>
            <div className="landing-photo-caption"><span className="caption-kicker">ONE SHARED WORKFLOW</span><strong>{hi ? <>हर काम<br/>का सही हिसाब।</> : kn ? <>ಪ್ರತಿ ಕೆಲಸಕ್ಕೂ<br/>ಸ್ಪಷ್ಟ ಲೆಕ್ಕ.</> : <>Every contribution<br/>has a place.</>}</strong><span className="caption-line"><i/> Orders · Production · Earnings</span></div>
          </div>
          <div className="landing-floating-note"><span className="floating-note-icon"><HeartHandshake size={18}/></span><span><strong>{hi ? "समूह की ताकत" : kn ? "ಗುಂಪಿನ ಶಕ್ತಿ" : "Collective strength"}</strong><small>{hi ? "साफ काम। साझा भरोसा।" : kn ? "ಸ್ಪಷ್ಟ ಕೆಲಸ. ಒಟ್ಟಿನ ನಂಬಿಕೆ." : "Clear work. Shared trust."}</small></span></div>
          <div className="landing-photo-index">01 <span/> 02</div>
        </div>
      </section>

      <section className="landing-join-section" id="join-sakhisarthi">
        <div className="landing-section-heading"><div><div className="landing-eyebrow">{hi ? "आपका कार्यक्षेत्र यहाँ से शुरू होता है" : kn ? "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ ಇಲ್ಲಿ ಆರಂಭವಾಗುತ್ತದೆ" : "YOUR WORKSPACE STARTS HERE"}</div><h2>{copy.joinTitle}</h2><p>{copy.joinDesc}</p></div><span className="landing-section-side-note">{hi ? <>एक समूह।<br/>मिलकर विकास।</> : kn ? <>ಒಂದು ಗುಂಪು।<br/>ಒಟ್ಟಿಗೆ ಬೆಳವಣಿಗೆ.</> : <>One group.<br/>Shared growth.</>}</span></div>
        {error && <div className="landing-error" role="alert">{error}</div>}
        <div className="join-role-grid">
          {roles.map((role, index) => {
            const Icon = role.icon;
            const loading = loadingRole === role.key;
            const title = role.key === "leader" ? copy.leader : copy.member;
            const description = role.key === "leader" ? copy.leaderDesc : copy.memberDesc;
            return <button className={`join-role-card role-${role.tone}`} key={role.key} type="button" onClick={() => onJoin(role.key)} disabled={Boolean(loadingRole)} aria-label={title}>
              <span className="join-card-topline"><span>0{index + 1}</span><ArrowUpRight size={17}/></span>
              <span className="join-role-icon"><Icon size={22} strokeWidth={1.9}/></span>
              <span className="join-role-title">{title}</span>
              <span className="join-role-description">{description}</span>
              <span className="join-role-action">{loading ? <><span className="spinner-ring button-inline-spinner"/>{hi ? "खोल रहे हैं…" : kn ? "ತೆರೆಯಲಾಗುತ್ತಿದೆ…" : "Opening…"}</> : <>{role.key === "leader" ? copy.leader : copy.member}<ArrowRight size={16}/></>}</span>
            </button>;
          })}
        </div>
        <DemoWorkspaceCards onEnter={onDemoLogin} loadingRole={demoLoadingRole}/>
        <div className="landing-trust-row" id="how-it-works"><span>{hi ? "ऑर्डर से कमाई तक एक साफ प्रक्रिया" : kn ? "ಆದೇಶದಿಂದ ಆದಾಯದವರೆಗೆ ಸ್ಪಷ್ಟ ಪ್ರಕ್ರಿಯೆ" : "ONE ORDER TO ONE CLEAR RECORD"}</span><div><i/> {hi ? "योजना" : kn ? "ಯೋಜನೆ" : "Plan"} <b>→</b> {hi ? "काम बाँटें" : kn ? "ಹಂಚಿಕೆ" : "Allocate"} <b>→</b> {hi ? "बनाएँ" : kn ? "ತಯಾರಿಸಿ" : "Produce"} <b>→</b> {hi ? "जाँचें" : kn ? "ಪರಿಶೀಲನೆ" : "Verify"} <b>→</b> {hi ? "कमाएँ" : kn ? "ಆದಾಯ" : "Earn"}</div></div>
      </section>
    </main>

    <footer className="landing-footer"><a className="landing-brand landing-brand-footer" href="#home"><span className="landing-brand-mark"><span>SS</span></span><span className="landing-brand-copy"><strong>SakhiSarthi</strong><small className="landing-brand-hindi">सखी सारथी</small><small className="landing-brand-caption">WORK · TRUST · GROWTH</small></span></a><span>{copy.footer}</span><span>{copy.tagline}</span></footer>
  </div>;
}
