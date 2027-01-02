# Testing

Run `npm test` for Vitest and V8 reports under coverage/. Keep unit and integration cases in test with the .test.ts suffix. Use synthetic fixtures and reusable doubles in test/support. Reproduce each bug before fixing it and retain that regression case.

Run `npm run test:host` to download VS Code 1.100.0 via @vscode/test-electron and check discovery and activation of the compiled entry point. Linux headless runs need xvfb-run -a. Test on Windows, Linux and macOS.

BSST-002 enforces 80% minimum coverage for statements, functions, branches and lines. Tests cover local recognition, unreadable and malformed markers, workspace trust, multi-root views and refresh; the real host verifies activation, refresh and project recognition. BSST-003 adds synthetic path and task-command tests with no real executable invocation; the real host verifies simulator commands are registered. Do not add trivial cases to meet coverage.

BSST-004 tests group/action mapping, disabled placeholders, static preview markup and script-free panel lifecycle; the real host verifies opening twice creates only one webview tab.

BSST-005 tests bounded frame parsing, key message validation, real synthetic child lifecycle, trust/selection and webview registration. For a real local bridge smoke in the VS Code test host, set BSST_BRIDGE_HOST_ROOT to the built trusted BasaltOS checkout before npm run test:host. This verifies genuine frame change and process stop/restart; it is not physical validation.

BSST-006 tests all four appearance values, persisted preference and invalid stored value fallback, ordered writes and errors, live panel switching without process lifecycle changes, and actual webview script state retaining the same frame and controls.

BSST-007 tests exact local build plans, no pull/network/mount of sockets or devices, regular bounded result files, metrics arithmetic and task exit/cancellation/unavailable states. The host smoke registers all compilation commands; optional `node scripts/host.mjs --build-center` fixture exercises the real CMake and CTest task chain without external tools beyond installed CMake/compiler.

Optional local end-to-end task smoke: with CMake, Ninja and a C++ compiler on PATH, run "npm run test:host:simulator". It uses a disposable, inert CMake fixture in the isolated development host to configure, build and launch through actual VS Code tasks. It does not open the real BasaltOS preview or touch its credentials, and does not change the normal CI host test.

The 3D scene tests load the actual packaged assembly, exercise renderer lifecycle via a browser-boundary double, reject truncated data, verify passive connector placement and that illustrative interior components remain within CAD bounds and validate reversible motion of the real CAD key vertices and simultaneous held modifiers independently of transient presses. These tests are not a physical or WebGL rendering certification; actual rendering and rotation must be verified in the Extension Development Host. The normal VSIX check includes the model, license and bundled scene.

BSST-014 validates BSF4 frame bounds, commands, opt-in mode, prior modes, observed transitions and SIM/N/D rendering, with optional real BSF4 process smoke when BSST_ENERGY_HOST=1 and BSST_BRIDGE_HOST_ROOT refer to the current companion bridge. See [energy laboratory](energy-lab.md).

Standby power bank: fixed native BSF1 route, strict frame comparisons, one outstanding request, cancellation, fault and UI checks. For the actual companion host verification set BSST_STANDBY_HOST=1 and BSST_BRIDGE_HOST_ROOT to the built BasaltOS power-manager checkout; see [standby bank](standby-bank.md).

BSST-015 tests the BSF5 frame, mode-bound inputs and native observations. Optional VS Code host validation: set BSST_STORAGE_HOST=1 and BSST_BRIDGE_HOST_ROOT to the built BSF5 checkout, then run npm run test:host.

BSST-020 uses a checksummed synthetic ESP32-S3 application image and
disposable local fixtures to verify archive persistence, offline build
result copying, explicit selection and rehashing, metadata corruption,
checkout isolation, concurrent capacity limits, provenance and confirmed
deletion. Tests exercise actual BuildCenter completion events while
keeping Docker and the ADV disconnected. No fixture is real firmware.

BSST-022 tests explicit-prefix classification, CR/LF boundaries, UTF-8
split delivery, incomplete and oversized input, literal search, bounded
tail/rows and no severity guessing. The webview tests single-frame
backpressure, hidden panels, validated controls, explicit export,
non-overwrite, stale confirmation and close cleanup, all using
synthetic text or inert mocked transport. Real VS Code host verifies
the analyzer opens, reuses one tab and closes without enumeration.

Visual regression tests verify exact RGB565 pixel arithmetic, frame bounds, explicit session snapshots and text-input exclusion. Optional bridge host verification compares two genuine menu frames. Regression suite tests cover bounded route parsing, one outstanding request, ordered per-route acknowledgements, explicit cancellation, degraded responses, unexpected exit, guarded webview submission and optional final-frame comparison; the real host verifies a two-route suite (2 + 6 ACKs) and cancellation.

ESP-IDF inspector: parser, guarded fixed files, profile projections, reviewed symbols, incompatible combinations, bounded synthetic build capture and history tests. Run npm run test:host -- --esp-idf-inspector for the native inert fixture.

The microSD file workflow bank adds a fixed, bounded BSF5 ACK sequence, exact used-byte-delta assertions, output-region comparison (cursor excluded), fault-gated save and read recovery checks, and cancellation/mode isolation. For the genuine companion in the VS Code test host use BSST_STORAGE_FILE_HOST=1 with BSST_BRIDGE_HOST_ROOT; see [microSD laboratory](storage-lab.md).
