# Progress

Paper question: what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?
Branch `paper-prep`. Night run of 2026-12-28, log: `results/2026-12-28/NIGHT_LOG.md`.

## Done
- Phase 0: all GitHub branches compared; nothing needed from them.
- Phase 1: HYBRID (Groth16) and FFLONK (OPEN) work; forgeries rejected.
- Phase 2: all tests pass. HASHED PLONK at N = 256 and FFLONK at N = 16 fit in 16 GB. Nothing excluded.

## Running now
- Phase 3, since 00:40, time limit 08:10: `results/2026-12-28/batch-night/` (`run.log`, `system_load.log`).
  Started under caffeinate, separate from the chat. If it stopped, start the same command again to resume:
  `node scripts/batch/run.js night results/2026-12-28/batch-night`
- Do no other work on the Mac until `finished.json` exists.

## Next
1. Phase 4: `python3 scripts/batch/report.py <dir>`, then `node scripts/batch/check_report.js <dir>`.
   Fix first: the gas axis in `report.py` starts far too low (log scale on shared axes).
   Then SUMMARY.md and the zip (no keys, ptau files or node_modules).
2. Phase 5: old results to `old_results_do_not_use/`, tidy (R1CS and bytecode must stay identical), README,
   checks before the push, push `paper-prep`, open a pull request to `main` (no merge).

## Open
- HYBRID follows the authors' reference code. The paper's PDF could not be downloaded, so the authors must
  compare it with Construction 2 of ePrint 2025/1500 themselves.
