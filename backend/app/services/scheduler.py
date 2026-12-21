"""Organize only the timing entered on the original list."""

import re

from app.schemas import Medication, ScheduleEntry

SLOTS = ("Morning", "Afternoon", "Evening", "Night")
TIMES = {
    "morning": "Morning",
    "am": "Morning",
    "सुबह": "Morning",
    "afternoon": "Afternoon",
    "noon": "Afternoon",
    "दोपहर": "Afternoon",
    "evening": "Evening",
    "शाम": "Evening",
    "night": "Night",
    "bedtime": "Night",
    "रात": "Night",
}
_PREFIX = re.compile(r"^(?:once daily |daily |every day )")
_PART = re.compile(r"(?:in the |at |every |each )?(\w+)(?: daily| every day)?")


def _slots(frequency: str) -> list[str]:
    # Never infer a clock time for interval-only, conditional or unclear directions.
    text = " ".join(frequency.casefold().split()).strip(". ")
    text = _PREFIX.sub("", text)
    slots: list[str] = []
    for part in re.split(r"\s*(?:,|&|\band\b|और)\s*", text):
        part = part.strip()
        match = _PART.fullmatch(part)
        token = match[1] if match else part
        if token not in TIMES:
            return ["Unspecified"]
        slots.append(TIMES[token])
    return list(dict.fromkeys(slots))


def schedule(meds: list[Medication]) -> dict[str, list[ScheduleEntry]]:
    result: dict[str, list[ScheduleEntry]] = {
        slot: [] for slot in (*SLOTS, "Unspecified")
    }
    for med in meds:
        entry = ScheduleEntry(name=med.name, dosage=med.dosage, frequency=med.frequency)
        for slot in _slots(med.frequency):
            result[slot].append(entry)
    return result
