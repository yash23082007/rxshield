"""Bundled rule profiles and formulation-specific brand mappings."""

import json
from pathlib import Path
from typing import Any

_PATH = Path(__file__).parents[1] / "data" / "safety_rules.json"
RULES: dict[str, Any] = json.loads(_PATH.read_text(encoding="utf-8-sig"))
