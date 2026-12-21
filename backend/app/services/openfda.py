"""Single-ingredient reference labels with traceable verbatim excerpts."""

import asyncio
import re
from urllib.parse import urlencode

import httpx

from app.config import OPENFDA_API_KEY
from app.schemas import Evidence, Finding
from app.services.http import JsonClient

client = JsonClient("https://api.fda.gov", capacity=64, interval=0.26)
ENDPOINT = "/drug/label.json"
SECTIONS = (
    "drug_interactions",
    "boxed_warning",
    "contraindications",
    "warnings",
    "do_not_use",
    "active_ingredient",
    "dosage_and_administration",
)
# Search exact generics to avoid unrelated combination products.
SALT_NAMES = {
    "warfarin": "warfarin sodium",
    "dextromethorphan": "dextromethorphan hydrobromide",
    "doxylamine": "doxylamine succinate",
    "sildenafil": "sildenafil citrate",
    "metformin": "metformin hydrochloride",
    "tramadol": "tramadol hydrochloride",
    "sertraline": "sertraline hydrochloride",
    "fluoxetine": "fluoxetine hydrochloride",
    "clopidogrel": "clopidogrel bisulfate",
}


def record_url(record_id: str) -> str:
    return client.base_url + ENDPOINT + "?" + urlencode({"search": f'id:"{record_id}"'})


# Verified excerpts from openFDA records for the demo in case of an outage.
_SNAPSHOTS = {
    "warfarin": (
        "b8c33971-54b3-4971-bf7f-1bec66999a29",
        "Warfarin Sodium",
        "drug_interactions",
        [
            "Table 3: Drugs that Can Increase the Risk of Bleeding",
            "Non-steroidal Anti-Inflammatory Agents celecoxib, diclofenac, diflunisal, fenoprofen, ibuprofen",
        ],
    ),
    "acetaminophen": (
        "ee8e3aa2-8550-41c7-9911-0723b3fb2f87",
        "Pain Reliever Extra Strength",
        "warnings",
        [
            "Liver warning: This product contains acetaminophen.",
            "with other drugs containing acetaminophen",
        ],
    ),
    "lisinopril": (
        "03a22769-c7ac-496c-80c4-98f76c371987",
        "Lisinopril",
        "drug_interactions",
        [
            "NSAIDS: Increased risk of renal impairment and loss of antihypertensive efficacy ( 7.3 )"
        ],
    ),
}


def _snapshot(ingredient: str) -> list[Evidence]:
    if ingredient not in _SNAPSHOTS:
        return []
    record_id, name, section, quotes = _SNAPSHOTS[ingredient]
    return [
        Evidence(
            source="snapshot",
            ingredient=ingredient,
            label_name=name,
            label_id=record_id,
            section=section,
            quote=quote,
            source_url=record_url(record_id),
        )
        for quote in quotes
    ]


async def labels(ingredient: str) -> list[Evidence]:
    """Use only records for the requested generic, including its known salt form."""
    generic = SALT_NAMES.get(ingredient, ingredient).upper()
    if not re.fullmatch(r"[\w .,'()+-]+", generic):
        return []
    params = {"search": f'openfda.generic_name.exact:"{generic}"'}
    if OPENFDA_API_KEY:
        params["api_key"] = OPENFDA_API_KEY
    try:
        result = await asyncio.wait_for(
            client.get(ENDPOINT, limit=3, **params), timeout=8
        )
        for record in result.get("results", []):
            fields = record["openfda"]
            if [value.upper() for value in fields["generic_name"]] != [generic]:
                continue
            if len(fields.get("substance_name", [])) > 1:
                continue
            record_id = record["id"]
            name = (fields.get("brand_name") or [generic])[0]
            items = [
                Evidence(
                    ingredient=ingredient,
                    label_name=name,
                    label_id=record_id,
                    section=section,
                    quote=content,
                    source_url=record_url(record_id),
                )
                for section in SECTIONS
                for content in record.get(section, [])
                if isinstance(content, str) and content.strip()
            ]
            if items:
                return items
    except (
        TimeoutError,
        httpx.HTTPError,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return _snapshot(ingredient)
    return _snapshot(ingredient)


def _excerpt(item: Evidence, match: re.Match[str]) -> Evidence:
    """Preserve original spacing, punctuation and case, even in flattened tables."""
    text = item.quote
    left = max(0, match.start() - 400)
    right = min(len(text), match.end() + 180)
    if left:
        next_space = text.find(" ", left, match.start())
        if next_space >= 0:
            left = next_space + 1
    if right < len(text):
        last_space = text.rfind(" ", match.end(), right)
        if last_space > match.end():
            right = last_space
    return item.model_copy(update={"quote": text[left:right]})


def matching_excerpts(
    finding: Finding, labels_by_drug: dict[str, list[Evidence]]
) -> list[Evidence]:
    """Try the partner name first, then class terms specified by the rule."""
    primary, *partners = finding.ingredients
    primary_terms = partners + finding.evidence_terms
    lookups = [(primary, primary_terms or [primary])]
    lookups.extend((drug, [primary]) for drug in partners)
    for ingredient, terms in lookups:
        items = labels_by_drug.get(ingredient, [])
        if items and items[0].source == "snapshot":
            # A fragment of a drug table must not support a different pairing.
            if ingredient == primary and finding.ingredients in (
                ["warfarin", "ibuprofen"],
                ["acetaminophen"],
                ["lisinopril", "ibuprofen"],
            ):
                return items
            continue
        for term in terms:
            for item in items:
                if item.section == "dosage_and_administration":
                    continue
                if partners and item.section == "active_ingredient":
                    continue
                if not partners and not finding.evidence_terms and item.section != "active_ingredient":
                    continue
                match = re.search(
                    r"(?<!\w)" + re.escape(term) + r"(?!\w)", item.quote, re.IGNORECASE
                )
                if match:
                    return [_excerpt(item, match)]
    return []


def preview(items: list[Evidence]) -> list[Evidence]:
    """Return a short sample per available section for the trace."""
    sections: dict[str, Evidence] = {}
    for item in items:
        if item.section not in sections:
            sections[item.section] = item.model_copy(update={"quote": item.quote[:420]})
    return list(sections.values())
