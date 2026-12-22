# BasaltOS Studio

VS Code companion for BasaltOS and the Cardputer ADV. The BSST-002 architecture introduces an Activity Bar panel showing whether opened local folders match the BasaltOS repository markers. Use Refresh to recheck. Recognition does not execute build tools or imply hardware readiness.

Use Node 22.18+ with npm 11.21.3 and VS Code 1.100+. Run `npm ci`, `npm run check` and `npm run test:host`. See [development](docs/development.md), [testing](docs/testing.md), [architecture](docs/architecture.md) and [contributing](CONTRIBUTING.md).

BSST-003: configure and build the desktop simulator from the Studio panel using the existing desktop-debug CMake preset. Open desktop simulator launches the compiled Windows graphical preview (native window) or the portable console simulator on Linux/macOS. Only explicitly invoked actions run, in a recognized trusted local workspace; CMake and Ninja must be on PATH. The console is not a graphical preview, and this phase does not embed the display in VS Code. Firmware, serial and SDK functionality will follow separately. No Marketplace release or license selected.

BSST-004: the Studio sidebar is a control center, not a second file explorer. Open interface preview opens a single read-only Cardputer ADV design tab. The screen is illustrative, not live simulator output. Native simulator actions remain available separately. Firmware/device status and interactive controls are explicitly unavailable until later phases.
