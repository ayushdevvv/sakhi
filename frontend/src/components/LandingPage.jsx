import React from "react";
import {
  ArrowRight, ArrowUpRight, Building2, HandHeart, HeartHandshake,
  Network, ShoppingBag, Sparkles, ShieldCheck, Languages, Wifi
} from "lucide-react";

const roles = [
  {
    key: "leader",
    title: "SHG Leader",
    description: "Coordinate orders, members and production.",
    action: "Join as a leader",
    icon: Building2,
    tone: "forest",
  },
  {
    key: "member",
    title: "Independent worker",
    description: "Build a profile, show your work and find opportunities.",
    action: "Join as a worker",
    icon: HandHeart,
    tone: "sage",
  },
  {
    key: "buyer",
    title: "Buyer",
    description: "Follow orders, quality and fulfilment.",
    action: "Join as a buyer",
    icon: ShoppingBag,
    tone: "sand",
  },
  {
    key: "federation",
    title: "Federation / NGO",
    description: "Support groups and strengthen enterprises.",
    action: "Join as a partner",
    icon: Network,
    tone: "blue",
  },
];

export default function LandingPage({ onJoin, loadingRole, error, directEntry = true }) {
  return (
    <div className="public-landing">
      <header className="landing-nav">
        <a className="landing-brand" href="#home" aria-label="SakhiSarthi home">
          <span className="landing-brand-mark"><HeartHandshake size={22} strokeWidth={2.1}/></span>
          <span className="landing-brand-copy">
            <strong>SakhiSarthi</strong>
            <small>WORK · TRUST · GROWTH</small>
          </span>
        </a>
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#join-sakhisarthi">Who it serves</a>
        </nav>
        <div className="landing-nav-actions"><a className="landing-signin-link" href="/signin">Sign in</a><a className="landing-nav-cta" href="#join-sakhisarthi">Join SakhiSarthi <ArrowUpRight size={16}/></a></div>
      </header>

      <main id="home">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="landing-eyebrow"><span/> A SHARED WORKSPACE FOR WOMEN-LED ENTERPRISES</div>
            <h1>Good work deserves a system that <em>works.</em></h1>
            <p className="landing-lede">
              From the first buyer order to every member’s earnings, SakhiSarthi brings
              collective production into one clear, dependable workspace.
            </p>
            <div className="landing-promise-list">
              <span><ShieldCheck size={16}/> Fair work allocation</span>
              <span><Languages size={16}/> Local-language access</span>
              <span><Wifi size={16}/> Ready for low connectivity</span>
            </div>
            <a className="landing-primary-button" href="#join-sakhisarthi">
              Find your workspace <ArrowRight size={17}/>
            </a>
            <div className="landing-hero-note">Built around the people behind every order.</div>
          </div>

          <div className="landing-hero-visual">
            <div className="landing-photo-frame">
              <img src="/images/collective-workshop.jpg" alt="Women working together in a small production workshop" />
              <div className="landing-photo-shade"/>
              <div className="landing-photo-caption">
                <span className="caption-kicker">ONE SHARED WORKFLOW</span>
                <strong>Every contribution<br/>has a place.</strong>
                <span className="caption-line"><i/> Orders · Production · Earnings</span>
              </div>
            </div>
            <div className="landing-floating-note">
              <span className="floating-note-icon"><HeartHandshake size={18}/></span>
              <span><strong>Collective strength</strong><small>Clear work. Shared trust.</small></span>
            </div>
            <div className="landing-photo-index">01 <span/> 04</div>
          </div>
        </section>

        <section className="landing-join-section" id="join-sakhisarthi">
          <div className="landing-section-heading">
            <div>
              <div className="landing-eyebrow">YOUR WORKSPACE STARTS HERE</div>
              <h2>Join SakhiSarthi as</h2>
              <p>{directEntry ? "Choose your role and enter the right workspace." : "Create a new account or request partner access to get started."}</p>
            </div>
            <span className="landing-section-side-note">One platform.<br/>Many ways to grow.</span>
          </div>

          {error && <div className="landing-error" role="alert">{error}</div>}

          <div className="join-role-grid">
            {roles.map((role, index) => {
              const Icon = role.icon;
              const loading = loadingRole === role.key;
              return (
                <button
                  className={`join-role-card role-${role.tone}`}
                  key={role.key}
                  type="button"
                  onClick={() => onJoin(role.key)}
                  disabled={Boolean(loadingRole)}
                  aria-label={role.action}
                >
                  <span className="join-card-topline"><span>0{index + 1}</span><ArrowUpRight size={17}/></span>
                  <span className="join-role-icon"><Icon size={22} strokeWidth={1.8}/></span>
                  <span className="join-role-title">{role.title}</span>
                  <span className="join-role-description">{role.description}</span>
                  <span className="join-role-action">{loading ? "Opening your workspace…" : role.action}<ArrowRight size={16}/></span>
                </button>
              );
            })}
          </div>
          <div className="landing-trust-row" id="how-it-works">
            <span>ONE ORDER TO ONE CLEAR RECORD</span>
            <div><i/> Plan <b>→</b> Allocate <b>→</b> Produce <b>→</b> Verify <b>→</b> Earn</div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <a className="landing-brand landing-brand-footer" href="#home">
          <span className="landing-brand-mark"><HeartHandshake size={19}/></span>
          <span className="landing-brand-copy"><strong>SakhiSarthi</strong><small>WORK · TRUST · GROWTH</small></span>
        </a>
        <span>Collective work. Fair earnings.</span>
        <span>Made for India’s women-led enterprises</span>
      </footer>
    </div>
  );
}
