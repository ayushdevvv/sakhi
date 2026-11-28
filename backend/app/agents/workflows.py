from __future__ import annotations
from typing import Any, TypedDict
from uuid import uuid4
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from app.core.config import settings
from app.services.business import calculate_costing, generate_fair_allocation, calculate_rescue_plan
from app.agents.llm import extract_order_draft


class SangathState(TypedDict, total=False):
    workflow: str
    input_data: dict[str, Any]
    order_intelligence: dict[str, Any]
    costing: dict[str, Any]
    fairwork: dict[str, Any]
    production: dict[str, Any]
    quality: dict[str, Any]
    settlement: dict[str, Any]
    trace: list[dict[str, Any]]


def _trace(state: SangathState, agent: str, summary: str, output: dict[str, Any]) -> list[dict[str, Any]]:
    return (state.get("trace") or []) + [{"agent": agent, "summary": summary, "status": "completed", "output_keys": list(output.keys())}]


def order_intelligence_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    text = str(data.get("text", ""))
    llm_draft = None
    if text and settings.groq_api_key:
        try:
            llm_draft = extract_order_draft(text)
        except Exception:
            # Provider failure falls back to conservative extraction; it never blocks order intake.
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
        "product_name": product,
        "quantity": quantity,
        "buyer_name": buyer_name,
        "deadline": deadline,
        "unit": (llm_draft or {}).get("unit") or data.get("unit"),
        "specifications": (llm_draft or {}).get("specifications") or data.get("specifications", {}),
        "missing_fields": missing,
        "status": "ready_for_leader_review" if product and quantity and buyer_name else "needs_clarification",
        "extraction_provider": "groq_structured_output" if llm_draft else "rules_fallback",
        "note": "Extraction is a draft. A leader must confirm all specifications, price, quantity and delivery terms before acceptance.",
    }
    return {"order_intelligence": output, "trace": _trace(state, "Order Intelligence", "Structured the order request and identified missing fields", output)}


def costing_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    quantity = int(data.get("quantity", 1) or 1)
    cost_payload = data.get("costing") or data
    try:
        output = calculate_costing(quantity, cost_payload)
        output["status"] = "calculated"
    except Exception as exc:
        output = {"status": "needs_inputs", "error": str(exc)}
    return {"costing": output, "trace": _trace(state, "Costing & Pricing", "Calculated deterministic costs and target quote", output)}


def fairwork_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    try:
        output = generate_fair_allocation(
            quantity=int(data.get("quantity", 0)),
            members=data.get("members", []),
            operations=data.get("operations"),
            days_available=int(data.get("days_available", 7)),
        )
    except Exception as exc:
        output = {"feasible": False, "error": str(exc), "allocations": []}
    return {"fairwork": output, "trace": _trace(state, "FairWork", "Generated a capacity and skill constrained allocation proposal", output)}


def production_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    output = calculate_rescue_plan(data.get("tasks", []), data.get("members", []), int(data.get("days_remaining", 3)))
    return {"production": output, "trace": _trace(state, "Production Coordinator", "Assessed delivery risk and proposed recovery actions", output)}


def quality_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    checks = data.get("checks", [])
    output = {
        "inspection_count": len(checks),
        "passed_checks": sum(1 for item in checks if item.get("status") == "pass"),
        "flagged_checks": sum(1 for item in checks if item.get("status") != "pass"),
        "recommendation": "human_review_required",
        "note": "AI can organise inspection evidence. Only an authorised human inspector accepts or rejects work.",
    }
    return {"quality": output, "trace": _trace(state, "Quality Copilot", "Summarised inspection evidence without making acceptance decisions", output)}


def settlement_node(state: SangathState) -> dict:
    data = state.get("input_data", {})
    lines = data.get("earning_lines", [])
    total = sum(int(row.get("accepted_quantity", 0)) * int(row.get("rate_paise", 0)) + int(row.get("adjustment_paise", 0)) for row in lines)
    output = {
        "line_count": len(lines),
        "total_paise": total,
        "total_rupees": round(total / 100, 2),
        "reconciled": all(int(row.get("accepted_quantity", 0)) >= 0 and int(row.get("rate_paise", 0)) >= 0 for row in lines),
        "status": "draft_for_group_approval",
        "note": "A payout must not be executed by an agent. Group approval and external payment confirmation are required.",
    }
    return {"settlement": output, "trace": _trace(state, "Earnings & Settlement", "Reconciled draft member earnings", output)}


def _route(state: SangathState) -> str:
    workflow = state.get("workflow", "full_order_review")
    return {
        "order_intake": "order_intelligence",
        "costing": "costing",
        "fairwork": "fairwork",
        "production_rescue": "production",
        "quality_review": "quality",
        "settlement_audit": "settlement",
        "full_order_review": "order_intelligence",
    }.get(workflow, "order_intelligence")


def _next_after(state: SangathState, current: str) -> str:
    if state.get("workflow") != "full_order_review":
        return "end"
    chain = ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]
    try:
        return chain[chain.index(current) + 1] if current != chain[-1] else "end"
    except (ValueError, IndexError):
        return "end"


def build_graph(checkpointer=None):
    builder = StateGraph(SangathState)
    builder.add_node("order_intelligence", order_intelligence_node)
    builder.add_node("costing", costing_node)
    builder.add_node("fairwork", fairwork_node)
    builder.add_node("production", production_node)
    builder.add_node("quality", quality_node)
    builder.add_node("settlement", settlement_node)
    builder.add_conditional_edges(START, _route, {
        "order_intelligence": "order_intelligence", "costing": "costing", "fairwork": "fairwork",
        "production": "production", "quality": "quality", "settlement": "settlement",
    })
    for node in ["order_intelligence", "costing", "fairwork", "production", "quality", "settlement"]:
        builder.add_conditional_edges(node, lambda state, n=node: _next_after(state, n), {
            "order_intelligence": "order_intelligence", "costing": "costing", "fairwork": "fairwork",
            "production": "production", "quality": "quality", "settlement": "settlement", "end": END,
        })
    return builder.compile(checkpointer=checkpointer or MemorySaver())


def run_workflow(workflow: str, input_data: dict[str, Any], thread_id: str | None = None) -> dict[str, Any]:
    thread_id = thread_id or str(uuid4())
    initial: SangathState = {"workflow": workflow, "input_data": input_data, "trace": []}
    config = {"configurable": {"thread_id": thread_id}}
    if settings.langgraph_checkpoint_url:
        from langgraph.checkpoint.postgres import PostgresSaver
        # Durable PostgreSQL checkpoints for production. .setup() is idempotent.
        with PostgresSaver.from_conn_string(settings.langgraph_checkpoint_url) as saver:
            saver.setup()
            graph = build_graph(saver)
            return graph.invoke(initial, config=config)
    graph = build_graph()
    return graph.invoke(initial, config=config)
