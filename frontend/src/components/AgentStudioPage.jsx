import React, { useEffect, useRef, useState } from "react";
import { Activity, BrainCircuit, CheckCircle2, Clock3, FileSearch, Mic, MicOff, Play, RefreshCw, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { api, money } from "../lib/api.js";
import { beginAudioCapture, transcribeWithAws } from "../lib/awsVoice.js";

const workflows = [
  ["full_order_review", "Full order and earnings review", "Review an order across pricing, capacity, delivery, quality and earnings."],
  ["order_intake", "Order Intelligence", "Extract a buyer request into a draft and identify missing details."],
  ["costing", "Costing & Pricing", "Calculate costs deterministically and explain pricing risks."],
  ["fairwork", "Fair Allocation", "Propose a capacity and skill aware task distribution."],
  ["production_rescue", "Production Coordination", "Assess delivery risk and recommend recovery options."],
  ["quality_review", "Quality Assurance", "Summarise checklist evidence for human inspection."],
  ["settlement_audit", "Earnings & Settlement", "Reconcile approved task quantities and agreed rates."],
];
const labels = {
  order_intelligence: "Order review", costing: "Costing review", fairwork: "Fair allocation",
  production: "Production coordination", quality: "Quality review", settlement: "Earnings review",
};
const pretty = value => String(value ?? "—").replaceAll("_", " ");

function ResultValue({ value }) {
  if (Array.isArray(value)) return <ul className="agent-result-value-list">{value.map((item, index) => <li key={index}>{typeof item === "object" && item !== null ? Object.entries(item).map(([key, part]) => `${pretty(key)}: ${String(part ?? "—")}`).join(" · ") : String(item)}</li>)}</ul>;
  if (value && typeof value === "object") return <dl className="agent-result-value-details">{Object.entries(value).map(([key, part]) => <div key={key}><dt>{pretty(key)}</dt><dd>{part && typeof part === "object" ? Array.isArray(part) ? part.join(", ") : Object.values(part).filter(Boolean).join(" · ") : String(part ?? "—")}</dd></div>)}</dl>;
  return <strong>{pretty(value)}</strong>;
}

export default function AgentStudioPage({ notify, initialWorkflow = "full_order_review" }) {
  const [catalog, setCatalog] = useState(null);
  const [orders, setOrders] = useState([]);
  const [runs, setRuns] = useState([]);
  const [workflow, setWorkflow] = useState(initialWorkflow);
  const [orderId, setOrderId] = useState("");
  const [requestText, setRequestText] = useState("");
  const [orderFile, setOrderFile] = useState(null);
  const [voiceLanguage, setVoiceLanguage] = useState("hi-IN");
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscribing, setVoiceTranscribing] = useState(false);
  const audioCaptureRef = useRef(null);
  const [days, setDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [selectedRun, setSelectedRun] = useState(null);
  const [showExample, setShowExample] = useState(true);
  const [sampleCalculated, setSampleCalculated] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([api("/agents/catalog"), api("/orders"), api("/agents/runs")]);
      const [catalogResult, ordersResult, runsResult] = results;
      if (catalogResult.status === "fulfilled") setCatalog(catalogResult.value && typeof catalogResult.value === "object" ? catalogResult.value : {});
      else notify(catalogResult.reason?.message || "Workflow information is temporarily unavailable.", "error");
      if (ordersResult.status === "fulfilled") setOrders(Array.isArray(ordersResult.value) ? ordersResult.value : []);
      else notify("Orders could not be refreshed. You can still review available workflow guidance.", "warning");
      if (runsResult.status === "fulfilled") setRuns(Array.isArray(runsResult.value) ? runsResult.value : []);
      else notify("Previous workflow history is unavailable right now.", "warning");
    } catch (error) {
      notify(error?.message || "Guided workflows could not be refreshed.", "error");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    setWorkflow(initialWorkflow);
  }, [initialWorkflow]);

  useEffect(() => {
    refresh();
    return () => { try { audioCaptureRef.current?.stop(); } catch { /* already stopped */ } };
  }, []);

  const toggleVoiceInput = async () => {
    if (voiceListening && audioCaptureRef.current) {
      const capture = audioCaptureRef.current; audioCaptureRef.current = null;
      setVoiceListening(false); setVoiceTranscribing(true); capture.stop();
      try {
        const blob = await capture.blobPromise;
        const transcript = await transcribeWithAws(blob, voiceLanguage);
        setRequestText(previous => previous ? `${previous.trim()} ${transcript}` : transcript);
        notify("Voice note captured. Review every quantity, date and specification before continuing.", "success");
      } catch (error) { notify(error.message, "error"); }
      finally { setVoiceTranscribing(false); }
      return;
    }
    try {
      const capture = await beginAudioCapture(); audioCaptureRef.current = capture;
      setVoiceListening(true);
      notify("Recording through your microphone. Stop when the buyer request is complete to turn it into editable text.", "info");
    } catch (error) { notify(error.message, "error"); }
  };

  const run = async event => {
    event.preventDefault();
    if (workflow === "costing" && !orderId && orders.length === 0) {
      setShowExample(true);
      setSampleCalculated(true);
      setResult(null);
      setSelectedRun(null);
      return;
    }
    if (["full_order_review", "costing", "fairwork", "production_rescue", "quality_review", "settlement_audit"].includes(workflow) && !orderId) {
      notify("Select one of your recorded orders before continuing. Sample order details are never invented.", "warning"); return;
    }
    if (["full_order_review", "fairwork", "production_rescue"].includes(workflow) && !days) { notify("Choose the planning window before running capacity or recovery analysis.", "warning"); return; }
    setRunning(true); setResult(null); setSelectedRun(null);
    try {
      let response;
      if (workflow === "order_intake" && orderFile) {
        const formData = new FormData(); formData.append("file", orderFile);
        const uploaded = await api("/files?entity_type=order", { method: "POST", body: formData, timeoutMs: 60000 });
        const draft = await api("/agents/order-intake/inspect-file", { method: "POST", body: JSON.stringify({ file_id: uploaded.id }), timeoutMs: 90000 });
        response = { run_id: draft.run_id, workflow: "order_intake_file", status: "completed", result: draft, trace: [{ agent: "Order review", version: "1.0.0", provider: draft.provider, summary: "Extracted fields from the uploaded order document; missing terms remain unconfirmed." }] };
      } else {
        response = await api("/agents/run", { method: "POST", body: JSON.stringify({
          workflow, order_id: orderId || null,
          input_data: { text: requestText, days_available: days, days_remaining: days },
        }), timeoutMs: 90000 });
      }
      setResult(response); notify("Business review completed. Check the recommendations before taking action.");
      const updated = await api("/agents/runs"); setRuns(updated);
    } catch (error) { notify(error.message, "error"); }
    finally { setRunning(false); }
  };

  const openRun = async id => {
    try { setSelectedRun(await api(`/agents/runs/${id}`)); setResult(null); }
    catch (error) { notify(error.message, "error"); }
  };

  const activeResult = selectedRun || result;
  const activeTrace = activeResult?.trace || [];
  const activeData = activeResult?.result || {};

  return <div className="agent-studio-page">
    <div className="page-heading">
      <div><div className="eyebrow">GROUP OPERATIONS</div><h1>{workflow === "order_intake" ? "Order Intelligence" : workflow === "costing" ? "Costing & Pricing" : "Business workflows"}</h1><p>{workflow === "order_intake" ? "Turn buyer messages, voice notes and order documents into structured requirements. Unclear terms stay flagged for confirmation." : workflow === "costing" ? "Build a transparent cost sheet, understand margins and compare a recommended quote before sharing it with a buyer." : "Bring order details, cost checks, fair work sharing, delivery recovery and quality review into one guided workspace."}</p></div>
      <div className="agent-availability-pill"><span className="provider-pulse"/><div><strong>Guided workflows</strong><small>Human approval stays in control</small></div></div>
    </div>

    <div className="agent-principles-grid">
      <div className="agent-principle"><BrainCircuit size={19}/><div><strong>Clear recommendations</strong><span>Every suggestion is linked to the information available for review.</span></div></div>
      <div className="agent-principle"><Workflow size={19}/><div><strong>Reliable calculations</strong><span>Costs, capacity and earnings follow clear business rules.</span></div></div>
      <div className="agent-principle"><ShieldCheck size={19}/><div><strong>You stay in control</strong><span>Orders, work allocation and payments always need human approval.</span></div></div>
    </div>

    <div className="agent-workspace-grid">
      <section className="panel agent-run-panel">
        <div className="panel-head"><div><h2>Start a business check</h2><p>Choose a recorded order or prepare a buyer request for review.</p></div><span className="badge badge-success">REVIEW BEFORE ACTION</span></div>
        <form className="agent-run-form" onSubmit={run}>
          <label>What would you like to do?<select value={workflow} onChange={e=>{setWorkflow(e.target.value);setSampleCalculated(false);}}>{workflows.map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label>
          <label>Order context<select value={orderId} onChange={e=>setOrderId(e.target.value)}><option value="">Choose a recorded order</option>{orders.map(order=><option value={order.id} key={order.id}>{order.order_code} · {order.product_name} · {order.status}</option>)}</select></label>
          {workflow === "order_intake" && <>
            <div className="agent-voice-row">
              <label>Speech language<select value={voiceLanguage} onChange={e=>setVoiceLanguage(e.target.value)}><option value="hi-IN">Hindi</option><option value="kn-IN">Kannada</option><option value="en-IN">English (India)</option></select></label>
              <button type="button" className={`btn ${voiceListening ? "btn-primary" : "btn-secondary"}`} onClick={toggleVoiceInput} disabled={voiceTranscribing}>{voiceListening ? <><MicOff size={15}/> Stop recording</> : voiceTranscribing ? <><span className="button-spinner"/> Transcribing…</> : <><Mic size={15}/> Speak order</>}</button>
            </div>
            <label>Buyer message / voice transcript<textarea rows="5" value={requestText} onChange={e=>setRequestText(e.target.value)} placeholder="Paste the buyer's exact request or use Speak order. Missing values remain blank for leader clarification."/></label>
            <small className="agent-voice-note">Your recording is processed securely. Review every recognised quantity, date and specification before continuing. Hindi, Kannada and Indian English are supported.</small>
            <label>Or upload a buyer order image / text PDF<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setOrderFile(e.target.files?.[0]||null)}/><small>Image and document review is available where enabled. Scanned PDFs may need page images.</small></label>
          </>}
          {["full_order_review", "fairwork", "production_rescue"].includes(workflow) && <label>{workflow === "production_rescue" ? "Days remaining" : "Planning window"}<select required value={days} onChange={e=>setDays(Number(e.target.value))}><option value={0}>Choose planning window</option><option value={1}>1 day</option><option value={3}>3 days</option><option value={7}>7 days</option><option value={10}>10 days</option><option value={14}>14 days</option><option value={21}>21 days</option><option value={30}>30 days</option></select></label>}
          {orders.length === 0 && workflow !== "order_intake" && <div className="agent-form-hint"><ShieldCheck size={16}/><span>No recorded orders yet. You can still explore the sample costing walkthrough below. Sample figures are illustrative and are not saved.</span></div>}
          <div className="agent-form-footer"><small>Recommendations are for review. Orders, work allocation and payments still require authorised approval.</small><div className="agent-footer-actions">{workflow === "costing" && <button className="btn btn-secondary" type="button" onClick={() => setShowExample(value => !value)}>{showExample ? "Hide sample" : "View sample"}</button>}<button className="btn btn-primary" disabled={running || loading} type="submit">{running ? <><span className="button-spinner"/> Running…</> : <><Play size={15}/> {workflow === "costing" && orders.length === 0 && !orderId ? "Run sample calculation" : "Run check"}</>}</button></div></div>
        </form>
      </section>
      <section className="panel agent-roster-panel">
        <div className="panel-head"><div><h2>What each workflow can do</h2><p>Practical guidance for every stage of an order</p></div><button className="icon-button" onClick={refresh} disabled={loading} aria-label="Refresh workflows" title="Refresh workflows"><RefreshCw size={16} className={loading ? "spin-animation" : ""}/></button></div>
        <div className="agent-roster">{loading ? <div className="skeleton large"/> : (catalog?.agents || []).map((agent,index)=><div className="agent-roster-row" key={agent.key}><div className={`agent-number agent-number-${index+1}`}>0{index+1}</div><div><strong>{labels[agent.key] || agent.name.replace(/\s+Agent$/i, "")}</strong><span>{agent.purpose}</span><small>Ready to use</small></div><ShieldCheck size={16}/></div>)}</div>
        {!loading && !catalog?.agents?.length && <p className="agent-empty-note">Workflow options are unavailable right now.</p>}
      </section>
    </div>

    {showExample && workflow === "costing" && <section className="panel agent-example-panel">
      <div className="panel-head"><div><div className="eyebrow">SAMPLE WALKTHROUGH · NOT SAVED</div><h2>See how a cost sheet comes together</h2><p>An illustrative order for 500 reusable cotton bags. Replace every figure with your supplier quotes and agreed labour rates.</p></div><span className="badge badge-blue">{sampleCalculated ? "Preview ready" : "Illustrative figures"}</span></div>
      {sampleCalculated && <div className="agent-sample-run-banner"><CheckCircle2 size={17}/><span><strong>Sample calculation complete.</strong> The cost sheet below is a local preview only. No order or financial record was created.</span></div>}
      <div className="agent-example-metrics">
        <article className="agent-example-metric"><small>Example quantity</small><strong>500 <span>bags</span></strong><em>Reusable cotton bags</em></article>
        <article className="agent-example-metric"><small>Cost per unit</small><strong>₹52</strong><em>Materials, labour and operations</em></article>
        <article className="agent-example-metric"><small>Suggested quote</small><strong>₹72 <span>/ unit</span></strong><em>₹36,000 total buyer quote</em></article>
        <article className="agent-example-metric agent-example-metric-accent"><small>Gross margin</small><strong>27.8%</strong><em>₹10,000 contribution across the order</em></article>
      </div>
      <div className="agent-example-lower">
        <div className="agent-example-table-wrap"><div className="agent-example-subhead"><strong>Example cost breakdown</strong><span>Per finished bag</span></div><div className="agent-example-cost-row"><span>Raw materials</span><strong>₹18.00</strong></div><div className="agent-example-cost-row"><span>Member labour</span><strong>₹22.00</strong></div><div className="agent-example-cost-row"><span>Packaging</span><strong>₹4.00</strong></div><div className="agent-example-cost-row"><span>Transport</span><strong>₹3.00</strong></div><div className="agent-example-cost-row"><span>Overheads and wastage reserve</span><strong>₹5.00</strong></div><div className="agent-example-cost-row total"><span>Total estimated cost</span><strong>₹52.00</strong></div></div>
        <div className="agent-example-callout"><div className="agent-example-callout-icon"><Sparkles size={18}/></div><strong>What this tells the group</strong><p>At a ₹72 selling price, the example leaves ₹20 per bag before any costs not included above. Validate the inputs, delivery terms and buyer requirements before sharing a quote.</p><div className="agent-example-comparison"><span>Estimated production cost</span><strong>₹26,000</strong></div><div className="agent-example-comparison"><span>Suggested quote value</span><strong>₹36,000</strong></div></div>
      </div>
      <div className="agent-example-footnote"><ShieldCheck size={15}/> Illustrative calculation only. These values are not group records, supplier quotes or a saved buyer commitment.</div>
    </section>}

    {activeResult && <section className="panel agent-result-panel">
      <div className="panel-head"><div><h2>{selectedRun ? `Review · ${pretty(selectedRun.workflow)}` : "Workflow result"}</h2><p>{selectedRun?.created_at ? new Date(selectedRun.created_at).toLocaleString("en-IN") : "Just completed"} · {activeTrace.length} review note(s)</p></div><span className="badge badge-warning">Human review required</span></div>
      <div className="agent-review-status"><ShieldCheck size={17}/><span>{activeTrace.length ? `${activeTrace.length} review checks completed against the available group records.` : "Review completed against the available group records."}</span></div>
      <div className="agent-output-grid">{Object.entries(activeData).filter(([key])=>key!=="input_data").map(([key,value])=><div className="agent-output-card" key={key}><div className="agent-output-title">{pretty(key)}</div><ResultValue value={value}/></div>)}</div>
      <div className="agent-governance-note"><ShieldCheck size={17}/><span>These outputs are recommendations only. Confirm order terms, pricing, allocation, quality acceptance and settlement through their authorised workspace actions.</span></div>
    </section>}

    <section className="panel agent-history-panel">
      <div className="panel-head"><div><h2>Recent reviews</h2><p>Saved workflow activity for this group</p></div><button className="btn btn-secondary btn-sm" onClick={refresh} disabled={loading}><RefreshCw size={13} className={loading ? "spin-animation" : ""}/> Refresh</button></div>
      {runs.length ? <div className="agent-history-list">{runs.map(item=><button key={item.id} className="agent-history-row" onClick={()=>openRun(item.id)}><span className="agent-history-icon"><Activity size={16}/></span><span className="agent-history-copy"><strong>{pretty(item.workflow)}</strong><small>{new Date(item.created_at).toLocaleString("en-IN")} · {item.trace?.length || 0} review steps</small></span><span className="badge badge-success">{pretty(item.status)}</span></button>)}</div> : <div className="agent-empty-state"><FileSearch size={24}/><strong>No reviews yet</strong><span>Completed reviews will appear here for easy reference.</span></div>}
    </section>
  </div>;
}
