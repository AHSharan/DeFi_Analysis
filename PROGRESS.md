# Progress

Paper question: what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?
Branch `paper-prep`. Status: preliminary, under review by the authors.

## Done
- Methods: Groth16, PLONK, FFLONK (OPEN), Groth16 and PLONK (HASHED), Groth16 and FFLONK (HYBRID).
- Full benchmark: 96 configurations, 1,700 proofs, all accepted on-chain. Results: `results/2026-12-28/SUMMARY.md`.
- Block 1 repeated on a quieter Mac (1,200 proofs).
- Repository tidied: circuits and bytecode unchanged, all tests pass in a fresh clone.
- `paper-prep` is pushed and pull request #4 to `main` is open (not merged; the authors decide).
- The results zip next to the repository is older than the repeat and the final run.

- Final run on 2026-12-29 (310 proofs): FFLONK HYBRID up to N = 64, Groth16 HYBRID up to N = 256, FFLONK OPEN and Groth16
  HYBRID in the same session. Log: `results/2026-12-29/RUN_LOG.md`.
- The main table combines the three sessions: `results/2026-12-29/combined/` (`sources.csv` says what comes from where).

## Main findings
- Groth16 HYBRID is the best overall choice for large batches: 2,214 gas per swap and 2,550 per health check at N = 256.
- FFLONK HYBRID is the cheapest in gas at N = 8 to 64, but Groth16 HYBRID costs only 2.7 to 3.8 % more and proves 42 to 63
  times faster. FFLONK OPEN is the cheapest at N = 1 and 4.
- OPEN mode: PLONK is cheaper than Groth16 from N = 8 (V2) and N = 5 (Aave, close; clear from N = 6).

## Next, for the authors
1. Review the pull request. (HYBRID has been compared with Construction 2 of ePrint 2025/1500 by the authors: it matches.)
2. Decide which old branches to remove (`v2-benchmarking`, `windows-benchmarks-v2`).
