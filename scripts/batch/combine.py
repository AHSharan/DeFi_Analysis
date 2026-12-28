"""Main table and proving-time graphs with some timings taken from a repeat run.

    python3 scripts/batch/combine.py <main-run> <repeat-run> <new-dir>

Gas always comes from the main run.  Witness, proving and verifying times come
from the repeat for every configuration measured there, otherwise from the main
run.  Both runs are only read.  Also writes comparison.md with both proving times.
"""
import sys
from pathlib import Path

import report


def load(out):
    plan = report.read_json(out / "plan.json")
    rows = {c["id"]: report.summarise(out, c) for c in plan["order"]}
    return plan, {i: r for i, r in rows.items() if r}


def with_timing(row, repeat):
    if repeat is None:
        return row
    timing = {k: repeat[k] for k in ("witness_ms", "prove_ms", "verify_ms", "prove_ms_per_op")}
    return {**row, **timing}


def comparison(main_rows, repeat_rows):
    body = []
    for i, new in repeat_rows.items():
        old = main_rows[i]
        a, b = old["prove_ms"]["median"], new["prove_ms"]["median"]
        body.append([report.CIRCUITS[new["circuit"]], new["n"], report.label(new), report.with_iqr(old["prove_ms"], 1),
                     report.with_iqr(new["prove_ms"], 1), f"{100 * (b / a - 1):+.1f}%",
                     report.number(old["full_gas"]["median"]), report.number(new["full_gas"]["median"])])
    header = ["Circuit", "N", "Method", "Prove ms, main run", "Prove ms, repeat", "Change", "Gas, main run", "Gas, repeat"]
    return ("# Main run against repeat\n\nMade by `scripts/batch/combine.py` from the raw files. Medians, with the "
            "interquartile range in brackets.\n\n" + report.table(header, body))


def main():
    main_run, repeat_run, out = (Path(a).resolve() for a in sys.argv[1:4])
    main_plan, main_rows = load(main_run)
    repeat_plan, repeat_rows = load(repeat_run)
    if main_plan["seed"] != repeat_plan["seed"]:
        raise SystemExit("the two runs used different inputs")
    if not repeat_rows.keys() <= main_rows.keys():
        raise SystemExit("the repeat has configurations that the main run does not have")
    out.mkdir(parents=True, exist_ok=True)

    order = list(report.METHODS)
    rows = [with_timing(r, repeat_rows.get(i)) for i, r in main_rows.items()]
    rows.sort(key=lambda r: (r["circuit"], r["n"], order.index((r["mode"], r["system"]))))
    repeated = dict(sorted(repeat_rows.items(), key=lambda x: (list(report.CIRCUITS).index(x[1]["circuit"]), x[1]["n"],
                                                               order.index((x[1]["mode"], x[1]["system"])))))
    report.write_main_table(out, rows)
    (out / "comparison.md").write_text(comparison(main_rows, repeated))
    sizes = sorted({r["n"] for r in rows if r["block"] != 2})
    for name, unit, per in (("prove_time", "Proving time per proof, s", lambda r: 1),
                            ("prove_time_per_operation", "Proving time per operation, s", lambda r: r["n"])):
        report.line_figure(out, rows, name, lambda r: r["prove_ms"]["median"] / 1e3 / per(r),
                           lambda r: (r["prove_ms"]["q1"] / 1e3 / per(r), r["prove_ms"]["q3"] / 1e3 / per(r)), unit, sizes)
    print(f"{len(rows)} configurations, timing of {len(repeat_rows)} from the repeat; wrote {out}")


if __name__ == "__main__":
    main()
