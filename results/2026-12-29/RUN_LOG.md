# Log of the final run, 2026-12-29

Status: **preliminary, under review by the authors.** Times are local (UTC+3).

## Before the run
- New method: FFLONK in HYBRID mode, with the existing hybrid circuits. `contracts/HybridBatchFflonk.sol` has the same logic as
  `HybridBatch.sol`, plus a check that beta is below the field size, because the FFLONK verifier of snarkjs does not check
  the range of its public inputs.
- Forgery tests, the same as for Groth16 HYBRID: `test/newMethodsTest.js` 12/12 passed, all forgeries rejected.
- One trial proof each. They only show that it fits in 16 GB and are not used as results:
  - Groth16 HYBRID, N = 256: peak memory 4.9 GB (V2) and 4.2 GB (Aave).
  - FFLONK HYBRID, N = 64: about 105 s, peak memory 8.6 GB (V2) and 7.7 GB (Aave). It fits, so it got 10 runs.
- FFLONK HYBRID at N = 64 needs the 2^21 Powers of Tau file (2.4 GB). It was downloaded and its hash checked. All other
  setups use the 2^20 file.

## The run
- 01:28 to 02:46, plan `final`, seed `night-2026-12-28`, code at commit c9d0ed3, under `caffeinate`, saved after every proof.
  It ran in a separate copy of the repository, so the keys of the night run were not touched.
- Start check: AC power, about 96 % idle and no photo analysis, three times in a row. It stayed on AC power.
- **Not all apps were closed.** Safari, WhatsApp, Pages, Preview, QuickTime Player, VS Code, Terminal and Finder were open, because
  closing them could have lost unsaved work. They were almost idle.
- 31 configurations with 10 runs each: 310 proofs, every one accepted on-chain. No failures, nothing skipped.
- Added to the plan: V2 Groth16 OPEN at N = 1, as a link to the earlier sessions.

## Disturbances
- From 01:35 to 01:45 macOS started photo analysis, a malware scan (XProtect) and Spotlight indexing. Shorter bursts came at
  01:56, 02:38 and 02:45. See `batch-final/system_load.log`, one sample per minute.
- The effect looks small. In every FFLONK configuration the slowest proof was at most 3 % above the median. The largest
  spread was 7.5 %, for Aave Groth16 HYBRID at N = 1, where a proof takes 0.09 s.
- The reference proof took 48.9, 48.1 and 48.5 ms (median of 5, at 01:28, 01:58 and 02:29), so there is no sign of slowing down.

## Checks after the run
- `check_report.js`: 1,954 values, 0 wrong. `check_combined.js`: 808 values, 0 wrong.
- `run_tests.sh`: circuit soundness 18/18, negative 12/12, test vectors 15/15, batch negative 64/64, HYBRID and FFLONK 12/12,
  batch rejection on-chain 8/8.
