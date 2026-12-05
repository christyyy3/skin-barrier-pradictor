# Skin Barrier Predictor

An educational estimate of how everyday habits (water, sleep, sun protection, skincare routine, stress and refined sugar) may relate to skin barrier health. It is **not** a medical diagnosis.

## Run locally
    python3 -m http.server 8000
    # then open http://localhost:8000

Serving over http is needed for the dataset preview (browsers block `fetch` on `file://`). The site is fully static and works on GitHub Pages. Fonts and Chart.js load from CDNs.

## Files
- `index.html` – structure and content
- `css/styles.css` – design system and responsive layout
- `js/app.js` – model, interface, charts, dataset preview
- `assets/hero-still-life.svg` – hero illustration
- `assets/skin-barrier-diagram.svg` – "bricks and mortar" educational diagram
- `skin_barrier_dataset.csv`, `generate_skin_dataset.py` – unchanged

## The model (unchanged)
    Score = 30 + 1·Water + 3·Sleep + 2·SPF − 3·Stress − 3·Sugar + 2·Routine

Exact decimal inputs are used in the calculation. Only the final score is rounded, then kept within 0–100. Categories: 75+ strong, 55–74 room to improve, below 55 under strain.

| Input | Range | Step |
|---|---|---|
| Water (glasses) | 4–16 | 0.5 |
| Sleep (hrs) | 4–10 | 0.5 |
| Sun protection | 1–10 | 0.1 |
| Stress | 1–10 | 0.1 |
| Refined sugar (servings) | 0–6 | 0.5 |
| Skincare routine | 1–10 | 0.1 |

Typed values are clamped to the range and rounded to the input's step (e.g. 6.37 becomes 6.4).

## Limitations
The weights are rounded values based on a synthetic, simulated dataset. They are not clinical findings and have not been medically validated. The tool does not measure skin and cannot diagnose or treat any condition.
