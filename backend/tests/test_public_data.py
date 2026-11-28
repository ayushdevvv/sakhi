from app.services.public_data import public_data_status, public_state_enterprises


def test_she_leaps_public_aggregate_is_reconciled():
    data = public_state_enterprises()
    assert data["data_class"] == "public_aggregate_context"
    assert len(data["records"]) == 34
    assert data["total"] == sum(row["number_of_shg_enterprises"] for row in data["records"])
    assert data["total"] == 1_122_871
    assert "Not member counts" in data["caveat"]


def test_ogd_resource_is_not_fabricated_or_marked_ready_by_default():
    status = public_data_status()
    assert status["ogd_dataset"]["required_configuration"] == ["DATA_GOV_API_KEY", "NRLM_RESOURCE_ID"]
    assert status["ogd_dataset"]["connector_ready"] is False
    assert "Never infer member identities" in status["ogd_dataset"]["warning"]
