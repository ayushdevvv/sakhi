import React, { useState } from "react";
import {
  LayoutDashboard, ShoppingBag, UsersRound, ClipboardList, Activity,
  ClipboardCheck, Wallet, HeartHandshake, LogOut, X, Package, Layers3,
  Truck, Users, ChartNoAxesCombined, Workflow, ScanSearch, Calculator, Scale, ClipboardCheck as QualityIcon, WalletCards, Route
} from "lucide-react";

const groups = [
  { label: "WORKSPACE", items: [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "orders", label: "Orders", icon: ShoppingBag },
    { key: "order-intelligence", label: "Order Intelligence", icon: ScanSearch },
    { key: "costing", label: "Costing & Pricing", icon: Calculator },
    { key: "members", label: "Members", icon: UsersRound },
    { key: "allocation", label: "FairWork · Allocation", icon: Scale },
    { key: "rescue", label: "Production Coordinator", icon: Route, accent: true },
    { key: "quality", label: "Quality Copilot", icon: QualityIcon },
    { key: "earnings", label: "Earnings & Settlement", icon: WalletCards },
  ]},
  { label: "ENTERPRISE", items: [
    { key: "inventory", label: "Materials & stock", icon: Package },
    { key: "templates", label: "Production templates", icon: Layers3 },
    { key: "suppliers", label: "Supplier network", icon: Truck },
    { key: "community", label: "Community", icon: Users },
    { key: "reports", label: "Reports & insights", icon: ChartNoAxesCombined },
    { key: "intelligence", label: "Guided business checks", icon: Workflow },
  ]},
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
        <div className="brand-text"><div className="brand-name">SakhiSarthi</div><div className="brand-hindi">सखी सारथी</div><div className="brand-caption">WORK · TRUST · GROWTH</div></div>
        <button className="icon-button sidebar-toggle" type="button" onClick={() => { if (window.matchMedia("(max-width: 920px)").matches) onClose?.(); else setExpanded(value => !value); }} aria-label="Toggle navigation">
          {mobileOpen ? <X size={19}/> : <span className="sidebar-toggle-lines">☰</span>}
        </button>
      </div>
      <div className="workspace-switch">
        <div className="workspace-icon"><HeartHandshake size={17}/></div>
        <div className="workspace-copy"><small>YOUR GROUP</small><strong>{user?.organization_name || user?.group_name || "SHG workspace"}</strong></div>
      </div>
      <nav className="nav-list" aria-label="Main workspace navigation">
        {groups.map(group => <div className="nav-group" key={group.label}>
          <div className="nav-section">{group.label}</div>
          {group.items.map(item => <button type="button" key={item.key} className={`nav-item ${active === item.key ? "active" : ""} ${item.accent ? "nav-item-accent" : ""}`} onClick={() => navigate(item.key)} title={item.label}>
            <item.icon size={19} strokeWidth={1.9}/><span>{item.label}</span>{item.accent && <i className="nav-item-live-dot" aria-hidden="true"/>}
          </button>)}
        </div>)}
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
