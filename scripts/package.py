#!/usr/bin/env python3
"""Rebuild public/data from export/all-fresh.json and pack public/ into an
uncompressed tar for the low-card deploy (scripts/deploy-lowcard.py).

Steps: back up old export/all.json -> export/all-760.json (once), install
all-fresh.json as all.json, clear stale public/data/*.json, run
build-data.py, bump the service-worker cache name with the Similar count,
write bpsc-pyq-public.tar (ustar, paths relative to public/) and print
exact counts / file count / tar size / sha256.
"""
import hashlib, json, pathlib, re, shutil, subprocess, sys, tarfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
fresh = ROOT / "export" / "all-fresh.json"
if not fresh.exists():
    sys.exit("export/all-fresh.json missing - run scripts/merge-export.py first")
backup = ROOT / "export" / "all-760.json"
if not backup.exists():
    shutil.copy(ROOT / "export" / "all.json", backup)
shutil.copy(fresh, ROOT / "export" / "all.json")

data = ROOT / "public" / "data"
for f in data.glob("*.json"):
    f.unlink()
r = subprocess.run([sys.executable, str(ROOT / "scripts" / "build-data.py")],
                   capture_output=True, text=True)
print(r.stdout)
if r.returncode != 0:
    print(r.stderr); sys.exit("build-data.py failed")

index = json.loads((data / "index.json").read_text())
counts = index["counts"]

sw = ROOT / "public" / "sw.js"
txt = sw.read_text()
txt = re.sub(r'const CACHE = "[^"]+";',
             f'const CACHE = "bpsc-pyq-sim{counts["similar"]}";', txt, count=1)
sw.write_text(txt)

tar_path = ROOT / "bpsc-pyq-public.tar"
public = ROOT / "public"
files = sorted(p for p in public.rglob("*") if p.is_file())
with tarfile.open(tar_path, "w", format=tarfile.USTAR_FORMAT) as tf:
    for p in files:
        tf.add(p, arcname=p.relative_to(public).as_posix())
blob = tar_path.read_bytes()
print(json.dumps({
    "counts": counts, "publicFiles": len(files),
    "publicBytes": sum(p.stat().st_size for p in files),
    "tar": str(tar_path), "tarBytes": len(blob),
    "tarSha256": hashlib.sha256(blob).hexdigest(),
}, indent=1))
