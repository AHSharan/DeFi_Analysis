# Progress

Branch `paper-prep` (local, not pushed). Untouched copy of the old folder: `../DeFi_Analysis-main-backup-2026-12-27`.

## Done (2026-12-27)
1. Soundness: `SafeDivCheck` range-checks the remainder; private inputs are range-checked. Forged pairs are
   accepted by the old constraints and rejected by the new ones (`scripts/soundness_tests.js`).
2. Scripts: pinned tools and Node, ptau hash check, results in `results/<date>/` (never overwritten), real proof
   bytes, median/IQR/mean/SD/n, gas read from files, Windows comparison dropped.
3. Batching: OPEN and HASHED circuits for both protocols, resumable runner, on-chain digest contract, negative tests.
4. Quick run N = 1 and 4: `results/2026-12-27/batch-quick/summary.json`, all 48 proofs verified on-chain.

## Key decisions
- Old data in `benchmarks/` comes from the unsound circuits. Do not cite it.
- HASHED: `proof_only_gas` is not the full cost; `full_gas` includes recomputing the digest.
- Gas is `gasUsed` of a real transaction, 21,000 base included, hardfork `osaka`.

## Next
- Waiting for the authors' "go" for the full run, and a decision on OPEN + PLONK at N = 256, which does not fit
  this machine (about 87 GB key and 69 GB RAM for V2, 65 GB and 52 GB for Aave).
- Then step 6: tables and graphs from the raw files, README and dossier update.
