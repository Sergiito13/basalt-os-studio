# BSST-009 · Diagnostics laboratory

From a trusted workspace containing the BasaltOS desktop bridge, configure
and build the embedded simulator. Use the companion BasaltOS branch
`feature/studio-diagnostic-lab` (until integrated). Start the Simulator
Preview and expand **Diagnostics laboratory (RAM-only)**.

- Boot steps and the latest 32 system events come from the actual bridge.
- Remove/restore microSD to exercise real core storage invalidation and
  degraded-mode recovery. Keyboard loss blocks simulated input, LCD loss
  blanks the transfer; their recovery is at the simulator boundary, not a
  physical hardware test.
- Restart resets the isolated process. Export JSON opens an explicit local
  save dialog; the bounded export contains typed event records and masks only,
  never credentials, host paths or framebuffer pixels.
- ESP32 RAM and flash remain unavailable because the bridge does not measure
  them. No invented measurements are presented.
- An older BSF1 bridge still renders the LCD, but diagnostics controls are
  unavailable until rebuilt with BSF2 support.

Integration order: first merge and validate the BasaltOS desktop-bridge
companion PR; then validate Studio against both versions and merge Studio.
No physical flash or device connection is involved.
