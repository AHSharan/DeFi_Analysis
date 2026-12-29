# Tables

Made by `scripts/batch/report.py` from the raw files. Values are medians, with the interquartile range in brackets. Gas is `gasUsed` of a mined transaction, with the 21,000 base cost. For HASHED and HYBRID it includes all on-chain hashing. `*`: a contract is above 24,576 bytes or a transaction is above 2^24 gas, so it cannot be used on mainnet as it is. "Cheapest" and "fastest" are only among the methods measured at that N in this run. Sizes 5, 6 and 7, if present, were measured for gas only (5 proofs).

## Uniswap V2 swap: gas and proving

| N | Method | Runs | Gas | Gas per operation | Prove ms | Prove ms per operation | Witness ms | Verify ms | Peak memory MB | Proof bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 10 | 221,509 (42) | 221,509 | 48 (1) | 47.6 | 17.1 (0.6) | 5.4 (0.4) | 438 | 256 |
| 1 | FFLONK OPEN | 10 | 218,541 (30) | 218,541 | 1,663 (23) | 1,663.0 | 16.9 (0.8) | 5.3 (0.2) | 1,099 | 768 |
| 1 | Groth16 HYBRID | 10 | 234,180 (12) | 234,180 | 91 (1) | 91.3 | 47.8 (0.4) | 5.4 (0.7) | 593 | 256 |
| 1 | FFLONK HYBRID | 10 | 225,120 (33) | 225,120 | 3,131 (22) | 3,130.8 | 47.8 (0.3) | 5.3 (0.2) | 1,418 | 768 |
| 4 | FFLONK OPEN | 10 | 225,531 (21) | 56,383 | 6,460 (64) | 1,614.9 | 21.3 (1.7) | 5.4 (0.1) | 2,117 | 768 |
| 4 | Groth16 HYBRID | 10 | 238,050 (12) | 59,512 | 155 (3) | 38.7 | 50.9 (0.8) | 7.9 (2.3) | 606 | 256 |
| 4 | FFLONK HYBRID | 10 | 229,045 (24) | 57,261 | 6,156 (26) | 1,538.9 | 51.5 (1.2) | 5.4 (0.2) | 2,208 | 768 |
| 8 | FFLONK OPEN | 10 | 234,775 (24) | 29,347 | 12,835 (67) | 1,604.4 | 24.8 (0.9) | 5.6 (0.1) | 3,911 | 768 |
| 8 | Groth16 HYBRID | 10 | 243,261 (12) | 30,408 | 257 (3) | 32.1 | 54.4 (1.1) | 7.3 (2.5) | 641 | 256 |
| 8 | FFLONK HYBRID | 10 | 234,320 (24) | 29,290 | 12,161 (72) | 1,520.1 | 56.3 (1.8) | 5.5 (0.1) | 3,890 | 768 |
| 16 | FFLONK OPEN | 10 | 253,204 (33) | 15,825 | 27,298 (79) | 1,706.1 | 44.0 (3.9) | 5.7 (0.1) | 5,829 | 768 |
| 16 | Groth16 HYBRID | 10 | 253,649 (12) | 15,853 | 506 (8) | 31.6 | 66.7 (2.7) | 5.6 (1.1) | 982 | 256 |
| 16 | FFLONK HYBRID | 10 | 244,710 (24) | 15,294 | 24,398 (313) | 1,524.9 | 72.8 (2.8) | 5.5 (0.2) | 5,478 | 768 |
| 64 | Groth16 HYBRID | 10 | 316,111 (9) | 4,939 | 1,659 (11) | 25.9 | 125.6 (2.8) | 8.5 (1.0) | 2,012 | 256 |
| 64 | FFLONK HYBRID | 10 | 307,282 (33) | 4,801 | 105,068 (1,323) | 1,641.7 | 145.0 (4.2) | 6.2 (2.5) | 10,122 | 768 |
| 256 | Groth16 HYBRID | 10 | 566,725 (12) | 2,214 | 6,388 (31) | 25.0 | 495.5 (6.0) | 6.5 (0.1) | 5,487 | 256 |

## Uniswap V2 swap: circuits, setup and contracts

| N | Method | R1CS constraints | PLONK gates | Public inputs | Setup s (one run) | Key MB | Deploy gas | Contract bytes | Above 24,576 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 1,340 | - | 2 | 0.8 | 0.7 | 368,865 | 1,461 | no |
| 1 | FFLONK OPEN | 1,340 | - | 2 | 0.4 | 10.1 | 3,229,426 | 14,716 | no |
| 1 | Groth16 HYBRID | 3,434 | - | 3 | 2.1 | 1.5 | 704,358 | 1,560 + 1,199 | no |
| 1 | FFLONK HYBRID | 3,434 | - | 3 | 0.6 | 21.6 | 3,602,605 | 15,035 + 1,154 | no |
| 4 | FFLONK OPEN | 5,360 | - | 8 | 1.3 | 55.9 | 3,625,341 | 16,551 | no |
| 4 | Groth16 HYBRID | 7,460 | - | 3 | 3.9 | 3.4 | 704,142 | 1,559 + 1,199 | no |
| 4 | FFLONK HYBRID | 7,460 | - | 3 | 1.1 | 43.1 | 3,606,935 | 15,055 + 1,154 | no |
| 8 | FFLONK OPEN | 10,720 | - | 16 | 2.8 | 153.8 | 4,149,146 | 18,979 | no |
| 8 | Groth16 HYBRID | 12,828 | - | 3 | 5.5 | 6.2 | 704,358 | 1,560 + 1,199 | no |
| 8 | FFLONK HYBRID | 12,828 | - | 3 | 2.0 | 85.9 | 3,611,253 | 15,075 + 1,154 | no |
| 16 | FFLONK OPEN | 21,440 | - | 32 | 7.9 | 475.4 | 5,199,143 | 23,847 | no |
| 16 | Groth16 HYBRID | 27,748 | - | 3 | 8.0 | 13.0 | 704,346 | 1,560 + 1,199 | no |
| 16 | FFLONK HYBRID | 27,748 | - | 3 | 4.0 | 172.1 | 3,616,185 | 15,098 + 1,154 | no |
| 64 | Groth16 HYBRID | 104,716 | - | 3 | 19.7 | 49.9 | 704,094 | 1,559 + 1,199 | no |
| 64 | FFLONK HYBRID | 104,716 | - | 3 | 16.5 | 687.6 | 3,624,820 | 15,138 + 1,154 | no |
| 256 | Groth16 HYBRID | 416,772 | - | 3 | 73.7 | 199.0 | 704,358 | 1,560 + 1,199 | no |

## Aave health factor: gas and proving

| N | Method | Runs | Gas | Gas per operation | Prove ms | Prove ms per operation | Witness ms | Verify ms | Peak memory MB | Proof bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FFLONK OPEN | 10 | 219,318 (30) | 219,318 | 870 (6) | 870.2 | 16.0 (0.2) | 5.5 (0.3) | 607 | 768 |
| 1 | Groth16 HYBRID | 10 | 234,501 (9) | 234,501 | 90 (2) | 89.6 | 47.0 (0.4) | 5.4 (0.3) | 576 | 256 |
| 1 | FFLONK HYBRID | 10 | 225,453 (18) | 225,453 | 3,123 (6) | 3,122.9 | 47.4 (0.7) | 5.3 (0.1) | 1,435 | 768 |
| 4 | FFLONK OPEN | 10 | 228,765 (33) | 57,191 | 3,260 (36) | 814.9 | 19.1 (0.3) | 5.5 (0.1) | 1,527 | 768 |
| 4 | Groth16 HYBRID | 10 | 239,358 (21) | 59,840 | 150 (2) | 37.5 | 49.8 (0.6) | 8.1 (1.2) | 623 | 256 |
| 4 | FFLONK HYBRID | 10 | 230,347 (48) | 57,587 | 6,173 (22) | 1,543.3 | 50.7 (0.5) | 5.4 (0.1) | 2,185 | 768 |
| 8 | FFLONK OPEN | 10 | 241,430 (21) | 30,179 | 6,764 (12) | 845.6 | 23.4 (1.1) | 5.6 (0.1) | 2,184 | 768 |
| 8 | Groth16 HYBRID | 10 | 245,902 (9) | 30,738 | 286 (4) | 35.7 | 61.6 (1.5) | 7.7 (2.3) | 628 | 256 |
| 8 | FFLONK HYBRID | 10 | 236,942 (21) | 29,618 | 12,141 (41) | 1,517.6 | 55.7 (0.7) | 5.5 (0.1) | 3,737 | 768 |
| 16 | FFLONK OPEN* | 10 | 266,428 (33) | 16,652 | 14,748 (58) | 921.8 | 31.2 (1.2) | 5.8 (0.1) | 3,939 | 768 |
| 16 | Groth16 HYBRID | 10 | 258,998 (9) | 16,187 | 518 (5) | 32.4 | 67.2 (1.6) | 5.7 (1.4) | 1,052 | 256 |
| 16 | FFLONK HYBRID | 10 | 250,041 (45) | 15,628 | 23,837 (72) | 1,489.8 | 65.3 (0.8) | 5.5 (0.1) | 5,449 | 768 |
| 64 | Groth16 HYBRID | 10 | 337,596 (21) | 5,275 | 1,746 (25) | 27.3 | 131.7 (5.4) | 8.2 (2.1) | 2,187 | 256 |
| 64 | FFLONK HYBRID | 10 | 328,761 (39) | 5,137 | 103,199 (1,184) | 1,612.5 | 141.0 (11.9) | 6.3 (0.2) | 9,211 | 768 |
| 256 | Groth16 HYBRID | 10 | 652,701 (9) | 2,550 | 6,548 (37) | 25.6 | 453.7 (5.4) | 6.6 (0.2) | 5,494 | 256 |

## Aave health factor: circuits, setup and contracts

| N | Method | R1CS constraints | PLONK gates | Public inputs | Setup s (one run) | Key MB | Deploy gas | Contract bytes | Above 24,576 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FFLONK OPEN | 1,038 | - | 3 | 0.3 | 5.4 | 3,289,646 | 14,995 | no |
| 1 | Groth16 HYBRID | 3,133 | - | 3 | 2.0 | 1.4 | 704,358 | 1,560 + 1,199 | no |
| 1 | FFLONK HYBRID | 3,133 | - | 3 | 0.6 | 21.6 | 3,602,593 | 15,035 + 1,154 | no |
| 4 | FFLONK OPEN | 4,152 | - | 12 | 0.8 | 33.3 | 3,880,726 | 17,735 | no |
| 4 | Groth16 HYBRID | 6,256 | - | 3 | 3.5 | 2.9 | 704,334 | 1,560 + 1,199 | no |
| 4 | FFLONK HYBRID | 6,256 | - | 3 | 1.1 | 43.0 | 3,606,959 | 15,055 + 1,154 | no |
| 8 | FFLONK OPEN | 8,304 | - | 24 | 1.7 | 98.0 | 4,666,579 | 21,377 | no |
| 8 | Groth16 HYBRID | 12,512 | - | 3 | 5.8 | 5.8 | 704,334 | 1,560 + 1,199 | no |
| 8 | FFLONK HYBRID | 12,512 | - | 3 | 2.1 | 85.9 | 3,611,265 | 15,075 + 1,154 | no |
| 16 | FFLONK OPEN | 16,608 | - | 48 | 4.8 | 321.8 | 6,227,509 | 28,611 | yes |
| 16 | Groth16 HYBRID | 25,024 | - | 3 | 8.0 | 11.5 | 704,358 | 1,560 + 1,199 | no |
| 16 | FFLONK HYBRID | 25,024 | - | 3 | 3.9 | 171.9 | 3,616,185 | 15,098 + 1,154 | no |
| 64 | Groth16 HYBRID | 93,820 | - | 3 | 17.7 | 44.0 | 703,914 | 1,558 + 1,199 | no |
| 64 | FFLONK HYBRID | 93,820 | - | 3 | 16.6 | 686.8 | 3,624,796 | 15,138 + 1,154 | no |
| 256 | Groth16 HYBRID | 375,280 | - | 3 | 70.1 | 176.0 | 704,346 | 1,560 + 1,199 | no |

## Cheapest in gas at each N

| Circuit | N | Best | Gas per operation | Second (difference) | Best that mainnet accepts |
| --- | --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | FFLONK OPEN | 218,541 | Groth16 OPEN (+1.4%) | FFLONK OPEN |
| Uniswap V2 swap | 4 | FFLONK OPEN | 56,383 | FFLONK HYBRID (+1.6%) | FFLONK OPEN |
| Uniswap V2 swap | 8 | FFLONK HYBRID | 29,290 | FFLONK OPEN (+0.2%) | FFLONK HYBRID |
| Uniswap V2 swap | 16 | FFLONK HYBRID | 15,294 | FFLONK OPEN (+3.5%) | FFLONK HYBRID |
| Uniswap V2 swap | 64 | FFLONK HYBRID | 4,801 | Groth16 HYBRID (+2.9%) | FFLONK HYBRID |
| Uniswap V2 swap | 256 | Groth16 HYBRID | 2,214 | - | Groth16 HYBRID |
| Aave health factor | 1 | FFLONK OPEN | 219,318 | FFLONK HYBRID (+2.8%) | FFLONK OPEN |
| Aave health factor | 4 | FFLONK OPEN | 57,191 | FFLONK HYBRID (+0.7%) | FFLONK OPEN |
| Aave health factor | 8 | FFLONK HYBRID | 29,618 | FFLONK OPEN (+1.9%) | FFLONK HYBRID |
| Aave health factor | 16 | FFLONK HYBRID | 15,628 | Groth16 HYBRID (+3.6%) | FFLONK HYBRID |
| Aave health factor | 64 | FFLONK HYBRID | 5,137 | Groth16 HYBRID (+2.7%) | FFLONK HYBRID |
| Aave health factor | 256 | Groth16 HYBRID | 2,550 | - | Groth16 HYBRID |

## Fastest to prove at each N

| Circuit | N | Best | Ms per operation | Second (difference) | Best that mainnet accepts |
| --- | --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | Groth16 OPEN | 47.6 | Groth16 HYBRID (+91.8%) | Groth16 OPEN |
| Uniswap V2 swap | 4 | Groth16 HYBRID | 38.7 | FFLONK HYBRID (+3873.1%) | Groth16 HYBRID |
| Uniswap V2 swap | 8 | Groth16 HYBRID | 32.1 | FFLONK HYBRID (+4628.7%) | Groth16 HYBRID |
| Uniswap V2 swap | 16 | Groth16 HYBRID | 31.6 | FFLONK HYBRID (+4725.5%) | Groth16 HYBRID |
| Uniswap V2 swap | 64 | Groth16 HYBRID | 25.9 | FFLONK HYBRID (+6233.9%) | Groth16 HYBRID |
| Uniswap V2 swap | 256 | Groth16 HYBRID | 25.0 | - | Groth16 HYBRID |
| Aave health factor | 1 | Groth16 HYBRID | 89.6 | FFLONK OPEN (+871.2%) | Groth16 HYBRID |
| Aave health factor | 4 | Groth16 HYBRID | 37.5 | FFLONK OPEN (+2071.6%) | Groth16 HYBRID |
| Aave health factor | 8 | Groth16 HYBRID | 35.7 | FFLONK OPEN (+2266.1%) | Groth16 HYBRID |
| Aave health factor | 16 | Groth16 HYBRID | 32.4 | FFLONK OPEN (+2748.2%) | Groth16 HYBRID |
| Aave health factor | 64 | Groth16 HYBRID | 27.3 | FFLONK HYBRID (+5809.0%) | Groth16 HYBRID |
| Aave health factor | 256 | Groth16 HYBRID | 25.6 | - | Groth16 HYBRID |

## Groth16 against PLONK, OPEN mode

| Circuit | N | Groth16 gas | PLONK gas | Cheaper |
| --- | --- | --- | --- | --- |

## Reference proof (V2, Groth16, OPEN, N = 1)

| Check | Time (UTC) | Median prove ms of 5 |
| --- | --- | --- |
| 1 | 2026-12-28T22:28:37.104Z | 48.9 |
| 2 | 2026-12-28T22:58:40.050Z | 48.1 |
| 3 | 2026-12-28T23:29:21.197Z | 48.5 |

## Not measured

Nothing is missing.
