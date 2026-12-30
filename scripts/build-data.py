#!/usr/bin/env python3
"""Split export/all.json into compact per-chapter JSON + index.json for the PWA.
Re-run after a fresh export to sync new Similar questions, then redeploy."""
import json, collections, pathlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "export" / "all.json"
OUT = ROOT / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)

NAMES = {
    "ancient-history": "Ancient History",
    "medieval-history": "Medieval History",
    "modern-history": "Modern History",
    "bihar": "Bihar GK",
    "geography": "Geography",
    "polity": "Indian Polity",
    "economy": "Economy",
    "science": "General Science",
    "environment": "Environment",
    "current-affairs": "Current Affairs",
    "maths-reasoning": "Maths & Reasoning",
}
ORDER = list(NAMES)

qs = json.loads(SRC.read_text())
assert isinstance(qs, list) and qs, "export/all.json must be a non-empty array"
assert len({q["id"] for q in qs}) == len(qs), "duplicate ids"

def compact(q):
    o = {
        "i": q["id"], "k": q["kind"], "c": q["chapter"],
        "t": q.get("topic"), "st": q.get("subtopic"),
        "pc": q.get("paperCode"), "pt": q.get("paperTitle"),
        "y": q.get("year"), "q": q.get("qNo"),
        "s": q["stemEn"], "o": q["optionsEn"], "a": q["answer"],
    }
    if q.get("parentId"): o["p"] = q["parentId"]
    if q.get("deleted"): o["d"] = 1
    if q.get("conceptNote"): o["cn"] = q["conceptNote"]
    ee = q.get("explanationEn") or q.get("explanation")
    if ee: o["ee"] = ee
    if q.get("explanationHi"): o["eh"] = q["explanationHi"]
    mt = q.get("memoryTrickEn") or q.get("memoryTrick")
    if mt: o["mt"] = mt
    return o

by_ch = collections.defaultdict(list)
for q in qs:
    by_ch[q["chapter"]].append(compact(q))

chapters = []
for ch in ORDER + [c for c in by_ch if c not in ORDER]:
    rows = by_ch.get(ch, [])
    if not rows:
        continue
    # split into <55KB parts so each file uploads in one connector call and loads fast
    parts, cur, size = [], [], 0
    for r in rows:
        n = len(json.dumps(r, ensure_ascii=False).encode()) + 1
        if cur and size + n > 55000:
            parts.append(cur); cur, size = [], 0
        cur.append(r); size += n
    if cur: parts.append(cur)
    part_names = []
    for i, part in enumerate(parts):
        name = f"ch-{ch}-{i}.json"
        (OUT / name).write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")))
        part_names.append(name)
    chapters.append({
        "id": ch, "name": NAMES.get(ch, ch),
        "original": sum(1 for r in rows if r["k"] == "original" and not r.get("d")),
        "similar": sum(1 for r in rows if r["k"] == "similar"),
        "total": len(rows), "parts": part_names,
    })

papers = {}
for q in qs:
    if q["kind"] != "original" or q.get("paperCode") == "similar":
        continue
    p = papers.setdefault(q["paperCode"], {"code": q["paperCode"], "title": q["paperTitle"], "year": q["year"], "total": 0})
    p["total"] += 1

index = {
    "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "counts": {
        "total": len(qs),
        "original": sum(1 for q in qs if q["kind"] == "original" and not q.get("deleted")),
        "deleted": sum(1 for q in qs if q.get("deleted")),
        "similar": sum(1 for q in qs if q["kind"] == "similar"),
        "explanationEn": sum(1 for q in qs if q.get("explanationEn") or q.get("explanation")),
        "explanationHi": sum(1 for q in qs if q.get("explanationHi")),
    },
    "chapters": chapters,
    "papers": sorted(papers.values(), key=lambda p: (-(p["year"] or 0), p["code"])),
}
(OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))
print(json.dumps(index["counts"], indent=1))
print("chapters:", [(c["id"], c["original"], c["similar"]) for c in chapters])
print("papers:", len(index["papers"]))
for f in sorted(OUT.glob("*.json")):
    print(f.name, f.stat().st_size)
