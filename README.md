# BasaltOS Studio

VS Code companion for BasaltOS and the Cardputer ADV. The BSST-002 architecture introduces an Activity Bar panel showing whether opened local folders match the BasaltOS repository markers. Use Refresh to recheck. Recognition does not execute build tools or imply hardware readiness.

Use Node 22.18+ with npm 11.21.3 and VS Code 1.100+. Run `npm ci`, `npm run check` and `npm run test:host`. See [development](docs/development.md), [testing](docs/testing.md), [architecture](docs/architecture.md) and [contributing](CONTRIBUTING.md).

BSST-003: configure and build the desktop simulator from the Studio panel using the existing desktop-debug CMake preset. Open desktop simulator launches the compiled Windows graphical preview (native window) or the portable console simulator on Linux/macOS. Only explicitly invoked actions run, in a recognized trusted local workspace; CMake and Ninja must be on PATH. The console is not a graphical preview, and this phase does not embed the display in VS Code. Firmware, serial and SDK functionality are described below. No Marketplace release or license selected.

BSST-005: use Configure and Build embedded simulator (requires BasaltOS desktop bridge), then Open embedded simulator and Start. The ADV screen displays the real RGB565 desktop simulator; keyboard and Start/Stop/Restart operate an isolated RAM-only demo. No real device or host data is accessed.

BSST-006: choose Cardputer ADV (default), Cardputer Classic, Cardputer Zero or Screen only from the Appearance menu. Switching is immediate and preserves the same live framebuffer, process and keyboard state. The preference persists across editor sessions. The skins are visual interpretations of the same ADV emulation, not distinct hardware targets.

BSST-007: the Firmware section configures/builds the three offline Cardputer ADV profiles using the existing local Docker/ESP-IDF workflow; build all host targets and run CTest from the same panel. Results reflect actual task exit status and verified factory-app reserve or CTest counts when available. Pre-existing local toolchain required; no automatic downloads or flashing; explicitly verified local archives are supported.

The Studio sidebar is a control center, not a second file explorer. Firmware builds, archives, the read-only serial analyzer and explicit physical validation/flash lab are available; the native simulator remains separately available. Physical operation is unverified until the board arrives.

The [microSD laboratory](docs/storage-lab.md) includes a fixed RAM-only file workflow bank with native create/edit/save/read requests, injected metadata and read failures, and observed byte-count and LCD output preservation.

The [standby power bank](docs/standby-bank.md) runs a fixed, native BSF1 simulator-only locked standby, inactive LCD and wake/authentication test. Physical measurements remain pending.

The [visual regression laboratory](docs/visual-regression-lab.md) compares explicitly captured native LCD snapshots in the embedded simulator. The [regression suite](docs/regression-suite.md) groups navigation routes, executes them in order and optionally compares the exact last acknowledged frame.

The [local diagnostic report](docs/diagnostic-report.md) collects selected archive, build, live simulation and manual checklist evidence without performing device operations; the opt-in flash journal includes the private board identity and hashes.

The [Cardputer ADV pin map](docs/adv-pin-map.md) is an interactive reference and conservative assignment-review tool. It does not configure or access hardware.

The [local recovery package manager](docs/recovery-package-manager.md) verifies complete factory firmware artifacts and exports an explicit local copy, without device access.

The [ESP-IDF configuration inspector](docs/esp-idf-inspector.md) compares reviewed profile declarations with bounded observed build evidence, without changing firmware.

## Physical board readiness (day 5)

Studio's ESP-IDF inspector reads the declared profile including BLE and SDK pin; generated
configuration remains N/D without actual build evidence. Studio builds use disposable
result directories. Build Center reports exit status separately from archive preservation;
First connection setup shows verified saved firmware for the selected profile, not a stale
fixed build directory (an optional legacy file is reported separately).

Select **Import verified CI candidate** with an extracted local folder from the
reviewed ADV candidate workflow. Expected files: manifest.json, bootloader.bin,
partition-table.bin, application.bin and BMI270-config-LICENSE.txt. Studio verifies
the fixed ESP32-S3 layout, image integrity, individual SHA-256 values, exact SDK 5.5.7
index/platform digests and accompanying license. The declared checkout commit is not
a digital signature or proof of a green CI run. A candidate is not a successful local
build, and it is not the installed board. No download, flash, erase or device query occurs.

The physical lab can manually link a verified candidate to a fresh HW-011 checklist.
Binding resets observations; unbound observations do not certify a candidate binary.
Wi-Fi scan/join, BLE passive scan, BMI270, clock, safe standby and disposable-card
new-file write/read and original preservation (no delete/overwrite/format) are explicit manual checks. No hardware evidence is available until
operators perform the authorized tests on the actual board. The shared BSF contract
fixture is a simulator transport test, not a hardware test.

The [Flash and recovery lab](docs/flash-lab.md) prepares explicit local Windows esptool v5 identity, immutable factory backup, verified archive installation/restore, readback and manual boot capture. No actual board has been validated; no background writes occur.
