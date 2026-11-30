import React, { useEffect, useRef, useState } from "react";
import { Activity, BrainCircuit, CheckCircle2, Clock3, FileSearch, Mic, MicOff, Play, RefreshCw, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { api, money } from "../lib/api.js";
import { beginAudioCapture, transcribeWithAws } from "../lib/awsVoice.js";

const workflows = [
  ["full_order_review", "Full order and earnings review", "Run all six specialised agents in sequence."],
  ["order_intake", "Order Intelligence", "Extract a buyer request into a draft and identify missing details."],
  ["costing", "Costing & Pricing", "Calculate costs deterministically and explain pricing risks."],
  ["fairwork", "Fair Allocation", "Propose a capacity and skill aware task distribution."],
  ["production_rescue", "Production Coordination", "Assess delivery risk and recommend recovery options."],
  ["quality_review", "Quality Assurance", "Summarise checklist evidence for human inspection."],
  ["settlement_audit", "Earnings & Settlement", "Reconcile approved task quantities and agreed rates."],
];
const labels = {
  order_intelligence: "Order Intelligence Agent", costing: "Costing & Pricing Agent", fairwork: "Fair Allocation Agent",
  production: "Production Coordination Agent", quality: "Quality Assurance Agent", settlement: "Earnings & Settlement Agent",
};
const pretty = value => String(value ?? "—").replaceAll("_", " ");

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

  const refresh = async () => {
    setLoading(true);
    try {
      const [c, o, r] = await Promise.all([api("/agents/catalog"), api("/orders"), api("/agents/runs")]);
      setCatalog(c); setOrders(o); setRuns(r);
    } catch (error) { notify(error.message, "error"); }
    finally { setLoading(false); }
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
    if (["full_order_review", "costing", "fairwork", "production_rescue", "quality_review", "settlement_audit"].includes(workflow) && !orderId) {
      notify("Select a recorded order for this workflow. The agent will not invent order data.", "warning"); return;
    }
    if (["full_order_review", "fairwork", "production_rescue"].includes(workflow) && !days) { notify("Choose the planning window before running capacity or recovery analysis.", "warning"); return; }
    setRunning(true); setResult(null); setSelectedRun(null);
    try {
      let response;
      if (workflow === "order_intake" && orderFile) {
        const formData = new FormData(); formData.append("file", orderFile);
        const uploaded = await api("/files?entity_type=order", { method: "POST", body: formData });
        const draft = await api("/agents/order-intake/inspect-file", { method: "POST", body: JSON.stringify({ file_id: uploaded.id }) });
        response = { run_id: draft.run_id, workflow: "order_intake_file", status: "completed", result: draft, trace: [{ agent: "Order Intelligence Agent", version: "1.0.0", provider: draft.provider, summary: "Extracted fields from the uploaded order document; missing terms remain unconfirmed." }] };
      } else {
        response = await api("/agents/run", { method: "POST", body: JSON.stringify({
          workflow, order_id: orderId || null,
          input_data: { text: requestText, days_available: days, days_remaining: days },
        }) });
      }
      setResult(response); notify("Agent workflow completed. Review every recommendation before taking action.");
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
      <div><div className="eyebrow">SAKHISARTHI INTELLIGENCE</div><h1>{workflow === "order_intake" ? "Order Intelligence" : workflow === "costing" ? "Costing & Pricing" : "Sakhi workflows"}</h1><p>{workflow === "order_intake" ? "Turn buyer messages, voice notes and order documents into structured requirements. Unclear terms stay flagged for confirmation." : workflow === "costing" ? "Build a transparent cost sheet, understand margins and compare a recommended quote before sharing it with a buyer." : "Bring order details, cost checks, fair work sharing, delivery recovery and quality review into one guided workspace."}</p></div>
      <div className="agent-availability-pill"><span className="provider-pulse"/><div><strong>Guided workflows</strong><small>Human approval stays in control</small></div></div>
    </div>

    <div className="agent-principles-grid">
      <div className="agent-principle"><BrainCircuit size={19}/><div><strong>Reasoning layer</strong><span>Guided analysis can explain evidence and highlight risks.</span></div></div>
      <div className="agent-principle"><Workflow size={19}/><div><strong>Business engine</strong><span>Cost, capacity, allocation and earnings stay deterministic.</span></div></div>
      <div className="agent-principle"><ShieldCheck size={19}/><div><strong>Human approvals</strong><span>No agent accepts orders, assigns work or moves money.</span></div></div>
    </div>

    <div className="agent-workspace-grid">
      <section className="panel agent-run-panel">
        <div className="panel-head"><div><h2>Start a workflow</h2><p>Use an existing order or submit a buyer request for draft extraction.</p></div><span className="badge badge-success">REVIEW BEFORE ACTION</span></div>
        <form className="agent-run-form" onSubmit={run}>
          <label>Workflow<select value={workflow} onChange={e=>setWorkflow(e.target.value)}>{workflows.map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label>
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
          <div className="agent-form-footer"><small>Agent output is a proposal. The application does not commit any consequential action from this screen.</small><button className="btn btn-primary" disabled={running || loading} type="submit">{running ? <><span className="button-spinner"/> Running agents…</> : <><Play size={15}/> Run workflow</>}</button></div>
        </form>
      </section>
      <section className="panel agent-roster-panel">
        <div className="panel-head"><div><h2>What each workflow can do</h2><p>Specialised help for every stage of an order</p></div><button className="icon-button" onClick={refresh} aria-label="Refresh workflows"><RefreshCw size={16}/></button></div>
        <div className="agent-roster">{loading ? <div className="skeleton large"/> : (catalog?.agents || []).map((agent,index)=><div className="agent-roster-row" key={agent.key}><div className={`agent-number agent-number-${index+1}`}>0{index+1}</div><div><strong>{agent.name}</strong><span>{agent.purpose}</span><small>Available for guided review</small></div><ShieldCheck size={16}/></div>)}</div>
        {!loading && !catalog?.agents?.length && <p className="agent-empty-note">Agent catalogue is not available yet.</p>}
      </section>
    </div>

    {activeResult && <section className="panel agent-result-panel">
      <div className="panel-head"><div><h2>{selectedRun ? `Run · ${pretty(selectedRun.workflow)}` : "Workflow result"}</h2><p>{selectedRun?.created_at ? new Date(selectedRun.created_at).toLocaleString("en-IN") : "Just completed"} · {activeTrace.length} agent stage(s)</p></div><span className="badge badge-warning">Human review required</span></div>
      <div className="agent-trace-list">{activeTrace.map((step,index)=><div className="agent-trace-step" key={`${step.agent_key || step.agent}-${index}`}><div className="agent-trace-icon"><CheckCircle2 size={17}/></div><div className="agent-trace-copy"><strong>{step.agent || labels[step.agent_key] || step.agent_key}</strong><p>{step.summary || "Completed analysis against the available application evidence."}</p><small>Completed with the available order records</small></div><span className="badge badge-success">Completed</span></div>)}</div>
      <div className="agent-output-grid">{Object.entries(activeData).filter(([key])=>key!=="input_data").map(([key,value])=><div className="agent-output-card" key={key}><div className="agent-output-title">{pretty(key)}</div>{value && typeof value === "object" ? <pre>{JSON.stringify(value,null,2)}</pre> : <strong>{pretty(value)}</strong>}</div>)}</div>
      <div className="agent-governance-note"><ShieldCheck size={17}/><span>These outputs are recommendations only. Confirm order terms, pricing, allocation, quality acceptance and settlement through their authorised workspace actions.</span></div>
    </section>}

    <section className="panel agent-history-panel">
      <div className="panel-head"><div><h2>Recent agent runs</h2><p>Saved workflow activity for this group</p></div><button className="btn btn-secondary btn-sm" onClick={refresh}><RefreshCw size={13}/> Refresh</button></div>
      {runs.length ? <div className="agent-history-list">{runs.map(item=><button key={item.id} className="agent-history-row" onClick={()=>openRun(item.id)}><span className="agent-history-icon"><Activity size={16}/></span><span className="agent-history-copy"><strong>{pretty(item.workflow)}</strong><small>{new Date(item.created_at).toLocaleString("en-IN")} · {item.trace?.length || 0} agents</small></span><span className="badge badge-success">{pretty(item.status)}</span></button>)}</div> : <div className="agent-empty-state"><FileSearch size={24}/><strong>No agent runs yet</strong><span>Run your first workflow against a recorded order to create an auditable execution record.</span></div>}
    </section>
  </div>;
}
