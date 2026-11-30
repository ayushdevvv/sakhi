from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime, timezone
from collections import defaultdict
from typing import Any


@dataclass
class CostingResult:
    materials_paise: int
    labour_paise: int
    packaging_paise: int
    transport_paise: int
    overheads_paise: int
    wastage_paise: int
    total_cost_paise: int
    target_margin_bps: int
    quote_paise: int
    contribution_paise: int
    per_unit_cost_paise: int


def calculate_costing(quantity: int, payload: dict[str, Any]) -> dict[str, int]:
    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero")
    keys = ("materials_paise", "labour_paise", "packaging_paise", "transport_paise", "overheads_paise", "wastage_paise")
    costs = {key: int(payload.get(key, 0)) for key in keys}
    if any(value < 0 for value in costs.values()):
        raise ValueError("Cost components cannot be negative")
    total = sum(costs.values())
    if total <= 0:
        raise ValueError("At least one positive cost component is required before quoting a commercial order")
    margin_bps = int(payload.get("target_margin_bps", 2000))
    if not 0 <= margin_bps <= 8000:
        raise ValueError("Target gross margin must be between 0% and 80%")
    # Integer half-up rounding avoids binary float drift in money calculations.
    denominator = 10000 - margin_bps
    quote = (total * 10000 + denominator // 2) // denominator if denominator > 0 else total
    return {
        **costs,
        "total_cost_paise": total,
        "target_margin_bps": margin_bps,
        "quote_paise": quote,
        "contribution_paise": quote - total,
        "per_unit_cost_paise": (total + quantity // 2) // quantity,
        "per_unit_quote_paise": (quote + quantity // 2) // quantity,
        "quantity": quantity,
    }


def _normal_skill(value: str) -> str:
    return value.strip().lower().replace(" ", "_")


def generate_fair_allocation(
    quantity: int,
    members: list[dict[str, Any]],
    operations: list[dict[str, Any]] | None = None,
    days_available: int = 7,
) -> dict[str, Any]:
    """Build a capacity-aware, explainable allocation proposal.

    Capacity is shared across all operations for a member. This prevents the
    same available hours from being counted again for cutting, stitching,
    finishing and packing. A template may provide ``minutes_per_unit`` per
    operation; otherwise the member's daily unit capacity is treated as a
    shared work-unit budget across the complete order.

    The output is advisory only. Persisted assignments still require member
    acceptance and authorised group-leader approval.
    """
    if quantity <= 0:
        raise ValueError("Quantity must be positive")
    if days_available <= 0 or days_available > 365:
        raise ValueError("days_available must be between 1 and 365")

    active = [m for m in members if m.get("available_today", False)]
    if not active:
        return {"feasible": False, "shortfall": quantity, "operations": [], "allocations": [],
                "warnings": ["No available members"], "requires_member_acceptance": True,
                "requires_leader_approval": True}

    stages = operations or [
        {"name": "cutting", "skill": "cutting", "rate_paise": 500},
        {"name": "stitching", "skill": "stitching", "rate_paise": 1500},
        {"name": "finishing", "skill": "finishing", "rate_paise": 800},
        {"name": "packing", "skill": "packing", "rate_paise": 500},
    ]

    # One shared budget per member across the full operation chain. For
    # differentiated operations, capacity can be expressed as hours and
    # effort per unit; otherwise use configured daily output capacity.
    remaining_budget: dict[str, float] = {}
    initial_budget: dict[str, float] = {}
    baseline_workload: dict[str, float] = {}
    reference_budget: dict[str, float] = {}
    for member in active:
        member_id = str(member["id"])
        if member.get("available_hours_per_day") is not None:
            reference = max(0.0, float(member["available_hours_per_day"])) * 60 * days_available
            committed = max(0.0, float(member.get("committed_minutes", 0) or 0))
            budget_unit = "minutes"
        else:
            reference = max(0.0, float(member.get("capacity_per_day", 25))) * days_available
            committed = max(0.0, float(member.get("committed_work_units", 0) or 0))
            budget_unit = "work_units"
        budget = max(0.0, reference - committed)
        remaining_budget[member_id] = budget
        initial_budget[member_id] = budget
        baseline_workload[member_id] = committed
        reference_budget[member_id] = max(1.0, reference)

    total_workload: dict[str, float] = defaultdict(float)
    allocations: list[dict[str, Any]] = []
    operation_results: list[dict[str, Any]] = []
    warnings: list[str] = []
    overall_feasible = True
    total_shortfall = 0

    for stage in stages:
        stage_name = str(stage.get("name") or stage.get("operation") or "production")
        required_skill = _normal_skill(str(stage.get("skill") or ""))
        rate = int(stage.get("rate_paise", 500))
        if rate <= 0:
            raise ValueError(f"{stage_name} needs a positive agreed piece rate before allocation")
        minutes_per_unit = max(0.01, float(stage.get("minutes_per_unit", 1.0)))
        stage_quantity = int(stage.get("quantity", quantity))
        if stage_quantity <= 0:
            raise ValueError(f"Operation {stage_name} quantity must be positive")

        candidates = []
        for member in active:
            member_id = str(member["id"])
            preferred = {_normal_skill(x) for x in member.get("preferred_work", [])}
            verified = {_normal_skill(x) for x in member.get("verified_skills", [])}
            # Skill-specific operations require leader-verified skills. A declared
            # skill is useful context, but must not silently qualify a member.
            skill_match = not required_skill or required_skill in verified
            if skill_match:
                unit_cost = minutes_per_unit if member.get("available_hours_per_day") is not None else 1.0
                available_units = remaining_budget[member_id] / unit_cost
                if available_units > 0:
                    candidates.append({
                        "member": member,
                        "member_id": member_id,
                        "capacity": available_units,
                        "skill_level": max(1, int(member.get("skill_levels", {}).get(required_skill, 1))),
                        "preference": required_skill in preferred if required_skill else False,
                        "verified": bool(required_skill),
                        "skill_match": True,
                        "unit_cost": unit_cost,
                    })

        if not candidates and required_skill:
            declared = sum(1 for member in active if required_skill in {_normal_skill(x) for x in member.get("skills", [])})
            verified = sum(1 for member in active if required_skill in {_normal_skill(x) for x in member.get("verified_skills", [])})
            if verified:
                warnings.append(f"{stage_name}: all {verified} verified {required_skill} member(s) have their remaining capacity committed.")
            elif declared:
                warnings.append(f"{stage_name}: {declared} member(s) declared {required_skill}, but none has a leader-verified skill; verify before allocating")
            else:
                warnings.append(f"{stage_name}: no member has a recorded {required_skill} skill; verify capability before allocating")

        remaining = stage_quantity
        stage_rows: list[dict[str, Any]] = []
        while remaining > 0:
            available = [candidate for candidate in candidates
                         if candidate["capacity"] > 0 and remaining_budget[candidate["member_id"]] > 0]
            if not available:
                break
            # Allocate to the least-loaded cohort first. Equal-load members
            # receive a balanced share in the same pass, rather than allowing
            # the first member in the list to absorb the entire order.
            def normalized_load(candidate: dict[str, Any]) -> float:
                member_id = candidate["member_id"]
                return (baseline_workload[member_id] + total_workload[member_id]) / reference_budget[member_id]

            minimum_load = min(normalized_load(candidate) for candidate in available)
            lowest_load_cohort = [candidate for candidate in available
                                  if abs(normalized_load(candidate) - minimum_load) < 1e-9]
            lowest_load_cohort.sort(key=lambda candidate: (
                -int(candidate["verified"]), -candidate["skill_level"],
                -int(candidate["preference"]), candidate["member"].get("full_name", ""),
            ))
            fair_share = max(1, (remaining + len(lowest_load_cohort) - 1) // len(lowest_load_cohort))
            allocated_this_pass = 0
            for chosen in lowest_load_cohort:
                if remaining <= 0:
                    break
                member_id = chosen["member_id"]
                available_units = min(
                    float(chosen["capacity"]),
                    remaining_budget[member_id] / chosen["unit_cost"],
                )
                batch = min(remaining, fair_share, int(available_units))
                if batch <= 0:
                    chosen["capacity"] = 0
                    continue
                chosen["capacity"] -= batch
                remaining_budget[member_id] -= batch * chosen["unit_cost"]
                total_workload[member_id] += batch * chosen["unit_cost"]
                remaining -= batch
                allocated_this_pass += batch

                existing = next((row for row in stage_rows if row["member_id"] == member_id), None)
                if existing:
                    existing["planned_quantity"] += batch
                    existing["estimated_earnings_paise"] += batch * rate
                else:
                    stage_rows.append({
                        "member_id": member_id,
                        "member_name": chosen["member"].get("full_name", "Member"),
                        "operation": stage_name,
                        "planned_quantity": batch,
                        "rate_paise": rate,
                        "estimated_earnings_paise": batch * rate,
                        "skill_match": chosen["skill_match"],
                        "skill_verified": chosen["verified"],
                        "preferred_work": chosen["preference"],
                        "capacity_window_days": days_available,
                        "capacity_unit": "minutes" if chosen["member"].get("available_hours_per_day") is not None else "work_units",
                    })
            if allocated_this_pass == 0:
                break

        stage_shortfall = remaining
        if stage_shortfall:
            overall_feasible = False
            total_shortfall += stage_shortfall
            warnings.append(f"{stage_name}: {stage_shortfall} units remain unallocated within the shared {days_available}-day capacity budget")
        allocations.extend(stage_rows)
        operation_results.append({
            "operation": stage_name,
            "required_quantity": stage_quantity,
            "allocated_quantity": stage_quantity - stage_shortfall,
            "shortfall": stage_shortfall,
            "member_count": len(stage_rows),
        })

    member_loads = []
    for member in active:
        member_id = str(member["id"])
        member_loads.append({
            "member_id": member_id,
            "member_name": member.get("full_name", "Member"),
            "existing_committed_workload": round(baseline_workload[member_id], 2),
            "proposed_workload": round(total_workload[member_id], 2),
            "workload_used": round(baseline_workload[member_id] + total_workload[member_id], 2),
            "capacity_budget": round(reference_budget[member_id], 2),
            "capacity_remaining": round(remaining_budget[member_id], 2),
            "capacity_unit": "minutes" if member.get("available_hours_per_day") is not None else "work_units",
            "utilisation_pct": round(100 * (baseline_workload[member_id] + total_workload[member_id]) / reference_budget[member_id], 1),
        })

    return {
        "feasible": overall_feasible,
        "shortfall": total_shortfall,
        "quantity": quantity,
        "days_available": days_available,
        "allocations": allocations,
        "operations": operation_results,
        "stage_count": len(stages),
        "member_count": len({row["member_id"] for row in allocations}),
        "member_capacity": member_loads,
        "total_estimated_labour_paise": sum(row["estimated_earnings_paise"] for row in allocations),
        "warnings": warnings,
        "capacity_policy": "One shared member capacity budget is consumed across all production operations, after accounting for approved and member-accepted open work.",
        "fairness_policy": "Within each production stage, work is shared across the least-loaded eligible members first; existing commitments, skill verification, preference and capacity are considered.",
        "requires_member_acceptance": True,
        "requires_leader_approval": True,
    }


def calculate_rescue_plan(tasks: list[dict[str, Any]], members: list[dict[str, Any]], days_remaining: int) -> dict[str, Any]:
    available_capacity = sum(
        int(m.get("capacity_per_day", 20)) * max(0, days_remaining)
        for m in members if m.get("available_today", False)
    )
    remaining_qty = sum(max(0, int(t.get("planned_quantity", 0)) - int(t.get("completed_quantity", 0))) for t in tasks)
    risk = "low" if remaining_qty <= available_capacity * 0.75 else "medium" if remaining_qty <= available_capacity else "high"
    suggestions = []
    for task in tasks:
        remaining = max(0, int(task.get("planned_quantity", 0)) - int(task.get("completed_quantity", 0)))
        if remaining:
            suggestions.append({
                "task_id": task.get("id"),
                "operation": task.get("operation"),
                "remaining_quantity": remaining,
                "recommendation": "Review available backup capacity and ask the member before reassignment",
                "requires_approval": True,
            })
    return {
        "risk_level": risk,
        "remaining_quantity": remaining_qty,
        "available_capacity": available_capacity,
        "days_remaining": max(0, days_remaining),
        "capacity_gap": max(0, remaining_qty - available_capacity),
        "suggestions": suggestions,
        "note": "This is a planning estimate. It does not change assignments or contact members automatically.",
    }


def money_rupees(paise: int) -> float:
    return round(int(paise) / 100, 2)
