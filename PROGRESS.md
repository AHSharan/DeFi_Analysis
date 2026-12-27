# Progress

Paper question: what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?
Branch `paper-prep`. Night run of 2026-12-28, log: `results/2026-12-28/NIGHT_LOG.md`.

## Done
- Phase 0: all GitHub branches compared; nothing needed from them.
- Phase 1: HYBRID (Groth16) and FFLONK (OPEN) work. 8/8 tests: 3 proofs each at N = 1 and 4, forgeries rejected.
- Quick run of 2026-12-27 (Groth16 and PLONK, N = 1 and 4): `results/2026-12-27/batch-quick/summary.json`.

## Running now
- Phase 2: one HASHED PLONK proof at N = 256 per circuit, to see if it fits in 16 GB.

## Next
1. Phase 3: long run in the background with the committed runner (`scripts/batch/run.js full`), leaving out
   OPEN PLONK at N = 256, and HASHED PLONK at N = 256 if the probe fails. Estimate 5.5 to 7 hours.
   Must stop by 09:50.
2. Phase 4: tables, graphs, SUMMARY.md, zip. Phase 5: tidy, push `paper-prep`, open a pull request (no merge).

## Open
- The new runner (blocks 1 to 6, time budget, 30-minute reference proof) was blocked by the session's permission
  check. Without it there are no HYBRID or FFLONK timings beyond the quick test, and no N = 5, 6, 7 runs.
- HYBRID follows the authors' reference code. The paper's PDF could not be downloaded, so the authors must
  compare it with Construction 2 of ePrint 2025/1500 themselves.
