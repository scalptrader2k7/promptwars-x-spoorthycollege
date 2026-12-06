"""Native Playwright confirmation of the built design. No external providers."""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

artifacts = Path("artifacts/phase8/after")
artifacts.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    executable = subprocess.check_output(["node", "-e", "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True)
    browser = p.chromium.launch(headless=True, executable_path=executable)
    page = browser.new_page()
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: external.append(request.url) if not request.url.startswith("http://127.0.0.1:3008") else None)
    for width, height in [(1920, 1080), (1440, 900), (768, 1024), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        page.goto("http://127.0.0.1:3008")
        page.wait_for_load_state("networkidle")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == "dark"
        for checkbox in page.get_by_role("checkbox").all():
            assert not checkbox.is_checked()
        page.get_by_label("Message or suspicious text").fill("Urgent: your bank account will be blocked. Send your OTP immediately.")
        with page.expect_response(lambda response: response.url.endswith("/api/scan") and response.request.method == "POST") as reply:
            page.get_by_role("button", name="Analyze", exact=True).click()
        assert reply.value.status == 200
        result = reply.value.json()
        assert result["assessment"]["risk"]["score"] == 70
        assert all(provider["status"] == "not_assessed" for provider in result["assessment"]["providers"])
        page.get_by_role("heading", name="Risk assessment", exact=True).wait_for()
        assert page.get_by_text("70 / 100", exact=True).count() == 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=str(artifacts / f"native-result-{width}.png"), full_page=False)
    assert not errors, errors
    assert not external, external
    browser.close()
print(json.dumps({"passed": 1, "failed": 0, "skipped": 0, "viewports": 4, "externalRequests": 0, "pageErrors": 0}))
