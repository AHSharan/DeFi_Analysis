# Summary of the night run and the repeat of block 1, 2026-12-28

Status: **preliminary, under review by the authors.**
Question: what is the cheapest way to batch DeFi checks (Uniswap V2 swap, Aave health factor) on Ethereum, in gas and in
proving time?

## Short answer
- **From N = 16 to 64 (the largest size measured for it), Groth16 HYBRID is the best overall choice.** At N = 64 it costs 4,939 gas per swap and 5,275 gas per
  health check, the lowest values measured, and proves in 27 to 28 ms per operation.
- **FFLONK is the cheapest in gas at small N** (V2 up to N = 16, Aave up to N = 8), but the gain over HYBRID is only
  0.2 to 7.2 %, and proving takes 10 to 54 times longer.
- **Groth16 OPEN is always the fastest to prove.** At N = 1 it is also cheaper in gas than HYBRID.
- **HASHED is the most expensive mode in gas at every N from 4 on**, because the contract has to compute Poseidon itself.

## Main results
Gas per operation / proving time per operation in ms (medians). Gas includes the 21,000 base cost and all on-chain
hashing. `*` = cannot be used on mainnet as it is (contract above 24,576 bytes or transaction above 2^24 gas).
`-` = not planned or not feasible.
Gas is from the night run. Proving times at N = 1, 4, 8 and 16, except FFLONK, are from the repeat (see below).

**Uniswap V2 swap**

| Method | N = 1 | N = 4 | N = 8 | N = 16 | N = 64 | N = 256 |
| --- | --- | --- | --- | --- | --- | --- |
| Groth16 OPEN | 221,509 / 46 | 65,897 / 33 | 39,969 / 30 | 27,003 / 28 | 17,278 / 25 | 14,849* / 23 |
| PLONK OPEN | 295,488 / 1,152 | 75,738 / 1,126 | 39,183 / 1,165 | 20,822 / 1,260 | 7,076* / 2,067 | - |
| Groth16 HASHED | 267,580 / 57 | 101,612 / 42 | 73,952 / 38 | 60,119 / 36 | 49,744 / 33 | 47,153 / 30 |
| PLONK HASHED | 347,450 / 1,136 | 121,528 / 1,068 | 83,963 / 1,060 | 65,091 / 1,025 | 50,990 / 1,010 | 47,465 / 1,010 |
| FFLONK OPEN | 218,535 / 1,651 | 56,381 / 1,578 | 29,350 / 1,604 | 15,825 / 1,710 | - | - |
| Groth16 HYBRID | 234,168 / 88 | 59,512 / 38 | 30,408 / 32 | 15,853 / 32 | 4,939 / 27 | - |

**Aave health factor**

| Method | N = 1 | N = 4 | N = 8 | N = 16 | N = 64 | N = 256 |
| --- | --- | --- | --- | --- | --- | --- |
| Groth16 OPEN | 228,173 / 45 | 72,592 / 32 | 46,667 / 30 | 33,704 / 27 | 23,981 / 25 | 21,550* / 22 |
| PLONK OPEN | 296,835 / 602 | 76,644 / 589 | 40,030 / 625 | 21,750 / 704 | 8,004* / 1,254 | - |
| Groth16 HASHED | 292,650 / 58 | 126,674 / 43 | 99,016 / 38 | 85,186 / 36 | 74,814 / 30 | 72,220* / 28 |
| PLONK HASHED | 372,404 / 1,121 | 146,552 / 1,079 | 108,941 / 1,051 | 90,188 / 1,029 | 76,063 / 1,005 | 72,532* / 1,007 |
| FFLONK OPEN | 219,306 / 869 | 57,199 / 816 | 30,178 / 843 | 16,652* / 915 | - | - |
| Groth16 HYBRID | 234,501 / 87 | 59,840 / 37 | 30,738 / 34 | 16,187 / 33 | 5,275 / 28 | - |

All tables with IQR and number of runs: `batch-night/report/tables.md` and `batch-block1-repeat/report/tables.md`.
This table and its proving-time graphs: `combined/`. Both runs side by side: `combined/comparison.md`.

## PLONK against Groth16, OPEN mode
- **V2: PLONK is cheaper from N = 8.** All 30 PLONK runs are below all 30 Groth16 runs. At N = 7 Groth16 is still cheaper.
- **Aave: PLONK is cheaper from N = 5, but only just.** The medians are 310,383 and 311,105 gas, from 5 proofs each, and
  the ranges overlap (PLONK 308,951 to 311,643, Groth16 311,069 to 311,117). From N = 6 the difference is clear.
- **FFLONK beats both** at every N measured (1, 4, 8, 16). **HYBRID beats both** at every N measured from 4 (4, 8, 16, 64).

## What ran
- All 96 configurations of blocks 1 to 6: 1,700 timed proofs, every one accepted on-chain. No failures, no cuts.
- 00:40 to 05:07, on AC power. Seed `night-2026-12-28`, code at commit 1bf7263.
- All tests passed: circuit soundness 18/18, negative 12/12, test vectors 15/15, batch negative 64/64, HYBRID and FFLONK
  8/8, and batch rejection on-chain 8/8 (repeated on the proofs of this run).
- `check_report.js` compared 5,849 reported values with the raw files: 0 wrong.
- 07:29 to 08:35: block 1 again, with the same inputs and new setups: 40 configurations, 1,200 proofs, every one accepted
  on-chain, no failures. `check_report.js`: 2,521 values, 0 wrong.

## What was left out
- PLONK OPEN at N = 256: not feasible with snarkjs on 16 GB.
- By plan: HYBRID at N = 256, FFLONK above N = 16, N = 128. So "cheapest at N = 256" (Groth16 OPEN) only compares Groth16
  OPEN with the HASHED methods, and that verifier is too large for mainnet.

## Surprising
- The PLONK OPEN verifier is too large for mainnet at N = 64, and FFLONK is already too large for Aave at N = 16.
- Aave HASHED at N = 256 needs 18.5 million gas, more than one mainnet transaction may use (2^24 = 16.8 million).
- PLONK OPEN proving time per operation goes up with N (V2: 1,126 ms at N = 4, 2,067 ms at N = 64). Every public value
  adds work for the snarkjs prover.
- The input type (small, medium, large, boundary, worst case) makes no practical difference to gas.

## Did the reference proof slow down?
Not from heat, as far as we can see: it did not get slower over time. It took 48.1 ms at the start, 52.0 to 53.5 ms from
01:10 to 02:11, and 47.5 to 50.6 ms after that.

The slower hour matches macOS photo analysis, which used about one CPU core and could not be stopped. This affects
**proving times in block 1** (N = 1 to 16):
- Aave Groth16 OPEN at N = 1 took 56.0 ms in block 1, but 45.4 to 46.2 ms in block 3.
- V2 PLONK OPEN at N = 1 took 1,242 ms in block 1, but 1,142 to 1,153 ms in block 3.

## Repeat of block 1
Block 1 was repeated on a quieter Mac, and the main table uses the repeat for proving times.
- 36 of 40 configurations were faster in the repeat. The night values were up to 28 % higher (V2 Groth16 HASHED at N = 16:
  734 ms against 575 ms), with a median of 6 %.
- **One ranking changed:** for Aave at N = 16, HYBRID now proves faster than Groth16 HASHED (526 against 569 ms). In the
  night run it was slower (646 against 628 ms).
- Gas: Groth16 is identical. PLONK differs by at most 655 gas, because setups and proofs are random. No gas ranking changed.
- The reference proof took 47.0 to 48.5 ms. The repeat was not perfectly quiet: photo analysis or Spotlight shows up in a
  few of the one-minute samples in `batch-block1-repeat/system_load.log`.
- FFLONK, N = 64 and N = 256 were not repeated. So the comparison of HYBRID with FFLONK uses times from two runs.

## Limits
- **HYBRID must still be checked by the authors.** The PDF of ePrint 2025/1500 could not be downloaded automatically, so
  the code follows the paper authors' own reference implementation
  (https://github.com/khovratovich/two-worlds-ref, commit 8bb7317). Compare it with Construction 2 before calling it that.
- One machine (Apple M4, 16 GB), one prover (snarkjs 0.7.6). Proving times would differ with other provers.
- Setup times are single runs. The trusted setup is for benchmarking only and must not be used in production.
- Peak memory is the highest value of the whole process so far, including the warmup.
- Gas was measured on a local Hardhat chain with mainnet rules (`osaka`), with the contract size limit and the transaction
  gas cap switched off so that oversized verifiers could be measured. These are marked `*`.
