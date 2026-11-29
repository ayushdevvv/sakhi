import React from "react";
import { Search, Bell, Languages, ChevronDown, Wifi, WifiOff, UserPlus } from "lucide-react";

export default function Topbar({ user, language, setLanguage, online, onCreateAccount }) {
  return <header className="topbar">
    <div className="topbar-context"><small>UDAAN MAHILA SELF HELP GROUP</small><strong>Enterprise workspace</strong></div>
    <div className="topbar-actions">
      <div className="global-search"><Search size={16}/><input placeholder="Search orders, members, tasks…" aria-label="Search"/><kbd>⌘ K</kbd></div>
      <div className={`connection-pill ${online ? "online" : "offline"}`}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{online ? "Connected" : "Offline"}</span></div>
      <div className="language-select"><Languages size={16}/><select value={language} onChange={e=>setLanguage(e.target.value)} aria-label="Language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select><ChevronDown size={13}/></div>
      <button className="topbar-create-account" onClick={onCreateAccount}><UserPlus size={15}/>Create account</button>
      <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18}/><i/></button>
      <button className="profile-chip"><span className="avatar">{user?.full_name?.split(" ").map(x=>x[0]).slice(0,2).join("") || "US"}</span><span><strong>{user?.full_name || "User"}</strong><small>Group workspace</small></span><ChevronDown size={14}/></button>
    </div>
  </header>;
}
