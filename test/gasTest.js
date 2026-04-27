// =====================================================================
// test/gasTest.js
// ---------------------------------------------------------------------
// On-chain gas measurement for the Solidity verifiers.
//
// What it does:
//   - Loads the proof / public-signals JSON files produced by
//     scripts/benchmark.sh (build/proof_groth16.json,
//     build/public_groth16.json, etc.).
//   - Calls verifyProof on the corresponding Solidity verifier in a
//     local Hardhat node.
//   - hardhat-gas-reporter prints the gas number.
//
// Prerequisite (run before `npm run gas`):
//   1. node scripts/compute_inputs.js uniswap_v2
//   2. ./scripts/build.sh uniswap_v2
//   3. ./scripts/benchmark.sh uniswap_v2 inputs/uniswap_v2_input.json 1
//      (the 1-run is enough; we just need fresh proof files on disk)
//
// Add more `describe` blocks as you bring the other circuits online.
// =====================================================================

const { expect } = require("chai");
const { ethers } = require("hardhat");
const snarkjs = require("snarkjs");
const fs = require("fs");
const path = require("path");

// ---------------------------------------------------------------------
// Helper: read proof + public signals from disk and format them as the
// calldata array Solidity expects.
// ---------------------------------------------------------------------
async function loadCalldata(circuitName, proofSystem) {
    const proofPath  = path.join(__dirname, "..", "build", `proof_${proofSystem}.json`);
    const publicPath = path.join(__dirname, "..", "build", `public_${proofSystem}.json`);

    if (!fs.existsSync(proofPath) || !fs.existsSync(publicPath)) {
        throw new Error(
            `Missing proof/public for ${circuitName} (${proofSystem}).\n` +
            `Run scripts/benchmark.sh ${circuitName} inputs/${circuitName}_input.json 1 first.`
        );
    }

    const proof         = JSON.parse(fs.readFileSync(proofPath));
    const publicSignals = JSON.parse(fs.readFileSync(publicPath));

    const calldataStr =
        proofSystem === "groth16"
            ? await snarkjs.groth16.exportSolidityCallData(proof, publicSignals)
            : await snarkjs.plonk.exportSolidityCallData(proof, publicSignals);

    // exportSolidityCallData returns a JS-syntax string of comma-separated
    // tuples.  Wrap it in [] and JSON.parse it to get a real array.
    return JSON.parse("[" + calldataStr + "]");
}

// ---------------------------------------------------------------------
// Helper: deploy a verifier contract by its (snake_case) circuit name.
// ---------------------------------------------------------------------
async function deployVerifier(circuitName, proofSystem) {
    const suffix = proofSystem === "groth16" ? "Groth16Verifier" : "PlonkVerifier";
    const contractName = `${circuitName}_${suffix}`;
    const Factory = await ethers.getContractFactory(contractName);
    const verifier = await Factory.deploy();
    await verifier.waitForDeployment();
    return verifier;
}

// =====================================================================
// Uniswap V2 — Groth16
// =====================================================================
describe("Uniswap V2 — Groth16", function () {
    it("verifies proof on-chain and reports gas", async function () {
        const verifier = await deployVerifier("uniswap_v2", "groth16");

        // Groth16 calldata shape from snarkjs:
        //   [pA, pB, pC, pubSignals]
        const [pA, pB, pC, pubSignals] = await loadCalldata("uniswap_v2", "groth16");

        // hardhat-gas-reporter measures TRANSACTIONS, not view calls, so we
        // wrap verifyProof in a tx-emitting helper.  The simplest approach
        // is to call a wrapper contract — but we can also just call it as
        // a tx via .estimateGas + a manual send.  Here we use estimateGas
        // for gas measurement and the static call for correctness:
        const result = await verifier.verifyProof.staticCall(pA, pB, pC, pubSignals);
        expect(result).to.be.true;

        const gas = await verifier.verifyProof.estimateGas(pA, pB, pC, pubSignals);
        console.log(`    Groth16 verifyProof gas: ${gas.toString()}`);
    });
});

// =====================================================================
// Uniswap V2 — PLONK
// =====================================================================
describe("Uniswap V2 — PLONK", function () {
    it("verifies proof on-chain and reports gas", async function () {
        const verifier = await deployVerifier("uniswap_v2", "plonk");

        // PLONK calldata shape from snarkjs:
        //   [proofBytesHex, pubSignals]
        const [proofBytes, pubSignals] = await loadCalldata("uniswap_v2", "plonk");

        const result = await verifier.verifyProof.staticCall(proofBytes, pubSignals);
        expect(result).to.be.true;

        const gas = await verifier.verifyProof.estimateGas(proofBytes, pubSignals);
        console.log(`    PLONK verifyProof gas: ${gas.toString()}`);
    });
});

// =====================================================================
// TODO: enable once aave_health / curve_stableswap / uniswap_v3_tick
// circuits are built and their verifier .sol files exist.
// =====================================================================
// describe("Aave Health Factor — Groth16", function () { ... });
// describe("Curve StableSwap — Groth16", function () { ... });
// describe("Uniswap V3 TickMath — Groth16", function () { ... });
