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
- Not done: running our compression code against the authors' input generator. That step was blocked.
- **FFLONK** works with snarkjs 0.7.6. It needs the 2^20 ptau file, so all setups now use that file.
- Tests: `test/newMethodsTest.js` 8/8 passed (3 proofs each at N = 1 and 4, all verified on-chain; changed value,
  changed beta, value plus field size, and one wrong operation all rejected).
- The first FFLONK attempt failed because snarkjs prints its calldata without quotes. The parser was fixed.

## Change of plan
The step that rewrote the benchmark runner (blocks 1 to 6, time budget, reference proof every 30 minutes) was
blocked by the permission check of this session. It was not worked around. The long run therefore uses the
runner already committed on 2026-12-27. Consequences for tonight:
- Covered: Groth16 and PLONK, OPEN and HASHED, N = 1, 4, 8, 16 (30 runs), 64 and 256 (10 runs), five input types at N = 1.
- Not covered: HYBRID and FFLONK beyond the quick test, N = 5, 6, 7, and the 30-minute reference proof.
- The order is random over all configurations, not block by block.
