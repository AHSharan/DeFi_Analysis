"""One set of tables and graphs from several runs.

    python3 scripts/batch/combine.py <first-run> <later-run>... <new-dir>

Gas comes from the first run that measured a configuration.  Witness, proving
and verifying times come from the last run that measured it.  The runs are only
read.  Writes main_table.md, comparison.md (every configuration that was measured
more than once), sources.csv (which run each number is from) and the graphs.
check_combined.js recomputes the tables independently.
"""
import csv
import sys
from pathlib import Path

import report

TIMES = ("witness_ms", "prove_ms", "verify_ms", "prove_ms_per_op")


def load(out):
    plan = report.read_json(out / "plan.json")
    rows = {c["id"]: report.summarise(out, c) for c in plan["order"]}
    return plan["seed"], {i: r for i, r in rows.items() if r}


def in_order(rows):
    circuits, methods = list(report.CIRCUITS), list(report.METHODS)
    return sorted(rows, key=lambda r: (circuits.index(r["circuit"]), r["n"], methods.index((r["mode"], r["system"])),
                                       r["input"]))


def comparison(runs, rows):
    body = []
    for row in rows:
        measured = [(name, found[row["id"]]) for name, found in runs if row["id"] in found]
        first = measured[0][1]["prove_ms"]["median"]
        for i, (name, r) in enumerate(measured if len(measured) > 1 else []):
            change = f"{100 * (r['prove_ms']['median'] / first - 1):+.1f}%" if i else "-"
            body.append([report.CIRCUITS[r["circuit"]], r["n"], report.label(r), name, r["runs"],
                         report.with_iqr(r["prove_ms"], 1), change, report.number(r["full_gas"]["median"])])
    header = ["Circuit", "N", "Method", "Run", "Proofs", "Prove ms", "Change to the first run", "Gas"]
    return ("# Configurations measured more than once\n\nMade by `scripts/batch/combine.py` from the raw files. Medians, "
            "with the interquartile range in brackets.\n\n" + report.table(header, body))


def main():
    *folders, out = (Path(a).resolve() for a in sys.argv[1:])
    loaded = [(f.name, *load(f)) for f in folders]
    if len({seed for _, seed, _ in loaded}) != 1:
        raise SystemExit("the runs used different inputs")
    if (out / "main_table.md").exists():
        raise SystemExit(f"{out} already has tables; choose a new folder")
    out.mkdir(parents=True, exist_ok=True)

    runs = [(name, found) for name, _, found in loaded]
    rows, sources = [], []
    for config in dict.fromkeys(i for _, found in runs for i in found):
        gas_run, gas = next((name, found[config]) for name, found in runs if config in found)
        time_run, times = next((name, found[config]) for name, found in reversed(runs) if config in found)
        rows.append({**gas, **{k: times[k] for k in TIMES}})
        sources.append([config, gas_run, gas["runs"], time_run, times["runs"]])
    rows = in_order(rows)

    report.write_main_table(out, rows)
    (out / "comparison.md").write_text(comparison(runs, rows))
    with open(out / "sources.csv", "w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["configuration", "gas_from", "gas_proofs", "times_from", "timed_proofs"])
        writer.writerows(sorted(sources))
    sizes = sorted({r["n"] for r in rows if r["block"] != 2})
    report.line_figure(out, rows, "gas_per_operation", lambda r: r["full_gas_per_op"],
                       lambda r: (r["full_gas"]["q1"] / r["n"], r["full_gas"]["q3"] / r["n"]), "Gas per operation", sizes)
    for name, unit, per in (("prove_time", "Proving time per proof, s", lambda r: 1),
                            ("prove_time_per_operation", "Proving time per operation, s", lambda r: r["n"])):
        report.line_figure(out, rows, name, lambda r: r["prove_ms"]["median"] / 1e3 / per(r),
                           lambda r: (r["prove_ms"]["q1"] / 1e3 / per(r), r["prove_ms"]["q3"] / 1e3 / per(r)), unit, sizes)
    cheapest = {"cheapest": {"full_gas": {c: report.cheapest(rows, c, "full_gas") for c in report.CIRCUITS}}}
    report.cheapest_figure(out, rows, cheapest)
    print(f"{len(rows)} configurations from {len(runs)} runs; wrote {out}")


if __name__ == "__main__":
    main()
