import React from "react";
import {
  LayoutDashboard, ShoppingBag, Users, WandSparkles, Siren, ClipboardCheck,
  Wallet, Package, ChartNoAxesCombined, Settings, Languages, ChevronRight,
  HeartHandshake, Leaf, CircleHelp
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
  { key: "reports", label: "Reports & insights", icon: ChartNoAxesCombined },
  { key: "settings", label: "Settings & data", icon: Settings, section: "ADMINISTRATION" },
];

export default function Sidebar({ active, onNavigate, user, onLogout, onMemberMode }) {
  return <aside className="sidebar">
    <div className="brand-lockup">
      <div className="brand-mark"><HeartHandshake size={22} strokeWidth={2.2}/></div>
      <div><div className="brand-name">Sangath<span>®</span></div><div className="brand-caption">WORK · TRUST · GROWTH</div></div>
      <button className="icon-button sidebar-toggle" aria-label="Collapse menu"><span>☰</span></button>
    </div>
    <div className="workspace-switch">
      <div className="workspace-icon"><Leaf size={17}/></div>
      <div className="workspace-copy"><small>WORKSPACE</small><strong>Udaan Mahila SHG</strong></div>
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
      <div className="demo-card"><div className="demo-spark"><WandSparkles size={18}/></div><div><strong>{user?.demo_mode ? "Demo workspace" : "Live workspace"}</strong><small>{user?.demo_mode ? "Synthetic sample records" : "Group operations"}</small></div><span className="demo-dot"/></div>
      {user?.demo_mode && <button className="member-switch" onClick={onMemberMode}><Users size={17}/><span>Preview member experience</span><ChevronRight size={16}/></button>}
      <div className="sidebar-user"><div className="avatar avatar-dark">{user?.full_name?.split(" ").map(x=>x[0]).slice(0,2).join("") || "US"}</div><div className="user-copy"><strong>{user?.full_name || "Group leader"}</strong><small>{user?.role?.replaceAll("_", " ") || "Leader"}</small></div><button onClick={onLogout} className="logout-link">Sign out</button></div>
    </div>
  </aside>;
}
