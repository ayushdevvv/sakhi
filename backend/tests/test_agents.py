import pytest

pytest.importorskip("langgraph", reason="Install backend requirements to exercise LangGraph workflow tests")
from app.agents.workflows import run_workflow


def test_langgraph_costing_node():
    result = run_workflow("costing", {
        "quantity": 100,
        "costing": {"materials_paise": 10000, "labour_paise": 5000, "target_margin_bps": 2000},
    })
    assert result["costing"]["total_cost_paise"] == 15000
    assert result["costing"]["quote_paise"] == 18750
    assert result["trace"][0]["agent"] == "Costing & Pricing"


def test_langgraph_full_review_contains_workflow_agents():
    result = run_workflow("full_order_review", {
        "quantity": 50,
        "product_name": "Cloth bags",
        "buyer_name": "Sample buyer",
        "deadline": "2026-12-10",
        "costing": {"materials_paise": 10000, "labour_paise": 5000, "target_margin_bps": 2000},
        "members": [{"id":"m1","full_name":"Sunita","skills":["stitching"],"capacity_per_day":50,"available_today":True}],
        "operations": [{"name":"stitching","skill":"stitching","rate_paise":100}],
        "days_available": 3,
        "tasks": [],
        "checks": [],
        "earning_lines": [],
        "days_remaining": 3,
    })
    agents = [x["agent"] for x in result["trace"]]
    assert agents == ["Order Intelligence", "Costing & Pricing", "FairWork", "Production Coordinator", "Quality Copilot", "Earnings & Settlement"]
