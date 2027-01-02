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

## Local process ownership

Studio reserves a canonical workspace for the duration of an explicit simulator
or build action, including planning and performance fingerprinting. The same
extension host refuses overlapping Studio tasks on that workspace, even if a
preview was closed or the workspace is displayed through a different alias.
An outstanding bridge request may finish after hiding the panel; queued manual
commands are discarded. Stop sends a termination request to the owned bridge
and can make one force attempt after three seconds. If closure is not confirmed
within five seconds, the session reports an error and retains its reservation
until the actual child close event. No unrelated process is terminated. This is
not a cross-window lock or proof that arbitrary external tools have stopped.
