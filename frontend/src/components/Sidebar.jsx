import React, { useState } from "react";
import {
  LayoutDashboard, ShoppingBag, UsersRound, ClipboardList,
  ClipboardCheck, Wallet, HeartHandshake, LogOut, X
} from "lucide-react";

const items = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "members", label: "Members", icon: UsersRound },
  { key: "allocation", label: "Work allocation", icon: ClipboardList },
  { key: "quality", label: "Quality checks", icon: ClipboardCheck },
  { key: "earnings", label: "Earnings", icon: Wallet },
];

export default function Sidebar({ active, onNavigate, user, onSwitchWorkspace, mobileOpen = false, onClose }) {
  const [expanded, setExpanded] = useState(true);
  const navigate = key => {
    onNavigate(key);
    onClose?.();
  };
  return <>
    {mobileOpen && <button type="button" className="sidebar-scrim" onClick={onClose} aria-label="Close navigation"/>}
    <aside className={`sidebar ${mobileOpen ? "sidebar-mobile-open" : ""} ${expanded ? "" : "sidebar-collapsed"}`}>
      <div className="brand-lockup">
        <div className="brand-mark" aria-label="SakhiSarthi"><span>SS</span></div>
        <div className="brand-text"><div className="brand-name">SakhiSarthi</div><div className="brand-caption">WORK · TRUST · GROWTH</div></div>
        <button className="icon-button sidebar-toggle" type="button" onClick={() => { if (window.matchMedia("(max-width: 920px)").matches) onClose?.(); else setExpanded(value => !value); }} aria-label="Toggle navigation">
          {mobileOpen ? <X size={19}/> : <span className="sidebar-toggle-lines">☰</span>}
        </button>
      </div>
      <div className="workspace-switch">
        <div className="workspace-icon"><HeartHandshake size={17}/></div>
        <div className="workspace-copy"><small>YOUR GROUP</small><strong>{user?.organization_name || user?.group_name || "SHG workspace"}</strong></div>
      </div>
      <nav className="nav-list" aria-label="Main workspace navigation">
        {items.map(item => <button type="button" key={item.key} className={`nav-item ${active === item.key ? "active" : ""}`} onClick={() => navigate(item.key)}>
          <item.icon size={19} strokeWidth={1.9}/><span>{item.label}</span>
        </button>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="workspace-return-button" type="button" onClick={onSwitchWorkspace}><LogOut size={16}/><span>Sign out</span></button>
        <div className="sidebar-user">
          <div className="avatar avatar-dark">{user?.full_name?.split(" ").map(x => x[0]).slice(0, 2).join("") || "SS"}</div>
          <div className="user-copy"><strong>{user?.full_name || "Group leader"}</strong><small>{user?.role?.replaceAll("_", " ") || "Leader"}</small></div>
        </div>
      </div>
    </aside>
  </>;
}
