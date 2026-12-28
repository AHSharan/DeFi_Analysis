// Powers-of-Tau files for BN254 (called bn128 in snarkjs).
//
// The snarkjs README now lists BLS12-381 files first (pot28_bls12381_...).
// Those are for a different curve; this project needs the files named
// powersOfTau28_hez_final_XX.ptau.  The blake2b hashes are from the snarkjs
// v0.7.6 README and are checked on every use.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Readable } = require("stream");
const { ROOT } = require("./results");

const BASE_URL = "https://circom.info";
const BLAKE2B = {
    16: "6a6277a2f74e1073601b4f9fed6e1e55226917efb0f0db8a07d98ab01df1ccf43eb0e8c3159432acd4960e2f29fe84a4198501fa54c8dad9e43297453efec125",
    20: "89a66eb5590a1c94e3f1ee0e72acf49b1669e050bb5f93c73b066b564dca4e0c7556a52b323178269d64af325d8fdddb33da3a27c34409b821de82aa2bf1a27b",
    21: "9aef0573cef4ded9c4a75f148709056bf989f80dad96876aadeb6f1c6d062391f07a394a9e756d16f7eb233198d5b69407cca44594c763ab4a5b67ae73254678",
};

async function blake2b(file) {
    const hash = crypto.createHash("blake2b512");
    await pipeline(fs.createReadStream(file, { highWaterMark: 1 << 20 }), hash);
    return hash.digest("hex");
}

// Returns the path of a verified file with at least 2^minPower powers.
async function ensurePtau(minPower) {
    const power = Object.keys(BLAKE2B).map(Number).sort((a, b) => a - b).find((p) => p >= minPower);
    if (!power) throw new Error(`no powers-of-tau file configured for 2^${minPower}`);
    const name = `powersOfTau28_hez_final_${power}.ptau`;
    const file = path.join(ROOT, "build", "ptau", name);

    if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const partial = `${file}.partial`;
        console.log(`downloading ${name} ...`);
        const res = await fetch(`${BASE_URL}/${name}`);
        if (!res.ok) throw new Error(`download failed: HTTP ${res.status} for ${name}`);
        await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(partial));
        fs.renameSync(partial, file);
    }
    const got = await blake2b(file);
    if (got !== BLAKE2B[power]) throw new Error(`${file} has the wrong hash (${got}); delete it and retry`);
    return { file, power, blake2b: got };
}

module.exports = { ensurePtau };

if (require.main === module) {
    ensurePtau(Number(process.argv[2] || 16)).then(
        (p) => console.log(`verified ${path.relative(ROOT, p.file)}`),
        (e) => { console.error(e.message); process.exit(1); });
}
