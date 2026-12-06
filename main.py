#!/usr/bin/env python3
"""
make_figures.py
===============

Regenerates the figures (Fig. 1 through Fig. 8) for the ZK-SNARK
benchmarking paper.

Inputs (paths relative to the repository root):

    benchmarks/uniswap_v2_results.json
    benchmarks/aave_health_results.json
    benchmarks/uniswap_v2_results_<regime>.json     for each regime
    benchmarks/aave_health_results_<regime>.json    for each regime
    benchmarks/uniswap_v2_build.log
    benchmarks/aave_health_build.log

Outputs (also relative to the repository root):

    figures/fig1_architecture.png
    figures/architecture.png
    figures/fig2_workflow.png
    figures/workflow.png
    figures/fig3_prove_time.png
    figures/fig4_verify_time.png
    figures/fig5_proof_size.png
    figures/fig6_gas_verify_vs_deploy.png
    figures/fig7a_sweep_prove.png
    figures/fig7b_sweep_verify.png
    figures/fig7c_sweep_size.png
    figures/fig8_cross_arch.png

Usage (from the repository root)::

    python main.py
    python main.py --only 6 8        # only regenerate 6 and 8
    python main.py --root ~/Desktop/DeFi_Analysis

Schema assumption
-----------------

Each ``*_results.json`` file is expected to have the structure documented
in ``scripts/benchmark.sh`` lines 124--129::

    {
      "circuit": "...",
      "input_file": "...",
      "num_runs": 10,
      "runs": [
        {
          "run": 1,
          "witness_ms": <float>,
          "groth16": {"prove_ms": <float>, "verify_ms": <float>, "size_bytes": <int>},
          "plonk":   {"prove_ms": <float>, "verify_ms": <float>, "size_bytes": <int>}
        },
        ...
      ]
    }

If ``scripts/benchmark.js`` writes a different shape, change the
``_per_run_metrics`` function below; every figure flows through it.

Author: Hem Sharan Gupta Amarthaluri
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
from pathlib import Path
from statistics import mean, stdev
from typing import Iterable

# Keep plot generation headless and sandbox-friendly by default. Callers can
# override these environment variables before launching the script if desired.
os.environ.setdefault("MPLBACKEND", "Agg")
os.environ.setdefault("MPLCONFIGDIR", ".matplotlib")
os.environ.setdefault("XDG_CACHE_HOME", ".cache")

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np
import seaborn as sns


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

CIRCUITS = ["uniswap_v2", "aave_health"]
CIRCUIT_LABELS = {"uniswap_v2": "Uniswap V2", "aave_health": "Aave"}
REGIMES = ["small", "medium", "large", "boundary", "worst_case"]

# Consistent across every figure. Change here, reflected everywhere.
COLOR_GROTH16 = "#4682B4"  # steel blue
COLOR_PLONK   = "#CC5500"  # burnt orange

# On-chain measurements are deterministic single observations (validated by
# scripts/verify_gas_determinism.sh — bit-identical across 3 repeated runs per
# circuit, per dossier section 9). A single number is the right representation
# here; reading these from JSON would imply variance that does not exist.
# Source: EMPIRICAL_DATA_DOSSIER.md sections 5 and 6.
GAS_DATA = {
    "uniswap_v2": {
        "groth16": {"verify":   221_485, "deploy":   368_445},
        "plonk":   {"verify":   296_547, "deploy": 1_341_685},
    },
    "aave_health": {
        "groth16": {"verify":   228_185, "deploy":   390_237},
        "plonk":   {"verify":   297_006, "deploy": 1_382_405},
    },
}

# Cross-architecture reference run, V2 circuit only.
# Mac M4 numbers are medians from the primary 10-run baseline; Windows numbers
# are the corresponding medians from the cross-arch reference run.
# Source: EMPIRICAL_DATA_DOSSIER.md section 8.
CROSS_ARCH_DATA = {
    # metric label              (mac_ms, windows_ms)
    "Witness gen":              (16.5,   52.0),
    "Groth16 prove":            (37.4,  200.0),
    "Groth16 verify":           ( 5.1,   16.0),
    "PLONK prove":              (526.0, 1830.0),
    "PLONK verify":             ( 6.6,   18.3),
}

BASELINE_FALLBACK_REGIME = "medium"


# ---------------------------------------------------------------------------
# Data loading
# ---------------------------------------------------------------------------

def _per_run_metrics(run: dict) -> dict:
    """
    Flatten one entry of results.json/runs[] into a metric dict.

    Schema confirmed from scripts/benchmark.sh. If scripts/benchmark.js uses
    different keys, this is the only function that needs to change.
    """
    return {
        "witness_ms":     float(run["witness_ms"]),
        "groth16_prove":  float(run["groth16"]["prove_ms"]),
        "groth16_verify": float(run["groth16"]["verify_ms"]),
        "groth16_size":   float(run["groth16"]["size_bytes"]),
        "plonk_prove":    float(run["plonk"]["prove_ms"]),
        "plonk_verify":   float(run["plonk"]["verify_ms"]),
        "plonk_size":     float(run["plonk"]["size_bytes"]),
    }


def load_results(path: Path) -> list[dict]:
    """Load one *_results.json file. Returns a list of per-run metric dicts."""
    if not path.exists():
        raise FileNotFoundError(
            f"Required input not found: {path}\n"
            f"Run the benchmark scripts first "
            f"(./run_v2_benchmark.sh, ./run_aave_benchmark.sh, ./run_sweep_benchmark.sh)."
        )
    with path.open() as f:
        data = json.load(f)
    return [_per_run_metrics(r) for r in data["runs"]]


def resolve_results_path(root: Path, circuit: str, regime: str | None = None) -> Path:
    """
    Locate a benchmark results file.

    Baseline results are normally benchmarks/<circuit>_results.json. This
    archive contains medium-regime files instead, so baseline tables/figures
    fall back to benchmarks/<circuit>_results_medium.json when needed.
    """
    benchmarks = root / "benchmarks"
    if regime:
        path = benchmarks / f"{circuit}_results_{regime}.json"
        if path.exists():
            return path
        raise FileNotFoundError(f"Required input not found: {path}")

    baseline = benchmarks / f"{circuit}_results.json"
    if baseline.exists():
        return baseline

    fallback = benchmarks / f"{circuit}_results_{BASELINE_FALLBACK_REGIME}.json"
    if fallback.exists():
        print(
            f"  baseline {baseline.name} not found; "
            f"using {fallback.name} instead."
        )
        return fallback

    raise FileNotFoundError(
        f"Required input not found: {baseline}\n"
        f"Also tried fallback: {fallback}\n"
        f"Run the benchmark scripts first "
        f"(./run_v2_benchmark.sh, ./run_aave_benchmark.sh, ./run_sweep_benchmark.sh)."
    )


def mean_std(xs: Iterable[float]) -> tuple[float, float]:
    """Mean and sample standard deviation. Returns (mean, 0.0) if len < 2."""
    xs = list(xs)
    if not xs:
        return float("nan"), 0.0
    if len(xs) < 2:
        return mean(xs), 0.0
    return mean(xs), stdev(xs)


def baseline_stats(root: Path) -> dict:
    """
    For each circuit, load baseline runs and compute (mean, stddev) per metric.

    Returns {circuit: {metric: (mean, stddev)}}.
    """
    out = {}
    for c in CIRCUITS:
        runs = load_results(resolve_results_path(root, c))
        out[c] = {
            m: mean_std([r[m] for r in runs])
            for m in (
                "witness_ms",
                "groth16_prove", "groth16_verify", "groth16_size",
                "plonk_prove",   "plonk_verify",   "plonk_size",
            )
        }
    return out


def sweep_runs(root: Path, circuit: str) -> dict[str, list[dict]]:
    """{regime -> [per-run metric dicts]} for one circuit."""
    out = {}
    for regime in REGIMES:
        out[regime] = load_results(resolve_results_path(root, circuit, regime))
    return out


# ---------------------------------------------------------------------------
# Styling
# ---------------------------------------------------------------------------

def apply_paper_style() -> None:
    sns.set_theme(context="paper", style="whitegrid", font_scale=1.0)
    plt.rcParams.update({
        # Embed TrueType so reviewers' PDF viewers do not need the same fonts.
        "pdf.fonttype": 42,
        "ps.fonttype":  42,
        "axes.grid":           True,
        "grid.alpha":          0.3,
        "axes.spines.top":     False,
        "axes.spines.right":   False,
        "legend.frameon":      False,
    })


def save(fig, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, bbox_inches="tight", dpi=300)
    plt.close(fig)
    print(f"  wrote {path.relative_to(path.parent.parent)}")


# ---------------------------------------------------------------------------
# Tables
# ---------------------------------------------------------------------------

def _strip_ansi(text: str) -> str:
    return re.sub(r"\x1b\[[0-9;]*m", "", text)


def constraint_stats(root: Path) -> dict:
    """Read constraint statistics from benchmarks/*_build.log."""
    out = {}
    for circuit in CIRCUITS:
        path = root / "benchmarks" / f"{circuit}_build.log"
        if not path.exists():
            raise FileNotFoundError(f"Required input not found: {path}")
        text = _strip_ansi(path.read_text(encoding="utf-8", errors="replace"))
        patterns = {
            "nonlinear": r"non-linear constraints:\s*([0-9,]+)",
            "linear": r"^linear constraints:\s*([0-9,]+)",
            "r1cs": r"# of Constraints:\s*([0-9,]+)",
            "wires": r"wires:\s*([0-9,]+)",
            "labels": r"labels:\s*([0-9,]+)",
            "plonk": r"Plonk constraints:\s*([0-9,]+)",
        }

        out[circuit] = {}
        for key, pattern in patterns.items():
            match = re.search(pattern, text, flags=re.IGNORECASE | re.MULTILINE)
            if not match:
                raise ValueError(f"Could not parse {key} from {path}")
            out[circuit][key] = int(match.group(1).replace(",", ""))
    return out


def _fmt(value: float, digits: int = 2) -> str:
    """Human-friendly numeric formatting for generated paper tables."""
    if abs(value - round(value)) < 1e-9:
        return f"{int(round(value)):,}"
    return f"{value:,.{digits}f}"


def _mean_pm_sd(metric: tuple[float, float], unit: str = "") -> str:
    mu, sd = metric
    suffix = f" {unit}" if unit else ""
    return f"{_fmt(mu)} +/- {_fmt(sd)}{suffix}"


def _markdown_table(headers: list[str], rows: list[list[str]]) -> str:
    widths = [
        max(len(str(cell)) for cell in [header] + [row[i] for row in rows])
        for i, header in enumerate(headers)
    ]
    header_line = "| " + " | ".join(
        header.ljust(widths[i]) for i, header in enumerate(headers)
    ) + " |"
    divider = "| " + " | ".join("-" * widths[i] for i in range(len(headers))) + " |"
    body = [
        "| " + " | ".join(str(cell).ljust(widths[i]) for i, cell in enumerate(row)) + " |"
        for row in rows
    ]
    return "\n".join([header_line, divider, *body]) + "\n"


def _latex_table(headers: list[str], rows: list[list[str]], caption: str, label: str) -> str:
    def esc(cell: str) -> str:
        return (
            str(cell)
            .replace("\\", r"\textbackslash{}")
            .replace("&", r"\&")
            .replace("%", r"\%")
            .replace("_", r"\_")
        )

    cols = "l" * len(headers)
    lines = [
        r"\begin{table}[htbp]",
        r"\centering",
        f"\\caption{{{esc(caption)}}}",
        f"\\label{{{esc(label)}}}",
        f"\\begin{{tabular}}{{{cols}}}",
        r"\toprule",
        " & ".join(esc(h) for h in headers) + r" \\",
        r"\midrule",
    ]
    lines.extend(" & ".join(esc(cell) for cell in row) + r" \\" for row in rows)
    lines.extend([r"\bottomrule", r"\end{tabular}", r"\end{table}", ""])
    return "\n".join(lines)


def _write_table_set(
    root: Path,
    stem: str,
    headers: list[str],
    rows: list[list[str]],
    caption: str,
    label: str,
) -> None:
    tables_dir = root / "tables"
    tables_dir.mkdir(parents=True, exist_ok=True)

    md_path = tables_dir / f"{stem}.md"
    csv_path = tables_dir / f"{stem}.csv"
    tex_path = tables_dir / f"{stem}.tex"

    md_path.write_text(_markdown_table(headers, rows), encoding="utf-8")
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        writer.writerows(rows)
    tex_path.write_text(
        _latex_table(headers, rows, caption=caption, label=label),
        encoding="utf-8",
    )

    print(f"  wrote tables/{stem}.md")
    print(f"  wrote tables/{stem}.csv")
    print(f"  wrote tables/{stem}.tex")


def table1_constraints(root: Path) -> None:
    """Constraint statistics for the two implemented benchmark circuits."""
    headers = [
        "Circuit",
        "R1CS non-linear",
        "R1CS linear",
        "R1CS total",
        "Wires",
        "Labels",
        "PLONK constraints",
    ]
    rows = []
    constraints = constraint_stats(root)
    for c in CIRCUITS:
        rows.append([
            CIRCUIT_LABELS[c],
            f"{constraints[c]['nonlinear']:,}",
            f"{constraints[c]['linear']:,}",
            f"{constraints[c]['r1cs']:,}",
            f"{constraints[c]['wires']:,}",
            f"{constraints[c]['labels']:,}",
            f"{constraints[c]['plonk']:,}",
        ])
    _write_table_set(
        root,
        "table1_constraints",
        headers,
        rows,
        "Constraint statistics for the benchmark circuits.",
        "tab:constraints",
    )


def table2_offchain(root: Path, stats: dict) -> None:
    """Baseline off-chain timings and proof sizes."""
    headers = [
        "Circuit",
        "Witness",
        "Groth16 prove",
        "Groth16 verify",
        "Groth16 size",
        "PLONK prove",
        "PLONK verify",
        "PLONK size",
    ]
    rows = []
    for c in CIRCUITS:
        rows.append([
            CIRCUIT_LABELS[c],
            _mean_pm_sd(stats[c]["witness_ms"], "ms"),
            _mean_pm_sd(stats[c]["groth16_prove"], "ms"),
            _mean_pm_sd(stats[c]["groth16_verify"], "ms"),
            _mean_pm_sd(stats[c]["groth16_size"], "B"),
            _mean_pm_sd(stats[c]["plonk_prove"], "ms"),
            _mean_pm_sd(stats[c]["plonk_verify"], "ms"),
            _mean_pm_sd(stats[c]["plonk_size"], "B"),
        ])
    _write_table_set(
        root,
        "table2_offchain",
        headers,
        rows,
        "Baseline off-chain benchmark metrics, mean +/- sample standard deviation.",
        "tab:offchain",
    )


def table3_gas(root: Path) -> None:
    """On-chain verifier gas and deployment gas."""
    headers = ["Circuit", "Proof system", "verifyProof gas", "Deployment gas", "Deploy / verify"]
    rows = []
    for c in CIRCUITS:
        for system in ("groth16", "plonk"):
            verify = GAS_DATA[c][system]["verify"]
            deploy = GAS_DATA[c][system]["deploy"]
            rows.append([
                CIRCUIT_LABELS[c],
                "Groth16" if system == "groth16" else "PLONK",
                f"{verify:,}",
                f"{deploy:,}",
                f"{deploy / verify:.2f}x",
            ])
    _write_table_set(
        root,
        "table3_gas",
        headers,
        rows,
        "On-chain verifier call gas and one-time verifier deployment gas.",
        "tab:gas",
    )


def table4_sweep(root: Path) -> None:
    """Cross-regime means for the swept benchmark inputs."""
    headers = [
        "Circuit",
        "Regime",
        "Witness ms",
        "Groth16 prove ms",
        "Groth16 verify ms",
        "Groth16 size B",
        "PLONK prove ms",
        "PLONK verify ms",
        "PLONK size B",
    ]
    rows = []
    for c in CIRCUITS:
        runs_by_regime = sweep_runs(root, c)
        for regime in REGIMES:
            stats = {
                metric: mean_std([r[metric] for r in runs_by_regime[regime]])
                for metric in (
                    "witness_ms",
                    "groth16_prove", "groth16_verify", "groth16_size",
                    "plonk_prove", "plonk_verify", "plonk_size",
                )
            }
            rows.append([
                CIRCUIT_LABELS[c],
                regime.replace("_", " "),
                _mean_pm_sd(stats["witness_ms"]),
                _mean_pm_sd(stats["groth16_prove"]),
                _mean_pm_sd(stats["groth16_verify"]),
                _mean_pm_sd(stats["groth16_size"]),
                _mean_pm_sd(stats["plonk_prove"]),
                _mean_pm_sd(stats["plonk_verify"]),
                _mean_pm_sd(stats["plonk_size"]),
            ])
    _write_table_set(
        root,
        "table4_sweep",
        headers,
        rows,
        "Input-regime sweep metrics, mean +/- sample standard deviation.",
        "tab:sweep",
    )


def table4_cross_arch(root: Path) -> None:
    """Cross-architecture timing comparison."""
    headers = ["Metric", "Mac M4 ms", "Windows x86_64 ms", "Windows / Mac"]
    rows = []
    for metric, (mac, win) in CROSS_ARCH_DATA.items():
        rows.append([metric, _fmt(mac), _fmt(win), f"{win / mac:.2f}x"])
    _write_table_set(
        root,
        "table4_cross_arch",
        headers,
        rows,
        "Cross-architecture timing comparison for the Uniswap V2 circuit.",
        "tab:cross-arch",
    )


def generate_tables(root: Path, stats: dict | None = None) -> None:
    """Generate all Markdown, CSV, and LaTeX tables."""
    if stats is None:
        stats = baseline_stats(root)
    table1_constraints(root)
    table2_offchain(root, stats)
    table3_gas(root)
    table4_sweep(root)
    table4_cross_arch(root)


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------

def _diagram_box(ax, x: float, y: float, w: float, h: float,
                 title: str, subtitle: str = "", facecolor: str = "#F7F7F7") -> None:
    box = mpatches.FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.02,rounding_size=0.035",
        linewidth=1.0,
        edgecolor="#333333",
        facecolor=facecolor,
    )
    ax.add_patch(box)
    ax.text(x + w / 2, y + h * 0.62, title, ha="center", va="center",
            fontsize=8.4, fontweight="bold")
    if subtitle:
        ax.text(x + w / 2, y + h * 0.34, subtitle, ha="center", va="center",
                fontsize=7.0, color="#444444", linespacing=1.15)


def _diagram_arrow(ax, x1: float, y1: float, x2: float, y2: float,
                   label: str = "") -> None:
    ax.annotate(
        "",
        xy=(x2, y2),
        xytext=(x1, y1),
        arrowprops=dict(arrowstyle="->", lw=1.1, color="#333333"),
    )
    if label:
        ax.text((x1 + x2) / 2, y1 + 0.18, label, ha="center", va="bottom",
                fontsize=7, color="#333333")


def fig1_architecture(root: Path) -> None:
    """Fig. 1 - architectural overview."""
    fig, ax = plt.subplots(figsize=(10.5, 2.6))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    boxes = [
        (0.03, "Circuits", "circom\nV2, Aave"),
        (0.235, "Build pipeline", "build.sh\nsnarkjs"),
        (0.44, "Keys", "zkey, vkey\nR1CS, WASM"),
        (0.645, "Off-chain harness", "Node.js\nproof JSON"),
        (0.85, "On-chain harness", "Hardhat\nSolidity verifier"),
    ]
    width, height, y = 0.145, 0.46, 0.34
    for x, title, subtitle in boxes:
        _diagram_box(ax, x, y, width, height, title, subtitle)

    flows = ["R1CS / WASM", "zkey / vkey", "proof JSON", "calldata / gas"]
    for (x, *_), (nx, *_), label in zip(boxes, boxes[1:], flows):
        _diagram_arrow(ax, x + width, y + height / 2, nx, y + height / 2, label)

    ax.text(0.5, 0.93, "Benchmarking Architecture", ha="center", va="center",
            fontsize=12, fontweight="bold")
    canonical = root / "figures" / "fig1_architecture.png"
    save(fig, canonical)
    shutil.copyfile(canonical, root / "figures" / "architecture.png")
    print("  wrote figures/architecture.png")


def fig2_workflow(root: Path) -> None:
    """Fig. 2 - one benchmark iteration workflow."""
    fig, ax = plt.subplots(figsize=(13.0, 3.0))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    steps = [
        ("Input JSON", "generated\ninputs"),
        ("Witness gen", "WASM\nwitness"),
        ("Groth16 prove", "proof +\npublic signals"),
        ("Groth16 verify", "snarkjs\noff-chain"),
        ("PLONK prove", "proof +\npublic signals"),
        ("PLONK verify", "snarkjs\noff-chain"),
        ("Solidity verify", "Hardhat\ngas measured"),
    ]
    width, height, y = 0.10, 0.40, 0.36
    xs = np.linspace(0.025, 0.875, len(steps))
    for x, (title, subtitle) in zip(xs, steps):
        _diagram_box(ax, float(x), y, width, height, title, subtitle)

    for x1, x2 in zip(xs, xs[1:]):
        _diagram_arrow(ax, float(x1) + width, y + height / 2,
                       float(x2), y + height / 2)

    ax.text(0.5, 0.93, "Single Benchmark Iteration", ha="center", va="center",
            fontsize=12, fontweight="bold")
    canonical = root / "figures" / "fig2_workflow.png"
    save(fig, canonical)
    shutil.copyfile(canonical, root / "figures" / "workflow.png")
    print("  wrote figures/workflow.png")


def _grouped_bars(ax, g_vals, g_errs, p_vals, p_errs,
                  ylabel: str, log: bool = False) -> None:
    """V2 left, Aave right; Groth16 left of pair, PLONK right of pair."""
    x = np.arange(len(CIRCUITS))
    width = 0.36
    ax.bar(x - width / 2, g_vals, width, yerr=g_errs,
           color=COLOR_GROTH16, label="Groth16",
           capsize=3, edgecolor="black", linewidth=0.5)
    ax.bar(x + width / 2, p_vals, width, yerr=p_errs,
           color=COLOR_PLONK, label="PLONK",
           capsize=3, edgecolor="black", linewidth=0.5)
    ax.set_xticks(x)
    ax.set_xticklabels([CIRCUIT_LABELS[c] for c in CIRCUITS])
    ax.set_ylabel(ylabel)
    if log:
        ax.set_yscale("log")
        # Otherwise the upper-left legend lands on top of the tallest bar.
        top = max(max(p_vals), max(g_vals))
        ax.set_ylim(top=top * 4)
    else:
        top = max(max(p_vals), max(g_vals))
        max_err = max(max(p_errs or [0]), max(g_errs or [0]))
        ax.set_ylim(top=(top + max_err) * 1.25)
    ax.legend(loc="upper left")


def fig3_prove_time(root: Path, stats: dict) -> None:
    """Fig. 3 — prove time, grouped bars, log y-axis."""
    g_vals = [stats[c]["groth16_prove"][0] for c in CIRCUITS]
    g_errs = [stats[c]["groth16_prove"][1] for c in CIRCUITS]
    p_vals = [stats[c]["plonk_prove"][0]   for c in CIRCUITS]
    p_errs = [stats[c]["plonk_prove"][1]   for c in CIRCUITS]

    fig, ax = plt.subplots(figsize=(5.0, 3.2))
    _grouped_bars(ax, g_vals, g_errs, p_vals, p_errs,
                  ylabel="Prove time (ms, log scale)", log=True)
    save(fig, root / "figures" / "fig3_prove_time.png")


def fig4_verify_time(root: Path, stats: dict) -> None:
    """Fig. 4 — verify time, grouped bars, linear y-axis."""
    g_vals = [stats[c]["groth16_verify"][0] for c in CIRCUITS]
    g_errs = [stats[c]["groth16_verify"][1] for c in CIRCUITS]
    p_vals = [stats[c]["plonk_verify"][0]   for c in CIRCUITS]
    p_errs = [stats[c]["plonk_verify"][1]   for c in CIRCUITS]

    fig, ax = plt.subplots(figsize=(5.0, 3.2))
    _grouped_bars(ax, g_vals, g_errs, p_vals, p_errs,
                  ylabel="Verify time (ms)", log=False)
    save(fig, root / "figures" / "fig4_verify_time.png")


def fig5_proof_size(root: Path, stats: dict) -> None:
    """Fig. 5 — proof size, grouped bars, linear y-axis (bytes)."""
    g_vals = [stats[c]["groth16_size"][0] for c in CIRCUITS]
    g_errs = [stats[c]["groth16_size"][1] for c in CIRCUITS]
    p_vals = [stats[c]["plonk_size"][0]   for c in CIRCUITS]
    p_errs = [stats[c]["plonk_size"][1]   for c in CIRCUITS]

    fig, ax = plt.subplots(figsize=(5.0, 3.2))
    _grouped_bars(ax, g_vals, g_errs, p_vals, p_errs,
                  ylabel="Proof size (bytes)", log=False)
    save(fig, root / "figures" / "fig5_proof_size.png")


def fig6_gas(root: Path) -> None:
    """
    Fig. 6 — paired bars: per-call verifyProof gas vs one-time deployment gas,
    four (circuit, proof system) groups, log y-axis.

    Anchors dossier finding #2: deployment dominates verify, and the literature's
    ``3--4x more expensive'' claim refers to deployment, not per-call cost.
    """
    groups = [
        ("V2\nGroth16",   "uniswap_v2",  "groth16"),
        ("V2\nPLONK",     "uniswap_v2",  "plonk"),
        ("Aave\nGroth16", "aave_health", "groth16"),
        ("Aave\nPLONK",   "aave_health", "plonk"),
    ]
    verify_gas = [GAS_DATA[c][s]["verify"] for _, c, s in groups]
    deploy_gas = [GAS_DATA[c][s]["deploy"] for _, c, s in groups]
    # Bar colour reflects proof system (consistent with all other figures);
    # hatch distinguishes verify (no hatch) from deployment (diagonal hatch).
    colors = [COLOR_GROTH16 if s == "groth16" else COLOR_PLONK
              for _, _, s in groups]

    x = np.arange(len(groups))
    width = 0.4

    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    ax.bar(x - width / 2, verify_gas, width,
           color=colors, edgecolor="black", linewidth=0.5,
           label="verifyProof (per call)")
    ax.bar(x + width / 2, deploy_gas, width,
           color=colors, edgecolor="black", linewidth=0.5,
           hatch="//", label="Deployment (one-time)")

    ax.set_xticks(x)
    ax.set_xticklabels([g[0] for g in groups])
    ax.set_yscale("log")
    ax.set_ylabel("Gas (log scale)")
    ax.legend(loc="upper left")

    # Annotate every bar with its exact integer value -- this is the central
    # quantitative finding of the on-chain section and readers will look it up.
    for xpos, v in zip(x - width / 2, verify_gas):
        ax.annotate(f"{v:,}", (xpos, v), ha="center", va="bottom",
                    fontsize=7, xytext=(0, 2), textcoords="offset points")
    for xpos, d in zip(x + width / 2, deploy_gas):
        ax.annotate(f"{d:,}", (xpos, d), ha="center", va="bottom",
                    fontsize=7, xytext=(0, 2), textcoords="offset points")

    save(fig, root / "figures" / "fig6_gas_verify_vs_deploy.png")


def _render_sweep_panel(sweep: dict, panel_specs: list[tuple[str, str, str]],
                        out_path: Path, suptitle: str) -> None:
    """
    Shared renderer for one input-independence figure: a 2x2 grid
    (rows = proof system, columns = circuit), each cell is a strip plot
    of one regime sweep.  Uses large fonts and generous figure size so
    every label, tick, and legend entry is clearly legible.

    panel_specs is a list of (metric_key, row_label, color) tuples, one
    per row of the figure.
    """
    n_rows = len(panel_specs)
    n_cols = len(CIRCUITS)
    fig, axes = plt.subplots(n_rows, n_cols,
                             figsize=(11.5, 4.0 * n_rows),
                             sharex=False, sharey=False)
    # Normalise axes indexing so single-row figures still work.
    if n_rows == 1:
        axes = np.array([axes])

    for row, (key, row_label, color) in enumerate(panel_specs):
        for col, c in enumerate(CIRCUITS):
            ax = axes[row, col]
            xs: list[str] = []
            ys: list[float] = []
            for regime in REGIMES:
                vals = [r[key] for r in sweep[c][regime]]
                xs.extend([regime] * len(vals))
                ys.extend(vals)
            sns.stripplot(x=xs, y=ys, order=REGIMES, ax=ax,
                          color=color, size=5.5, alpha=0.85,
                          jitter=0.22, edgecolor="black", linewidth=0.4)
            grand = float(np.mean(ys))
            ax.axhline(grand, ls="--", lw=1.1, color="grey",
                       label=f"mean = {grand:.2f}")
            if row == 0:
                ax.set_title(CIRCUIT_LABELS[c], fontsize=14, pad=8)
            ax.set_xlabel("Regime" if row == n_rows - 1 else "", fontsize=12)
            ax.set_ylabel(row_label if col == 0 else "", fontsize=12)
            ax.legend(fontsize=11, loc="best", frameon=True)
            ax.tick_params(axis="x", rotation=20, labelsize=11)
            ax.tick_params(axis="y", labelsize=11)
            ax.grid(axis="y", linestyle=":", linewidth=0.5, alpha=0.6)

    if suptitle:
        fig.suptitle(suptitle, fontsize=15, y=0.995)
    fig.tight_layout(h_pad=2.4, w_pad=1.8)
    save(fig, out_path)


def fig7a_sweep_prove(root: Path, sweep: dict | None = None) -> None:
    """Fig. 7a - input-independence sweep for prove time."""
    if sweep is None:
        sweep = {c: sweep_runs(root, c) for c in CIRCUITS}
    _render_sweep_panel(
        sweep,
        panel_specs=[
            ("groth16_prove", "Groth16 prove time (ms)", COLOR_GROTH16),
            ("plonk_prove",   "PLONK prove time (ms)",   COLOR_PLONK),
        ],
        out_path=root / "figures" / "fig7a_sweep_prove.png",
        suptitle="Prove time across input regimes",
    )


def fig7b_sweep_verify(root: Path, sweep: dict | None = None) -> None:
    """Fig. 7b - input-independence sweep for verify time."""
    if sweep is None:
        sweep = {c: sweep_runs(root, c) for c in CIRCUITS}
    _render_sweep_panel(
        sweep,
        panel_specs=[
            ("groth16_verify", "Groth16 verify time (ms)", COLOR_GROTH16),
            ("plonk_verify",   "PLONK verify time (ms)",   COLOR_PLONK),
        ],
        out_path=root / "figures" / "fig7b_sweep_verify.png",
        suptitle="Verify time across input regimes",
    )


def fig7c_sweep_size(root: Path, sweep: dict | None = None) -> None:
    """Fig. 7c - input-independence sweep for proof size."""
    if sweep is None:
        sweep = {c: sweep_runs(root, c) for c in CIRCUITS}
    _render_sweep_panel(
        sweep,
        panel_specs=[
            ("groth16_size", "Groth16 proof size (B)", COLOR_GROTH16),
            ("plonk_size",   "PLONK proof size (B)",   COLOR_PLONK),
        ],
        out_path=root / "figures" / "fig7c_sweep_size.png",
        suptitle="Proof size across input regimes",
    )


def fig7_sweep(root: Path) -> None:
    """
    Fig. 7 - input-independence across regimes, split into three readable
    sub-figures (prove time, verify time, proof size).  Each sub-figure is
    a 2x2 grid (rows = proof system, columns = circuit) at 11.5 inches
    wide and ~8 inches tall with large fonts.  The flatness of the points
    relative to the cross-regime mean is the input-independence story
    (dossier section 7.4).

    Produces:
        figures/fig7a_sweep_prove.png
        figures/fig7b_sweep_verify.png
        figures/fig7c_sweep_size.png
    """
    sweep = {c: sweep_runs(root, c) for c in CIRCUITS}
    fig7a_sweep_prove(root, sweep)
    fig7b_sweep_verify(root, sweep)
    fig7c_sweep_size(root, sweep)


def fig8_cross_arch(root: Path) -> None:
    """
    Fig. 8 — Mac M4 vs Windows x86_64, grouped bars across 5 timing metrics,
    log y-axis. Sizes and gas are bit-identical and intentionally omitted.
    """
    metrics = list(CROSS_ARCH_DATA.keys())
    mac = [CROSS_ARCH_DATA[m][0] for m in metrics]
    win = [CROSS_ARCH_DATA[m][1] for m in metrics]

    x = np.arange(len(metrics))
    width = 0.4

    fig, ax = plt.subplots(figsize=(6.8, 3.6))
    ax.bar(x - width / 2, mac, width, color="#444444",
           edgecolor="black", linewidth=0.5, label="Mac M4 (ARM64)")
    ax.bar(x + width / 2, win, width, color="#BBBBBB",
           edgecolor="black", linewidth=0.5, hatch="//",
           label="Windows (x86_64)")
    ax.set_yscale("log")
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, rotation=15, ha="right")
    ax.set_ylabel("Time (ms, log scale)")
    ax.legend(loc="upper left")

    # Annotate the Windows/Mac ratio above each Windows bar -- this is what
    # the cross-architecture paragraph in section 9.5 actually claims.
    for xpos, m_val, w_val in zip(x, mac, win):
        ratio = w_val / m_val
        ax.annotate(f"{ratio:.1f}x", (xpos + width / 2, w_val),
                    ha="center", va="bottom", fontsize=7,
                    xytext=(0, 2), textcoords="offset points")

    save(fig, root / "figures" / "fig8_cross_arch.png")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--root", default=".",
                   help="Repository root (default: current working directory).")
    p.add_argument("--only", nargs="*", default=None,
                   choices=["1", "2", "3", "4", "5", "6", "7", "8"],
                   help="Subset of figures to regenerate. Default: all.")
    p.add_argument("--no-tables", action="store_true",
                   help="Only regenerate figures; skip table outputs.")
    args = p.parse_args()

    root = Path(args.root).resolve()
    apply_paper_style()
    selected = set(args.only) if args.only else {"1", "2", "3", "4", "5", "6", "7", "8"}

    print(f"Repository root: {root}")
    print(f"Generating figures: {sorted(selected)}\n")

    stats = None

    if "1" in selected:
        print("Generating Fig. 1 architecture diagram ...")
        fig1_architecture(root)

    if "2" in selected:
        print("\nGenerating Fig. 2 workflow diagram ...")
        fig2_workflow(root)

    # Figures 3-5 and the off-chain table share a single baseline_stats() call.
    if {"3", "4", "5"} & selected:
        print("Loading baseline runs from benchmarks/*_results.json ...")
        stats = baseline_stats(root)
        if "3" in selected:
            fig3_prove_time(root, stats)
        if "4" in selected:
            fig4_verify_time(root, stats)
        if "5" in selected:
            fig5_proof_size(root, stats)

    if "6" in selected:
        print("\nGenerating Fig. 6 from constants (dossier section 5, 6) ...")
        fig6_gas(root)

    if "7" in selected:
        print("\nLoading sweep runs from benchmarks/*_results_<regime>.json ...")
        fig7_sweep(root)

    if "8" in selected:
        print("\nGenerating Fig. 8 from constants (dossier section 8) ...")
        fig8_cross_arch(root)

    if not args.no_tables:
        print("\nGenerating tables ...")
        generate_tables(root, stats)

    print("\nDone.")


if __name__ == "__main__":
    main()
