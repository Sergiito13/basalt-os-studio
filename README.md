# BasaltOS Studio

VS Code companion for BasaltOS and the Cardputer ADV. The BSST-002 architecture introduces an Activity Bar panel showing whether opened local folders match the BasaltOS repository markers. Use Refresh to recheck. Recognition does not execute build tools or imply hardware readiness.

Use Node 22.18+ with npm 11.21.3 and VS Code 1.100+. Run `npm ci`, `npm run check` and `npm run test:host`. See [development](docs/development.md), [testing](docs/testing.md), [architecture](docs/architecture.md) and [contributing](CONTRIBUTING.md).

BSST-003: configure and build the desktop simulator from the Studio panel using the existing desktop-debug CMake preset. Open desktop simulator launches the compiled Windows graphical preview (native window) or the portable console simulator on Linux/macOS. Only explicitly invoked actions run, in a recognized trusted local workspace; CMake and Ninja must be on PATH. The console is not a graphical preview, and this phase does not embed the display in VS Code. Firmware, serial and SDK functionality will follow separately. No Marketplace release or license selected.

BSST-005: use Configure and Build embedded simulator (requires BasaltOS desktop bridge), then Open embedded simulator and Start. The ADV screen displays the real RGB565 desktop simulator; keyboard and Start/Stop/Restart operate an isolated RAM-only demo. No real device or host data is accessed.

BSST-006: choose Cardputer ADV (default), Cardputer Classic, Cardputer Zero or Screen only from the Appearance menu. Switching is immediate and preserves the same live framebuffer, process and keyboard state. The preference persists across editor sessions. The skins are visual interpretations of the same ADV emulation, not distinct hardware targets.

BSST-007: the Firmware section configures/builds the three offline Cardputer ADV profiles using the existing local Docker/ESP-IDF workflow; build all host targets and run CTest from the same panel. Results reflect actual task exit status and verified factory-app reserve or CTest counts when available. Pre-existing local toolchain required; no downloads, flashing or persistent device artifacts.

The Studio sidebar is a control center, not a second file explorer. Firmware and physical device operations remain unavailable; the native simulator remains separately available.

The [microSD laboratory](docs/storage-lab.md) includes a fixed RAM-only file workflow bank with native create/edit/save/read requests, injected metadata and read failures, and observed byte-count and LCD output preservation.

The [standby power bank](docs/standby-bank.md) runs a fixed, native BSF1 simulator-only locked standby, inactive LCD and wake/authentication test. Physical measurements remain pending.

The [visual regression laboratory](docs/visual-regression-lab.md) compares explicitly captured native LCD snapshots in the embedded simulator. The [regression suite](docs/regression-suite.md) groups navigation routes, executes them in order and optionally compares the exact last acknowledged frame.

The [local diagnostic report](docs/diagnostic-report.md) collects selected archive, build, live simulation and manual checklist evidence without performing device operations.

The [Cardputer ADV pin map](docs/adv-pin-map.md) is an interactive reference and conservative assignment-review tool. It does not configure or access hardware.

The [local recovery package manager](docs/recovery-package-manager.md) verifies complete factory firmware artifacts and exports an explicit local copy, without device access.

The [ESP-IDF configuration inspector](docs/esp-idf-inspector.md) compares reviewed profile declarations with bounded observed build evidence, without changing firmware.
