// Append-only result rows, one JSON object per line.
const fs = require("fs");
const path = require("path");

function readRows(file) {
    if (!fs.existsSync(file)) return [];
    const rows = [];
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
        if (!line) continue;
        try {
            rows.push(JSON.parse(line));
        } catch {
            // Only a line cut off by a crash is unreadable; that run is redone.
            console.error(`${path.basename(file)}: ignoring an incomplete row`);
        }
    }
    return rows;
}

function appendRow(file, row) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const cut = fs.existsSync(file) && fs.statSync(file).size > 0 && !fs.readFileSync(file, "utf8").endsWith("\n");
    const fd = fs.openSync(file, "a");
    fs.writeSync(fd, `${cut ? "\n" : ""}${JSON.stringify(row)}\n`);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
}

module.exports = { readRows, appendRow };
