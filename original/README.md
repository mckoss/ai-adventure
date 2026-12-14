# Original Colossal Cave Adventure

Historical reference sources imported from IF Archive on 2026-12-12.
Files inside the two version directories are preserved byte for byte; no
line-ending, spelling, or formatting changes have been made.

## 1977 Crowther and Woods: the 350-point game

`1977-crowther-woods/advent.dat` is the classic game database: descriptions,
travel rules, vocabulary, objects, messages, and other tables. The accompanying
`advent.for` contains the engine and puzzle logic; the data alone is not a
complete runnable game. `advent.mic` and `advent.readme` are also preserved.
The original README describes its recovery from LINK-10 regression tests and
provides MD5 checksums. This is PDP-10 FORTRAN, not a modern portable build.
Archive filesystem dates are later preservation dates, not authorship dates.

Source: https://www.ifarchive.org/if-archive/games/source/advent-original.tar.gz

Archive SHA-256: `ef1e35e8d513a8e9de7a3d6c0c91ec1db93c65ce2ebca6652c4974954d764436`

## Earlier Crowther game, circa 1975–76

`1976-crowther/` preserves the entire recovered-source distribution: three
FORTRAN-IV snapshots and two data snapshots dated March 1977. Those snapshot
dates do not imply that the earlier game was first written in 1977. The `f77/`
subdirectory contains Matthew Russotto's later FORTRAN-77 conversions, rather
than original 1970s files. Original filenames distinguish the snapshots.

Source: https://www.ifarchive.org/if-archive/games/source/adv_crowther.zip

Archive SHA-256: `6ade62ca647933e64916f5e296051d305a1b8b5c7a2cc9f378e44cf2c64727f8`

IF Archive's descriptions of both distributions:
https://www.ifarchive.org/indexes/if-archive/games/source/

Historical analysis of the recovered Crowther source:
https://jerz.setonhill.edu/intfic/colossal-cave-adventure-source-code/

## Rights and future use

Authors: William Crowther and Donald Woods (expanded game). These archives
contain no explicit license granting reuse of the historical originals.
Preserving them here does not establish public-domain status or relicense
them under any future app license. See the licensing research in `../PLAN.md`.
The later Open Adventure release has separate licensing; do not assume that
license applies retroactively to these files.

The playable app imports the 1977 database through `scripts/import-data.ts`
and implements its game rules in TypeScript. The earlier Crowther version
remains reference material; there is no alternate playable mode.

## Integrity

`SHA256SUMS` records each imported file, with paths relative to the repository
root. Verify from the root with `shasum -a 256 -c original/SHA256SUMS`.
