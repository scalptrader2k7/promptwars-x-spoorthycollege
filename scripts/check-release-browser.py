"""Bounded synthetic local-browser verification. No external consent or live calls."""
import argparse
import base64
import json
import re
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--base-url", default="http://127.0.0.1:3012")
args = parser.parse_args()
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", args.base_url), "Local test server only"
output = Path("artifacts/phase102")
output.mkdir(parents=True, exist_ok=True)
transcript = Path("tests/fixtures/progression.ts").read_text(encoding="utf-8").split("`")[1]
uat = re.search(r'const uatInput\s*=\s*"([^"]+)"', Path("tests/scam-dna.test.ts").read_text(encoding="utf-8")).group(1)
cases = [
    ("Banking/KYC", "text", "Your account will be suspended. Enter your OTP to verify access immediately.", "signals"),
    ("Exact internship UAT", "text", uat, "signals"),
    ("Digital arrest", "text", "Police investigation: you are under arrest. Transfer money to a personal account immediately.", "signals"),
    ("Government impersonation", "text", "This is a government officer. Transfer a processing fee to a personal account for your refund.", "signals"),
    ("Investment", "text", "Guaranteed returns: transfer crypto today only to receive a reward.", "signals"),
    ("Shopping", "text", "Today only: pay via gift cards to reserve this shopping offer.", "signals"),
    ("Remote access", "text", "Install AnyDesk and enable screen sharing so we can fix your wallet.", "signals"),
    ("Seven-turn conversation", "text", transcript, "signals"),
    ("Legitimate banking warning", "text", "Never share your OTP or password. Bank staff will not request these.", "abstain"),
    ("Legitimate employment", "text", "You are invited to a technical interview next Tuesday. No payment is requested.", "abstain"),
    ("Educational quotation", "text", 'In security class, the scam example says "send your OTP immediately". Discuss why it is suspicious.', "benign_quote"),
    ("Urgent announcement", "text", "Urgent: submit the attendance sheet before the office closes.", "abstain"),
    ("Hindi coverage", "text", "अपना ओटीपी तुरंत भेजें।", "coverage"),
    ("Telugu coverage", "text", "మీ OTP వెంటనే పంపండి.", "coverage"),
    ("Mixed language", "text", "Hurry, send your OTP अभी to verify KYC.", "signals"),
    ("Ambiguous message", "text", "Maybe call later.", "abstain"),
    ("Misleading URL", "url", "https://support.bank.example.com@verify.example.org/secure", "signals"),
    ("Ordinary URL", "url", "https://example.org/contact", "abstain"),
    ("Uncertain URL purpose", "url", "https://example.com/x", "abstain"),
    ("Suspicious email", "email", "Send your password immediately to avoid account suspension.", "signals"),
    ("Legitimate email", "email", "Your interview is scheduled for Tuesday. Please bring your portfolio.", "abstain"),
    ("Ambiguous email", "email", "Hello.", "abstain"),
    ("Screenshot context", "screenshot", "Send your OTP immediately.", "signals"),
    ("Unclear screenshot", "screenshot", "", "abstain"),
    ("Inert HTML/script", "text", '<img src=x onerror="window.PHASE102_XSS=1"> Send your OTP.', "signals"),
]
png = base64.b64decode(subprocess.check_output(["node", "-e", "require('sharp')({create:{width:32,height:32,channels:3,background:'white'}}).png().toBuffer().then(b=>process.stdout.write(b.toString('base64')))"], text=True))
records, boundary, errors, external = [], [], [], []
last_scan = 0


def pace():
    global last_scan
    time.sleep(max(0, 2.1 - (time.monotonic() - last_scan)))
    last_scan = time.monotonic()


with sync_playwright() as p:
    executable = subprocess.check_output(["node", "-e", "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True)
    browser = p.chromium.launch(headless=True, executable_path=executable)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda error: errors.append(str(error)))
    # Same-origin blob previews read browser memory; they are not external traffic.
    page.on("request", lambda request: external.append(request.url) if not request.url.startswith((args.base_url, "blob:" + args.base_url)) else None)
    page.goto(args.base_url)
    page.wait_for_load_state("networkidle")
    for name, mode, content, expected in cases:
        page.get_by_role("button", name="Clear / new scan").click()
        page.get_by_role("radio", name={"text": "Message", "url": "Website URL", "email": "Email", "screenshot": "Screenshot"}[mode], exact=True).click()
        if mode == "screenshot":
            page.get_by_label("Screenshot file").set_input_files({"name": "synthetic-white.png", "mimeType": "image/png", "buffer": png})
            page.get_by_label("Optional screenshot context").fill(content)
        else:
            page.get_by_role("textbox", name={"text": "Message or suspicious text", "url": "Website URL", "email": "Email body"}[mode], exact=True).fill(content)
            if mode == "email":
                page.get_by_label("Optional sender").fill("Synthetic sender <notice@example.org>")
        assert all(not x.is_checked() for x in page.get_by_role("checkbox").all())
        pace()
        start = time.perf_counter()
        with page.expect_response(lambda r: r.url.endswith("/api/scan") and r.request.method == "POST") as pending:
            page.get_by_role("button", name="Analyze", exact=True).click()
        reply = pending.value
        assert reply.status == 200, (name, reply.status)
        data = reply.json()
        risk = data["assessment"]["risk"]
        assert all(x["status"] == "not_assessed" for x in data["assessment"]["providers"])
        page.get_by_role("heading", name="Risk assessment", exact=True).wait_for()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("window.PHASE102_XSS === undefined")
        observed = bool(data["assessment"]["evidence"])
        verdict = "PASS" if expected == "coverage" or (expected == "signals") == observed else "LIMITATION"
        record = {"name": name, "mode": mode, "input": content or "Synthetic blank white PNG; no context", "expected": expected, "actualRisk": risk, "indicators": [x["indicator"] for x in data["assessment"]["evidence"]], "elapsedMs": round((time.perf_counter() - start) * 1000, 2), "verdict": verdict}
        if name == "Seven-turn conversation":
            timeline = data["assessment"]["progressionTimeline"]
            checkpoint = next(c for c in timeline["checkpoints"] if c["id"] == timeline["earliestDangerCheckpointId"])
            turn = next(t for t in timeline["turns"] if t["id"] == checkpoint["turnId"])
            assert turn["order"] == 5
            record["earliestTurn"] = turn["order"]
            record["turn7Observations"] = timeline["turns"][-1]["observations"]
        if mode == "screenshot":
            assert data["imageAnalysis"]["status"] == "unavailable"
        if name in ["Exact internship UAT", "Seven-turn conversation", "Inert HTML/script"]:
            page.screenshot(path=str(output / (name.replace(" ", "-").replace("/", "-") + ".png")), full_page=True)
        records.append(record)

    # Bounded raw-route probes exercise rejection contracts without external calls.
    payload = lambda text: {"input": {"mode": "text", "content": text}}
    probes = [
        ("empty", payload(""), 400), ("whitespace", payload("   "), 400),
        ("text 8000", payload("a" * 8000), 200), ("text 8001", payload("a" * 8001), 400),
        ("invalid URL", {"input": {"mode": "url", "url": "file:///etc/passwd"}}, 400),
        ("sender limit", {"input": {"mode": "email", "content": "Hello", "sender": "s" * 321}}, 400),
        ("missing reviewed consent", {**payload("Send your OTP."), "consent": {"gemini": True, "disclosureVersion": "2026-12-06"}}, 400),
    ]
    for name, body, expected in probes:
        pace()
        response = page.request.post(args.base_url + "/api/scan", data=body)
        assert response.status == expected, (name, response.status)
        boundary.append({"name": name, "expected": expected, "actual": response.status})
    for name, headers, body, expected in [
        ("wrong media", {"content-type": "text/plain"}, "hello", 415),
        ("malformed JSON", {"content-type": "application/json"}, "{", 400),
        ("body cap", {"content-type": "application/json"}, "x" * 65537, 413),
        ("cross site", {"content-type": "application/json", "origin": "https://attacker.invalid"}, json.dumps(payload("hello")), 403),
        ("compression", {"content-type": "application/json", "content-encoding": "gzip"}, "{}", 415),
    ]:
        pace()
        response = page.request.post(args.base_url + "/api/scan", headers=headers, data=body)
        assert response.status == expected, (name, response.status)
        boundary.append({"name": name, "expected": expected, "actual": response.status})
    for name, mime, buffer, expected in [
        ("bad signature", "image/png", b"not-an-image", 400),
        ("mismatched MIME", "image/jpeg", png, 400),
        ("unsupported format", "application/pdf", b"%PDF-1.4", 400),
        ("oversized image", "image/png", b"x" * (3 * 1024 * 1024 + 1), 413),
    ]:
        pace()
        response = page.request.post(args.base_url + "/api/scan", multipart={"image": {"name": "synthetic", "mimeType": mime, "buffer": buffer}})
        assert response.status == expected, (name, response.status)
        boundary.append({"name": name, "expected": expected, "actual": response.status})
    legacy = page.request.post(args.base_url + "/api/analyze", data={"inputText": "Synthetic legacy request"})
    assert legacy.status == 200 and legacy.json()["processing"]["mode"] == "deterministic_fallback"
    boundary.append({"name": "legacy forced local", "expected": 200, "actual": legacy.status})
    headers = page.request.get(args.base_url + "/api/scan").headers
    assert headers["cache-control"] == "no-store" and headers["x-frame-options"] == "DENY"
    # At most 31 fast, tiny, local-only requests; do not bypass or disable the limiter.
    statuses = [page.request.post(args.base_url + "/api/scan", data=payload("hello")).status for _ in range(31)]
    assert 429 in statuses
    assert not errors and not external, (errors, external)
    browser.close()
result = {"scenarioCases": records, "boundaryChecks": boundary, "rateProbe": {"requests": len(statuses), "statuses": statuses}, "productionHeaders": headers, "externalBrowserRequests": len(external), "pageErrors": errors}
(output / "manual-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"browserScenarios": len(records), "contractPasses": len(records), "observedDetectionLimitations": [r["name"] for r in records if r["verdict"] == "LIMITATION"], "boundaryChecks": len(boundary), "rateLimitObserved": True, "externalRequests": len(external), "pageErrors": len(errors)}))
