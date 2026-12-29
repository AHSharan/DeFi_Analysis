// HYBRID (Groth16 and FFLONK) and FFLONK (OPEN): three proofs at N = 1 and N = 4, all
// verified on-chain, and the inputs that must be rejected.
//
// Build first, for <circuit> in uniswap_v2, aave_health and <n> in 1, 4:
//   node scripts/build.js <circuit>_hybrid_<n> circuits/batch/<circuit>_hybrid_<n>.circom groth16,fflonk
//   node scripts/build.js <circuit>_open_<n>   circuits/batch/<circuit>_open_<n>.circom   fflonk
// Then:  hardhat test test/newMethodsTest.js
const { expect } = require("chai");
const path = require("path");
const { environment } = require("../scripts/lib/env");
const { measureWitness, measureProof } = require("../scripts/lib/measure");
const { solidityArgs } = require("../scripts/lib/proof");
const { writeResult } = require("../scripts/lib/results");
const { tryWitness } = require("../scripts/lib/witness");
const { BUILD } = require("../scripts/build");
const { PUBLIC_VALUES, buildName } = require("../scripts/batch/config");
const { P, gammaOf } = require("../scripts/batch/hybrid");
const { operations, circuitInput, publicValues } = require("../scripts/batch/inputs");
const { deployBlock, measure, wrapperArgs, method } = require("../scripts/batch/onchain");

const SEED = "new-methods";
const files = (name) => ({ r1cs: path.join(BUILD, `${name}.r1cs`), wasm: path.join(BUILD, `${name}_js`, `${name}.wasm`) });

describe("new methods", function () {
    const results = [];

    for (const circuit of ["uniswap_v2", "aave_health"]) for (const n of [1, 4]) {
        for (const [mode, system] of [["hybrid", "groth16"], ["hybrid", "fflonk"], ["open", "fflonk"]]) {
            const block = { circuit, mode, n, system, input: "generated" };
            const name = buildName(block);

            it(`${name} ${system}: 3 proofs accepted, forgeries rejected`, async function () {
                const ops = await operations(circuit, n, "generated", SEED);
                const input = await circuitInput(circuit, mode, ops);
                const wtns = path.join(BUILD, `${name}_${system}_test.wtns`);
                const contracts = await deployBlock(block);
                let saved;
                for (let run = 1; run <= 3; run++) {
                    await measureWitness(name, input, wtns);
                    saved = await measureProof(name, system, wtns);
                    results.push({ ...block, run, ...saved.times, ...(await measure(block, contracts, saved, ops)) });
                }

                if (mode === "open") {
                    const verify = async (pub) => contracts.verifier.contract.verifyProof.staticCall(
                        ...(await solidityArgs(system, saved.proof, pub)));
                    for (let i = 0; i < saved.publicSignals.length; i++) {
                        for (const delta of [1n, P]) {
                            const forged = [...saved.publicSignals];
                            forged[i] = (BigInt(forged[i]) + delta).toString();
                            expect(await verify(forged).catch(() => false), `public value ${i}`).to.equal(false);
                        }
                    }
                    return;
                }

                const args = await wrapperArgs(block, saved, ops);
                const values = args.pop();
                const beta = BigInt(args.pop());
                const verify = (b, v) => contracts.wrapper.contract[method(block)].staticCall(...args, b, v);
                await verify(beta, values); // reverts if not accepted
                for (let i = 0; i < values.length; i++) {
                    const change = (delta) => values.map((v, j) => (j === i ? v + delta : v));
                    await expect(verify(beta, change(1n))).to.be.revertedWith("invalid proof");
                    await expect(verify(beta, change(P))).to.be.revertedWith("value outside the field");
                }
                await expect(verify(beta + 1n, values)).to.be.revertedWith("invalid proof");
                await expect(verify(beta + P, values)).to.be.revertedWith("invalid proof");
                await expect(verify(beta, [...values, 0n])).to.be.revertedWith("wrong number of values");

                // The circuit itself: a changed beta (gamma recomputed to fit),
                // and exactly one wrong operation with a consistent compression.
                const badBeta = BigInt(input.beta) + 1n;
                const forgedBeta = { ...input, beta: badBeta.toString(),
                    gamma: gammaOf(publicValues(circuit, ops), BigInt(input.alpha), badBeta).toString() };
                expect((await tryWitness(files(name), input)).accepted).to.equal(true);
                expect((await tryWitness(files(name), forgedBeta)).accepted, "changed beta").to.equal(false);
                for (let i = 0; i < n; i++) for (const key of PUBLIC_VALUES[circuit]) {
                    const wrong = ops.map((op, j) => (j === i ? { ...op, [key]: key === "isHealthy" ? 1n - op[key] : op[key] + 1n } : op));
                    const got = await tryWitness(files(name), await circuitInput(circuit, mode, wrong));
                    expect(got.accepted, `${key} wrong in operation ${i + 1}`).to.equal(false);
                }
            });
        }
    }

    after(function () {
        const failed = this.test.parent.tests.filter((t) => t.state !== "passed").map((t) => t.title);
        console.log("    wrote", writeResult("new_methods_quick.json", { environment: environment(), failed, results }));
    });
});
