import React from "react";
import { Languages, Wifi, WifiOff, Menu, LogOut, Sun, Moon } from "lucide-react";

const SECTION_TITLES = {
  overview: ["Group overview", "समूह का अवलोकन", "ಗುಂಪಿನ ಅವಲೋಕನ"],
  orders: ["Orders", "ऑर्डर", "ಆದೇಶಗಳು"],
  "order-intelligence": ["Order Intelligence", "ऑर्डर की जानकारी", "ಆರ್ಡರ್ ಮಾಹಿತಿ"], costing: ["Costing & Pricing", "लागत और मूल्य", "ವೆಚ್ಚ ಮತ್ತು ಬೆಲೆ"], members: ["Members", "सदस्य", "ಸದಸ್ಯರು"],
  allocation: ["FairWork · Allocation", "न्यायसंगत काम आवंटन", "ನ್ಯಾಯಯುತ ಕೆಲಸ ಹಂಚಿಕೆ"],
  rescue: ["Production Coordinator", "उत्पादन समन्वय", "ಉತ್ಪಾದನಾ ಸಂಯೋಜನೆ"],
  inventory: ["Materials & stock", "सामग्री और स्टॉक", "ಸಾಮಗ್ರಿ ಮತ್ತು ಸ್ಟಾಕ್"],
  templates: ["Production templates", "उत्पादन टेम्पलेट", "ಉತ್ಪಾದನಾ ಟೆಂಪ್ಲೇಟ್‌ಗಳು"],
  suppliers: ["Supplier network", "आपूर्तिकर्ता नेटवर्क", "ಪೂರೈಕೆದಾರರ ಜಾಲ"],
  quality: ["Quality Copilot", "गुणवत्ता सहायक", "ಗುಣಮಟ್ಟ ಸಹಾಯಕ"],
  earnings: ["Earnings & Settlement", "कमाई और भुगतान", "ಗಳಿಕೆ ಮತ್ತು ಪಾವತಿ"], community: ["Community", "समुदाय", "ಸಮುದಾಯ"],
  reports: ["Reports & insights", "रिपोर्ट और जानकारी", "ವರದಿಗಳು ಮತ್ತು ಒಳನೋಟಗಳು"],
  intelligence: ["Sakhi workflows", "सखी कार्यप्रवाह", "ಸಖಿ ಕಾರ್ಯಪ್ರವಾಹಗಳು"],
};

export default function Topbar({ user, language, setLanguage, online, onSignOut, onMenuToggle, active = "overview", theme = "light", setTheme }) {
  const groupName = user?.group_name || user?.organization_name || "YOUR SELF HELP GROUP";
  const titleSet = SECTION_TITLES[active] || SECTION_TITLES.overview;
  const workspaceTitle = language === "hi" ? titleSet[1] : language === "kn" ? titleSet[2] : titleSet[0];
  const status = online
    ? (language === "hi" ? "ऑनलाइन" : language === "kn" ? "ಆನ್‌ಲೈನ್" : "Online")
    : (language === "hi" ? "ऑफ़लाइन" : language === "kn" ? "ಆಫ್‌ಲೈನ್" : "Offline");
  return <header className="topbar">
    <button className="icon-button topbar-menu-button" type="button" onClick={onMenuToggle} aria-label="Open navigation"><Menu size={20}/></button>
    <div className="topbar-context"><small>{groupName}</small><strong>{workspaceTitle}</strong></div>
    <div className="topbar-actions">
      <div className={`connection-pill ${online ? "online" : "offline"}`}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{status}</span></div>
      <button type="button" className="theme-toggle-button" onClick={() => setTheme?.(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>{theme === "dark" ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === "dark" ? "Light" : "Dark"}</span></button>
      <label className="language-select"><Languages size={17}/><span className="language-select-label">Language</span><select value={language} onChange={e => setLanguage(e.target.value)} aria-label="Choose language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></label>
      <div className="profile-chip"><span className="avatar">{user?.full_name?.split(" ").map(x => x[0]).slice(0, 2).join("") || "SS"}</span><span><strong>{user?.full_name || "User"}</strong><small>{user?.role === "member" ? "SHG member" : "Group leader"}</small></span></div>
      <button className="icon-button topbar-signout" type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={17}/></button>
    </div>
  </header>;
}
