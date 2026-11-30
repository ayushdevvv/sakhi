from app.services.business import calculate_costing, generate_fair_allocation, calculate_rescue_plan


def test_costing_uses_gross_margin_formula_and_integer_paise():
    result = calculate_costing(500, {
        "materials_paise": 1_200_000,
        "labour_paise": 750_000,
        "packaging_paise": 150_000,
        "transport_paise": 100_000,
        "overheads_paise": 100_000,
        "wastage_paise": 100_000,
        "target_margin_bps": 2500,
    })
    assert result["total_cost_paise"] == 2_400_000
    assert result["quote_paise"] == 3_200_000
    assert result["contribution_paise"] == 800_000
    assert result["per_unit_cost_paise"] == 4_800


def test_allocation_is_proposal_and_covers_all_stage_volume_when_capacity_sufficient():
    members = [
        {"id": "a", "full_name": "A", "skills": ["cutting", "stitching"], "verified_skills": ["cutting", "stitching"], "capacity_per_day": 100, "available_today": True},
        {"id": "b", "full_name": "B", "skills": ["finishing", "packing"], "verified_skills": ["finishing", "packing"], "capacity_per_day": 100, "available_today": True},
    ]
    result = generate_fair_allocation(100, members, [
        {"name": "cutting", "skill": "cutting", "rate_paise": 500},
        {"name": "stitching", "skill": "stitching", "rate_paise": 700},
        {"name": "finishing", "skill": "finishing", "rate_paise": 500},
        {"name": "packing", "skill": "packing", "rate_paise": 300},
    ], days_available=2)
    assert result["feasible"] is True
    assert result["requires_member_acceptance"] is True
    assert result["requires_leader_approval"] is True
    for stage in ["cutting", "stitching", "finishing", "packing"]:
        assert sum(x["planned_quantity"] for x in result["allocations"] if x["operation"] == stage) == 100


def test_allocation_reports_capacity_gap():
    result = generate_fair_allocation(100, [{"id":"a", "full_name":"A", "skills":["stitching"], "verified_skills":["stitching"], "capacity_per_day":10, "available_today":True}],
                                      [{"name":"stitching", "skill":"stitching"}], days_available=2)
    assert result["feasible"] is False
    assert result["warnings"]


def test_rescue_plan_does_not_claim_to_reassign():
    result = calculate_rescue_plan([{"id":"t1","operation":"stitching","planned_quantity":100,"completed_quantity":30}],
                                   [{"capacity_per_day":10,"available_today":True}], days_remaining=2)
    assert result["remaining_quantity"] == 70
    assert result["capacity_gap"] == 50
    assert result["suggestions"][0]["requires_approval"] is True


def test_allocation_uses_one_shared_capacity_budget_across_operations():
    members = [
        {"id": "a", "full_name": "A", "skills": ["cutting", "stitching"], "verified_skills": ["cutting", "stitching"], "capacity_per_day": 100, "available_today": True},
        {"id": "b", "full_name": "B", "skills": ["finishing", "packing"], "verified_skills": ["finishing", "packing"], "capacity_per_day": 100, "available_today": True},
    ]
    stages = [
        {"name": "cutting", "skill": "cutting"},
        {"name": "stitching", "skill": "stitching"},
        {"name": "finishing", "skill": "finishing"},
        {"name": "packing", "skill": "packing"},
    ]
    result = generate_fair_allocation(100, members, stages, days_available=2)
    assert result["feasible"] is True
    # Member capacity is shared by all operations rather than reset per stage.
    # Each specialist has 200 total work units across two matching stages.
    for member_id in ("a", "b"):
        used = sum(row["planned_quantity"] for row in result["allocations"] if row["member_id"] == member_id)
        assert used <= 200
    assert len(result["operations"]) == 4


def test_allocation_reports_total_shortfall_across_multiple_stages():
    members = [{"id": "a", "full_name": "A", "skills": ["cutting", "stitching"], "verified_skills": ["cutting", "stitching"], "capacity_per_day": 10, "available_today": True}]
    result = generate_fair_allocation(100, members, [
        {"name": "cutting", "skill": "cutting"},
        {"name": "stitching", "skill": "stitching"},
    ], days_available=1)
    assert result["feasible"] is False
    assert result["shortfall"] == 190


def test_costing_rejects_invalid_margin_and_non_positive_quantity():
    import pytest
    with pytest.raises(ValueError):
        calculate_costing(0, {})
    with pytest.raises(ValueError):
        calculate_costing(10, {"target_margin_bps": 9000, "materials_paise": 100})
    with pytest.raises(ValueError):
        calculate_costing(10, {"target_margin_bps": 2000})


def test_allocation_rejects_zero_piece_rate():
    import pytest
    with pytest.raises(ValueError, match="positive agreed piece rate"):
        generate_fair_allocation(10, [{"id": "a", "skills": ["stitching"], "verified_skills": ["stitching"], "capacity_per_day": 20, "available_today": True}],
                                 [{"name": "stitching", "skill": "stitching", "rate_paise": 0}])


def test_allocation_does_not_assign_unverified_declared_skills():
    result = generate_fair_allocation(10, [
        {"id": "a", "full_name": "A", "skills": ["stitching"], "verified_skills": [], "capacity_per_day": 20, "available_today": True}
    ], [{"name": "stitching", "skill": "stitching", "rate_paise": 100}], days_available=2)
    assert result["feasible"] is False
    assert result["allocations"] == []
    assert any("leader-verified" in warning for warning in result["warnings"])


def test_costing_rejects_negative_cost_components():
    import pytest
    with pytest.raises(ValueError, match="cannot be negative"):
        calculate_costing(10, {"materials_paise": -100, "labour_paise": 100})


def test_fairwork_balances_equal_capacity_members_instead_of_filling_first_member():
    members = [
        {"id": "a", "full_name": "A", "skills": ["stitching"], "verified_skills": ["stitching"], "capacity_per_day": 60, "available_today": True},
        {"id": "b", "full_name": "B", "skills": ["stitching"], "verified_skills": ["stitching"], "capacity_per_day": 60, "available_today": True},
        {"id": "c", "full_name": "C", "skills": ["stitching"], "verified_skills": ["stitching"], "capacity_per_day": 60, "available_today": True},
    ]
    result = generate_fair_allocation(90, members, [{"name": "stitching", "skill": "stitching", "rate_paise": 100}], days_available=2)
    by_member = {member_id: sum(row["planned_quantity"] for row in result["allocations"] if row["member_id"] == member_id)
                 for member_id in ("a", "b", "c")}
    assert result["feasible"] is True
    assert sorted(by_member.values()) == [30, 30, 30]


def test_fairwork_reduces_capacity_by_existing_approved_workload():
    member = {"id": "a", "full_name": "A", "skills": ["stitching"], "verified_skills": ["stitching"],
              "capacity_per_day": 50, "committed_work_units": 40, "available_today": True}
    result = generate_fair_allocation(20, [member], [{"name": "stitching", "skill": "stitching", "rate_paise": 100}], days_available=1)
    assert result["feasible"] is False
    assert result["shortfall"] == 10


def test_fairwork_uses_hour_budget_and_existing_committed_minutes():
    member = {"id": "a", "full_name": "A", "skills": ["stitching"], "verified_skills": ["stitching"],
              "available_hours_per_day": 2, "committed_minutes": 110, "available_today": True}
    result = generate_fair_allocation(20, [member], [{"name": "stitching", "skill": "stitching", "rate_paise": 100, "minutes_per_unit": 1}], days_available=1)
    assert result["feasible"] is False
    assert result["shortfall"] == 10


def test_allocation_does_not_assume_availability_when_profile_omits_it():
    result = generate_fair_allocation(10, [
        {"id": "a", "full_name": "A", "skills": ["stitching"], "verified_skills": ["stitching"], "capacity_per_day": 20}
    ], [{"name": "stitching", "skill": "stitching", "rate_paise": 100}], days_available=2)
    assert result["feasible"] is False
    assert result["allocations"] == []
    assert "No available members" in result["warnings"]
