# Empirical Data Dossier — ZKP DeFi Benchmarking

**Project:** Groth16 vs PLONK benchmarking on DeFi arithmetic primitives
**Author:** Atakan Usta
**Repository basis:** `AHSharan/DeFi_Analysis`
**Dossier date:** 2026-04-30
**Purpose of this document:** complete empirical record so every number that may appear in the paper can be traced back to a specific run, file, and line of code. Treat this as the single source of truth for provenance.

> **Outdated numbers (2026-12-27).** Every measurement below was made before the `SafeDiv` soundness
> fix, on circuits that accepted forged quotients. The circuits, constraint counts and timings have
> changed. These numbers will be replaced after the full rerun; do not cite them. Proof sizes below are
> JSON text lengths; the real sizes are 256 bytes (Groth16) and 768 bytes (PLONK).

---

## 1. Environment

### 1.1 Hardware

| Item | Value |
|---|---|
| Machine model | Mac16,12 (MacBook Air, 2024) |
| CPU | Apple M4 |
| Cores | 10 |
| RAM | 16 GB |
| Cooling | Passive (fanless) |
| Power state during runs | AC plugged in |

### 1.2 Operating system

| Item | Value |
|---|---|
| OS | macOS 15.5 |
| Build | 24F74 |

### 1.3 Toolchain

| Tool | Version |
|---|---|
| Node.js | v24.15.0 |
| npm | 10.9.4 |
| circom (compiler) | 2.2.3 |
| snarkjs | 0.7.6 |
| Hardhat | ^2.22.17 |
| Solidity (verifier compile) | 0.8.20, optimizer enabled, runs=200 |
| Curve | BN254 (alt_bn128) |
| Powers of Tau | `pot16_final.ptau` (Hermez/iden3 ceremony) |

### 1.4 Cross-platform reference run

A second platform run was performed for cross-architecture reproducibility:

| Item | Mac (primary) | Windows (reference) |
|---|---|---|
| Architecture | Apple Silicon (ARM64) | x86_64 |
| Used for | All runs in this dossier | V2 cross-check only |

Constraint counts were identical between platforms. On-chain gas was close but not identical (see section 8); timings differed by 3–7× (Mac faster).

---

## 2. Methodology

### 2.1 Pipeline

For each circuit:

1. **Input generation** (`scripts/compute_inputs.js` or `compute_inputs_sweep.js`) — computes Poseidon commitment and closed-form expected outputs in BigInt JavaScript using circomlibjs.
2. **Compilation + trusted setup** (`scripts/build.sh`) — circom → R1CS + WASM, then snarkjs Groth16 setup with phase-2 contribution, and snarkjs PLONK setup. Solidity verifiers exported and pragma-patched to `^0.8.20`.
3. **Off-chain benchmark** (`scripts/benchmark.js`) — single Node process, `process.hrtime.bigint()` timing. Measures witness gen, Groth16 prove, Groth16 verify, PLONK prove, PLONK verify, and proof sizes.
4. **Summarization** (`scripts/summarize.js`) — mean / stddev / min / max per metric.
5. **On-chain gas** (`test/gasTest.js` via `npm run gas`) — deploys verifier contract, calls `verifyProof.staticCall` for correctness, then `estimateGas` for the gas number. Hardhat-gas-reporter records deployment gas.

### 2.2 Sample size policy

| Phase | Per-regime runs | Regimes | Total per metric |
|---|---|---|---|
| Single-input baseline | 10 timed + 1 warmup | 1 | 10 |
| Sweep (V2 + Aave) | 10 timed + 1 warmup | 5 | 50 |

The first run after process start is **always discarded** as a JIT/wasm-compile warmup (snarkjs cold-start measured at ~141 ms vs ~36 ms steady-state for Groth16 prove).

### 2.3 Trusted setup disclosure

The Groth16 phase-2 contribution passes a fixed entropy string, but snarkjs hashes it together with 64 random bytes, so every setup produces a different proving and verification key. It is not reproducible byte for byte. **It is also not a production-secure ceremony.** It is sufficient for performance benchmarking but would be replaced by a multi-party ceremony in any deployed system. See `scripts/lib/setup_worker.js`.

### 2.4 Timing primitive

All off-chain timing uses `process.hrtime.bigint()` inside the same Node.js process (`scripts/benchmark.js`). Verification keys are kept in memory. snarkjs reads the WASM, the witness file and the proving key from disk on each call, so those reads are part of the measured time. Each measurement window includes only the call being timed (e.g. `snarkjs.groth16.prove(...)`).

### 2.5 Verification correctness

Every measured proof is independently verified by snarkjs immediately after generation (`benchmark.js:111` and `:127`) and the run **throws** on verification failure. Across all 110+ measured proofs, no verification failure occurred.

---

## 3. Circuit descriptions

### 3.1 Uniswap V2 swap (`circuits/uniswap_v2.circom`)

**Statement proven:** *"I know an `(amountIn, reserveIn, reserveOut)` whose Poseidon hash is the public commitment, and which produces the public `amountOut` via the constant-product-with-fee formula."*

**Formula** (matches `UniswapV2Library.getAmountOut` byte-for-byte):

```
amountOut = (amountIn × 997 × reserveOut) / (reserveIn × 1000 + amountIn × 997)
```

**Bit width:** 128 bits (chosen so `reserveIn × 1000 + amountIn × 997 < 2^128 ≈ 3.4 × 10^38`, which keeps the circuit usable for any realistic ETH-denominated reserve).

**Public inputs:** `amountOut`, `commitment` (2 inputs).
**Private inputs:** `amountIn`, `reserveIn`, `reserveOut` (3 inputs).

**Constraint count (measured):**

| Metric | Value |
|---|---|
| R1CS non-linear constraints | 523 |
| R1CS linear constraints | 349 |
| **R1CS total constraints** | **872** |
| Wires | 874 |
| Labels | 1,211 |
| **PLONK constraints** | **1,297** |

### 3.2 Aave health factor (`circuits/aave_health.circom`)

**Statement proven:** *"I know `(totalCollateralETH, totalDebtETH, liquidationThreshold)` whose Poseidon hash is the public commitment; the public `healthFactor` is correctly computed; and the public `isHealthy` flag agrees with `healthFactor ≥ 10000`."*

**Formula** (matches Aave V2 `LendingPool.getUserAccountData` for single-asset positions):

```
healthFactor = (totalCollateralETH × liquidationThreshold) / totalDebtETH      [basis points]
isHealthy    = (healthFactor ≥ 10000)
```

**Bit width:** 64 bits. **Caveat for paper:** this caps `totalDebtETH < 2^64 ≈ 1.84 × 10^19 wei ≈ 18.4 ETH`. Real Aave positions can exceed this. A 128-bit version is straightforward to derive.

**Public inputs:** `healthFactor`, `isHealthy`, `commitment` (3 inputs).
**Private inputs:** `totalCollateralETH`, `totalDebtETH`, `liquidationThreshold` (3 inputs).

**Constraint count (measured):**

| Metric | Value |
|---|---|
| R1CS non-linear constraints | 460 |
| R1CS linear constraints | 350 |
| **R1CS total constraints** | **810** |
| Wires | 811 |
| Labels | 1,154 |
| **PLONK constraints** | **1,171** |

### 3.3 Helper library (`circuits/util.circom`)

| Template | Cost (constraints) | Purpose |
|---|---|---|
| `Num2Bits(n)` | n + 1 | Range check: prove input fits in n bits |
| `LessThan(n)` | n + 3 | Returns 1 iff in[0] < in[1] (both n-bit) |
| `SafeDiv(n)` | ~2n + 5 | Integer division with range-checked quotient and remainder |
| `MulDiv(n)` | ~2n + 7 | (a × b) / c using SafeDiv |

These are textbook constructions, equivalent to circomlib's standard primitives.

---

## 4. Single-input baseline measurements (10 runs + 1 warmup)

### 4.1 Uniswap V2

| Metric | Mean | Stddev | Min | Max |
|---|---|---|---|---|
| Witness generation | 16.49 ms | 0.26 | 16.20 | 17.06 |
| Groth16 prove | 37.89 ms | 1.98 | 36.35 | 42.80 |
| Groth16 verify | 5.11 ms | 0.27 | 4.85 | 5.80 |
| Groth16 proof size | 723.2 B | 1.4 | 721 | 726 |
| PLONK prove | 526.21 ms | 2.89 | 522.17 | 532.77 |
| PLONK verify | 6.55 ms | 0.06 | 6.48 | 6.68 |
| PLONK proof size | 2,098.2 B | 3.49 | 2,093 | 2,103 |

**Source:** `benchmarks/uniswap_v2_summary.json`, raw runs in `benchmarks/uniswap_v2_results.json`.

### 4.2 Aave health factor

| Metric | Mean | Stddev | Min | Max |
|---|---|---|---|---|
| Witness generation | 16.91 ms | 0.37 | 16.47 | 17.78 |
| Groth16 prove | 36.45 ms | 0.65 | 35.50 | 37.62 |
| Groth16 verify | 5.06 ms | 0.34 | 4.79 | 5.98 |
| Groth16 proof size | 723.4 B | 1.62 | 721 | 725 |
| PLONK prove | 545.98 ms | 1.93 | 543.09 | 549.06 |
| PLONK verify | 6.56 ms | 0.07 | 6.48 | 6.74 |
| PLONK proof size | 2,097.7 B | 2.24 | 2,093 | 2,101 |

**Source:** `benchmarks/aave_health_summary.json`, raw runs in `benchmarks/aave_health_results.json`.

---

## 5. On-chain (verify) gas

| Circuit | Groth16 verify gas | PLONK verify gas | PLONK / Groth16 |
|---|---|---|---|
| Uniswap V2 | **221,485** | **296,547** | 1.34× |
| Aave Health Factor | **228,185** | **297,006** | 1.30× |

**Public-input-count effect:** V2 has 2 public inputs, Aave has 3. Groth16 verify gas increased by 6,700 (≈ one BN254 G1 scalar multiplication). PLONK verify gas increased by only 459 — verifier is largely independent of public input count.

**Source:** `benchmarks/uniswap_v2_gas_run.log` and `benchmarks/aave_health_gas_run.log`.

## 6. On-chain (deployment) gas

| Contract | Deployment gas | % of 60M block |
|---|---|---|
| `uniswap_v2_Groth16Verifier` | 368,445 | 0.6 % |
| `uniswap_v2_PlonkVerifier` | 1,341,685 | 2.2 % |
| `aave_health_Groth16Verifier` | 390,237 | 0.7 % |
| `aave_health_PlonkVerifier` | 1,382,405 | 2.3 % |

**PLONK deployment vs Groth16:** ~3.55× larger. This is the source of the commonly-cited "3–4× more expensive" claim in the literature; that figure refers to **deployment cost**, not per-call verification cost.

**Source:** `benchmarks/gas-report.txt` (hardhat-gas-reporter).

---

## 7. Input-distribution sweep (5 regimes × 10 runs per circuit = 50 measurements per metric)

### 7.1 Regime definitions

#### Uniswap V2 (BIT_WIDTH = 128)

| Regime | amountIn (wei) | reserveIn (wei) | reserveOut (wei) | amountOut (wei, derived) |
|---|---|---|---|---|
| small | 1 × 10^15 | 1 × 10^18 | 1 × 10^18 | 996,006,981,039,903 |
| medium | 1 × 10^18 | 5 × 10^21 | 1 × 10^19 | 1,993,602,475,666,352 |
| large | 1 × 10^20 | 1 × 10^23 | 1 × 10^21 | 996,006,981,039,903,216 |
| boundary | 1 × 10^34 | 1 × 10^35 | 1 × 10^30 | 90,661,089,388,014,913,158,134,036,555 |
| worst_case | 1 × 10^22 | 1 × 10^22 | 5 × 10^21 | 2,496,244,366,549,824,737,105 |

#### Aave (BIT_WIDTH = 64)

| Regime | Collateral (wei) | Debt (wei) | Threshold (bps) | HF | Healthy? |
|---|---|---|---|---|---|
| small | 1 × 10^17 | 5 × 10^16 | 8000 | 16,000 | Y |
| medium | 1 × 10^19 | 5 × 10^18 | 8000 | 16,000 | Y |
| large | 1.6 × 10^19 | 1 × 10^19 | 8000 | 12,800 | Y |
| boundary | 1 × 10^19 | 8 × 10^18 | 8000 | 10,000 | Y (edge) |
| worst_case | 1.6 × 10^19 | 1 × 10^15 | 9999 | 159,984,000 | Y |

### 7.2 V2 sweep — per-regime means (10 runs each)

| Regime | Witness ms | G16 prove ms | G16 verify ms | G16 size B | PLK prove ms | PLK verify ms | PLK size B |
|---|---|---|---|---|---|---|---|
| small | 17.11 | 37.48 | 5.08 | 723.9 | 542.70 | 6.64 | 2,099.9 |
| medium | 17.17 | 36.62 | 5.10 | 722.4 | 546.11 | 6.68 | 2,099.4 |
| large | 17.33 | 36.77 | 5.20 | 722.8 | 547.77 | 6.75 | 2,098.1 |
| boundary | 17.48 | 36.75 | 5.13 | 723.2 | 547.84 | 6.84 | 2,099.7 |
| worst_case | 17.31 | 36.89 | 5.14 | 723.2 | 550.36 | 6.90 | 2,099.6 |
| **Cross-regime mean** | **17.28** | **36.90** | **5.13** | **723.1** | **546.96** | **6.76** | **2,099.3** |

### 7.3 Aave sweep — per-regime means (10 runs each)

| Regime | Witness ms | G16 prove ms | G16 verify ms | G16 size B | PLK prove ms | PLK verify ms | PLK size B |
|---|---|---|---|---|---|---|---|
| small | 17.41 | 36.67 | 5.07 | 722.3 | 552.77 | 6.98 | 2,097.7 |
| medium | 17.41 | 36.74 | 5.10 | 723.5 | 556.30 | 6.98 | 2,098.6 |
| large | 17.13 | 36.83 | 5.23 | 723.0 | 555.66 | 7.04 | 2,098.1 |
| boundary | 17.44 | 36.84 | 5.22 | 723.7 | 554.96 | 7.06 | 2,098.8 |
| worst_case | 17.34 | 37.06 | 5.22 | 722.5 | 553.10 | 7.07 | 2,098.5 |
| **Cross-regime mean** | **17.35** | **36.83** | **5.17** | **723.0** | **554.56** | **7.03** | **2,098.3** |

### 7.4 Input-independence verdict

For each metric, we compute `ratio = (stddev across regime means) / (pooled within-regime stddev)`. A ratio < 2 with cross-regime spread < 5 % of mean indicates the metric is empirically input-independent.

#### V2

| Metric | Cross stddev | Within stddev | Ratio | Independent? |
|---|---|---|---|---|
| Witness | 0.13 | 0.34 | 0.39 | ✅ |
| Groth16 prove | 0.30 | 0.67 | 0.45 | ✅ |
| Groth16 verify | 0.04 | 0.33 | 0.13 | ✅ |
| Groth16 size | 0.50 | 1.37 | 0.36 | ✅ |
| PLONK prove | 2.52 | 4.25 | 0.59 | ✅ |
| PLONK verify | 0.10 | 0.09 | 1.04 | ✅ |
| PLONK size | 0.64 | 3.09 | 0.21 | ✅ |

#### Aave

| Metric | Cross stddev | Within stddev | Ratio | Independent? |
|---|---|---|---|---|
| Witness | 0.11 | 0.26 | 0.43 | ✅ |
| Groth16 prove | 0.13 | 0.51 | 0.26 | ✅ |
| Groth16 verify | 0.07 | 0.32 | 0.22 | ✅ |
| Groth16 size | 0.54 | 1.75 | 0.31 | ✅ |
| PLONK prove | 1.40 | 4.07 | 0.34 | ✅ |
| PLONK verify | 0.04 | 0.08 | 0.50 | ✅ |
| PLONK size | 0.39 | 2.83 | 0.14 | ✅ |

**Result: 14 / 14 metrics empirically input-independent across input magnitudes spanning 19 orders of magnitude.**

**Source:** `benchmarks/uniswap_v2_sweep.json`, `benchmarks/aave_health_sweep.json`.

---

## 8. Cross-platform reference (V2 only)

| Metric | Mac M4 (Apple Silicon ARM64) | Windows (x86_64) | Ratio (Win / Mac) |
|---|---|---|---|
| R1CS constraints | 872 | 872 | 1.00× |
| PLONK constraints | 1,297 | 1,297 | 1.00× |
| Witness gen | 16.5 ms | 52 ms | 3.15× |
| Groth16 prove (median) | 37.4 ms | 200 ms | 5.35× |
| Groth16 verify (median) | 5.1 ms | 16 ms | 3.14× |
| PLONK prove | 526 ms | 1,830 ms | 3.48× |
| PLONK verify | 6.6 ms | 18.3 ms | 2.77× |
| Groth16 proof size | 723 B | 723 B | 1.00× |
| PLONK proof size | 2,098 B | 2,100 B | 1.00× |
| Groth16 verify gas | 221,485 | 221,449 | 1.000× |
| PLONK verify gas | 296,547 | 295,775 | 1.003× |

**What is and is not reproducible:** constraint counts are identical across machines, and a proof always has the same byte size. On-chain gas is **not** bit-identical: it is fixed for one proof and one deployed verifier, but it shifts slightly between proofs and between setups. Proofs and setups are randomised, and calldata is charged by how many of its bytes are zero. The table above shows this (221,485 and 221,449 gas for Groth16).

This comparison covers the old circuits only and will be dropped: there is no Windows run of the fixed circuits.

---

## 9. Validation results (Tier 2 readiness)

The three soundness/sanity checks from `run_validation.sh`:

| Check | Script | Pass criterion |
|---|---|---|
| Negative tests | `scripts/negative_tests.js` | All 10 corrupted inputs (5 per circuit) rejected with constraint failure. |
| Independent vector verification | `scripts/verify_test_vectors.js` | BigInt-recomputed `amountOut` / `healthFactor` / `isHealthy` matches stored values byte-for-byte across all 5 regimes per circuit. |
| Gas repeatability | `test/gasTest.js` | The same proof sent twice to the same verifier uses the same gas. |

**Pre-validation status:** scripts written, awaiting execution.
**Post-validation status:** to be filled in after `./run_validation.sh` completes.

After running, check `benchmarks/validation_summary.json` and update this section with:

```
- negative_tests:        passed = ? (rejected ?/10)
- vector verification:   passed = ? (matched ?/15)
- gas determinism:       passed = ? (?/4 deterministic)
- tier2_ready:           ?
```

---

## 10. Three publishable findings

These are the empirical claims that survive scope-honest framing. Each is grounded in a specific data source listed above.

1. **Groth16 verify gas scales with public-input count; PLONK does not.**
   V2 (2 public inputs) → Aave (3 public inputs): Groth16 +6,700 gas (≈ one BN254 G1 scalar mul); PLONK +459 gas. Section 5.

2. **Per-call PLONK verify gas is only ~1.3× Groth16's, but PLONK *deployment* gas is ~3.55× Groth16's.** The literature commonly cites "PLONK is 3–4× more expensive" without distinguishing — this dossier shows the figure refers to deployment, not per-call verify. Sections 5 and 6.

3. **Prove/verify time is empirically input-independent across 19 orders of magnitude in input value.** All 14 metric-circuit pairs show `ratio_cross_to_within < 2.0` and cross-regime spread < 5 % of mean. Section 7.4.

---

## 11. Limitations and scope

For honest disclosure in any paper using this data:

1. **Single proof-system library** (snarkjs 0.7.6). Findings about "PLONK is 14× slower than Groth16" reflect **snarkjs's PLONK implementation**, not PLONK as a protocol. The README explicitly notes this is a JS/WASM toolchain artifact and other implementations (gnark, arkworks) would differ.

2. **Single field** (BN254). BLS12-381 was not measured.

3. **Arithmetic primitives, not full privacy circuits.** These circuits prove the correctness of a DeFi formula plus a Poseidon binding to private inputs. They do NOT include:
   - Merkle inclusion proofs (UTXO membership)
   - Nullifier derivation (double-spend prevention)
   - Spending-key authorization
   - Recipient encryption
   - Replay protection (chain ID, nonce, deadline)
   - Multi-asset support (Aave)
   - Oracle price binding (Aave)

   For reference, deployed privacy circuits use 25,000 (Tornado Cash) – 3,000,000 (Zerocash POUR) constraints. Our circuits are 800–900 constraints. They benchmark the **arithmetic core** of the operation, not the full privacy stack.

4. **Aave BIT_WIDTH=64** caps `totalDebtETH` at ≈ 18.4 ETH. Real-world Aave positions can exceed this. A 128-bit version is straightforward to derive but was not measured.

5. **The trusted setup is a single local contribution** with public entropy text plus local randomness. This is appropriate for benchmarking but not for any real deployment.

6. **No comparison to STARKs / Halo 2 / Bulletproofs**, despite the paper's literature review covering them. Adding these would substantially strengthen the work but is out of scope here.

7. **Sample size:** 10 runs per regime is sufficient for variance characterization but tight for distributional claims at journal level. N=20 per regime is recommended for journal submission.

8. **Synthetic test vectors only.** No real on-chain data (e.g., historical Aave liquidations) is replayed.

---

## 12. File inventory

### Code

| Purpose | File |
|---|---|
| V2 circuit | `circuits/uniswap_v2.circom` |
| Aave circuit | `circuits/aave_health.circom` |
| ZK helper library | `circuits/util.circom` |
| Default input generator | `scripts/compute_inputs.js` |
| Sweep input generator | `scripts/compute_inputs_sweep.js` |
| Build pipeline | `scripts/build.sh` |
| Off-chain benchmark | `scripts/benchmark.js` |
| Per-run summarizer | `scripts/summarize.js` |
| Cross-regime aggregator | `scripts/sweep_summary.js` |
| Negative test soundness check | `scripts/negative_tests.js` |
| Independent vector recomputation | `scripts/verify_test_vectors.js` |
| Gas determinism check | `scripts/verify_gas_determinism.sh` |
| On-chain gas test | `test/gasTest.js` |
| One-shot V2 driver | `run_v2_benchmark.sh` |
| One-shot Aave driver | `run_aave_benchmark.sh` |
| Sweep driver | `run_sweep_benchmark.sh` |
| Tier-2 validation driver | `run_validation.sh` |

### Data files (under `benchmarks/`)

| File | Contents |
|---|---|
| `uniswap_v2_results.json` | Per-run timings, V2 baseline, 10 runs |
| `uniswap_v2_summary.json` | Mean/stddev/min/max, V2 baseline |
| `uniswap_v2_build.log` | snarkjs r1cs info for V2 |
| `uniswap_v2_benchmark.log` | Per-run console output, V2 baseline |
| `uniswap_v2_gas_run.log` | npm run gas console output, V2 |
| `aave_health_results.json` | Per-run timings, Aave baseline, 10 runs |
| `aave_health_summary.json` | Mean/stddev/min/max, Aave baseline |
| `aave_health_build.log` | snarkjs r1cs info for Aave |
| `aave_health_benchmark.log` | Per-run console output, Aave baseline |
| `aave_health_gas_run.log` | npm run gas console output, Aave |
| `uniswap_v2_results_<regime>.json` | Per-run timings, V2 sweep, 1 file per regime |
| `uniswap_v2_summary_<regime>.json` | Per-regime mean/stddev, V2 |
| `aave_health_results_<regime>.json` | Per-run timings, Aave sweep, 1 file per regime |
| `aave_health_summary_<regime>.json` | Per-regime mean/stddev, Aave |
| `uniswap_v2_sweep.json` | Cross-regime aggregate + input-independence verdict |
| `aave_health_sweep.json` | Cross-regime aggregate + input-independence verdict |
| `gas-report.txt` | hardhat-gas-reporter table (deployment gas) |
| `negative_test_results.json` | Soundness check (after `run_validation.sh`) |
| `test_vector_verification.json` | BigInt recomputation check |
| `gas_determinism.json` | Gas determinism check |
| `validation_summary.json` | Aggregate Tier 2 readiness verdict |

### Inputs

| File | Contents |
|---|---|
| `inputs/uniswap_v2_input.json` | Default V2 input (= medium regime) |
| `inputs/uniswap_v2_input_<regime>.json` | V2 sweep inputs (5 regimes) |
| `inputs/aave_health_input.json` | Default Aave input |
| `inputs/aave_health_input_<regime>.json` | Aave sweep inputs (5 regimes) |

---

## 13. Reproducibility

To regenerate every number in this dossier from a clean checkout:

```bash
# 1. One-time install (Rust, then npm)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
cd ~/Desktop/DeFi_Analysis-main
npm install

# 2. Build + benchmark V2
./run_v2_benchmark.sh

# 3. Build + benchmark Aave
./run_aave_benchmark.sh

# 4. Input-distribution sweep
./run_sweep_benchmark.sh

# 5. Tier 2 validation
./run_validation.sh
```

Total wall-clock on the M4 hardware: ~25–30 minutes for a full clean run (most of which is the one-time circom compile and pot16_final.ptau download).

---

## 14. Provenance summary

Every numerical claim in this dossier traces to:

1. A specific JSON or log file under `benchmarks/`,
2. Generated by a specific named script,
3. From a specific named input file under `inputs/`,
4. On the specific hardware/software environment in Section 1,
5. With each measurement independently verified for correctness at run time (snarkjs.verify + Solidity staticCall).

When you regenerate the numbers, constraint counts and proof sizes must match exactly. Gas may differ slightly, because proofs and setup keys are randomised. Timings depend on the machine and its load.
