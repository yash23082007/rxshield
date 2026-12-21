"""Resolve medication names to active RxNorm ingredients, retaining lookup provenance."""

import asyncio
import re
from difflib import get_close_matches

import httpx

from app.schemas import Medication, NormalizedMedication
from app.services.data import RULES
from app.services.http import JsonClient

client = JsonClient("https://rxnav.nlm.nih.gov/REST")

# NLM RxNav, checked 2026-12-21 via /REST/rxcui.json?name=<ingredient>&search=2
# and /REST/rxcui/<id>/related.json?tty=IN. These identify ingredients only.
_DEMO_INGREDIENT_IDS = {
    "acetaminophen": "161",
    "dextromethorphan": "3289",
    "doxylamine": "3642",
    "ibuprofen": "5640",
    "lisinopril": "29046",
    "warfarin": "11289",
}
_DEMO_INGREDIENT_NAMES = {code: name for name, code in _DEMO_INGREDIENT_IDS.items()}
_EXPOSURES = frozenset(RULES["exposures"])
_DOSE = re.compile(
    r"(?P<name>.+?)\s+(?P<dose>\d{1,6}(?:\.\d{1,6})?\s{0,8}(?:mg|mcg|µg|g|ml|iu|units?))",
    re.IGNORECASE,
)


async def _concept_ids(name: str) -> list[str]:
    result = await client.get("/rxcui.json", name=name, search=2)
    return (result.get("idGroup") or {}).get("rxnormId") or []


async def _ingredients(rxcui: str) -> dict[str, str]:
    # After a live name lookup, a known IN concept is already its own ingredient.
    if name := _DEMO_INGREDIENT_NAMES.get(rxcui):
        return {name: rxcui}
    data = await client.get(f"/rxcui/{rxcui}/related.json", tty="IN")
    groups = (data.get("relatedGroup") or {}).get("conceptGroup") or []
    return {
        item["name"].casefold(): item["rxcui"]
        for group in groups
        for item in group.get("conceptProperties") or []
        if item.get("name")
        and item.get("rxcui")
        and item.get("tty", group.get("tty")) == "IN"
    }


async def _ingredient_id(name: str) -> str | None:
    """Verify the ingredient independently when a retail label has no product code."""
    try:
        ids = await _concept_ids(name)
        if len(ids) == 1:
            return (await _ingredients(ids[0])).get(name)
    except (httpx.HTTPError, ValueError):
        return _DEMO_INGREDIENT_IDS.get(name)
    return None


async def _suggestions(name: str) -> list[str]:
    """Approximate names may help the user edit an entry but never trigger rules."""
    data = await client.get("/approximateTerm.json", term=name, maxEntries=3, option=1)
    candidates = (data.get("approximateGroup") or {}).get("candidate") or []
    names = {item["name"].casefold() for item in candidates if item.get("name")}
    return get_close_matches(name, names, n=3, cutoff=0.75)


async def normalize(med: Medication) -> NormalizedMedication:
    """Require one concept, a consistent ingredient set, or an explicit local alias."""
    match = _DOSE.fullmatch(med.name)
    if match:
        dose = match["dose"]
        if (
            med.dosage
            and med.dosage.replace(" ", "").casefold()
            != dose.replace(" ", "").casefold()
        ):
            return NormalizedMedication(medication=med, source="review")
        med = med.model_copy(update={"name": match["name"].strip(), "dosage": dose})

    name = " ".join(med.name.casefold().split())
    alias = RULES["aliases"].get(name, [])
    if _EXPOSURES.intersection(alias):
        return NormalizedMedication(
            medication=med, source="local_alias", ingredients=alias
        )

    try:
        ids = await _concept_ids(name)
        if len(ids) > 1:
            return NormalizedMedication(medication=med, source="review")
        if ids:
            rxcui = ids[0]
            ingredients = await _ingredients(rxcui)
            if ingredients and alias and set(ingredients) != set(alias):
                return NormalizedMedication(medication=med, source="review")
            if len(ingredients) > 1 and not alias:
                # A brand family can span multiple formulations. Accept only a
                # specific combination concept or an exact, curated label alias.
                data = await client.get(f"/rxcui/{rxcui}/properties.json")
                if (data.get("properties") or {}).get("tty") not in {
                    "MIN",
                    "SBD",
                    "SCD",
                }:
                    return NormalizedMedication(medication=med, source="review")
            if ingredients:
                return NormalizedMedication(
                    medication=med,
                    rxcui=rxcui,
                    source="rxnorm",
                    ingredients=sorted(ingredients),
                    ingredient_rxcuis=ingredients,
                )
        if not alias:
            return NormalizedMedication(
                medication=med, source="review", suggestions=await _suggestions(name)
            )
        codes = await asyncio.gather(*(_ingredient_id(item) for item in alias))
    except (httpx.HTTPError, ValueError):
        if not alias:
            suggestions = get_close_matches(name, RULES["aliases"], n=3, cutoff=0.8)
            return NormalizedMedication(
                medication=med, source="unresolved", suggestions=suggestions
            )
        codes = [_DEMO_INGREDIENT_IDS.get(item) for item in alias]

    return NormalizedMedication(
        medication=med,
        source="local_alias",
        ingredients=alias,
        ingredient_rxcuis={item: code for item, code in zip(alias, codes) if code},
    )
