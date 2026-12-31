#!/usr/bin/env python3
"""Decide PASS, PASS_WITH_GAPS or FAIL from a test run. Only measured facts can fail a run.

  python tools/verify_gate.py Build/Verification_Temp/telemetry.json [--baseline-dir DIR] [--out verdict.json]

Exit code: 0 for PASS or PASS_WITH_GAPS, 1 for FAIL. Limits come from CONTRACTS.json -> telemetry_gates.
Notes from a vision model belong in telemetry "advisory"; they are repeated in the report and never change the verdict.
"""
import argparse, json, math, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import image_checks

OPS = {"==": lambda a, b: a == b, "<=": lambda a, b: a <= b, ">=": lambda a, b: a >= b}


def judge(t, contracts, folder=None, baseline=None):
    fail, gaps, notes = [], [], []
    gates, declared = t.get("gates", {}), set(t.get("not_measured", []))
    tier = contracts["budgets"]["targets"].get(str(t.get("tier", "medium")).lower())
    if tier is None:
        fail.append(f"unknown tier '{t.get('tier')}'")
        tier = contracts["budgets"]["targets"]["medium"]
    checks = t.get("assertions", [])
    if not checks:
        fail.append("no assertions ran, so nothing was tested")
    bad = [c for c in checks if c.get("pass") is not True]
    for c in bad:
        fail.append(f"assertion {c.get('id')}: got {c.get('observed')}, wanted {c.get('expected')}")
    if checks and gates.get("assertions_failed") not in (None, len(bad)):
        fail.append(f"telemetry says assertions_failed={gates['assertions_failed']} but {len(bad)} failed")
    if not t.get("ticks", 0) > 0:
        fail.append("the simulation never advanced (ticks is 0)")
    for name, g in contracts["telemetry_gates"].items():
        limit = tier["frame_ms"] if g["value"] == "tier.frame_ms" else g["value"]
        value = gates.get(name, t.get("perf", {}).get(name))
        if name == "assertions_failed" and value is None:
            value = len(bad)
        if g.get("skip_if") and t.get(g["skip_if"]):
            gaps.append(f"{name}: not judged ({g['skip_if'].replace('_', ' ')})")
        elif value is None:
            if name in declared and not g["required"]:
                gaps.append(f"{name}: not measured")
            elif g["required"]:
                fail.append(f"{name}: required, but missing")
            else:
                fail.append(f"{name}: missing. Measure it or list it in not_measured")
        else:
            v = int(value) if isinstance(value, bool) else value
            if not isinstance(v, (int, float)) or (isinstance(v, float) and not math.isfinite(v)) or not OPS[g["op"]](v, limit):
                fail.append(f"{name}: {value}, limit {g['op']} {limit}")
    caps = t.get("captures", [])
    if not caps:
        gaps.append("no screenshots")
    for c in caps if folder else []:
        f = Path(folder) / c["file"]
        if not f.is_file():
            fail.append(f"screenshot missing: {c['file']}")
            continue
        try:
            s = image_checks.stats(f)
        except ValueError as e:
            fail.append(f"screenshot unreadable: {e}")
            continue
        if s["blank"]: fail.append(f"screenshot is blank: {c['file']} (brightness spread {s['luma_stddev']})")
        if s["magenta_ratio"] > .002: fail.append(f"missing-texture magenta in {c['file']}: {s['magenta_ratio']:.2%}")
        base = Path(baseline) / c["file"] if baseline else None
        if base and base.is_file():
            ch = image_checks.diff(base, f, [tuple(m) for m in c.get("masks", [])])
            if ch > c.get("max_changed_ratio", .02):
                fail.append(f"{c['file']} differs from the approved baseline: {ch:.1%} of pixels")
        elif baseline:
            gaps.append(f"{c['file']}: no approved baseline yet")
    for a in t.get("advisory", []):
        notes.append(f"{a.get('source', 'reviewer')}: {a.get('note')}")
    return {"verdict": "FAIL" if fail else "PASS_WITH_GAPS" if gaps else "PASS", "scenario": t.get("scenario"),
            "build_commit": t.get("build_commit"), "assertions": len(checks), "failures": fail, "gaps": gaps, "advisory": notes}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("telemetry"); p.add_argument("--contracts", default=str(HERE.parent / "CONTRACTS.json"))
    p.add_argument("--baseline-dir"); p.add_argument("--out")
    a = p.parse_args()
    path = Path(a.telemetry)
    try:
        t = json.loads(path.read_text(encoding="utf-8"))
        v = judge(t, json.loads(Path(a.contracts).read_text(encoding="utf-8")), path.parent, a.baseline_dir)
    except (OSError, ValueError) as e:
        v = {"verdict": "FAIL", "failures": [f"could not read the run: {e}"], "gaps": [], "advisory": [], "assertions": 0}
    out = Path(a.out) if a.out else path.with_name("verdict.json")
    if out.parent.is_dir():
        out.write_text(json.dumps(v, indent=1), encoding="utf-8")
    print(f"{v['verdict']}  ({v['assertions']} assertions)")
    for k in ("failures", "gaps", "advisory"):
        for x in v[k]: print(f"  {k[:-1] if k != 'advisory' else 'advisory'}: {x}")
    sys.exit(v["verdict"] == "FAIL")


if __name__ == "__main__":
    main()
