# Changelog

## Unreleased

- Bridge diagnostics: recognize native event codes 35–38 (battery saver, settings and busy sessions) for extended BSF3–7 frames. Preserve legacy BSF2 validation and reject unknown codes.

- Standby power bank: explicit isolated BSF1 companion run verifies complete-frame dark standby, inactive replies, wake-only key and exact authenticated return. No physical energy observations are inferred.

- Regression suite: group up to six preset, current draft and saved navigation routes; receive per-route acknowledgement or cancellation/failure and optionally compare the final acknowledged LCD frame against an explicit baseline. RAM-only suite; no functional or physical pass is implied.

- ESP-IDF configuration inspector: compare twelve reviewed options across ADV profiles, distinguish declared and observed values, flag evidenced incompatibilities. Read-only inspection; no automatic build or device operations.

- Cardputer ADV pin map - documented physical connectors, chip GPIO assignments, shared buses, firmware evidence and hypothetical conflict assessment. No hardware access.

- Recovery package manager - verify and export bootloader, partition table and application from authorized ADV builds, using generated flash metadata and a local versioned manifest. No device operation.

- BSST-022 - RAM-only read-only serial analyzer with explicit severity markers, literal search, bounded live/demo views and explicit filtered local export.

- BSST-020 - retain successful Cardputer ADV application binaries locally with version, source observations, SHA-256, explicit selection and safe deletion; no automatic flash.

- BSST-015 - opt-in microSD laboratory with real native storage-manager observations, simulated capacity and lifecycle faults; no physical media access.

- BSST-014 - opt-in energy laboratory with genuine core idle, wake, synthetic battery and bounded timeline; physical energy measurements remain unavailable.

- BSST-008 - more faithful Cardputer ADV and Classic frontal geometry, physical key legends, press feedback and independent LCD zoom.

- BSST-007 - explicit local compilation and test center with verified task results, offline Cardputer ADV profiles and app flash reserve.

- BSST-006 - four persistent simulator appearance modes without restarting or changing the embedded simulation.

- BSST-005 - real local RGB565 simulator bridge, virtual and physical keyboard input, and managed Start/Stop/Restart controls.

- BSST-004 - native Studio control center and script-free, responsive Cardputer ADV design preview.

- BSST-003 - configure, build and launch the trusted local desktop simulator through VS Code tasks.

- BSST-002 - modular architecture, project recognition and local workspace sidebar.
- BSST-001 - establish the development foundation and minimal extension entry point.

### Board readiness

- Import complete CI-declared ADV candidates and verify package layout, hashes, SDK pin and license without flashing.
- Separate local build exit status from archive preservation and report saved candidate evidence in first-connection setup.
- Add HW-011 manual physical checks and explicit candidate association; preserve unbound/simulation/unavailable distinctions.
- Shared BSF1–7 contract fixture; ESP-IDF BLE profile inspection remains compatible with fixed SDK workflow.

- Flash and recovery lab: explicit local device identity, per-MAC full factory backup, archive hash-gated installation/recovery, range readback, manual boot capture and opt-in audit journal. Tested with synthetic flash and command fixtures only.
