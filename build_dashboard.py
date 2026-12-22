#!/usr/bin/env python3
"""Build AquaGuard SI's offline dashboard from a template and verified archived summaries.

The original research analysis is preserved in the public v1.0-research archive.
This V2 packaging script reproduces the deployed interface; it does not fit
new models, fabricate lab measurements, or establish current water safety.
"""
from pathlib import Path
from html import escape
from statistics import median
import argparse
import hashlib
import json

ROOT = Path(__file__).resolve().parent

def read(name):
    return (ROOT / name).read_text(encoding="utf-8")

def insert(source, token, value):
    if source.count(token) != 1:
        raise ValueError(f"Expected one template token: {token}")
    return source.replace(token, value, 1)

def fmt(x):
    return f"{x:,.1f}".rstrip("0").rstrip(".")

def js_json(value):
    # Avoid HTML script terminators while preserving ordinary JSON values.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

def marker_rows(summary):
    descriptions = {
        "qnrA": "Fluoroquinolone resistance",
        "sul1": "Sulfonamide resistance",
        "intI1": "Class 1 integron marker associated with gene mobility",
        "erm(B)": "Macrolide resistance",
        "tet(W)": "Tetracycline resistance",
    }
    n = summary["n_sampled_site_dates"]
    rows = []
    for item in summary["markers"]:
        marker = item["marker"]
        count = item["n_quantified"]
        below = item["n_below_detection"]
        if count + below != n:
            raise ValueError(f"Inconsistent counts: {marker}")
        status = "AMR-associated marker quantified" if marker == "intI1" else "ARG quantified"
        rows.append(
            f'<tr><td><i>{escape(marker)}</i><span class="marker-desc">{escape(descriptions[marker])}</span></td>'
            f'<td><strong class="marker-value">{fmt(item["median"])}</strong>'
            f'<span class="marker-desc">Middle 50%: {fmt(item["q25"])}–{fmt(item["q75"])}</span></td>'
            f'<td><strong class="evidence-label">{status}</strong><span class="marker-desc">Historical lab evidence</span></td>'
            f'<td><strong>{count}/{n}</strong><span class="marker-desc">quantified</span>'
            f'<span class="marker-desc">{below} below detection</span></td></tr>'
        )
    return "".join(rows)

def culture_rows(summary):
    rows = []
    for item in summary["outcomes"]:
        if item["nonzero"] + item["recorded_zero"] != item["numeric"] or item["numeric"] + item["missing"] != summary["retained_rows"]:
            raise ValueError(f"Inconsistent culture counts: {item['label']}")
        rows.append(
            f'<tr><td><strong>{escape(item["label"])}</strong></td>'
            f'<td>{item["nonzero"]}/{item["numeric"]}</td><td>{item["recorded_zero"]}</td>'
            f'<td>{item["missing"]}</td><td>{fmt(item["median_including_zeros"])}</td></tr>'
        )
    return "".join(rows)

def field_kpis(pilot):
    records = pilot["records"]
    scores = [r["lof_score"] for r in records]
    cutoff = pilot["threshold"]
    flagged = sum(score > cutoff for score in scores)
    if len(scores) != pilot["scored"] or flagged != pilot["flagged"]:
        raise ValueError("Archived LOF counts do not reconcile")
    return (
        f'<div><strong>{median(scores):.3f}</strong><span>Median LOF score</span></div>\n'
        f'<div><strong>{cutoff:.3f}</strong><span>Model flag threshold</span></div>\n'
        f'<div><strong>{flagged}/{len(scores)}</strong><span>Historical observations flagged</span></div>'
    )

def build():
    data = json.loads(read("dashboard_data.json"))
    if data["schema_version"] != 1:
        raise ValueError("Unsupported data schema")
    registry, cards = data["registry"]["communities"], data["evidence_cards"]
    if len(registry) != 6 or len(cards) != 18:
        raise ValueError("Unexpected region or evidence card count")
    script = insert(read("dashboard.js"), "/* REGISTRY_JSON */", js_json(registry))
    script = insert(script, "/* EVIDENCE_JSON */", js_json(cards))
    template = read("dashboard.template.html")
    for token, content in [
        ("<!-- DASHBOARD_CSS -->", "<style>" + read("dashboard.css") + "</style>"),
        ("<!-- DASHBOARD_JS -->", "<script>" + script + "</script>"),
        ("<!-- MARKER_ROWS -->", marker_rows(data["kewaunee_markers"])),
        ("<!-- CULTURE_ROWS -->", culture_rows(data["east_fork_culture"])),
        ("<!-- FIELD_KPIS -->", field_kpis(data["field_pilot"])),
    ]:
        template = insert(template, token, content)
    return template

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "index.html")
    parser.add_argument("--check", action="store_true", help="Verify the saved output matches a fresh build.")
    args = parser.parse_args()
    result = build().encode("utf-8")
    if args.check:
        if not args.output.exists() or args.output.read_bytes() != result:
            raise SystemExit("FAIL: regenerate index.html using python build_dashboard.py")
        print("PASS: generated dashboard matches source byte-for-byte")
    else:
        args.output.write_bytes(result)
        print(f"Built {args.output} ({len(result):,} bytes); SHA256 {hashlib.sha256(result).hexdigest()}")
if __name__ == "__main__":
    main()
