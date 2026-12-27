# Progress

Paper question: what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?
Branch `paper-prep`. Night run of 2026-12-28, log: `results/2026-12-28/NIGHT_LOG.md`.

## Done
- Phase 0: all GitHub branches compared; nothing needed from them.
- Phase 1: HYBRID (Groth16) and FFLONK (OPEN) work. 8/8 tests: 3 proofs each at N = 1 and 4, forgeries rejected.
- Quick run of 2026-12-27 (Groth16 and PLONK, N = 1 and 4): `results/2026-12-27/batch-quick/summary.json`.

- HYBRID values (alpha, beta, gamma) equal the output of the authors' own generator at 10 lengths.
- New runner written (blocks 1 to 6, time budget, reference proof every 30 minutes). Syntax-checked only so far.

## Running now
- Phase 2: one HASHED PLONK proof at N = 256 per circuit, to see if it fits in 16 GB.

## Next
1. Check that the FFLONK setup and proof fit in memory at N = 16; if not, leave that size out.
2. Short trial of the new runner (`quick`), re-run all tests, commit.
3. Phase 3: `scripts/batch/run.js night` in the background under caffeinate. Must stop by 09:50.
   Leave out HASHED PLONK at N = 256 if the probe fails.
4. Phase 4: tables, graphs, SUMMARY.md, zip. `summarize.js` must be adapted to the new runner first.
5. Phase 5: tidy, push `paper-prep`, open a pull request (no merge).

## Open
- HYBRID follows the authors' reference code. The paper's PDF could not be downloaded, so the authors must
  compare it with Construction 2 of ePrint 2025/1500 themselves.
