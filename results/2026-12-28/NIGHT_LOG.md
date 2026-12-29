# Night log, 2026-12-28

Times are local (UTC+3). Started 00:10.

## Phase 0: GitHub (00:10)
| Branch | Last commit | What it holds | Missing from paper-prep |
|---|---|---|---|
| `main` | eb034bc, 2026-12-06 | final version of the submitted paper, old circuits, Mac N=30 data | only the five old scripts that were replaced on purpose |
| `v2-benchmarking` | 4219637, 2026-05-16 | first snapshot of the project, unrelated history | nothing useful: same circuits as `main`, older `main.py`, gas script with the `((PASS++))` bug |
| `windows-benchmarks-v2` | fa08c23, 2026-05-16 | snapshot plus Windows results | only old Windows result files, from the unsound circuits |
| `paper-prep` | 273eca8, 2026-12-27 | the current work | - |

Nothing was brought over. Issues #1 and #2 (closed) ask for Linux support and contain no code.

## Phase 1: new methods (00:12 to 00:18)
- **HYBRID source.** eprint.iacr.org and cic.iacr.org both refuse automated downloads (HTTP 403), so the text of
  Construction 2 was **not read**. The implementation follows the authors' own reference code instead:
  https://github.com/khovratovich/two-worlds-ref, commit 8bb7317 (MIT). Its circuits `PoseidonChain` and
  `Polynomial` are copied unchanged. **To do for the authors: compare with Construction 2 in the PDF before
  calling it that in the paper.**
- One difference from the reference contract: it takes alpha and gamma as arguments and checks them. Ours computes
  both and passes them on with an external call, as required. This costs a little more gas.
- The contract also fixes the number of values. Without that, extra zero values could be appended, because
  neither the padded Poseidon chain nor the polynomial would change.
- Our alpha, beta and gamma equal the output of the authors' own input generator for 2 to 192 values
  (10 lengths tried, 00:23).
- **FFLONK** works with snarkjs 0.7.6. It needs the 2^20 ptau file, so all setups now use that file.
- Tests: `test/newMethodsTest.js` 8/8 passed (3 proofs each at N = 1 and 4, all verified on-chain; changed value,
  changed beta, value plus field size, and one wrong operation all rejected).
- The first FFLONK attempt failed because snarkjs prints its calldata without quotes. The parser was fixed.

## Runner for the long run (00:16 to 00:23)
- The step that rewrote the benchmark runner was first stopped by the session's permission check. The user then
  allowed it, and it ran at 00:23. Nothing had been timed before that.
- The runner follows blocks 1 to 6 in order, with a random order inside each block (saved seed), a time budget
  with the requested cuts, and the reference proof every 30 minutes, also in the middle of long configurations.
- 00:31: trial of the new runner (`quick`, outside the repository). It was killed after 45 s and started again: it
  continued without losing or repeating a run. 24 configurations, 72 proofs, all accepted on-chain.
- `summarize.js` could not handle missing configurations. `report.py` (tables, graphs) and `check_report.js`
  (recomputes every reported number from the raw files with separate code) replace it. On the trial: 1,513
  values checked, 0 wrong.

## Phase 2: checks before the long run (00:19 to 00:40)
| Check | Result |
|---|---|
| Power | AC, battery charging |
| Free disk | 52 GB before the run; the runner refuses a build that would leave less than 10 GB |
| Circuit soundness tests | 18/18 |
| Negative tests, single circuits | 12/12 |
| Reference test vectors | 15/15 |
| Batch negative tests (circuits) | 64/64 |
| Batch rejection tests on-chain (Groth16, PLONK; OPEN, HASHED) | 8/8 |
| HYBRID and FFLONK tests | 8/8 |
| Gas | `gasUsed` from the receipt of a mined transaction, for every method |
| Hardfork | `osaka`, the current mainnet rules; supported by Hardhat 2.28.6 |

HASHED PLONK at N = 256, one proof each. Swap did not grow, so both circuits stay in the plan:

| Circuit | PLONK gates | Setup | Setup memory | Key | Prove | Memory of the prover |
|---|---|---|---|---|---|---|
| V2 | 766,465 | 58.7 s | 6.8 GB | 1.6 GB | 257.7 s | 7.1 GB |
| Aave | 673,537 | 54.5 s | 8.5 GB | 1.6 GB | 261.5 s | 6.8 GB |

FFLONK at N = 16, one proof each, also fits: V2 27.3 s and 5.5 GB, Aave 14.6 s and 3.6 GB. Nothing is excluded.

These probe numbers are only for planning. They are not part of the results.

Estimated time per block (rough): block 1 85 min, block 2 6 min, block 3 6 min, block 4 89 min, block 5 26 min,
block 6 133 min. Total about 5.7 h.

The time limit of the run is 7.5 h, so that Phases 2 and 3 together stay under 8 h.

## Phase 3: long run (started 00:40)
- 96 configurations, seed `night-2026-12-28`, commit 1bf7263, time limit 08:10. Output: `batch-night/`.
- At 00:35 macOS was indexing files (Spotlight) and then ran photo analysis and malware scans. The start waited
  until the Mac was more than 95 % idle. Such jobs can come back during the night and were not stopped, because
  they belong to the system. `batch-night/system_load.log` notes the busiest processes once a minute.
- 01:41 check: block 1, 29 of 40 configurations, no failures, AC power, 51 GB free. Since 00:47 macOS photo
  analysis (`mediaanalysisd`) has used about one of the ten CPU cores most of the time. The reference proof went
  from 48.1 ms (00:40) to 53.5 ms (01:10) and 52.9 ms (01:40). Gas is not affected; proving times may be. It is a
  system process, so it was not stopped.
- 05:07: finished. 96/96 configurations, 1,700 proofs, all accepted on-chain, no failures, no cuts, 40 GB free.

## Phase 4: results (from 05:08)
- Tables and graphs: `batch-night/report/`. `check_report.js`: 5,849 values compared with the raw files, 0 wrong.
- `batchTest.js` on the proofs of this run: 8/8.
- The photo analysis slowed block 1. Example: Aave Groth16 OPEN at N = 1 took 56.0 ms there and 45 to 46 ms in block 3.
  Splitting the runs inside a configuration does not show it well, because a disturbed configuration was usually
  disturbed from start to end. Block 1 was not repeated, because the plan did not ask for it.

- Zip of everything except keys, ptau files and node_modules: `DeFi_batch_results_2026-12-28.zip`, next to the
  repository folder.

## Phase 5: repository (from 05:09)
- `main` had not changed (eb034bc), so there was nothing to merge.
- Old results, tables and figures moved to `old_results_do_not_use/`, unused files to `archive/`. Nothing was deleted.
- After tidying: 46 R1CS files identical, bytecode of 82 contracts identical apart from metadata.
- `run_tests.sh` in a fresh clone: all tests passed (soundness 18/18, negative 12/12, vectors 15/15, batch negative
  64/64, HYBRID and FFLONK 8/8, batch rejection 8/8). The first try failed because the script was not executable; fixed.
- The work stood still from about 05:10 to 07:09, probably at a permission prompt. The benchmark was already finished.
- Six untracked console logs in `benchmarks/` were not created by this work. They were neither moved nor committed.

## Repeat of block 1 (07:29 to 08:35, asked for by an author)
- Same plan, seed and code (commit abd0314) in a separate copy, so the night's results and keys were not touched.
  Output: `batch-block1-repeat/`. 40 configurations, 1,200 proofs, all accepted on-chain, no failures.
- `check_report.js`: 2,521 values compared with the raw files, 0 wrong.
- Reference proof: 47.0, 48.5 and 48.5 ms. A few one-minute samples still show photo analysis or Spotlight.
- 36 of 40 configurations proved faster than in the night. The night values were up to 28 % higher, more than the 20 %
  first estimated.
- `scripts/batch/combine.py` made `combined/`: gas from the night run, block 1 timings from the repeat.
