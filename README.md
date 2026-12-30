# BPSC PYQ

BPSC Prelims previous-year questions (2001-2025) as a fast, installable web app.

- 2,653 scored Original PYQs + 41 deleted questions
- 1,825 Similar practice questions (snapshot; target 5,306)
- Topic-wise practice, Mixed practice, timed mock tests (+1 / -1/3)
- Pie-chart analysis, bookmarks, wrong-question notebook, smart revision
- English UI and questions; explanations in English + Hindi

## Run locally

Serve this folder with any static server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

## Data scripts

`scripts/build-data.py` splits a question export into per-chapter JSON under
`data/`. `scripts/merge-export.py` and `scripts/package.py` refresh the
Similar-question snapshot from a fresh export.
