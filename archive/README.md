# Archive

Files that the current benchmark does not use. They are kept for reference, at the path they had before.
They are not maintained, and their relative paths no longer work from here.

- `main.py`, `run_*_benchmark.sh`, `scripts/run_circuit.sh`, `scripts/benchmark.js`, `test/gasTest.js`: the pipeline
  for one operation per proof. `scripts/batch/run.js` now measures this as N = 1, with the same five input types.
- `scripts/compute_inputs.js`, `inputs/*_input.json`: the old default input. The current script of that name was called
  `compute_inputs_sweep.js` and writes the five input types.
- `scripts/batch/summarize.js`: replaced by `scripts/batch/report.py` and `check_report.js`.
- `circuits/curve_stableswap.circom`: written, never benchmarked.
- `circuits/uniswap_v3_tick.circom`: an unfinished stub.
