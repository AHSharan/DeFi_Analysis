// Batch soundness tests (N = 4), and the N = 1 equivalence check.
//
// Exactly one operation of a valid batch is made wrong, at every position in
// turn.  In HASHED mode the digest is recomputed over the wrong values, so
// only that operation's own constraints can reject it.
//
// Needs the N = 1 and N = 4 circuits in build/.  A missing file is a failure.
// Exit codes: 0 all as expected, 1 a wrong verdict, 2 the test could not run.
const path = require("path");
const snarkjs = require("snarkjs");
const { ROOT, writeResult } = require("../lib/results");
const { tryWitness } = require("../lib/witness");
const { BUILD } = require("../build");
const { operations, circuitInput } = require("./inputs");

const N = 4;
const files = (name) => ({ r1cs: path.join(BUILD, `${name}.r1cs`), wasm: path.join(BUILD, `${name}_js`, `${name}.wasm`) });

const CORRUPTIONS = {
    uniswap_v2: {
        amountOut_plus_one: (op) => ({ ...op, amountOut: op.amountOut + 1n }),
        wrong_commitment: (op) => ({ ...op, commitment: op.commitment + 1n }),
        wrong_private_amountIn: (op) => ({ ...op, amountIn: op.amountIn + 1n }),
    },
    aave_health: {
        healthFactor_plus_one: (op) => ({ ...op, healthFactor: op.healthFactor + 1n }),
        flipped_isHealthy: (op) => ({ ...op, isHealthy: 1n - op.isHealthy }),
        wrong_commitment: (op) => ({ ...op, commitment: op.commitment + 1n }),
        wrong_private_debt: (op) => ({ ...op, totalDebtETH: op.totalDebtETH + 1n }),
    },
};

async function publicSignals(name, input) {
    const wtns = { type: "mem" };
    await snarkjs.wtns.calculate(input, files(name).wasm, wtns);
    const { nPubInputs } = await snarkjs.r1cs.info(files(name).r1cs);
    return (await snarkjs.wtns.exportJson(wtns)).slice(1, 1 + nPubInputs).map(String);
}

async function main() {
    const results = [];
    const record = (test, expected, actual, reason = "") => {
        results.push({ test, expected, actual, reason, passed: expected === actual });
        console.log(`[${expected === actual ? "OK" : "!!"}] ${test}: ${actual}`);
    };
    const expect = async (test, name, input, accepted) => {
        const got = await tryWitness(files(name), input);
        record(test, accepted ? "accepted" : "rejected", got.accepted ? "accepted" : "rejected", got.reason);
    };

    for (const circuit of Object.keys(CORRUPTIONS)) {
        const [op] = await operations(circuit, 1, "generated", "negative-tests");
        const original = await publicSignals(circuit,
            Object.fromEntries(Object.entries(op).map(([k, v]) => [k, v.toString()])));
        const batched = await publicSignals(`${circuit}_open_1`, await circuitInput(circuit, "open", [op]));
        record(`${circuit}: N = 1 OPEN has the original public inputs (${original.length})`,
            original.join(), batched.join());

        const ops = await operations(circuit, N, "generated", "negative-tests");
        for (const mode of ["open", "hashed"]) {
            const name = `${circuit}_${mode}_${N}`;
            await expect(`${name}: valid batch`, name, await circuitInput(circuit, mode, ops), true);
            for (const [label, corrupt] of Object.entries(CORRUPTIONS[circuit])) {
                for (let i = 0; i < N; i++) {
                    const bad = ops.map((o, j) => (j === i ? corrupt(o) : o));
                    await expect(`${name}: ${label} in operation ${i + 1} only`, name,
                        await circuitInput(circuit, mode, bad), false);
                }
            }
        }
        const input = await circuitInput(circuit, "hashed", ops);
        await expect(`${circuit}_hashed_${N}: wrong digest`, `${circuit}_hashed_${N}`,
            { ...input, digest: (BigInt(input.digest) + 1n).toString() }, false);
    }

    const failed = results.filter((r) => !r.passed).length;
    const file = writeResult("batch_negative_tests.json", { total: results.length, failed, results });
    console.log(`\n${results.length - failed}/${results.length} as expected. Report: ${path.relative(ROOT, file)}`);
    return failed ? 1 : 0;
}

main().then((code) => process.exit(code), (e) => { console.error("could not run:", e); process.exit(2); });
