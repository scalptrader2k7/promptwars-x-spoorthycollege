"""Independent standard-library checks on generated JSON/CSV metric arithmetic."""
import csv
import hashlib
import json
import math
from collections import Counter
from pathlib import Path

root = Path("benchmark")
run = json.loads((root / "results/results.json").read_text(encoding="utf-8"))
summary = json.loads((root / "results/summary.json").read_text(encoding="utf-8"))
manifest = json.loads((root / "frozen-manifest.json").read_text(encoding="utf-8"))
policy = json.loads((root / "policy.json").read_text(encoding="utf-8"))
assert hashlib.sha256((root / "dataset.json").read_bytes()).hexdigest() == run["datasetSha256"] == manifest["datasetSha256"] == summary["datasetSha256"]
assert hashlib.sha256((root / "policy.json").read_bytes()).hexdigest() == run["policySha256"] == manifest["policySha256"]
assert run["threshold"] == summary["threshold"] == policy["positiveScoreThreshold"] == 15
assert run["model"] == summary["model"] and run["origin"] == "measured"
assert run == json.loads((root / "results/public.json").read_text(encoding="utf-8")), "Public result mismatch"
for file, checksum in manifest["detectorFiles"].items():
    assert hashlib.sha256(Path(file).read_bytes()).hexdigest() == checksum, f"Frozen detector changed: {file}"
assert hashlib.sha256(json.dumps(manifest["detectorFiles"], separators=(",", ":")).encode()).hexdigest() == run["detectorSha256"]
cases = {c["id"]: c for c in json.loads((root / "dataset.json").read_text(encoding="utf-8"))["cases"]}
assert Counter(c["expected"] for c in cases.values()) == {"scam": 50, "legitimate": 40, "ambiguous": 10}
assert all(all(r[k] == cases[r["id"]][k] for k in ["expected", "category", "language"]) for r in run["rows"])
assert len(run["rows"]) == len({row["id"] for row in run["rows"]}) == 100
with (root / "results/results.csv").open(encoding="utf-8", newline="") as handle:
    csv_rows = list(csv.DictReader(handle))
assert len(csv_rows) == len({(r["id"], r["mode"]) for r in csv_rows}) == 300
for mode in ["rules", "gemini", "hybrid"]:
    rows = [r for r in run["rows"] if r["expected"] != "ambiguous"]
    csv_mode = {r["id"]: r for r in csv_rows if r["mode"] == mode}
    assert all(csv_mode[r["id"]]["prediction"] == r[mode]["prediction"] for r in run["rows"])
    tp = sum(r["expected"] == "scam" and r[mode]["prediction"] == "scam" for r in rows)
    tn = sum(r["expected"] == "legitimate" and r[mode]["prediction"] == "legitimate" for r in rows)
    fp = sum(r["expected"] == "legitimate" and r[mode]["prediction"] == "scam" for r in rows)
    fn = sum(r["expected"] == "scam" and r[mode]["prediction"] == "legitimate" for r in rows)
    m = summary["modes"][mode]
    assert [tp, tn, fp, fn] == [m[k] for k in ["tp", "tn", "fp", "fn"]]
    assert math.isclose(m["accuracy"], (tp + tn) / 90)
    assert math.isclose(m["recall"], tp / 50)
    assert math.isclose(m["falsePositiveRate"], fp / 40)
    assert math.isclose(m["falseNegativeRate"], fn / 50)
    assert math.isclose(m["coverage"], (tp + tn + fp + fn) / 90)
    assert math.isclose(m["missedPositiveRate"], (50 - tp) / 50)
    for label in ["scam", "legitimate"]:
        for prediction in ["scam", "legitimate", "abstain", "error", "unexecuted"]:
            assert m["matrix"][label][prediction] == sum(r["expected"] == label and r[mode]["prediction"] == prediction for r in rows)
    assert sum(m["matrix"]["scam"].values()) == 50
    assert sum(m["matrix"]["legitimate"].values()) == 40
    assert sum(m["ambiguous"].values()) == 10
assert sum(r["providerRequests"] for r in run["rows"]) == summary["uniqueProviderRequests"]
assert sum(r.get("providerAttempts", r["providerRequests"]) for r in run["rows"]) == summary.get("providerRequestAttempts", summary["uniqueProviderRequests"])
for key, statuses in [("providerCompleted", ["completed"]), ("providerFailed", ["error", "interrupted"]), ("providerUnexecuted", ["not_requested"])]:
    assert summary[key] == sum(r["providerStatus"] in statuses for r in run["rows"])
paired = [r for r in run["rows"] if r["providerStatus"] == "completed"]
assert summary["pairedCompletedSubset"]["composition"] == {label: sum(r["expected"] == label for r in paired) for label in ["scam", "legitimate", "ambiguous"]}
for population, section in [(run["rows"], summary["modes"]), (paired, summary["pairedCompletedSubset"]["modes"])]:
    definitive = [r for r in population if r["expected"] != "ambiguous"]
    positives = sum(r["expected"] == "scam" for r in definitive)
    for mode in ["rules", "gemini", "hybrid"]:
        m = section[mode]
        for label in ["scam", "legitimate"]:
            for prediction, count in m["matrix"][label].items():
                assert count == sum(r["expected"] == label and r[mode]["prediction"] == prediction for r in definitive)
        tp, tn, fp, fn = m["matrix"]["scam"]["scam"], m["matrix"]["legitimate"]["legitimate"], m["matrix"]["legitimate"]["scam"], m["matrix"]["scam"]["legitimate"]
        assert [m[k] for k in ["tp", "tn", "fp", "fn"]] == [tp, tn, fp, fn]
        assert m["n"] == len(definitive)
        def divide(a, b):
            return a / b if b else None
        precision, recall = divide(tp, tp + fp), divide(tp, positives)
        f1 = None if precision is None or recall is None else 2 * precision * recall / (precision + recall) if precision + recall else 0
        expected = {"accuracy": divide(tp + tn, len(definitive)),
                    "coverage": divide(tp + tn + fp + fn, len(definitive)),
                    "precision": precision, "recall": recall, "f1": f1,
                    "conditionalAccuracy": divide(tp + tn, tp + tn + fp + fn)}
        for key, value in expected.items():
            assert m[key] is None if value is None else m[key] is not None and math.isclose(m[key], value), f"{mode}: {key}"
        for key, prediction in [("abstentions", "abstain"), ("errors", "error"), ("unexecuted", "unexecuted")]:
            assert m[key] == sum(r[mode]["prediction"] == prediction for r in definitive)
        assert m["ambiguous"] == {p: sum(r["expected"] == "ambiguous" and r[mode]["prediction"] == p for r in population) for p in m["ambiguous"]}
for entry in csv_rows:
    r = next(r for r in run["rows"] if r["id"] == entry["id"])
    measured = r[entry["mode"]]
    for column, key in [("score", "score"), ("latency_ms", "latencyMs"), ("evidence_count", "evidenceCount")]:
        assert entry[column] == "" if measured[key] is None else float(entry[column]) == measured[key]
    assert entry["assessment_status"] == (measured["assessmentStatus"] or "")
    assert entry["indicators"] == "|".join(measured["indicators"])
    assert entry["shared_provider_status"] == r["providerStatus"]
    assert entry["provider_error"] == (r["providerError"] or "")
    assert all(entry[k] == r[k] for k in ["expected", "category", "language"])
    assert int(entry["unique_provider_requests"]) == (r["providerRequests"] if entry["mode"] == "gemini" else 0)
    assert int(entry["provider_request_attempts"]) == (r.get("providerAttempts", r["providerRequests"]) if entry["mode"] == "gemini" else 0)
if summary["providerRequestAttempts"] > summary["uniqueProviderRequests"] and policy["retries"] == 0:
    print("PROVENANCE NOTE: saved attempts include retries; frozen policy says retries=0. See docs/BENCHMARK.md.")
print("PASS: frozen hashes, public mirror, 100 cases /300 CSV rows, attempts and full/paired metrics; read-only, no provider calls")
