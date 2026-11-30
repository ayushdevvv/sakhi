import React from "react";
import { Languages, Wifi, WifiOff, Menu, LogOut } from "lucide-react";

export default function Topbar({ user, language, setLanguage, online, onSignOut, onMenuToggle }) {
  const groupName = user?.group_name || user?.organization_name || "YOUR SELF HELP GROUP";
  const workspaceTitle = language === "hi" ? "समूह कार्यक्षेत्र" : language === "kn" ? "ಗುಂಪಿನ ಕಾರ್ಯಕ್ಷೇತ್ರ" : "Group workspace";
  const status = online
    ? (language === "hi" ? "ऑनलाइन" : language === "kn" ? "ಆನ್‌ಲೈನ್" : "Online")
    : (language === "hi" ? "ऑफ़लाइन" : language === "kn" ? "ಆಫ್‌ಲೈನ್" : "Offline");
  return <header className="topbar">
    <button className="icon-button topbar-menu-button" type="button" onClick={onMenuToggle} aria-label="Open navigation"><Menu size={20}/></button>
    <div className="topbar-context"><small>{groupName}</small><strong>{workspaceTitle}</strong></div>
    <div className="topbar-actions">
      <div className={`connection-pill ${online ? "online" : "offline"}`}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{status}</span></div>
      <label className="language-select"><Languages size={16}/><select value={language} onChange={e => setLanguage(e.target.value)} aria-label="Language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></label>
      <div className="profile-chip"><span className="avatar">{user?.full_name?.split(" ").map(x => x[0]).slice(0, 2).join("") || "SS"}</span><span><strong>{user?.full_name || "User"}</strong><small>{user?.role === "member" ? "SHG member" : "Group leader"}</small></span></div>
      <button className="icon-button topbar-signout" type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={17}/></button>
    </div>
  </header>;
}
