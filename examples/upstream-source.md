# Upstream fixture provenance

These are third-party MIT-licensed **test inputs**, not BoardProof-authored designs or competition deliverables.
- `upstream-blink/`: official EasyEDA `easyeda-eprj3-skill` historical example, pinned commit `467d5d21ba5d6946b015b2360cd6abe3247a0082`, source https://github.com/easyeda/easyeda-eprj3-skill/tree/467d5d21ba5d6946b015b2360cd6abe3247a0082/examples/blink
- `upstream-blank/`: official `templates` skeletal example from https://github.com/easyeda/easyeda-eprj3-skill/tree/main/templates (index/schematic/PCB/configuration copied into documented project layout; panel not copied).
- Other example directories are synthetic parser stress cases, not valid physical boards.

BoardProof does not assert that these designs have passed DRC in this environment. The local test uses their actual file records and generates a deliberately specified mutation, not an assumed or precomputed gate result. See `UPSTREAM_LICENSE.txt`.
