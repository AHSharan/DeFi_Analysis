// Builds one circuit: compile, Groth16 and PLONK setup, verification keys and
// Solidity verifiers.  Writes results/<date>/<name>_build.json.
//
//   node scripts/build.js <name> [source=circuits/<name>.circom] [groth16,plonk]
//
// Powers of Tau are downloaded and hash-checked automatically.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const snarkjs = require("snarkjs");
const { environment, CIRCOM_FLAG } = require("./lib/env");
const { ensurePtau } = require("./lib/ptau");
const { ROOT, writeResult } = require("./lib/results");

const BUILD = path.join(ROOT, "build");
const CONTRACTS = path.join(ROOT, "contracts");
const SYSTEM_LABEL = { groth16: "Groth16", plonk: "Plonk", fflonk: "Fflonk" };

// The FFLONK setup needs 9 curve points per row of its domain.  These two have
// a domain of 2^18, for which the 2^20 file is too small.
const PTAU_POWER = { uniswap_v2_hybrid_64_fflonk: 21, aave_health_hybrid_64_fflonk: 21 };

const zkeyPath = (name, system) => path.join(BUILD, `${name}_${system}_final.zkey`);
const vkeyPath = (name, system) => path.join(BUILD, `${name}_${system}_vkey.json`);
const verifierName = (name, system) => `${name}_${SYSTEM_LABEL[system]}Verifier`;

function compile(name, source) {
    fs.mkdirSync(BUILD, { recursive: true });
    const start = process.hrtime.bigint();
    const out = execFileSync("circom",
        [source, "--r1cs", "--wasm", "--sym", CIRCOM_FLAG, "-o", BUILD, "-l", "node_modules", "-l", "node_modules/circomlib/circuits"],
        { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    const compileMs = Number(process.hrtime.bigint() - start) / 1e6;
    const number = (label) => Number(new RegExp(`^${label}: (\\d+)`, "m").exec(out)[1]);
    const nonlinear = number("non-linear constraints");
    const linear = number("linear constraints");
    return { compile_ms: compileMs, nonlinear, linear, r1cs: nonlinear + linear,
        wires: number("wires"), labels: number("labels"), public_inputs: number("public inputs") };
}

function setup(name, system, ptauFile) {
    const out = execFileSync(process.execPath,
        ["--max-old-space-size=12288", path.join(__dirname, "lib", "setup_worker.js"), system,
            path.join(BUILD, `${name}.r1cs`), ptauFile, zkeyPath(name, system)],
        { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
    return JSON.parse(out.trim().split("\n").pop());
}

async function exportVerifier(name, system) {
    const zkey = zkeyPath(name, system);
    const vkey = await snarkjs.zKey.exportVerificationKey(zkey);
    fs.writeFileSync(vkeyPath(name, system), JSON.stringify(vkey));

    const template = fs.readFileSync(
        path.join(ROOT, "node_modules", "snarkjs", "templates", `verifier_${system}.sol.ejs`), "utf8");
    const contract = verifierName(name, system);
    const source = (await snarkjs.zKey.exportSolidityVerifier(zkey, { [system]: template }))
        .replace(/pragma solidity[^;]+;/, "pragma solidity ^0.8.20;")
        .replace(/contract (Groth16|Plonk|Fflonk)Verifier/, `contract ${contract}`);
    fs.mkdirSync(CONTRACTS, { recursive: true });
    fs.writeFileSync(path.join(CONTRACTS, `${contract}.sol`), source);
}

async function build(name, source = `circuits/${name}.circom`, systems = ["groth16", "plonk"]) {
    const env = environment();
    const constraints = compile(name, source);
    // The same file for every circuit, so setup times are comparable (except
    // PTAU_POWER).  The setup itself fails loudly if the file is too small.
    const ptau = await ensurePtau(20);
    const result = { circuit: name, source, environment: env, constraints,
        ptau: { file: path.basename(ptau.file), blake2b: ptau.blake2b }, setup: {} };
    for (const system of systems) {
        const power = PTAU_POWER[`${name}_${system}`];
        const file = power ? (await ensurePtau(power)).file : ptau.file;
        result.setup[system] = { ...setup(name, system, file), ...(power && { ptau_file: path.basename(file) }) };
        await exportVerifier(name, system);
    }
    return result;
}

module.exports = { build, compile, setup, exportVerifier, zkeyPath, vkeyPath, verifierName, BUILD };

if (require.main === module) {
    const [name, source, systems] = process.argv.slice(2);
    if (!name) {
        console.error("usage: node scripts/build.js <name> [source] [groth16,plonk]");
        process.exit(1);
    }
    build(name, source, systems ? systems.split(",") : undefined).then((result) => {
        console.log(JSON.stringify(result.constraints), JSON.stringify(result.setup));
        console.log(`wrote ${path.relative(ROOT, writeResult(`${name}_build.json`, result))}`);
        process.exit(0);
    }, (e) => { console.error(e); process.exit(1); });
}
