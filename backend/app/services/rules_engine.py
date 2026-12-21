"""Match ingredients against the curated rules without network calls.

Severity describes review priority in this prototype. Only explicit ingredient
matches can trigger a finding. No dose or patient-specific risk is inferred.
"""

from app.schemas import Finding, NormalizedMedication
from app.services.data import RULES

_PRIORITY = {"HIGH": 0, "MODERATE": 1, "INFO": 2}


def check(meds: list[NormalizedMedication]) -> list[Finding]:
    """Report each shared ingredient and each interacting pair once per list."""
    products: dict[str, set[int]] = {}
    for index, med in enumerate(meds):
        for ingredient in med.ingredients:
            products.setdefault(ingredient.casefold().strip(), set()).add(index)

    findings: list[Finding] = []
    duplicates = RULES["duplicates"]
    for ingredient, indices in products.items():
        if len(indices) < 2 or ingredient in RULES["exposures"]:
            continue
        profile = duplicates.get(ingredient, duplicates["default"])
        findings.append(
            Finding(
                kind="duplicate",
                title=f"Duplicate {ingredient}",
                medications=[meds[i].medication.name for i in sorted(indices)],
                ingredients=[ingredient],
                **profile,
            )
        )

    for rule in RULES["interactions"]:
        primary, partner = rule["pair"]
        if primary not in products or partner not in products:
            continue
        indices = products[primary] | products[partner]
        if len(indices) < 2:
            # A single combination product is not a pair of separate entries.
            continue
        profile = RULES["profiles"][rule["profile"]]
        title = f"{primary.capitalize()} + {partner.capitalize()}"
        if profile["kind"] == "class_overlap":
            title = f"NSAID overlap ({title})"
        findings.append(
            Finding(
                title=title,
                medications=[meds[i].medication.name for i in sorted(indices)],
                ingredients=[primary, partner],
                **profile,
            )
        )

    return sorted(findings, key=lambda finding: _PRIORITY[finding.severity])
