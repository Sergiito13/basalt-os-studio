# Local development

Use Node.js 22.18+ with npm 11.21.3 and Git. From the repository root run `npm ci`. Use `npm run format` to normalize files and `npm run check` for formatting, types, lint, duplication, cycles, Vitest, packaging and audit. Run `npm run test:host` separately with a graphical session.

Build with `npm run build`. Open the root in VS Code and use F5 with the extension launch configuration. In the Extension Development Host, open a local BasaltOS folder and select the BasaltOS Studio Activity Bar icon. The project list shows recognition status, with a manual refresh button. Choose Configure desktop simulator, Build desktop simulator and Open desktop simulator from the panel or Command Palette. Configure and build require CMake/Ninja and a compatible compiler on PATH. Only explicit commands execute; the built-in VS Code Tasks UI can terminate a Studio task. On Windows the native preview opens in a separate window; Linux/macOS use the console simulator. No hardware commands execute. For BSST-005, use a BasaltOS checkout containing the desktop bridge, configure, Build embedded simulator, then start the embedded panel. Stop before rebuilding. All embedded sessions are isolated RAM-only demos; the public demo key after locking is studio, not a real PIN. Physical keyboard input requires focus on the LCD; navigation buttons and supported virtual keys send the same bounded input. Virtual Fn and Aa latch until clicked again or the simulator stops, with visible pressed state; unsupported modifiers are disabled. Hidden panels pause ticks. Closing the panel terminates its process. Firmware center: Configure desktop before Build host targets and Run host tests. Configure/build ADV asks for interactive, smoke or diagnostics; a running local Docker Engine and cached immutable ESP-IDF project image (see [SDK pin compatibility](sdk-pin-compatibility.md)) are prerequisites. No pull is attempted. The firmware workflow is disposable, read-only and offline; no image is flashed. View the task terminal for logs; verified size/reserve and CTest summaries appear in Studio when available. Appearance (ADV, Classic, Zero, Screen only) changes the visual skin immediately, without restarting; the global preference persists. Screen only hides the case and virtual keyboard, leaving the LCD focus, physical keyboard and simulator controls available. LCD zoom opens a 2×, 3× or 4× magnified view of the same frame above the unchanged device (constrained by available width); the new display accepts the same physical keyboard input. Select 1× or Return to device to hide it. For local packaging run `npm run package` and inspect studio.vsix. Do not publish.

The npm version is pinned because npm 10 fails to resolve the current optional peer graph. VSCE 4.1.1 uses a narrowly scoped minimatch 11.0.21 override to avoid the affected versions. Remove the override only after the upstream dependency is fixed, the audit is clear and packaging tests pass.

Recovery lab (BSST-016): in the embedded preview, stop the current session, expand **Recovery laboratory**, and choose Interrupted boot, Corrupted settings, or Watchdog after stable boot. Wait for the trace, then unlock the native screen with the public demo key. Use Fn+1 to restore safe preferences, or Fn+2 then OK to reset only the intentionally corrupted RAM record. Open the existing diagnostics/event journal for evidence. Restart repeats the same scenario. This is not hardware or NVS validation.

BSST-017: the Diagnostics and peripheral laboratory launches the opt-in BSF6 bridge and shows all seven native capability states beside its existing fault/restore controls. The native Monitor samples observations; no physical diagnostics are implied. Older BSF versions remain unchanged.

BSST-019: in Studio DEVICE choose First connection setup and a firmware profile. See [first connection setup](setup-wizard.md) for read-only preflight, historical evidence and pending physical validation.

BSST-021: DEVICE → Physical validation lab records only manual, bounded observations; export is an explicit new local text file. See [physical validation lab](physical-validation-lab.md) for safe checks and limitations.

BSST-020: successful ADV builds additionally keep their checked application
BIN in the local workspace archive. Use Select and verify saved firmware
or Delete saved firmware in FIRMWARE. See [firmware manager](firmware-manager.md)
for retention, verification and the no-flash boundary.

BSST-022: **DEVICE → Open serial analyzer** opens the read-only RAM-only
webview without enumerating ports. Try the explicitly marked synthetic
demo; filtering, searching and exporting shown lines use the same
displayed snapshot. See [serial analyzer](serial-monitor.md).

Open the embedded simulator **Visual regression laboratory** to compare explicit native RGB565 frames across rebuilds. See [visual regression laboratory](visual-regression-lab.md).
