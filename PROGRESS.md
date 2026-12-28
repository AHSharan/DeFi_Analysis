# Progress

Paper question: what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?
Branch `paper-prep`. Status: preliminary, under review by the authors.

## Done (night of 2026-12-28)
- Methods: Groth16, PLONK, FFLONK (OPEN), Groth16 and PLONK (HASHED), Groth16 (HYBRID).
- Full benchmark: 96 configurations, 1,700 proofs, all accepted on-chain. Results: `results/2026-12-28/SUMMARY.md`.
- Repository tidied: circuits and bytecode unchanged, all tests pass in a fresh clone.
- `paper-prep` is pushed and a pull request to `main` is open (not merged; the authors decide).

## Main findings
- HYBRID is the cheapest in gas at N = 64 (4,939 gas per swap, 5,275 per health check).
- FFLONK is the cheapest at small N, but proves 9 to 49 times slower than HYBRID.
- OPEN mode: PLONK is cheaper than Groth16 from N = 8 (V2) and N = 5 (Aave, close; clear from N = 6).

## Next, for the authors
1. Compare the HYBRID circuits and contract with Construction 2 of ePrint 2025/1500. Only the reference code was
   used, because the PDF could not be downloaded automatically.
2. Review the pull request.
3. Optional: repeat block 1 on a quiet Mac. Photo analysis slowed proving times at N = 1 to 16 by up to about 20 %.
4. Decide which old branches to remove (`v2-benchmarking`, `windows-benchmarks-v2`).
