from app.services.public_data import public_data_status, public_state_enterprises


def test_she_leaps_public_aggregate_is_reconciled():
    data = public_state_enterprises()
    assert data["data_class"] == "public_aggregate_context"
    assert len(data["records"]) == 34
    assert data["total"] == sum(row["number_of_shg_enterprises"] for row in data["records"])
    assert data["total"] == 1_122_871
    assert "Not member counts" in data["caveat"]


def test_external_catalogues_are_reference_only_and_not_connected():
    status = public_data_status()
    catalogue = status["external_catalogues"]
    assert catalogue["status"] == "reference_only"
    assert catalogue["connector_ready"] is False
    assert catalogue["required_configuration"] == []
    assert "does not call external catalogue APIs" in catalogue["message"]
