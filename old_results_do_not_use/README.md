# Old results: do not use

Everything here was measured before 2026-12-27, on circuits with a **soundness bug**: the division check did not
limit the range of the remainder, so a prover could prove a wrong result. Fixing it changed the circuits, the
constraint counts and the timings. Proof sizes here are also wrong: they are the length of the JSON text, not the
bytes sent on-chain.

Do not cite any number, table or figure from this folder. It is kept only as a record. The current results are in
`results/`.

- `benchmarks/`, `figures/`, `tables/`: as they were in the repository root.
- `repo_root/`: JSON files that lay in the repository root.
- `EMPIRICAL_DATA_DOSSIER.md`: notes on where the old numbers came from.
