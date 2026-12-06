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

    // snarkjs's exportSolidityCallData functions return a JS-syntax
    // FRAGMENT — not a complete JSON document — that's meant to be pasted
    // straight into a Remix call.  Different snarkjs versions emit
    // different shapes, and (annoyingly) the Groth16 and PLONK functions
    // even take their arguments in different orders depending on version.
    //
    // Strategy: try every plausible call signature and parse strategy in
    // turn.  On any unexpected failure, dump the raw calldata string to
    // build/<proofSystem>_calldata_dump.txt so we can inspect it and add
    // a new branch.
    const calldataStr = await callExportCalldata(proofSystem, proof, publicSignals);

    // Strategy A: wrap in [] and parse — works for Groth16 ≥ 0.6.
    try {
        return JSON.parse("[" + calldataStr + "]");
    } catch (e1) {
        // Strategy B: raw parse — works if snarkjs already returned valid JSON.
        try {
            return JSON.parse(calldataStr);
        } catch (e2) {
            // Strategy D (PLONK 0.7.x): snarkjs glues two top-level JSON
            //   arrays together WITH NO SEPARATOR:
            //     ["0x..","0x..",...,"0x.."]["0xpub1","0xpub2"]
            //   Walk the string tracking bracket depth; first array ends
            //   when depth returns to 0.
            try {
                const split = splitTopLevelArrays(calldataStr);
                if (split) {
                    const proofArr = JSON.parse(split[0]);
                    const pubArr   = JSON.parse(split[1]);
                    return [proofArr, pubArr];
                }
                throw new Error("could not find two top-level arrays");
            } catch (e3) {
                // Strategy C (legacy PLONK <0.7): 0x<longhex>,[\"0xpub\",..]
                try {
                    const firstComma = calldataStr.indexOf(",");
                    if (firstComma > 0 && calldataStr.startsWith("0x")) {
                        const proofBytes = calldataStr.substring(0, firstComma).trim();
                        const pubs       = JSON.parse(calldataStr.substring(firstComma + 1));
                        return [proofBytes, pubs];
                    }
                    throw new Error("not a hex-blob format");
                } catch (e4) {
                    // Total failure — dump and surface a useful error.
                    const dumpPath = path.join(
                        __dirname, "..", "build",
                        `${proofSystem}_calldata_dump.txt`
                    );
                    fs.writeFileSync(dumpPath, calldataStr);
                    throw new Error(
                        `Could not parse ${proofSystem} calldata via any known strategy.\n` +
                        `  Strategy A (wrap-and-parse):  ${e1.message}\n` +
                        `  Strategy B (raw parse):       ${e2.message}\n` +
                        `  Strategy D (split-arrays):    ${e3.message}\n` +
                        `  Strategy C (hex-blob split):  ${e4.message}\n` +
                        `Raw calldata (length=${calldataStr.length}) dumped to:\n` +
                        `  ${dumpPath}\n` +
                        `First 200 chars:\n  ${calldataStr.substring(0, 200)}\n` +
                        `Last  200 chars:\n  ${calldataStr.substring(calldataStr.length - 200)}`
                    );
                }
            }
        }
    }
}

// Walk a string and return [firstTopLevelArray, restOfString].
// Returns null if the string doesn't start with a top-level [ or never closes.
// Used for snarkjs PLONK calldata which glues two arrays with no separator.
function splitTopLevelArrays(s) {
    let depth = 0;
    let start = -1;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === "[") {
            if (depth === 0 && start === -1) start = i;
            depth++;
        } else if (c === "]") {
            depth--;
            if (depth === 0) {
                const first = s.substring(start, i + 1);
                const rest  = s.substring(i + 1).trim();
                return [first, rest];
            }
        }
    }
    return null;
}

// snarkjs has historically swapped (proof, publicSignals) vs
// (publicSignals, proof) between versions.  Try both orders silently;
// whichever returns a non-empty string wins.
async function callExportCalldata(proofSystem, proof, publicSignals) {
    const fn = proofSystem === "groth16"
        ? snarkjs.groth16.exportSolidityCallData
        : snarkjs.plonk.exportSolidityCallData;

    // Try (proof, publicSignals) first — current docs.
    try {
        const s = await fn(proof, publicSignals);
        if (typeof s === "string" && s.length > 0) return s;
    } catch (_) { /* fall through */ }

    // Fallback: (publicSignals, proof) — older PLONK signature.
    const s = await fn(publicSignals, proof);
    if (typeof s !== "string" || s.length === 0) {
        throw new Error(
            `${proofSystem}.exportSolidityCallData returned an empty string ` +
            `under both argument orders. Check snarkjs version.`
        );
    }
    return s;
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
        //   [ proofArray24,  pubSignals ]
        // Solidity ABI: verifyProof(uint256[24] _proof, uint256[N] _pubSignals)
        const [proofArray, pubSignals] = await loadCalldata("uniswap_v2", "plonk");

        const result = await verifier.verifyProof.staticCall(proofArray, pubSignals);
        expect(result).to.be.true;

        const gas = await verifier.verifyProof.estimateGas(proofArray, pubSignals);
        console.log(`    PLONK verifyProof gas: ${gas.toString()}`);
    });
});

// =====================================================================
// Aave Health Factor — Groth16 + PLONK
// Each block self-skips if the verifier .sol file isn't present, so V2
// runs alone work fine and Aave runs activate only after build.sh
// aave_health has produced contracts/aave_health_*Verifier.sol.
// =====================================================================
const aaveGrothSol = path.join(
    __dirname, "..", "contracts", "aave_health_Groth16Verifier.sol"
);
if (fs.existsSync(aaveGrothSol)) {
    describe("Aave Health Factor — Groth16", function () {
        it("verifies proof on-chain and reports gas", async function () {
            const verifier = await deployVerifier("aave_health", "groth16");
            const [pA, pB, pC, pubSignals] =
                await loadCalldata("aave_health", "groth16");
            const result = await verifier.verifyProof.staticCall(
                pA, pB, pC, pubSignals
            );
            expect(result).to.be.true;
            const gas = await verifier.verifyProof.estimateGas(
                pA, pB, pC, pubSignals
            );
            console.log(`    Groth16 verifyProof gas: ${gas.toString()}`);
        });
    });
}

const aavePlonkSol = path.join(
    __dirname, "..", "contracts", "aave_health_PlonkVerifier.sol"
);
if (fs.existsSync(aavePlonkSol)) {
    describe("Aave Health Factor — PLONK", function () {
        it("verifies proof on-chain and reports gas", async function () {
            const verifier = await deployVerifier("aave_health", "plonk");
            const [proofArray, pubSignals] =
                await loadCalldata("aave_health", "plonk");
            const result = await verifier.verifyProof.staticCall(
                proofArray, pubSignals
            );
            expect(result).to.be.true;
            const gas = await verifier.verifyProof.estimateGas(
                proofArray, pubSignals
            );
            console.log(`    PLONK verifyProof gas: ${gas.toString()}`);
        });
    });
}

// =====================================================================
// TODO: enable once curve_stableswap / uniswap_v3_tick circuits are
// built and their verifier .sol files exist.
// =====================================================================
// describe("Curve StableSwap — Groth16", function () { ... });
// describe("Uniswap V3 TickMath — Groth16", function () { ... });
