// Where new results go: results/<YYYY-MM-DD>/<name>.  Existing files are
// never overwritten; a repeated name gets a -2, -3, ... suffix.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");

function localDate() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function writeResult(name, data) {
    const dir = path.join(ROOT, "results", localDate());
    fs.mkdirSync(dir, { recursive: true });
    const { name: base, ext } = path.parse(name);
    for (let i = 1; ; i++) {
        const file = path.join(dir, i === 1 ? name : `${base}-${i}${ext}`);
        try {
            fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
            return file;
        } catch (e) {
            if (e.code !== "EEXIST") throw e;
        }
    }
}

module.exports = { ROOT, localDate, writeResult };
