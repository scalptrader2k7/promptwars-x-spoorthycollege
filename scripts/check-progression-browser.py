"""Local-only real browser verification; run against an isolated production server."""
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

scenario = Path("tests/fixtures/progression.ts").read_text(encoding="utf-8").split("`", 2)[1]
artifacts = Path("artifacts/phase73")
artifacts.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    # Reuse this repository's installed Chromium; Python and npm Playwright
    # packages can otherwise request different browser revisions.
    executable = subprocess.check_output(["node", "-e", "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True)
    browser = p.chromium.launch(headless=True, executable_path=executable)
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:3005")
    page.wait_for_load_state("networkidle")
    page.get_by_label("Message or suspicious text").fill(scenario)
    with page.expect_response(lambda r: r.url.endswith("/api/scan") and r.request.method == "POST") as response:
        page.get_by_role("button", name="Analyze", exact=True).click()
    assert response.value.status == 200
    result = response.value.json()
    timeline = page.get_by_role("region", name="Conversation progression")
    timeline.wait_for(state="visible")
    assert timeline.get_by_role("heading", level=3).count() == 7
    assert "Earliest recommended intervention: Turn 5" in timeline.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert result["assessment"]["progressionTimeline"]["turns"][0]["observations"] == []
    checklist = page.get_by_role("region", name="Trust verification checklist")
    checkbox = checklist.get_by_role("checkbox").first
    checkbox.focus()
    page.keyboard.press("Space")
    assert checkbox.is_checked()
    assert page.get_by_text(f'{result["assessment"]["risk"]["score"]} / 100', exact=True).count() == 1
    timeline.screenshot(path=str(artifacts / "timeline-python-mobile.png"))
    assert not errors, errors
    browser.close()
print("Browser verification: 1 passed / 0 failed / 0 skipped; mobile, keyboard, order, checkpoint, risk, console")
