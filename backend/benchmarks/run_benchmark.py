"""Measure the running verification endpoint with public, synthetic inputs."""

import argparse
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from time import perf_counter

import httpx

HERE = Path(__file__).resolve().parent


def measure(client: httpx.Client, case: dict) -> dict:
    started = perf_counter()
    response = client.post("/api/verify", json={"medications": case["medications"]})
    elapsed = round(1000 * (perf_counter() - started), 2)
    response.raise_for_status()
    result = response.json()
    findings = result["findings"]
    expected = case["expected"]
    abstained = result["status"] == "needs_review"
    if expected == "abstain":
        passed = abstained and not findings and not result["normalized"] and not result["schedule"]
    elif expected == "control":
        passed = not findings and not abstained and len(result["normalized"]) == len(case["medications"])
    else:
        passed = not abstained and any(
            f["kind"] == expected
            and set(f["ingredients"]) == set(case["ingredients"])
            and (expected != "interaction" or f["severity"] == "HIGH")
            for f in findings
        )
    return {
        "inputs": [item["name"] for item in case["medications"]],
        "expected": expected,
        "status": result["status"],
        "detected": [finding["title"] for finding in findings],
        "passed": passed,
        "latency_ms": elapsed,
        "evidence_sources": sorted({e["source"] for f in findings for e in f["evidence"]}),
        "warnings": result["warnings"],
    }


def summarize(rows: list[dict]) -> dict:
    positives = [r for r in rows if r["expected"] in ("interaction", "duplicate")]
    controls = [r for r in rows if r["expected"] == "control"]
    uncertain = [r for r in rows if r["expected"] == "abstain"]
    tp = sum(r["passed"] for r in positives)
    fp = sum(bool(r["detected"]) for r in controls)
    wrong = sum(bool(r["detected"]) and not r["passed"] for r in positives)
    precision = tp / max(1, tp + fp + wrong)
    recall = tp / len(positives)
    times = sorted(row["latency_ms"] for row in rows)
    return {
        "cases": len(rows),
        "passed": sum(r["passed"] for r in rows),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(2 * precision * recall / (precision + recall), 4) if tp else 0,
        "false_positive_rate": fp / len(controls),
        "abstention_rate": sum(r["passed"] for r in uncertain) / len(uncertain),
        "p50_ms": median(times),
        "p95_ms": times[math.ceil(len(times) * 0.95) - 1],
        "partial": sum(r["status"] == "partial" for r in rows),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default=os.getenv("API_BASE_URL", "http://127.0.0.1:8000"))
    args = parser.parse_args()
    cases = json.loads((HERE / "test_cases.json").read_text(encoding="utf-8"))
    with httpx.Client(base_url=args.url, timeout=60) as client:
        health = client.get("/health")
        health.raise_for_status()
        print(health.json(), flush=True)
        rows = [measure(client, case) for case in cases]
    metrics = summarize(rows)
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "endpoint": "/api/verify",
        "health": health.json(),
        "scope": "Synthetic rule and gate checks. Low confidence supplied, no image recognition measured.",
        "metrics": metrics,
        "results": rows,
    }
    target = HERE / "benchmark_results.json"
    target.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    table = (
        "| Precision | Recall | F1 | Abstention rate | p50 | p95 |\n"
        "|---:|---:|---:|---:|---:|---:|\n"
        f"| {metrics['precision']:.1%} | {metrics['recall']:.1%} | {metrics['f1']:.3f} "
        f"| {metrics['abstention_rate']:.1%} | {metrics['p50_ms']:.0f} ms | {metrics['p95_ms']:.0f} ms |\n"
    )
    (HERE / "benchmark_summary.md").write_text(table, encoding="utf-8")
    print(table)
    for row in rows:
        if not row["passed"]:
            print("Failed", row["inputs"], row["detected"], row["status"])
    if metrics["passed"] != len(rows):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
