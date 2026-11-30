import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowUpRight, BriefcaseBusiness, CheckCircle2, ChevronRight,
  CircleDollarSign, ExternalLink, FilePlus2, Filter, Handshake, Link2,
  LoaderCircle, MapPin, Plus, RefreshCw, Search, ShieldCheck, Sparkles,
  UsersRound, Wallet, X, UserRound, Eye, EyeOff, Send, ClipboardList, Clock3,
  Check, Ban
} from "lucide-react";
import { api, money } from "../lib/api.js";

const TABS = [
  { id: "feed", label: "Community feed", icon: UsersRound },
  { id: "workers", label: "Find workers", icon: BriefcaseBusiness },
  { id: "applications", label: "Applications", icon: ClipboardList },
  { id: "profile", label: "My profile", icon: UserRound },
  { id: "passbook", label: "Passbook", icon: Wallet },
];

const dateLabel = value => value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Just now";
const roleLabel = role => role === "leader" ? "SHG leader" : role === "member" ? "Independent worker" : role?.replaceAll("_", " ") || "Community member";

function EmptyPanel({ icon: Icon, title, text, action, onAction }) {
  return <div className="community-empty"><span className="community-empty-icon"><Icon size={23}/></span><strong>{title}</strong><p>{text}</p>{action && <button className="community-primary" onClick={onAction}>{action}<ArrowUpRight size={15}/></button>}</div>;
}

function StatCard({ icon: Icon, label, value, note }) {
  return <div className="community-stat"><span className="community-stat-icon"><Icon size={18}/></span><span className="community-stat-label">{label}</span><strong>{value}</strong><small>{note}</small></div>;
}

export default function CommunityPage({ user, notify, onBack }) {
  const [tab, setTab] = useState("feed");
  const [feed, setFeed] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [profile, setProfile] = useState(null);
  const [passbook, setPassbook] = useState(null);
  const [applications, setApplications] = useState({ incoming: [], outgoing: [] });
  const [applyPost, setApplyPost] = useState(null);
  const [applyMessage, setApplyMessage] = useState("");
  const [applicationSaving, setApplicationSaving] = useState(false);
  const [applicationActionId, setApplicationActionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [postOpen, setPostOpen] = useState(false);
  const [postSaving, setPostSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [postForm, setPostForm] = useState({ post_type: "work_showcase", title: "", body: "", skills: "", work_sample_url: "" });
  const [profileForm, setProfileForm] = useState({ full_name: "", bio: "", city: "", state: "", skills: "", available_for_work: false, profile_visible: true, sample_title: "", sample_url: "" });

  const refresh = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const results = await Promise.allSettled([
        api("/community/feed"), api("/community/workers"), api("/community/profile"), api("/community/passbook"), api("/community/applications"),
      ]);
      const [feedResult, workerResult, profileResult, passbookResult, applicationResult] = results;
      if (feedResult.status === "fulfilled") setFeed(Array.isArray(feedResult.value) ? feedResult.value : []);
      if (workerResult.status === "fulfilled") setWorkers(Array.isArray(workerResult.value) ? workerResult.value : []);
      if (profileResult.status === "fulfilled") {
        const profileData = profileResult.value && typeof profileResult.value === "object" ? profileResult.value : {};
        setProfile(profileData);
        setProfileForm({
          full_name: profileData.full_name || user?.full_name || "", bio: profileData.bio || "",
          city: profileData.city || "", state: profileData.state || "",
          skills: (Array.isArray(profileData.skills) ? profileData.skills : []).join(", "),
          available_for_work: Boolean(profileData.available_for_work),
          profile_visible: profileData.profile_visible !== false,
          sample_title: "", sample_url: "",
        });
      }
      if (passbookResult.status === "fulfilled") setPassbook(passbookResult.value && typeof passbookResult.value === "object" ? passbookResult.value : {});
      if (applicationResult.status === "fulfilled") setApplications({
        incoming: Array.isArray(applicationResult.value?.incoming) ? applicationResult.value.incoming : [],
        outgoing: Array.isArray(applicationResult.value?.outgoing) ? applicationResult.value.outgoing : [],
      });
      const failures = results.filter(item => item.status === "rejected");
      if (failures.length === results.length) {
        const message = failures[0]?.reason?.message || "Community data could not be loaded.";
        setPageError(message);
        notify?.(message, "error");
      } else if (failures.length) {
        setPageError("Some community sections are temporarily unavailable. The sections that loaded are still usable.");
        notify?.("Some community sections could not be refreshed. You can continue with the sections that loaded.", "warning");
      }
    } finally {
      setLoading(false);
    }
  }, [notify, user?.full_name]);

  useEffect(() => { refresh(); }, [refresh]);

  const filteredWorkers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return workers;
    return workers.filter(person => [person.full_name, person.bio, person.city, person.state, ...(person.skills || [])].filter(Boolean).join(" ").toLowerCase().includes(query));
  }, [workers, search]);

  const createPost = async event => {
    event.preventDefault();
    setPostSaving(true);
    try {
      await api("/community/posts", {
        method: "POST",
        body: JSON.stringify({
          ...postForm,
          title: postForm.title.trim(), body: postForm.body.trim(),
          skills: postForm.skills.split(",").map(item => item.trim()).filter(Boolean),
          work_sample_url: postForm.work_sample_url.trim() || null,
        }),
      });
      setPostOpen(false);
      setPostForm({ post_type: "work_showcase", title: "", body: "", skills: "", work_sample_url: "" });
      notify?.("Your post is live in the SakhiSarthi community.", "success");
      await refresh();
    } catch (error) {
      notify?.(error.message || "Your post could not be published.", "error");
    } finally {
      setPostSaving(false);
    }
  };

  const saveProfile = async event => {
    event.preventDefault();
    setProfileSaving(true);
    try {
      const samples = [...(profile?.work_samples || [])];
      if (profileForm.sample_title.trim() || profileForm.sample_url.trim()) {
        if (!profileForm.sample_title.trim() || !profileForm.sample_url.trim()) {
          throw new Error("Add both a title and a link for your work sample.");
        }
        samples.push({ title: profileForm.sample_title.trim(), url: profileForm.sample_url.trim(), description: "" });
      }
      const result = await api("/community/profile", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: profileForm.full_name.trim(), bio: profileForm.bio.trim() || null,
          city: profileForm.city.trim() || null, state: profileForm.state.trim() || null,
          skills: profileForm.skills.split(",").map(item => item.trim()).filter(Boolean),
          work_samples: samples, available_for_work: profileForm.available_for_work,
          profile_visible: profileForm.profile_visible,
        }),
      });
      setProfile(result);
      setProfileForm(current => ({ ...current, sample_title: "", sample_url: "" }));
      notify?.("Your community profile has been updated.", "success");
      await refresh();
    } catch (error) {
      notify?.(error.message || "Profile update failed.", "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const removeSample = async index => {
    const samples = (profile?.work_samples || []).filter((_, i) => i !== index);
    try {
      const result = await api("/community/profile", { method: "PATCH", body: JSON.stringify({ work_samples: samples }) });
      setProfile(result);
      notify?.("Work sample removed.", "success");
      await refresh();
    } catch (error) { notify?.(error.message, "error"); }
  };

  const openPost = kind => {
    setPostForm(current => ({ ...current, post_type: kind }));
    setPostOpen(true);
  };

  const postLabel = type => type === "hiring" ? "Hiring" : type === "available_for_work" ? "Available for work" : "Work showcase";
  const applicationStatus = status => ({ submitted: "Submitted", reviewing: "Under review", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" }[status] || status);
  const outgoingForPost = postId => applications.outgoing.find(item => item.post_id === postId);

  const applyToPost = async event => {
    event.preventDefault();
    if (!applyPost) return;
    setApplicationSaving(true);
    try {
      await api(`/community/posts/${applyPost.id}/apply`, { method: "POST", body: JSON.stringify({ message: applyMessage.trim() || null }) });
      setApplyPost(null);
      setApplyMessage("");
      notify?.("Your application has been submitted.", "success");
      await refresh();
    } catch (error) { notify?.(error.message || "Your application could not be submitted.", "error"); }
    finally { setApplicationSaving(false); }
  };

  const updateApplication = async (applicationId, status) => {
    setApplicationActionId(applicationId);
    try {
      await api(`/community/applications/${applicationId}`, { method: "PATCH", body: JSON.stringify({ status }) });
      notify?.(status === "withdrawn" ? "Application withdrawn." : `Application marked ${applicationStatus(status).toLowerCase()}.`, "success");
      await refresh();
    } catch (error) { notify?.(error.message || "Application update failed.", "error"); }
    finally { setApplicationActionId(""); }
  };

  return <div className="community-page">
    <header className="community-topbar">
      <div className="community-brand-lockup">
        <span className="community-brand-icon"><Handshake size={20}/></span>
        <span><strong>SakhiSarthi</strong><small>COMMUNITY NETWORK</small></span>
      </div>
      <div className="community-topbar-right">
        {onBack && <button className="community-quiet-button" onClick={onBack}><ArrowLeft size={15}/> Back to workspace</button>}
        <span className="community-user-chip"><span>{(user?.full_name || "S").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span>{user?.full_name || "Your account"}</span>
      </div>
    </header>

    <main className="community-main">
      <section className="community-hero">
        <div>
          <div className="community-eyebrow"><span/> WORK · SKILLS · OPPORTUNITY</div>
          <h1>Good work finds<br/><em>its people.</em></h1>
          <p>Show what you make, discover skilled workers, share hiring needs and keep your work history in one trusted place.</p>
          <div className="community-hero-actions">
            <button className="community-primary" onClick={() => openPost("work_showcase")}><Plus size={16}/> Create a post</button>
            <button className="community-outline" onClick={() => setTab("profile")}>Build your profile <ChevronRight size={16}/></button>
          </div>
        </div>
        <div className="community-hero-aside">
          <span className="community-aside-mark"><Sparkles size={21}/></span>
          <strong>A real community,<br/>built one profile at a time.</strong>
          <p>Only member-submitted profiles, posts and verified work records appear here. New accounts start with an empty profile.</p>
          <div className="community-aside-line"><ShieldCheck size={15}/> Your contact details stay private</div>
        </div>
      </section>

      <section className="community-stats-grid">
        <StatCard icon={UsersRound} label="Community profiles" value={loading ? "—" : workers.length} note="People who have joined"/>
        <StatCard icon={BriefcaseBusiness} label="Open to work" value={loading ? "—" : workers.filter(person => person.available_for_work).length} note="Self-declared availability"/>
        <StatCard icon={FilePlus2} label="Community posts" value={loading ? "—" : feed.length} note="Latest published posts"/>
        <StatCard icon={CircleDollarSign} label="My recorded earnings" value={loading ? "—" : money(passbook?.total_earned_paise || 0)} note="From accepted work only"/>
      </section>

      <div className="community-layout">
        <aside className="community-side-nav">
          <span className="community-side-label">YOUR NETWORK</span>
          {TABS.map(item => <button key={item.id} className={`community-tab ${tab === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}><item.icon size={17}/>{item.label}<ChevronRight size={14}/></button>)}
          <div className="community-side-note"><ShieldCheck size={16}/><span>Community profiles are visible only to signed-in SakhiSarthi users.</span></div>
        </aside>

        <section className="community-content-panel">
          {pageError && <div className="community-error"><span>{pageError}</span><button onClick={refresh}><RefreshCw size={14}/> Retry</button></div>}
          {tab === "feed" && <>
            <div className="community-section-heading"><div><span className="community-section-kicker">THE COMMUNITY</span><h2>What people are sharing</h2><p>Work updates, showcases and opportunities from members.</p></div><button className="community-outline" onClick={refresh} disabled={loading}><RefreshCw size={15} className={loading ? "spin-animation" : ""}/> Refresh</button></div>
            <div className="community-compose" onClick={() => openPost("work_showcase")} role="button" tabIndex={0} onKeyDown={event => event.key === "Enter" && openPost("work_showcase")}><span className="community-compose-avatar">{(user?.full_name || "S").slice(0, 1).toUpperCase()}</span><span>Share a finished product, your skills or a work opportunity…</span><button><Plus size={15}/> Post</button></div>
            {loading && !feed.length ? <div className="community-loading"><span className="spinner-ring"/><strong>Loading community posts</strong><small>Getting the latest updates…</small></div> : feed.length === 0 ? <EmptyPanel icon={UsersRound} title="The community is just getting started" text="There are no posts yet. Be the first to share your work, say you are open to opportunities or post a hiring need." action="Create the first post" onAction={() => openPost("work_showcase")}/> : <div className="community-feed-list">{feed.map(post => <article className="community-post-card" key={post.id}>
              <div className="community-post-head"><span className="community-post-avatar">{post.author.full_name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span><div className="community-post-author"><strong>{post.author.full_name}</strong><small>{roleLabel(post.author.role)}{post.author.city ? ` · ${post.author.city}` : ""} · {dateLabel(post.created_at)}</small></div><span className={`community-post-type type-${post.post_type}`}>{postLabel(post.post_type)}</span></div>
              <h3>{post.title}</h3><p>{post.body}</p>
              {!!post.skills?.length && <div className="community-skill-list">{post.skills.map(skill => <span key={skill}>{skill}</span>)}</div>}
              {post.work_sample_url && <a className="community-post-link" href={post.work_sample_url} target="_blank" rel="noreferrer">View work sample <ExternalLink size={14}/></a>}
              {post.post_type === "hiring" && <div className="community-hiring-action">{post.author.id === user?.id ? <span className="community-application-note">Your hiring post · {applications.incoming.filter(item => item.post_id === post.id).length} responses</span> : outgoingForPost(post.id) ? <span className="community-application-status">{applicationStatus(outgoingForPost(post.id).status)}</span> : <button className="community-primary" onClick={() => { setApplyPost(post); setApplyMessage(""); }}><Send size={15}/> Apply to this opportunity</button>}</div>}
            </article>)}</div>}
          </>}

          {tab === "workers" && <>
            <div className="community-section-heading"><div><span className="community-section-kicker">PEOPLE & SKILLS</span><h2>Find workers and collaborators</h2><p>Search member-submitted profiles. Contact details are not displayed publicly.</p></div></div>
            <div className="community-search"><Search size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, skill or location"/><Filter size={15}/></div>
            {loading ? <div className="community-loading"><span className="spinner-ring"/><strong>Finding community profiles</strong></div> : filteredWorkers.length === 0 ? <EmptyPanel icon={Search} title="No matching profiles" text={search ? "Try a different skill, name or location." : "No public profiles are available yet. Complete your profile and choose to make it visible to join the directory."} action={!search ? "Set up my profile" : null} onAction={() => setTab("profile")}/> : <div className="community-worker-grid">{filteredWorkers.map(person => <article className="community-worker-card" key={person.id}>
              <div className="community-worker-top"><span className="community-worker-avatar">{person.full_name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span><span className={person.available_for_work ? "availability-open" : "availability-notice"}>{person.available_for_work ? "Open to work" : "Profile"}</span></div>
              <h3>{person.full_name}</h3><small>{roleLabel(person.role)}</small>
              {(person.city || person.state) && <div className="community-worker-location"><MapPin size={13}/>{[person.city, person.state].filter(Boolean).join(", ")}</div>}
              <p>{person.bio || "This member has not added a bio yet."}</p>
              <div className="community-skill-list">{(person.skills || []).slice(0, 5).map(skill => <span key={skill}>{skill}</span>)}</div>
              {!!person.work_samples?.length && <a className="community-post-link" href={person.work_samples[0].url} target="_blank" rel="noreferrer">View portfolio <ExternalLink size={14}/></a>}
            </article>)}</div>}
          </>}

          {tab === "applications" && <>
            <div className="community-section-heading"><div><span className="community-section-kicker">HIRING & COLLABORATION</span><h2>Applications</h2><p>Track opportunities you have applied for and responses to your own hiring posts.</p></div><button className="community-outline" onClick={refresh} disabled={loading}><RefreshCw size={15} className={loading ? "spin-animation" : ""}/> Refresh</button></div>
            {loading && !applications.incoming.length && !applications.outgoing.length ? <div className="community-loading"><span className="spinner-ring"/><strong>Loading applications</strong></div> : <div className="community-application-columns">
              <section className="community-application-group"><div className="community-application-title"><div><h3>Applications received</h3><p>People who responded to your hiring posts.</p></div><span>{applications.incoming.length}</span></div>
                {!applications.incoming.length ? <EmptyPanel icon={ClipboardList} title="No applications received" text="When someone applies to one of your hiring posts, their application will appear here."/> : applications.incoming.map(item => <article className="community-application-card" key={item.id}><div className="community-application-card-head"><strong>{item.applicant.full_name}</strong><span className={`community-application-status status-${item.status}`}>{applicationStatus(item.status)}</span></div><small>Applied for: {item.title} · {dateLabel(item.created_at)}</small><p>{item.message || "No note added by the applicant."}</p>{!['accepted','declined','withdrawn'].includes(item.status) && <div className="community-application-actions"><button disabled={applicationActionId === item.id} onClick={() => updateApplication(item.id, "reviewing")}><Clock3 size={14}/> Review</button><button className="accept" disabled={applicationActionId === item.id} onClick={() => updateApplication(item.id, "accepted")}><Check size={14}/> Accept</button><button className="decline" disabled={applicationActionId === item.id} onClick={() => updateApplication(item.id, "declined")}><Ban size={14}/> Decline</button></div>}</article>)}
              </section>
              <section className="community-application-group"><div className="community-application-title"><div><h3>My applications</h3><p>Opportunities you have responded to.</p></div><span>{applications.outgoing.length}</span></div>
                {!applications.outgoing.length ? <EmptyPanel icon={BriefcaseBusiness} title="No applications yet" text="Apply to a hiring post from the community feed. Your application history will be saved here."/> : applications.outgoing.map(item => <article className="community-application-card" key={item.id}><div className="community-application-card-head"><strong>{item.title}</strong><span className={`community-application-status status-${item.status}`}>{applicationStatus(item.status)}</span></div><small>Submitted {dateLabel(item.created_at)}</small><p>{item.message || "You submitted this application without an additional note."}</p>{!['accepted','declined','withdrawn'].includes(item.status) && <div className="community-application-actions"><button className="decline" disabled={applicationActionId === item.id} onClick={() => updateApplication(item.id, "withdrawn")}><Ban size={14}/> Withdraw application</button></div>}</article>)}
              </section>
            </div>}
          </>}

          {tab === "profile" && <>
            <div className="community-section-heading"><div><span className="community-section-kicker">YOUR PROFESSIONAL IDENTITY</span><h2>Build your worker profile</h2><p>Tell the community what you do and what kind of work you are open to.</p></div></div>
            {loading && !profile ? <div className="community-loading"><span className="spinner-ring"/><strong>Loading your profile</strong></div> : <form className="community-profile-form" onSubmit={saveProfile}>
              <div className="community-profile-preview"><span className="community-profile-avatar">{(profileForm.full_name || user?.full_name || "S").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span><div><strong>{profileForm.full_name || user?.full_name}</strong><small>{roleLabel(user?.role)}</small><span className="community-profile-privacy"><ShieldCheck size={13}/> Your email and phone are never shown in the community directory</span></div></div>
              <div className="community-form-grid">
                <label>Display name<input value={profileForm.full_name} onChange={event => setProfileForm(current => ({ ...current, full_name: event.target.value }))} required minLength={2} maxLength={160}/></label>
                <label>City<input value={profileForm.city} onChange={event => setProfileForm(current => ({ ...current, city: event.target.value }))} placeholder="Your city" maxLength={120}/></label>
                <label>State<input value={profileForm.state} onChange={event => setProfileForm(current => ({ ...current, state: event.target.value }))} placeholder="Your state" maxLength={100}/></label>
                <label className="community-form-span">About your work<textarea rows={4} value={profileForm.bio} onChange={event => setProfileForm(current => ({ ...current, bio: event.target.value }))} placeholder="Describe your experience, the products you make or the work you are proud of…" maxLength={1000}/></label>
                <label className="community-form-span">Skills <span className="field-optional">Separate with commas</span><input value={profileForm.skills} onChange={event => setProfileForm(current => ({ ...current, skills: event.target.value }))} placeholder="Stitching, tailoring, packaging, quality checks"/></label>
              </div>
              <div className="community-work-samples"><div><h3>Show your work</h3><p>Add links to a portfolio, product photos or a catalogue. Use links you are comfortable sharing.</p></div>
                {(profile?.work_samples || []).map((sample, index) => <div className="community-sample-row" key={`${sample.url}-${index}`}><span><Link2 size={15}/><strong>{sample.title}</strong><small>{sample.url}</small></span><a href={sample.url} target="_blank" rel="noreferrer" aria-label="Open sample"><ExternalLink size={14}/></a><button type="button" onClick={() => removeSample(index)} aria-label="Remove sample"><X size={14}/></button></div>)}
                <div className="community-form-grid sample-add-grid"><label>Work sample title<input value={profileForm.sample_title} onChange={event => setProfileForm(current => ({ ...current, sample_title: event.target.value }))} placeholder="e.g. Hand-embroidered tote bag" maxLength={120}/></label><label>Link to your work<input type="url" value={profileForm.sample_url} onChange={event => setProfileForm(current => ({ ...current, sample_url: event.target.value }))} placeholder="https://…"/></label></div>
              </div>
              <div className="community-profile-toggles"><label><input type="checkbox" checked={profileForm.available_for_work} onChange={event => setProfileForm(current => ({ ...current, available_for_work: event.target.checked }))}/><span><strong>I'm open to work</strong><small>Let hiring members know you are available for opportunities.</small></span></label><label><input type="checkbox" checked={profileForm.profile_visible} onChange={event => setProfileForm(current => ({ ...current, profile_visible: event.target.checked }))}/><span><strong>Show my profile in the community</strong><small>You can turn visibility off whenever you need.</small></span></label></div>
              <div className="community-form-footer"><span><ShieldCheck size={15}/> You control what the community can see.</span><button type="submit" className="community-primary" disabled={profileSaving}>{profileSaving ? <><span className="button-spinner"/> Saving…</> : <><CheckCircle2 size={16}/> Save profile</>}</button></div>
            </form>}
          </>}

          {tab === "passbook" && <>
            <div className="community-section-heading"><div><span className="community-section-kicker">YOUR EARNINGS RECORD</span><h2>My passbook</h2><p>Only accepted work and recorded payouts appear in this statement.</p></div><button className="community-outline" onClick={refresh} disabled={loading}><RefreshCw size={15} className={loading ? "spin-animation" : ""}/> Refresh</button></div>
            <div className="community-passbook-stats"><div><small>Total earned</small><strong>{loading ? "—" : money(passbook?.total_earned_paise || 0)}</strong></div><div><small>Paid out</small><strong>{loading ? "—" : money(passbook?.total_paid_paise || 0)}</strong></div><div><small>Pending payout</small><strong>{loading ? "—" : money(passbook?.pending_paise || 0)}</strong></div></div>
            {loading && !passbook ? <div className="community-loading"><span className="spinner-ring"/><strong>Loading your passbook</strong></div> : !(passbook?.entries || []).length ? <EmptyPanel icon={Wallet} title="Your passbook is empty" text="When work is completed, inspected and entered into the official ledger, the earning and payout records will appear here. No earnings have been assumed."/> : <div className="community-ledger-wrap"><table className="community-ledger"><thead><tr><th>ENTRY</th><th>DESCRIPTION</th><th>DATE</th><th>AMOUNT</th></tr></thead><tbody>{passbook.entries.map(entry => <tr key={entry.id}><td><span className={`community-ledger-type ${entry.type === "payout" ? "payout" : "earned"}`}>{entry.type.replaceAll("_", " ")}</span></td><td>{entry.description}</td><td>{dateLabel(entry.created_at)}</td><td className={entry.amount_paise < 0 ? "ledger-negative" : "ledger-positive"}>{money(entry.amount_paise)}</td></tr>)}</tbody></table></div>}
          </>}
        </section>
      </div>
    </main>

    {applyPost && <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setApplyPost(null)}><section className="community-post-modal" role="dialog" aria-modal="true" aria-labelledby="community-apply-title">
      <header><div><span className="community-section-kicker">HIRING OPPORTUNITY</span><h2 id="community-apply-title">Apply to {applyPost.title}</h2><p>Introduce yourself and share why this opportunity is a good fit.</p></div><button className="icon-button" onClick={() => setApplyPost(null)} aria-label="Close"><X size={18}/></button></header>
      <form onSubmit={applyToPost}><label>Message to the hiring member <span className="field-optional">Optional</span><textarea rows={5} maxLength={1200} value={applyMessage} onChange={event => setApplyMessage(event.target.value)} placeholder="Share your relevant experience, skills or availability…"/></label><div className="community-modal-actions"><button className="community-outline" type="button" onClick={() => setApplyPost(null)}>Cancel</button><button className="community-primary" type="submit" disabled={applicationSaving}>{applicationSaving ? <><span className="button-spinner"/> Submitting…</> : <>Submit application <Send size={15}/></>}</button></div></form>
    </section></div>}

    {postOpen && <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setPostOpen(false)}><section className="community-post-modal" role="dialog" aria-modal="true" aria-labelledby="community-post-title">
      <header><div><span className="community-section-kicker">COMMUNITY CONTRIBUTION</span><h2 id="community-post-title">Create a post</h2><p>Share something useful with the SakhiSarthi network.</p></div><button className="icon-button" onClick={() => setPostOpen(false)} aria-label="Close"><X size={18}/></button></header>
      <form onSubmit={createPost}>
        <label>Post type<select value={postForm.post_type} onChange={event => setPostForm(current => ({ ...current, post_type: event.target.value }))}><option value="work_showcase">Showcase my work</option><option value="available_for_work">Available for work</option><option value="hiring">I'm hiring</option></select></label>
        <label>Title<input required minLength={4} maxLength={180} value={postForm.title} onChange={event => setPostForm(current => ({ ...current, title: event.target.value }))} placeholder={postForm.post_type === "hiring" ? "What role or skill are you looking for?" : "Give your post a clear title"}/></label>
        <label>Details<textarea required minLength={8} maxLength={2400} rows={5} value={postForm.body} onChange={event => setPostForm(current => ({ ...current, body: event.target.value }))} placeholder="Share the details, quantities, skills, experience or opportunity…"/></label>
        <label>Skills <span className="field-optional">Optional · comma separated</span><input value={postForm.skills} onChange={event => setPostForm(current => ({ ...current, skills: event.target.value }))} placeholder="Stitching, packaging, design"/></label>
        <label>Work sample link <span className="field-optional">Optional</span><input type="url" value={postForm.work_sample_url} onChange={event => setPostForm(current => ({ ...current, work_sample_url: event.target.value }))} placeholder="https://…"/></label>
        <div className="community-modal-actions"><button className="community-outline" type="button" onClick={() => setPostOpen(false)}>Cancel</button><button className="community-primary" type="submit" disabled={postSaving}>{postSaving ? <><span className="button-spinner"/> Publishing…</> : <>Publish post <ArrowUpRight size={15}/></>}</button></div>
      </form>
    </section></div>}
  </div>;
}
