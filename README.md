# AquaGuard SI — reproducible dashboard

> **Lab copy.** This repository mirrors the student's original project, [chethan387/AcquaGuard_AI](https://github.com/chethan387/AcquaGuard_AI). The research, code and results are the student's work, and the original commit history is in that repository. Live dashboard: https://bicbioeng.github.io/AquaGuard_SI/

A public, historical environmental antimicrobial-resistance (AMR) research prototype for the Presidential SI Trailblazer Challenge. The original project name was AquaGuard AI; the existing repository and release filenames remain unchanged for stable links.

## Open the dashboard

Download or clone this repository and open [index.html](index.html) in a browser. Try ZIP **54216** (Kewaunee, Wisconsin), **45176** (East Fork watershed, Ohio), or **20148** (unsupported example). The six supported ZIP entries map to two historical study regions, not exact ZIP-level measurements.

The dashboard separates historical laboratory AMR measurements from precomputed environmental LOF anomaly scores. The offline TF-IDF search retrieves answers from 18 curated evidence cards. It does not generate laboratory values, determine whether individual drinking water is safe, diagnose infection, or predict new ARG measurements.

## Build from source

Python 3.10+ is sufficient for the dashboard generator (standard library only). Node.js is required for the included JavaScript tests.

```sh
python build_dashboard.py
python build_dashboard.py --check
node test_dashboard.js index.html
node test_agent.js index.html
```

The build reads the template, CSS, JavaScript and archived data. It renders the Wisconsin marker medians and quantified counts, Ohio culture counts, and historical watershed LOF median/threshold/flag count; inserts the ZIP registry and evidence cards; and writes the self-contained `index.html`. It does not retrain a model or download new measurements. The detailed national model-validation and association results in the template are preserved from the final research dashboard; their archived summary data are included for inspection.

| File | Purpose |
| --- | --- |
| `build_dashboard.py` | Python generator; rebuilds the dashboard deterministically |
| `dashboard.template.html` | Markup and archived research validation panels |
| `dashboard.css` | Responsive interface styling |
| `dashboard.js` | ZIP lookup, audience guidance, TF-IDF/cosine ranking, and safety guards |
| `dashboard_data.json` | Archived laboratory summaries, LOF scores, ZIP registry and evidence cards; aggregate validation data |
| `index.html` | Generated standalone dashboard; compatible with static hosting |
| `test_dashboard.js`, `test_agent.js` | Automated offline mock-browser behavior and data checks |
| `test_community_ui.js` | Optional real-browser responsiveness test (Playwright + Chromium required) |
| `DATA_SOURCES.csv` | Original data provenance, source citations and checksums |

## Original research and model training

The complete curated public research release remains available at [v1.0-research](https://github.com/chethan387/AcquaGuard_AI/releases/tag/v1.0-research). Download the release asset `AquaGuard_AI_Public_Research.zip` for the original Python analysis scripts, model training/validation, public EPA datasets, source dictionaries, and frozen artifacts. Inside that archive, use the README, pinned requirements and `reproduce.py` launcher. The Kewaunee publisher supplement is not redistributed; consult its cited source for original tables. The V2 builder consolidates the final dashboard packaging; it is not a claim that the entire research workflow originally ran in one script.

## Results and limitations

LOF flagged 88.6% of larger simulated chemistry shifts in the initial East Fork experiment and a median 84.7% in each of two later EPA chemistry survey cycles. These are simulation flag rates, not AMR detection accuracy. Direct ARG prediction was not established by the exploratory supervised analysis. The historical laboratory measurements have dates, units and region-level scope and are not present-day household tests. The EPA lookup may be unavailable (including rate limiting); the historical dashboard and evidence assistant still work offline, and official links remain available.

ChatGPT assisted with research, coding, testing and drafting. No independent scientific or clinical validation is claimed. The public repository contains code and de-identified public-study summaries, not private mentor documents.

## Optional static hosting

The committed `index.html` is ready for GitHub Pages from the main branch root. A live Pages deployment is optional and requires explicit enabling in repository settings. No server-side Python, API token or account is required to view the generated dashboard.
