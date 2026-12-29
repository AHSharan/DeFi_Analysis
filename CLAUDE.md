# DeFi_Analysis: Groth16, PLONK and FFLONK on DeFi circuits

Benchmarks for a preprint. Circuits: Uniswap V2 swap and Aave health factor, single and batched.

## Rules
- Never invent a number. Every number comes from a raw file made by a script here.
- Never overwrite or delete old results. New ones go to `results/<date>/`.
- `old_results_do_not_use/` holds results from circuits with a soundness bug. Do not cite them.
- `archive/` holds unused files. Nothing may depend on it.
- Work on `paper-prep`. Never change or merge into `main`, never force-push.

## Tools
- Pinned: Node 20.20.2, circom 2.2.3 (`--O1`), snarkjs 0.7.6, Hardhat 2.28.6 (hardfork `osaka`), solc 0.8.20 (200 runs).
- Run `npm ci`, then `export PATH="$PWD/node_modules/.bin:$PATH"`. The scripts refuse other versions.
- Powers of Tau: BN254 `powersOfTau28_hez_final_XX.ptau`, downloaded and hash-checked by `scripts/lib/ptau.js`.

## Commands
- Batches: `node scripts/batch/run.js <quick|new_methods|night|final> <out-dir> [--seed S] [--exclude a,b] [--hours H]`;
  the same folder resumes.
- Report: `python3 scripts/batch/report.py <out-dir>`, then `node scripts/batch/check_report.js <out-dir>`
- Several runs: `python3 scripts/batch/combine.py <run> <later-run>... <new-dir>` (gas from the first run that has a
  configuration, times from the last), then `node scripts/batch/check_combined.js` with the same arguments
- Tests: `./run_tests.sh [batch-dir]`; without a folder it makes a `quick` run first.

## Conventions
- Public-input modes: OPEN (all public), HASHED (one Poseidon digest), HYBRID (alpha, beta, gamma; Groth16 and FFLONK).
- `HybridBatchFflonk.sol` repeats the logic of `HybridBatch.sol`, so that the Groth16 bytecode and gas stay the same.
  Change both together.
- For HASHED and HYBRID, report `full_gas`. `proof_only_gas` is not the full cost.
- Gas is `gasUsed` of a mined transaction, 21,000 base included. Proof size is bytes on-chain.
- Never run anything else on the machine during timed runs.
- The published table is `results/2026-12-29/combined/main_table.md`, made from `batch-night`, `batch-block1-repeat` and
  `batch-final`, in that order. `sources.csv` next to it lists the source of every value.
