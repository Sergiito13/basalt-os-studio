# BSST-013 - Hardware self-check laboratory

The laboratory starts the isolated BasaltOS desktop bridge explicitly
using the new BSF3 mode. The normal Start action remains BSF2; existing
BSF1/BSF2 bridges keep rendering as previously. Build the companion
BasaltOS branch (feature/studio-hardware-lab) before using Start hardware
lab in Studio. Integrate the companion bridge first.

Open Monitor (Apps or terminal command monitor), go to System Diagnostics
(page 4) and open the self-check using Fn+1/F1 or its enabled lab button.
The real RGB565 LCD from the host renderer shows five color frames.
Confirm, fail or skip each; the native ResourceMonitor owns the outcome.
Then press all four directions and confirm. Cancel via Esc or the lab
button to return to Monitor; restarting discards the RAM-only session.

The panel reflects ResourceMonitor step, manual results, and direction
mask. Existing injected SD/keyboard/LCD faults affect only the host
simulation; missing battery measurements are explicitly unavailable.
Neither simulated colors nor key events certify physical Cardputer
hardware. No device, serial, flash, host storage or physical diagnostics
are opened or performed by the laboratory.

BSF2 retains the original event vocabulary; BSF3 also exposes the four
actual supervisor events (step overrun, cancellation requested,
finished and failed). The protocol validates the allowed vocabulary
by frame version.
