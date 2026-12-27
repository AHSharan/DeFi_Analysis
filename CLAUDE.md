# DeFi_Analysis: Groth16, PLONK and FFLONK on DeFi circuits

Benchmarks for a preprint. Circuits: Uniswap V2 swap and Aave health factor, single and batched.

## Rules
- Never invent a number. Every number comes from a raw file made by a script here.
- Never overwrite or delete old results. New ones go to `results/<date>/`.
- `benchmarks/` holds old results from circuits with a soundness bug. Do not cite them.
- Work on `paper-prep`. Never change or merge into `main`, never force-push.

## Tools
- Pinned: Node 20.20.2, circom 2.2.3 (`--O1`), snarkjs 0.7.6, Hardhat 2.28.6 (hardfork `osaka`), solc 0.8.20 (200 runs).
- Run `npm ci`, then `export PATH="$PWD/node_modules/.bin:$PATH"`. The scripts refuse other versions.
- Powers of Tau: BN254 `powersOfTau28_hez_final_XX.ptau`, downloaded and hash-checked by `scripts/lib/ptau.js`.

## Commands
- Single circuits: `./run_v2_benchmark.sh`, `./run_aave_benchmark.sh`, `./run_sweep_benchmark.sh`, `./run_validation.sh`
- Batches: `node scripts/batch/run.js <quick|new_methods|night> <out-dir> [--seed S] [--exclude a,b] [--hours H]`;
  the same folder resumes.
- Tests: `scripts/soundness_tests.js`, `scripts/negative_tests.js`, `scripts/batch/negative_tests.js`,
  `hardhat test test/newMethodsTest.js`, `BATCH_DIR=<out-dir> hardhat test test/batchTest.js`

## Conventions
- Public-input modes: OPEN (all public), HASHED (one Poseidon digest), HYBRID (alpha, beta, gamma; Groth16 only).
- For HASHED and HYBRID, report `full_gas`. `proof_only_gas` is not the full cost.
- Gas is `gasUsed` of a mined transaction, 21,000 base included. Proof size is bytes on-chain.
- Never run anything else on the machine during timed runs.
