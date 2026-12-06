"""Read-only real browser check against the isolated production server on 3007."""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

run = json.loads(Path("benchmark/results/public.json").read_text(encoding="utf-8"))
artifacts = Path("artifacts/phase74")
artifacts.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    executable = subprocess.check_output(["node", "-e", "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True)
    browser = p.chromium.launch(headless=True, executable_path=executable)
    page = browser.new_page(viewport={"width": 390, "height": 844})
    posts, errors = [], []
    page.on("request", lambda request: posts.append(request.url) if request.method == "POST" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:3007/benchmark")
    page.wait_for_load_state("networkidle")
    assert page.get_by_role("table").count() == 4
    assert run["datasetSha256"] in page.inner_text("main")
    assert "Incomplete evaluation" in page.inner_text("main")
    region = page.get_by_role("region", name="Detection performance comparison")
    region.focus()
    page.keyboard.press("ArrowRight")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.get_by_role("button").count() == 0
    assert not posts and not errors
    region.evaluate("element => { element.scrollLeft = 0; }")
    page.screenshot(path=str(artifacts / "benchmark-python-mobile.png"), full_page=True)
    browser.close()
print("Benchmark browser check: 1 passed / 0 failed / 0 skipped; generated data, mobile, keyboard, no execution")
