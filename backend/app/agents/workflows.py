from __future__ import annotations
from typing import Any, TypedDict
from uuid import uuid4
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from app.core.config import settings
from app.services.business import calculate_costing, generate_fair_allocation, calculate_rescue_plan
from app.agents.llm import extract_order_draft, agent_advisory, AGENT_CATALOG, active_ai_provider


class SakhiSarthiState(TypedDict, total=False):
    workflow: str
    input_data: dict[str, Any]
    order_intelligence: dict[str, Any]
    costing: dict[str, Any]
    fairwork: dict[str, Any]
    production: dict[str, Any]
    quality: dict[str, Any]
    settlement: dict[str, Any]
    trace: list[dict[str, Any]]


def _trace(state: SakhiSarthiState, key: str, summary: str, output: dict[str, Any]) -> list[dict[str, Any]]:
    spec = AGENT_CATALOG[key]
    return (state.get("trace") or []) + [{
        "agent": spec["name"], "agent_key": key, "version": spec["version"],
        "summary": summary, "status": "completed",
        "provider": output.get("reasoning_provider") or output.get("extraction_provider") or "deterministic",
        "extraction_provider": output.get("extraction_provider"),
        "output_keys": list(output.keys()), "human_approval_required": True,
    }]


def _add_advisory(key: str, output: dict[str, Any]) -> dict[str, Any]:
    advisory = agent_advisory(key, output)
    if advisory and not advisory.get("_provider_error"):
        output["ai_advisory"] = advisory
        output["reasoning_provider"] = "amazon_bedrock"
    else:
        output["reasoning_provider"] = "rules_and_deterministic_tools"
        if advisory and advisory.get("_provider_error"):
            output["ai_provider_error"] = advisory["_provider_error"]
    return output


def order_intelligence_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    text = str(data.get("text", ""))
    llm_draft = None
    if text:
        try:
            llm_draft = extract_order_draft(text)
        except Exception:
            llm_draft = None
    product = data.get("product_name") or data.get("product") or (llm_draft or {}).get("product_name")
    quantity = data.get("quantity") if data.get("quantity") is not None else (llm_draft or {}).get("quantity")
    buyer_name = data.get("buyer_name") or (llm_draft or {}).get("buyer_name")
    deadline = data.get("deadline") or (llm_draft or {}).get("deadline")
    if quantity is None and text:
        import re
        match = re.search(r"\b(\d{1,7})\s*(?:units|pieces|bags|items|pcs)?\b", text, re.I)
        quantity = int(match.group(1)) if match else None
    missing = [field for field, value in {"product_name": product, "quantity": quantity, "buyer_name": buyer_name, "deadline": deadline}.items() if value is None]
    output = {
        "product_name": product, "quantity": quantity, "buyer_name": buyer_name, "deadline": deadline,
        "unit": (llm_draft or {}).get("unit") or data.get("unit"),
        "category": (llm_draft or {}).get("category") or data.get("category"),
        "specifications": (llm_draft or {}).get("specifications") or data.get("specifications", {}),
        "missing_fields": missing, "status": "ready_for_leader_review" if not missing else "needs_clarification",
        "extraction_provider": active_ai_provider() if llm_draft else "rules_fallback",
        "note": "Extraction is a draft. A leader must confirm all specifications, price, quantity and delivery terms before acceptance.",
    }
    output = _add_advisory("order_intelligence", output)
    return {"order_intelligence": output, "trace": _trace(state, "order_intelligence", "Extracted a buyer request into a reviewable draft and identified missing terms", output)}


def costing_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    quantity = int(data.get("quantity", 1) or 1)
    cost_payload = data.get("costing") or data
    try:
        output = calculate_costing(quantity, cost_payload)
        output["status"] = "calculated"
    except Exception as exc:
        output = {"status": "needs_inputs", "error": str(exc)}
    # Supplier quotations are evidence only. They are not silently substituted
    # into the costing inputs; a human must verify material, unit and quantity.
    quotes = data.get("supplier_quotes", [])
    output["supplier_quote_evidence"] = quotes
    output["supplier_quote_note"] = (
        "Recorded supplier quotations are shown for review only. They are not included in the total unless a user confirms the applicable material, unit, quantity and price."
        if quotes else "No supplier quotations have been recorded for this group/material context."
    )
    output["business_rule"] = "All amounts are integer paise; the model cannot calculate or change the quote."
    output = _add_advisory("costing", output)
    return {"costing": output, "trace": _trace(state, "costing", "Calculated deterministic costs and target quote; AI can explain risks but cannot change figures", output)}


def fairwork_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    try:
        output = generate_fair_allocation(
            quantity=int(data.get("quantity", 0)), members=data.get("members", []),
            operations=data.get("operations"), days_available=int(data.get("days_available", 0)),
        )
    except Exception as exc:
        output = {"feasible": False, "error": str(exc), "allocations": []}
    output["decision_status"] = "proposal_only"
    output["approval_requirements"] = ["leader_approval", "member_acceptance"]
    output = _add_advisory("fairwork", output)
    return {"fairwork": output, "trace": _trace(state, "fairwork", "Generated a skill- and capacity-constrained proposal with explainability; assignments remain uncommitted", output)}


def production_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    days_remaining = int(data.get("days_remaining", 0))
    if days_remaining < 1:
        output = {"risk_level": "unknown", "error": "Choose a planning window before running recovery analysis.", "suggestions": [], "decision_status": "needs_inputs"}
    else:
        output = calculate_rescue_plan(data.get("tasks", []), data.get("members", []), days_remaining)
    output["decision_status"] = "recovery_plan_only"
    output = _add_advisory("production", output)
    return {"production": output, "trace": _trace(state, "production", "Assessed delivery risk and proposed recovery actions without changing tasks", output)}


def quality_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    checks = data.get("checks", [])
    template_checks = data.get("template_qc_checks", [])
    flagged = [item for item in checks if item.get("status") not in ("pass", "accepted")]
    output = {
        "template_checklist_count": len(template_checks),
        "inspection_count": len(checks),
        "passed_checks": sum(1 for item in checks if item.get("status") in ("pass", "accepted")),
        "flagged_checks": len(flagged),
        "suspected_findings": [str(item.get("issue") or item.get("name") or "Needs inspection") for item in flagged],
        "recommendation": "human_review_required" if checks else "inspection_required",
        "note": "Template checklist items are requirements, not failed inspections. AI can organise checklist and image evidence and flag suspected defects. Only an authorised human inspector accepts or rejects work.",
    }
    output = _add_advisory("quality", output)
    return {"quality": output, "trace": _trace(state, "quality", "Summarised quality evidence without making acceptance or rejection decisions", output)}


def settlement_node(state: SakhiSarthiState) -> dict:
    data = state.get("input_data", {})
    lines = data.get("earning_lines", [])
    total = sum(int(row.get("accepted_quantity", 0)) * int(row.get("rate_paise", 0)) + int(row.get("adjustment_paise", 0)) for row in lines)
    output = {
        "line_count": len(lines), "total_paise": total, "total_rupees": round(total / 100, 2),
        "reconciled": all(int(row.get("accepted_quantity", 0)) >= 0 and int(row.get("rate_paise", 0)) >= 0 for row in lines),
        "status": "draft_for_group_approval",
        "note": "The statement is derived from accepted quantities and agreed rates. A payout must not be executed by an agent; group approval and external payment confirmation are required.",
    }
    output = _add_advisory("settlement", output)
    return {"settlement": output, "trace": _trace(state, "settlement", "Reconciled draft member earnings without ledger edits or payout authority", output)}


def _route(state: SakhiSarthiState) -> str:
    return {
        "order_intake": "order_intelligence", "costing": "costing", "fairwork": "fairwork",
        "production_rescue": "production", "quality_review": "quality", "settlement_audit": "settlement",
        "full_order_review": "order_intelligence",
    }.get(state.get("workflow", "full_order_review"), "order_intelligence")


def _next_after(state: SakhiSarthiState, current: str) -> str:
    if state.get("workflow") != "full_order_review":
        return "end"
    chain = ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]
    try:
        return chain[chain.index(current) + 1] if current != chain[-1] else "end"
    except (ValueError, IndexError):
        return "end"


def build_graph(checkpointer=None):
    builder = StateGraph(SakhiSarthiState)
    for node in ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]:
        builder.add_node(node, globals()[f"{node}_node"])
    builder.add_conditional_edges(START, _route, {node: node for node in ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]})
    for node in ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]:
        builder.add_conditional_edges(node, lambda state, n=node: _next_after(state, n), {
            "order_intelligence": "order_intelligence", "costing": "costing", "fairwork": "fairwork",
            "production": "production", "quality": "quality", "settlement": "settlement", "end": END,
        })
    return builder.compile(checkpointer=checkpointer or MemorySaver())


def run_workflow(workflow: str, input_data: dict[str, Any], thread_id: str | None = None) -> dict[str, Any]:
    thread_id = thread_id or str(uuid4())
    initial: SakhiSarthiState = {"workflow": workflow, "input_data": input_data, "trace": []}
    config = {"configurable": {"thread_id": thread_id}}
    checkpoint_url = settings.effective_checkpoint_url
    if checkpoint_url:
        from langgraph.checkpoint.postgres import PostgresSaver
        with PostgresSaver.from_conn_string(checkpoint_url) as saver:
            saver.setup()
            return build_graph(saver).invoke(initial, config=config)
    return build_graph().invoke(initial, config=config)
