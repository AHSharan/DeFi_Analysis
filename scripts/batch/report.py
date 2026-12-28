"""Tables and graphs of the batch benchmark, made only from the raw files.

    python3 scripts/batch/report.py <out-dir>

Reads plan.json, builds/, runs/, gas/, reference.jsonl, cuts.jsonl and
failures.jsonl.  Writes <out-dir>/report/: summary.json, summary.csv, tables.md
and the figures (PNG and PDF).  Needs matplotlib.  A configuration that was not
measured is listed as missing; nothing is estimated or filled in.
check_report.js recomputes the numbers independently.
"""
import csv
import json
import sys
from datetime import datetime
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates
import matplotlib.pyplot as plt
import matplotlib.ticker

CODE_LIMIT = 24576   # EIP-170, bytes
TX_GAS_CAP = 2 ** 24  # EIP-7825

CIRCUITS = {"uniswap_v2": "Uniswap V2 swap", "aave_health": "Aave health factor"}
# (mode, system): label, colour, marker.  Fixed for every figure.
METHODS = {
    ("open", "groth16"): ("Groth16 OPEN", "#257de0", "o"),
    ("open", "plonk"): ("PLONK OPEN", "#f47230", "s"),
    ("hashed", "groth16"): ("Groth16 HASHED", "#00b894", "^"),
    ("hashed", "plonk"): ("PLONK HASHED", "#f2a600", "D"),
    ("open", "fflonk"): ("FFLONK OPEN", "#ee7fac", "v"),
    ("hybrid", "groth16"): ("Groth16 HYBRID", "#008a17", "P"),
}
INK, INK_2, GRID = "#0b0b0b", "#5c5c5c", "#e7e7e7"


def read_json(path):
    return json.loads(path.read_text())


def read_rows(path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line]


def stats(values):
    """Median and quartiles with linear interpolation (numpy's default)."""
    s = sorted(values)

    def quantile(q):
        pos = (len(s) - 1) * q
        lo = int(pos)
        hi = min(lo + 1, len(s) - 1)
        return s[lo] + (s[hi] - s[lo]) * (pos - lo)

    q1, q3 = quantile(0.25), quantile(0.75)
    return {"n": len(s), "median": quantile(0.5), "q1": q1, "q3": q3, "iqr": q3 - q1,
            "min": s[0], "max": s[-1]}


def summarise(out, config):
    """One configuration, or None if it was not (fully) measured."""
    build_file = out / "builds" / f"{config['circuit']}_{config['mode']}_{config['n']}.json"
    gas_file = out / "gas" / f"{config['id']}.json"
    runs = read_rows(out / "runs" / f"{config['id']}.jsonl")
    if not (build_file.exists() and gas_file.exists() and runs):
        return None
    build, gas = read_json(build_file), read_json(gas_file)
    if [r["run"] for r in runs] != [g["run"] for g in gas["runs"]]:
        raise SystemExit(f"{config['id']}: gas file and timed runs do not match")
    if any(g["onchain_result"] != "accepted" for g in gas["runs"]):
        raise SystemExit(f"{config['id']}: a proof was not accepted on-chain")

    setup, n = build["setup"][config["system"]], config["n"]
    plonk = build["setup"].get("plonk") or {}
    full = stats([g["full_gas"] for g in gas["runs"]])
    prove = stats([r["prove_ms"] for r in runs])
    contracts = gas["contracts"]
    return {
        **{k: config[k] for k in ("id", "block", "circuit", "mode", "system", "n", "input")},
        "runs": len(runs), "planned_runs": config["runs"],
        "full_gas": full, "full_gas_per_op": full["median"] / n,
        "proof_only_gas": stats([g["proof_only_gas"] for g in gas["runs"]]),
        "prove_ms": prove, "prove_ms_per_op": prove["median"] / n,
        "witness_ms": stats([r["witness_ms"] for r in runs]),
        "verify_ms": stats([r["verify_ms"] for r in runs]),
        "proof_bytes": stats([r["size_bytes"] for r in runs]),
        "peak_rss_bytes": max(r["peak_rss_bytes"] for r in runs),
        "public_inputs": build["constraints"]["public_inputs"],
        "r1cs": build["constraints"]["r1cs"],
        "plonk_gates": plonk.get("plonk_constraints"),
        "setup_ms": setup["setup_ms"], "setup_peak_rss_bytes": setup["peak_rss_bytes"],
        "key_bytes": setup["zkey_bytes"],
        "deploy_gas": sum(c["deploy_gas"] for c in contracts.values()),
        "contract_bytes": {k: c["bytecode_bytes"] for k, c in contracts.items()},
        "over_code_limit": any(c["bytecode_bytes"] > CODE_LIMIT for c in contracts.values()),
        "over_tx_gas_cap": full["max"] > TX_GAS_CAP
            or any(c["deploy_gas"] > TX_GAS_CAP for c in contracts.values()),
    }


def crossover(rows, circuit):
    """Smallest measured N where PLONK OPEN is cheaper than Groth16 OPEN."""
    def by_n(system):
        return {r["n"]: r for r in rows if r["circuit"] == circuit and r["mode"] == "open"
                and r["system"] == system and r["input"] == "generated"}
    groth16, plonk = by_n("groth16"), by_n("plonk")
    sizes = sorted(groth16.keys() & plonk.keys())
    cheaper = [n for n in sizes if plonk[n]["full_gas"]["median"] < groth16[n]["full_gas"]["median"]]
    return {
        "measured_sizes": sizes, "plonk_cheaper_at": cheaper, "first": cheaper[0] if cheaper else None,
        # True if every PLONK run is below every Groth16 run at that size.
        "clear_at_first": bool(cheaper) and
            plonk[cheaper[0]]["full_gas"]["max"] < groth16[cheaper[0]]["full_gas"]["min"],
    }


def cheapest(rows, circuit, key):
    """The lowest median at every size; for gas also among deployable ones."""
    result = []
    for n in sorted({r["n"] for r in rows if r["block"] != 2}):
        at_n = [r for r in rows if r["circuit"] == circuit and r["n"] == n and r["input"] == "generated"]
        if not at_n:
            continue
        ranked = sorted(at_n, key=lambda r: r[key]["median"])
        allowed = [r for r in ranked if not (r["over_code_limit"] or r["over_tx_gas_cap"])]
        result.append({"n": n, "best": ranked[0]["id"], "second": ranked[1]["id"] if len(ranked) > 1 else None,
                       "best_on_mainnet": allowed[0]["id"] if allowed else None,
                       "compared": [r["id"] for r in ranked]})
    return result


def disturbance(out, plan, busy_percent=30):
    """How much other programs slowed proving.

    system_load.log holds the busiest processes once a minute, in local time.  A
    run counts as disturbed if a process other than the benchmark used at least
    `busy_percent` of a core in one of the minutes the run touched.  Compared
    are the median proving times inside the same configuration.
    """
    log = out / "system_load.log"
    if not log.exists():
        return None
    ours = {"node", "THI"}  # "THI": the path of our node, cut at the first space
    minutes, busy = [], []
    for line in log.read_text().splitlines():
        stamp, processes = line.split("|", 1)
        minutes.append(datetime.fromisoformat(stamp.split()[0]).timestamp())
        pairs = [p.split() for p in processes.split(";") if p.strip()]
        busy.append(any(float(p[0]) >= busy_percent and p[1] not in ours for p in pairs))
    configs = []
    for config in plan["order"]:
        groups = {True: [], False: []}
        for r in read_rows(out / "runs" / f"{config['id']}.jsonl"):
            start = datetime.fromisoformat(r["started_at"].replace("Z", "+00:00")).timestamp()
            end = start + (r["witness_ms"] + r["prove_ms"] + r["verify_ms"]) / 1e3
            touched = [b for m, b in zip(minutes, busy) if start - 60 <= m <= end + 60]
            groups[any(touched)].append(r["prove_ms"])
        configs.append({"id": config["id"], "block": config["block"], "disturbed_runs": len(groups[True]),
                        "quiet_runs": len(groups[False]),
                        "slowdown": stats(groups[True])["median"] / stats(groups[False])["median"] - 1
                        if min(len(groups[True]), len(groups[False])) >= 3 else None})
    return {"busy_percent": busy_percent, "minutes": len(minutes), "busy_minutes": sum(busy), "configurations": configs}


def label(row):
    return METHODS[(row["mode"], row["system"])][0]


def number(value, digits=0):
    return f"{value:,.{digits}f}"


def with_iqr(s, digits=0):
    return f"{number(s['median'], digits)} ({number(s['iqr'], digits)})"


def table(header, body):
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join(" --- " for _ in header) + "|"]
    return "\n".join(lines + ["| " + " | ".join(str(c) for c in row) + " |" for row in body]) + "\n"


def write_tables(report, rows, summary):
    by_id = {r["id"]: r for r in rows}
    main = [r for r in rows if r["input"] == "generated"]
    parts = ["# Tables", "",
             "Made by `scripts/batch/report.py` from the raw files. Values are medians, with the interquartile "
             "range in brackets. Gas is `gasUsed` of a mined transaction, with the 21,000 base cost. For HASHED "
             "and HYBRID it includes all on-chain hashing. `*`: a contract is above 24,576 bytes or a transaction "
             "is above 2^24 gas, so it cannot be used on mainnet as it is. \"Cheapest\" and \"fastest\" are among the "
             "methods measured at that N: FFLONK was planned up to N = 16, HYBRID up to N = 64, PLONK OPEN is not "
             "feasible at N = 256. N = 5, 6 and 7 were measured for gas only (5 proofs).", ""]
    for circuit, title in CIRCUITS.items():
        body = [[r["n"], label(r) + ("*" if r["over_code_limit"] or r["over_tx_gas_cap"] else ""), r["runs"],
                 with_iqr(r["full_gas"]), number(r["full_gas_per_op"]), with_iqr(r["prove_ms"]),
                 number(r["prove_ms_per_op"], 1), with_iqr(r["witness_ms"], 1), with_iqr(r["verify_ms"], 1),
                 number(r["peak_rss_bytes"] / 1e6), number(r["proof_bytes"]["median"])]
                for r in main if r["circuit"] == circuit]
        parts += [f"## {title}: gas and proving", "",
                  table(["N", "Method", "Runs", "Gas", "Gas per operation", "Prove ms", "Prove ms per operation",
                         "Witness ms", "Verify ms", "Peak memory MB", "Proof bytes"], body)]
        body = [[r["n"], label(r), number(r["r1cs"]), number(r["plonk_gates"]) if r["system"] == "plonk" else "-",
                 r["public_inputs"], number(r["setup_ms"] / 1e3, 1), number(r["key_bytes"] / 1e6, 1),
                 number(r["deploy_gas"]), " + ".join(number(b) for b in r["contract_bytes"].values()),
                 "yes" if r["over_code_limit"] else "no"]
                for r in main if r["circuit"] == circuit]
        parts += [f"## {title}: circuits, setup and contracts", "",
                  table(["N", "Method", "R1CS constraints", "PLONK gates", "Public inputs", "Setup s (one run)",
                         "Key MB", "Deploy gas", "Contract bytes", "Above 24,576"], body)]

    for key, title, per in (("full_gas", "Cheapest in gas", "full_gas_per_op"),
                            ("prove_ms", "Fastest to prove", "prove_ms_per_op")):
        body = []
        for circuit, name in CIRCUITS.items():
            for c in summary["cheapest"][key][circuit]:
                best, second = by_id[c["best"]], by_id.get(c["second"])
                mainnet = by_id.get(c["best_on_mainnet"])
                body.append([name, c["n"], label(best), number(best[per], 1 if key == "prove_ms" else 0),
                             f"{label(second)} (+{100 * (second[key]['median'] / best[key]['median'] - 1):.1f}%)"
                             if second else "-", label(mainnet) if mainnet else "none"])
        unit = "Gas per operation" if key == "full_gas" else "Ms per operation"
        parts += [f"## {title} at each N", "",
                  table(["Circuit", "N", "Best", unit, "Second (difference)", "Best that mainnet accepts"], body)]

    body = []
    for circuit, name in CIRCUITS.items():
        x = summary["crossover_open"][circuit]
        for n in x["measured_sizes"]:
            g, p = (by_id.get(f"{circuit}_open_{n}_{s}") for s in ("groth16", "plonk"))
            body.append([name, n, with_iqr(g["full_gas"]), with_iqr(p["full_gas"]),
                         "PLONK" if n in x["plonk_cheaper_at"] else "Groth16"])
    parts += ["## Groth16 against PLONK, OPEN mode", "",
              table(["Circuit", "N", "Groth16 gas", "PLONK gas", "Cheaper"], body)]

    body = [[CIRCUITS[r["circuit"]], label(r), r["input"], r["runs"], with_iqr(r["full_gas"]),
             with_iqr(r["prove_ms"], 1), with_iqr(r["witness_ms"], 1)]
            for r in rows if r["input"] != "generated"]
    if body:
        parts += ["## Input types, N = 1", "",
                  table(["Circuit", "Method", "Input", "Runs", "Gas", "Prove ms", "Witness ms"], body)]

    if summary["reference"]:
        body = [[i + 1, r["at"], number(r["median_ms"], 1)] for i, r in enumerate(summary["reference"])]
        parts += ["## Reference proof (V2, Groth16, OPEN, N = 1)", "",
                  table(["Check", "Time (UTC)", "Median prove ms of 5"], body)]
    parts += ["## Not measured", "", "\n".join(f"- {m}" for m in summary["missing"]) or "Nothing is missing.", ""]
    (report / "tables.md").write_text("\n".join(parts))


def write_main_table(report, rows):
    """Gas and proving time per operation, for the README and the summary."""
    sizes = sorted({r["n"] for r in rows if r["block"] not in (2, 3)})
    found = {(r["circuit"], r["mode"], r["system"], r["n"]): r for r in rows if r["input"] == "generated"}
    parts = []
    for circuit, title in CIRCUITS.items():
        body = []
        for (mode, system), (text, _, _) in METHODS.items():
            cells = []
            for n in sizes:
                r = found.get((circuit, mode, system, n))
                star = "*" if r and (r["over_code_limit"] or r["over_tx_gas_cap"]) else ""
                cells.append(f"{number(r['full_gas_per_op'])}{star} / {number(r['prove_ms_per_op'])}" if r else "-")
            body.append([text, *cells])
        parts += [f"**{title}**", "", table(["Method", *(f"N = {n}" for n in sizes)], body)]
    (report / "main_table.md").write_text("\n".join(parts))


def style(ax, title, ylabel):
    ax.set_title(title, loc="left", color=INK, fontsize=11)
    ax.set_xlabel("Operations per proof, N", color=INK_2)
    ax.set_ylabel(ylabel, color=INK_2)
    ax.grid(True, which="major", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    ax.tick_params(colors=INK_2, which="both", length=0)
    ax.minorticks_off()
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color(GRID)


def plain_ticks(axis):
    axis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:,.6g}"))


def save(fig, report, name):
    for ext in ("png", "pdf"):
        fig.savefig(report / f"{name}.{ext}", dpi=200, bbox_inches="tight", facecolor="white",
                    metadata={"CreationDate": None} if ext == "pdf" else None)
    plt.close(fig)


def line_figure(report, rows, name, value, spread, ylabel, sizes):
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.6), sharey=True)
    axes[0].set_yscale("log")
    for ax in axes:
        ax.set_xscale("log", base=2)
    lows, highs = [], []
    for ax, (circuit, title) in zip(axes, CIRCUITS.items()):
        for (mode, system), (text, colour, marker) in METHODS.items():
            points = sorted((r for r in rows if r["circuit"] == circuit and r["mode"] == mode and r["system"] == system
                             and r["input"] == "generated" and r["n"] in sizes), key=lambda r: r["n"])
            if not points:
                continue
            y = [value(r) for r in points]
            error = [[v - spread(r)[0] for v, r in zip(y, points)], [spread(r)[1] - v for v, r in zip(y, points)]]
            ax.errorbar([r["n"] for r in points], y, yerr=error, label=text, color=colour, marker=marker,
                        linewidth=2, markersize=7, markeredgecolor="white", markeredgewidth=1, capsize=2)
        ax.set_xticks(sizes)
        lows.append(min(line.get_ydata().min() for line in ax.get_lines()))
        highs.append(max(line.get_ydata().max() for line in ax.get_lines()))
        style(ax, title, ylabel if ax is axes[0] else "")
        plain_ticks(ax.xaxis)
        plain_ticks(ax.yaxis)
        ax.yaxis.set_tick_params(labelleft=True)
    axes[0].set_ylim(min(lows) / 1.4, max(highs) * 1.4)
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper center", ncol=6, frameon=False, bbox_to_anchor=(0.5, 1.04),
               labelcolor=INK, fontsize=9)
    fig.tight_layout()
    save(fig, report, name)


def cheapest_figure(report, rows, summary):
    by_id = {r["id"]: r for r in rows}
    fig, axes = plt.subplots(1, 2, figsize=(11, 4), sharey=True)
    used = {}
    for ax, (circuit, title) in zip(axes, CIRCUITS.items()):
        best = [by_id[c["best"]] for c in summary["cheapest"]["full_gas"][circuit]]
        for x, r in enumerate(best):
            text, colour, _ = METHODS[(r["mode"], r["system"])]
            used[text] = ax.bar(x, r["full_gas_per_op"], width=0.45, color=colour)
            ax.annotate(number(r["full_gas_per_op"]), (x, r["full_gas_per_op"]), xytext=(0, 4),
                        textcoords="offset points", ha="center", color=INK, fontsize=9)
        ax.set_xticks(range(len(best)), [f"{r['n']}\n{label(r).replace(' ', chr(10))}" for r in best])
        ax.margins(y=0.1)
        style(ax, title, "Gas per operation" if ax is axes[0] else "")
        ax.grid(False, axis="x")
        ax.yaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:,.0f}"))
    fig.legend(used.values(), used.keys(), loc="upper center", ncol=6, frameon=False, bbox_to_anchor=(0.5, 1.05),
               labelcolor=INK, fontsize=9)
    fig.tight_layout()
    save(fig, report, "cheapest_gas")


def reference_figure(report, reference):
    fig, ax = plt.subplots(figsize=(8, 3))
    start = matplotlib.dates.datestr2num(reference[0]["at"])
    hours = [(matplotlib.dates.datestr2num(r["at"]) - start) * 24 for r in reference]
    ax.plot(hours, [r["median_ms"] for r in reference], color="#257de0", linewidth=2, marker="o", markersize=7,
            markeredgecolor="white")
    ax.set_ylim(0, 1.15 * max(r["median_ms"] for r in reference))
    style(ax, "Reference proof during the run (V2, Groth16, OPEN, N = 1)", "Median prove time, ms")
    ax.set_xlabel("Hours since the first check", color=INK_2)
    save(fig, report, "reference_proof")


def flat(row):
    result = {}
    for key, value in row.items():
        if isinstance(value, dict):
            result.update({f"{key}_{k}": v for k, v in value.items()})
        else:
            result[key] = value
    return result


def main():
    out = Path(sys.argv[1]).resolve()
    report = out / "report"
    report.mkdir(exist_ok=True)
    plan = read_json(out / "plan.json")

    rows, missing = [], []
    for config in plan["order"]:
        row = summarise(out, config)
        if row is None:
            missing.append(f"{config['id']}: no complete measurement")
            continue
        rows.append(row)
        if row["runs"] < row["planned_runs"]:
            missing.append(f"{config['id']}: {row['runs']} of {row['planned_runs']} runs")
    missing += [f"{name}: left out before the run" for name in plan["excluded"]]
    order = list(METHODS)
    rows.sort(key=lambda r: (list(CIRCUITS).index(r["circuit"]), r["n"], order.index((r["mode"], r["system"])), r["input"]))

    summary = {
        "plan": plan["plan"], "seed": plan["seed"], "environment": plan["environment"],
        "crossover_open": {c: crossover(rows, c) for c in CIRCUITS},
        "cheapest": {key: {c: cheapest(rows, c, key) for c in CIRCUITS} for key in ("full_gas", "prove_ms")},
        "reference": read_rows(out / "reference.jsonl"),
        "disturbance": disturbance(out, plan),
        "cuts": read_rows(out / "cuts.jsonl"), "failures": read_rows(out / "failures.jsonl"),
        "missing": missing, "rows": rows,
    }
    (report / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    flattened = [flat(r) for r in rows]
    fields = list(dict.fromkeys(k for r in flattened for k in r))
    with open(report / "summary.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, fields)
        writer.writeheader()
        writer.writerows(flattened)

    write_tables(report, rows, summary)
    write_main_table(report, rows)
    sizes = sorted({r["n"] for r in rows if r["block"] != 2})
    line_figure(report, rows, "gas_per_operation", lambda r: r["full_gas_per_op"],
                lambda r: (r["full_gas"]["q1"] / r["n"], r["full_gas"]["q3"] / r["n"]), "Gas per operation", sizes)
    line_figure(report, rows, "prove_time", lambda r: r["prove_ms"]["median"] / 1e3,
                lambda r: (r["prove_ms"]["q1"] / 1e3, r["prove_ms"]["q3"] / 1e3), "Proving time per proof, s", sizes)
    line_figure(report, rows, "prove_time_per_operation", lambda r: r["prove_ms_per_op"] / 1e3,
                lambda r: (r["prove_ms"]["q1"] / 1e3 / r["n"], r["prove_ms"]["q3"] / 1e3 / r["n"]),
                "Proving time per operation, s", sizes)
    cheapest_figure(report, rows, summary)
    if summary["reference"]:
        reference_figure(report, summary["reference"])
    print(f"{len(rows)} configurations, {len(missing)} missing or short; wrote {report}")


if __name__ == "__main__":
    main()
