# Cheapest way to batch DeFi checks with zero-knowledge proofs

> **Preliminary results, under review by the authors.**

**Question:** what is the cheapest way to batch DeFi checks on Ethereum, in gas and in proving time?

One proof covers N operations. Two checks are measured:

- **Uniswap V2 swap:** the output amount follows from the private input amount and pool reserves, with the 0.3 % fee.
- **Aave health factor:** the health factor follows from private collateral, debt and liquidation threshold.

## Methods

| Method | Public inputs of the proof | What the contract does |
|---|---|---|
| Groth16, PLONK, FFLONK **OPEN** | every output value | verifies the proof |
| Groth16, PLONK **HASHED** | one Poseidon digest of all values | recomputes the digest from calldata, then verifies |
| Groth16, FFLONK **HYBRID** | alpha, beta, gamma | computes alpha (SHA-256) and gamma (a polynomial) from calldata, then verifies |

HYBRID follows the reference code of Khovratovich, Vladimirov and Wagner, *ePrint 2025/1500*
([two-worlds-ref](https://github.com/khovratovich/two-worlds-ref), commit 8bb7317, MIT). The authors of this
repository have compared it with Construction 2 of that paper, and it matches.

In every mode the contract ends up with the same public values, so the gas figures are comparable.

## Main results

Gas per operation / proving time per operation in ms. Medians of 30 runs (N = 1 to 16) or 10 runs (FFLONK, N = 64, N = 256).
Gas is `gasUsed` of a mined transaction, with the 21,000 base cost and all on-chain hashing.
Gas is from the night run. Proving times at N = 1 to 16, except FFLONK, are from a repeat on a quieter machine (see Limits).
`*` = cannot be used on mainnet as it is (contract above 24,576 bytes, or transaction above 2^24 gas). `-` = not measured.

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

- **Large batches:** Groth16 HYBRID is the cheapest in gas at N = 64, and almost as fast to prove as Groth16 OPEN.
- **Small batches:** FFLONK OPEN is the cheapest in gas for V2 up to N = 16 and for Aave up to N = 8. HYBRID costs only 0.2 to
  7.2 % more there and proves 10 to 54 times faster.
- **PLONK against Groth16, OPEN:** PLONK becomes cheaper in gas at **N = 8 for V2** and **N = 5 for Aave**. At N = 5 the ranges
  of the Aave runs overlap; from N = 6 the difference is clear.

![Gas per operation](results/2026-12-28/batch-night/report/gas_per_operation.png)
![Proving time per operation](results/2026-12-28/combined/prove_time_per_operation.png)

More: [summary](results/2026-12-28/SUMMARY.md), all tables with IQR and run counts ([night run](results/2026-12-28/batch-night/report/tables.md),
[repeat](results/2026-12-28/batch-block1-repeat/report/tables.md)), [both runs side by side](results/2026-12-28/combined/comparison.md),
[log of the run](results/2026-12-28/NIGHT_LOG.md).

## The bug and its fix

Up to December 2026 the circuits had a soundness bug. The integer division (`SafeDiv` in `circuits/util.circom`) did not
limit the range of the remainder. A "negative" remainder passed the check, so a prover could prove a quotient that is far
too large, for example a wrong swap output.

The fix range-checks the remainder and all private inputs. `scripts/soundness_tests.js` shows that the old constraints
accept a forged quotient and the new ones reject it.

**All older numbers come from the faulty circuits.** They are in `old_results_do_not_use/` and must not be cited.

## Reproduce

Needs npm, bash, Rust and Python with matplotlib, about 30 GB of free disk space and 16 GB of RAM.

```bash
# circom 2.2.3, once, outside this repository
git clone --branch v2.2.3 https://github.com/iden3/circom.git
cargo install --path circom/circom

# in this repository
npm ci                                       # exact versions, including Node 20.20.2
export PATH="$PWD/node_modules/.bin:$PATH"   # use the pinned Node
./run_tests.sh                               # all tests, a few minutes
```

The full benchmark took 4.5 hours on a MacBook Air M4:

```bash
OUT=results/<date>/batch-night
node scripts/batch/run.js night $OUT         # run it again with the same folder to resume
python3 scripts/batch/report.py $OUT         # tables and graphs
node scripts/batch/check_report.js $OUT      # compares every number with the raw files
```

`run.js final` measures FFLONK HYBRID and the methods it is compared with. `combine.py <run> <later-run>... <new-dir>`
makes the main table from several runs, and `check_combined.js` checks it against the raw files.
`run.js quick` does N = 1 and 4 with 3 runs. The Powers of Tau file (1.2 GB) is downloaded and hash-checked automatically.
Results are never overwritten. Setups and proofs are randomised, so gas differs slightly from run to run.

Versions: circom 2.2.3 (`--O1`), snarkjs 0.7.6, BN254, solc 0.8.20 (optimiser on, 200 runs), Hardhat 2.28.6 (`osaka` rules).

## Folders

| Folder | Content |
|---|---|
| `circuits/` | the two circuits; `batch/` has the batched versions, `test/` the old faulty division for the tests |
| `contracts/` | the HASHED and HYBRID contracts (the verifiers are generated) |
| `scripts/`, `test/` | build, benchmark, report and tests |
| `inputs/` | the five input types: small, medium, large, boundary, worst case |
| `results/<date>/` | raw results, tables and graphs |
| `archive/` | unused files, kept for reference |
| `old_results_do_not_use/` | results from the faulty circuits |

## Limits

- One machine (Apple M4, 16 GB) and one prover (snarkjs). Other provers would give other proving times.
- macOS photo analysis slowed part of the night run: proving times at N = 1, 4, 8 and 16 were up to 28 % higher than in a
  repeat the next morning. The table uses the repeat for these times. Both runs are kept. FFLONK, N = 64 and N = 256 were
  not repeated. The repeat also had a few short disturbances. Gas is not affected.
- OPEN calls the verifier directly, while HYBRID and HASHED go through an extra contract. So their gas includes one more
  contract call than OPEN.
- Aave collateral and debt are limited to 64 bits, about 18.4 ETH in wei. Larger positions need a wider circuit.
- PLONK OPEN at N = 256 is not feasible with snarkjs on 16 GB. HYBRID was measured up to N = 64, FFLONK up to N = 16.
- The trusted setups are for benchmarking only. Neither the circuits nor the contracts have been audited. Do not use them in
  production.
