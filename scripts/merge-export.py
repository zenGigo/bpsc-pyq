#!/usr/bin/env python3
"""Merge fresh Similar export parts with the verified Original pool.

Inputs:
  export/all.json          previous export (Originals reused after count check)
  export/parts/sim-*.json  fresh Similar pages from listquestions kind=similar
Output:
  export/all-fresh.json    Originals (incl. deleted) + deduped fresh Similar
Prints exact counts. Fails loudly on invalid rows; invents nothing.
"""
import glob, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
old = json.loads((ROOT / "export" / "all.json").read_text())
originals = [q for q in old if q["kind"] == "original"]
scored = [q for q in originals if not q.get("deleted")]
deleted = [q for q in originals if q.get("deleted")]
assert len(scored) == 2653, f"scored originals {len(scored)} != 2653"
assert len(deleted) == 41, f"deleted {len(deleted)} != 41"

parts = sorted(glob.glob(str(ROOT / "export" / "parts" / "sim-*.json")))
if not parts:
    sys.exit("no export/parts/sim-*.json found - export Similar pages first")

similar, seen, dupes = [], set(), 0
for pf in parts:
    rows = json.loads(pathlib.Path(pf).read_text())
    assert isinstance(rows, list), pf
    for q in rows:
        assert q.get("kind") == "similar", (pf, q.get("id"))
        if q["id"] in seen:
            dupes += 1
            continue
        seen.add(q["id"])
        # normalise to the old export's key set; drop per-user fields
        similar.append({k: q.get(k) for k in (
            "answer", "chapter", "conceptNote", "deleted", "explanation",
            "explanationEn", "explanationHi", "id", "kind", "memoryTrick",
            "memoryTrickEn", "optionsEn", "paperCode", "paperTitle",
            "parentId", "qNo", "sourceLabel", "stemEn", "subtopic",
            "topic", "year")})

# validate every Similar row is usable as-is
for q in similar:
    assert q["stemEn"] and isinstance(q["optionsEn"], dict), q["id"]
    assert set(q["optionsEn"]) >= {"A", "B", "C", "D"}, q["id"]
    assert q["answer"] in ("A", "B", "C", "D"), q["id"]
    assert q["chapter"] and q["parentId"], q["id"]

fresh = originals + sorted(similar, key=lambda q: q["id"])
assert len({q["id"] for q in fresh}) == len(fresh), "duplicate ids after merge"
out = ROOT / "export" / "all-fresh.json"
out.write_text(json.dumps(fresh, ensure_ascii=False))
print(json.dumps({
    "parts": len(parts), "dupeRowsSkipped": dupes,
    "scoredOriginals": len(scored), "deleted": len(deleted),
    "similar": len(similar), "total": len(fresh),
    "explanationEn": sum(1 for q in fresh if q.get("explanationEn") or q.get("explanation")),
    "explanationHi": sum(1 for q in fresh if q.get("explanationHi")),
    "similarIdMin": min(seen), "similarIdMax": max(seen),
}, indent=1))
print("wrote", out, out.stat().st_size, "bytes")
