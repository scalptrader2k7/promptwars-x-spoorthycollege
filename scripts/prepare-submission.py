"""Package the reviewed working tree; never reads private env or modifies Git."""
import hashlib
import json
import subprocess
import zipfile
from datetime import datetime, timezone
from pathlib import Path

root = Path.cwd().resolve()
output = root / "artifacts/phase102"
output.mkdir(parents=True, exist_ok=True)
archive = output / "ai-scam-shield-final-source.zip"
generated = {"SUBMISSION_MANIFEST.json", "ai-scam-shield-final-source.zip.sha256", "package-security.json"}
names = subprocess.check_output(["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"]).decode().split("\0")
files = []
for name in sorted(set(filter(None, names))):
    relative = Path(name)
    source = (root / relative).resolve()
    if not source.is_relative_to(root) or not source.is_file():
        continue
    if any(part in {".git", "node_modules", ".next", ".benchmark", ".taste-skill", "test-results", "playwright-report", "coverage", ".npm-cache"} for part in relative.parts):
        continue
    if source.name.startswith(".env") and source.name != ".env.example":
        continue
    if source.suffix in {".zip", ".log", ".tsbuildinfo", ".pyc"} or source.name in generated:
        continue
    files.append((relative.as_posix(), source))
required = {"package.json", "package-lock.json", "next.config.ts", ".env.example", "README.md", "app/page.tsx", "app/api/scan/route.ts", "benchmark/dataset.json", "benchmark/policy.json", "benchmark/frozen-manifest.json", "benchmark/results/public.json", "docs/PHASE_10_2_FINAL_VERIFICATION_REPORT.md"}
assert required <= {name for name, _ in files}, "Missing required final source"
entries = [{"path": name, "bytes": source.stat().st_size, "sha256": hashlib.sha256(source.read_bytes()).hexdigest()} for name, source in files]
manifest = {"formatVersion": 1, "createdAt": datetime.now(timezone.utc).isoformat(), "sourceFiles": len(files), "files": entries, "excludes": ["private env", "Git internals", "dependencies", "build/test caches", "logs", "old archives", "local diagnostic directories"]}
with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as handle:
    for name, source in files:
        handle.write(source, name)
    handle.writestr("SUBMISSION_MANIFEST.json", json.dumps(manifest, indent=2) + "\n")
with zipfile.ZipFile(archive) as handle:
    assert handle.testzip() is None
    for entry in entries:
        assert hashlib.sha256(handle.read(entry["path"])).hexdigest() == entry["sha256"]
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
manifest.update({"archive": archive.name, "archiveBytes": archive.stat().st_size, "archiveSha256": digest, "zipMembers": len(entries) + 1, "zipIntegrity": "passed"})
(output / "SUBMISSION_MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(output / (archive.name + ".sha256")).write_text(digest + "  " + archive.name + "\n", encoding="ascii")
print(json.dumps({k: v for k, v in manifest.items() if k not in {"files", "excludes"}}))
