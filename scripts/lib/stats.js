// Median, quartiles, mean, sample SD and n.  Quartiles use linear
// interpolation (the numpy / Excel QUARTILE.INC definition).
function quantile(sorted, q) {
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function stats(values) {
    const n = values.length;
    if (n === 0) throw new Error("no values to summarise");
    const sorted = [...values].sort((a, b) => a - b);
    const mean = values.reduce((s, v) => s + v, 0) / n;
    const sd = n < 2 ? null
        : Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1));
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    return { n, median: quantile(sorted, 0.5), iqr: q3 - q1, q1, q3, mean, sd,
        min: sorted[0], max: sorted[n - 1] };
}

module.exports = { stats };
