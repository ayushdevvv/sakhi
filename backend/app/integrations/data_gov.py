import httpx
from app.core.config import settings


async def fetch_nrlm_village_records(limit: int = 100, offset: int = 0) -> dict:
    if not settings.data_gov_api_key or not settings.nrlm_resource_id:
        return {
            "connected": False,
            "reason": "Configure DATA_GOV_API_KEY and NRLM_RESOURCE_ID after confirming the live resource identifier with data.gov.in.",
            "catalog_url": "https://data.gov.in/catalog/national-rural-livelihoods-mission",
            "records": [],
        }
    url = f"https://api.data.gov.in/resource/{settings.nrlm_resource_id}"
    params = {"api-key": settings.data_gov_api_key, "format": "json", "limit": max(1, min(limit, 1000)), "offset": max(0, offset)}
    async with httpx.AsyncClient(timeout=35) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
        payload = response.json()
    return {"connected": True, "source": "Open Government Data Platform India", "resource_id": settings.nrlm_resource_id, "records": payload.get("records", []), "count": payload.get("count"), "raw_metadata": {k: v for k, v in payload.items() if k != "records"}}
