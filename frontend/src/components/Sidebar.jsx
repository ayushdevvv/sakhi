import React from "react";
import {
  LayoutDashboard, ShoppingBag, Users, WandSparkles, Siren, ClipboardCheck,
  Wallet, Package, ChartNoAxesCombined, Settings, ChevronRight,
  HeartHandshake, Leaf, ArrowLeftRight, UsersRound, BrainCircuit, Truck
} from "lucide-react";

const items = [
  { key: "overview", label: "Overview", icon: LayoutDashboard, section: "WORKSPACE" },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "members", label: "Members", icon: Users },
  { key: "allocation", label: "Smart allocation", icon: WandSparkles },
  { key: "rescue", label: "AI rescue center", icon: Siren, alert: true },
  { key: "quality", label: "Quality check", icon: ClipboardCheck },
  { key: "earnings", label: "Earnings & payments", icon: Wallet },
  { key: "inventory", label: "Materials & stock", icon: Package, section: "OPERATIONS" },
  { key: "templates", label: "Production templates", icon: Leaf },
  { key: "suppliers", label: "Supplier network", icon: Truck },
  { key: "agents", label: "Agent Studio", icon: BrainCircuit, section: "INTELLIGENCE" },
  { key: "reports", label: "Reports & insights", icon: ChartNoAxesCombined },
  { key: "community", label: "Community & hiring", icon: UsersRound, section: "NETWORK" },
  { key: "settings", label: "Settings & data", icon: Settings, section: "ADMINISTRATION" },
];

export default function Sidebar({ active, onNavigate, user, onSwitchWorkspace }) {
  return <aside className="sidebar">
    <div className="brand-lockup">
      <div className="brand-mark"><HeartHandshake size={22} strokeWidth={2.2}/></div>
      <div><div className="brand-name">SakhiSarthi<span>®</span></div><div className="brand-caption">WORK · TRUST · GROWTH</div></div>
      <button className="icon-button sidebar-toggle" aria-label="Collapse menu"><span>☰</span></button>
    </div>
    <div className="workspace-switch">
      <div className="workspace-icon"><Leaf size={17}/></div>
      <div className="workspace-copy"><small>YOUR WORKSPACE</small><strong>Your SakhiSarthi workspace</strong></div>
      <ChevronRight size={15}/>
    </div>
    <nav className="nav-list">
      {items.map((item) => <React.Fragment key={item.key}>
        {item.section && <div className="nav-section">{item.section}</div>}
        <button className={`nav-item ${active === item.key ? "active" : ""}`} onClick={() => onNavigate(item.key)}>
          <item.icon size={18} strokeWidth={1.8}/><span>{item.label}</span>
          {item.alert && <i className="nav-alert">1</i>}
        </button>
      </React.Fragment>)}
    </nav>
    <div className="sidebar-bottom">
      <button className="workspace-return-button" onClick={onSwitchWorkspace}><ArrowLeftRight size={16}/><span>Switch workspace</span><ChevronRight size={15}/></button>
      <div className="sidebar-user"><div className="avatar avatar-dark">{user?.full_name?.split(" ").map(x=>x[0]).slice(0,2).join("") || "US"}</div><div className="user-copy"><strong>{user?.full_name || "Group leader"}</strong><small>{user?.role?.replaceAll("_", " ") || "Leader"}</small></div></div>
    </div>
  </aside>;
}
