# Standby power bank (SIM)

Requires a trusted local BasaltOS checkout with the native ADV standby feature (build the ordinary desktop BSF1 bridge). This is separate from the existing [BSF4 energy laboratory](energy-lab.md): the latter observes simulated inactivity deadlines and synthetic battery readings, not ADV physical measurements.

Stop any active simulator mode, open Standby power bank (SIM), and select Run standby bank. Studio launches a new RAM-only ordinary BSF1 bridge with no extra arguments. It sends exactly one request at a time and waits for a complete native frame. The fixed path is the companion's tested menu/Battery/standby route; no user input, saved credentials, firmware writes, hardware connection or host power changes are needed.

The run verifies the following observations in order:

- Reference menu (ACK 12) and a changed Battery selection (ACK 19).
- Exact all-zero 240 × 135 RGB565 frame with explicit locked standby (ACK 20).
- Four additional inactive poll replies remain black (ACK 24; not a duration or automatic inactivity timeout measurement).
- A fixed demo wake key restores a different nonblack frame (ACK 25). Only after that observation does the run enter the public RAM demo key and accept it.
- The final authenticated frame is byte-identical to the recorded reference menu (ACK 32), evidence that the first wake character was not inserted into the demo input.

Pass means all six observed checkpoints succeeded; fail means a mismatch, unsupported companion, bridge failure or protocol rejection. A mismatch before wake prevents the authentication sequence. The bank does not accept a guessed screen state from an arbitrary bitmap or extrapolate physical behavior. Exact frame comparison is intentionally conservative: changes in the companion menu/boot route or dynamic pixels may cause a failure; rebuild the compatible companion and review the observed frames rather than weakening checks.

Stop, manual input, hidden panel, removed workspace or Cancel interrupt the run. Manual input is not delivered in this mode. Restart starts a new isolated demo. The current bounded timeline and reference frame exist in memory only; frames used for comparison are released on termination, and starting another session discards the old result. No screenshot is saved automatically.

Physical LCD current, battery voltage/health, energy (mWh), wake latency, temperature, battery drain, ESP light/deep sleep, IRQ/FIFO and real hardware remain N/D until measured. Neither a passed simulator bank nor a BSF4 simulated battery observation is physical validation.

Run the optional real VS Code host path with BSST_STANDBY_HOST=1 and BSST_BRIDGE_HOST_ROOT pointing to the compiled companion. The native bridge should report the complete 32-request sequence and cancellation; the existing BSF4 tests can run separately with BSST_ENERGY_HOST=1.
