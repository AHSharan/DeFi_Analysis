// Where new results go: results/<YYYY-MM-DD>/<name>, or $RESULTS_DIR/<name>.
// Existing files are never overwritten; a repeated name gets -2, -3, ...
//
// Shell usage:  LOG="$(node scripts/lib/results.js uniswap_v2_build.log)"
// reserves a new, empty file and prints its path.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");

function localDate() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function resultsDir() {
    return path.resolve(ROOT, process.env.RESULTS_DIR || path.join("results", localDate()));
}

function createFile(name, content) {
    const dir = resultsDir();
    fs.mkdirSync(dir, { recursive: true });
    const { name: base, ext } = path.parse(name);
    for (let i = 1; ; i++) {
        const file = path.join(dir, i === 1 ? name : `${base}-${i}${ext}`);
        try {
            fs.writeFileSync(file, content, { flag: "wx" });
            return file;
        } catch (e) {
            if (e.code !== "EEXIST") throw e;
        }
    }
}

const writeResult = (name, data) => createFile(name, JSON.stringify(data, null, 2) + "\n");

module.exports = { ROOT, localDate, resultsDir, writeResult };

if (require.main === module) {
    console.log(createFile(process.argv[2], ""));
}
