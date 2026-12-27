// Tool versions and settings that every result file must carry, and a check
// that the installed tools are the pinned ones.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { ROOT } = require("./results");

const CIRCOM_VERSION = "2.2.3";
const CIRCOM_FLAG = "--O1";
const HARDFORK = "osaka"; // Ethereum mainnet since the Fusaka upgrade
const SOLC = { version: "0.8.20", optimizer: true, runs: 200, evmVersion: "paris" };

const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(ROOT, ...parts), "utf8"));
const installed = (pkg) => readJson("node_modules", pkg, "package.json").version;

const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8" }).trim();

const hardwareModel = () => process.platform === "darwin"
    ? execFileSync("sysctl", ["-n", "hw.model"], { encoding: "utf8" }).trim() : null;

function environment() {
    const pinned = readJson("package.json");
    const circom = execFileSync("circom", ["--version"], { encoding: "utf8" }).trim().split(" ").pop();
    const env = {
        recorded_at: new Date().toISOString(),
        git_commit: run("git", ["rev-parse", "HEAD"]),
        macos: process.platform === "darwin" ? run("sw_vers", ["-productVersion"]) : null,
        node: process.versions.node,
        circom,
        circom_flag: CIRCOM_FLAG,
        snarkjs: installed("snarkjs"),
        circomlib: installed("circomlib"),
        circomlibjs: installed("circomlibjs"),
        hardhat: installed("hardhat"),
        hardfork: HARDFORK,
        solc: SOLC,
        gas_includes_21000_base: true,
        machine: { model: hardwareModel(), cpu: os.cpus()[0].model, cores: os.cpus().length,
            ram_bytes: os.totalmem(), os: `${os.type()} ${os.release()} ${os.arch()}` },
    };
    const wrong = [
        ["node", env.node, pinned.devDependencies.node],
        ["circom", env.circom, CIRCOM_VERSION],
        ["snarkjs", env.snarkjs, pinned.dependencies.snarkjs],
        ["hardhat", env.hardhat, pinned.devDependencies.hardhat],
    ].filter(([, got, want]) => got !== want);
    if (wrong.length) {
        throw new Error("wrong tool version: " +
            wrong.map(([n, got, want]) => `${n} is ${got}, need ${want}`).join("; ") +
            ". Run `npm ci`, and put node_modules/.bin first on PATH.");
    }
    return env;
}

module.exports = { environment, CIRCOM_FLAG, HARDFORK, SOLC };
