# BSST-014 - Energy laboratory

The new laboratory uses the genuine BasaltOS power state machine in a
strictly isolated `--energy-lab` (BSF4) desktop bridge. Start, restart and
stop are always explicit. Standard Start remains BSF2; existing BSF1-3
behavior and hardware lab remain compatible. Build the companion
BasaltOS branch (feature/studio-energy-lab) before use and integrate its
bridge before this Studio phase.

1. Open a trusted local BasaltOS project; configure desktop-debug and build
   the embedded simulator through Studio. Open the embedded simulator,
   expand Energy laboratory (SIM) and select Start energy lab.
2. Wait for the shared native boot trace, navigate to an offline app, and
   select Advance to next idle deadline twice: short idle (dim LCD),
   long idle (black LCD). Press a virtual/physical key: it wakes without
   sending the first key to the app. A subsequent key operates normally,
   subject to the existing lock policy. Wake also works as an explicit
   button without sending any app input.
3. Inject 15% for low-battery warning and minimum brightness, then 5% for
   critical battery and logical off (actual checkpoint encoded in RAM).
   Missing battery does not authorize wake. Inject 30% and then Wake.
4. Logical off also models an explicit shutdown without stopping the child
   process or powering down Windows. Restart clears data, timeline and
   synthetic battery. No credentials, real card or filesystem writes are used.

The 40-byte BSF4 trailer is rigorously bounded and validated. Studio shows
actual core state, logical brightness, simulated battery, whether the policy
permits periodic display updates, the next deadline, dwell milliseconds and
wake count. The last wake-to-render and first subsequent key dispatch
processing are measured in the host bridge only (excluding IPC/browser
paint); zero is a valid coarse observation, not an unavailable reading. Dwell
includes intentional simulated time advances and host monotonic time. The
latest 32 distinct state, brightness, battery or warning changes are recorded
by the extension; unchanged periodic snapshots do not append timeline entries.
During idle the bridge reuses the prior pixels and Studio can avoid redundant
canvas messages while still showing sampled metadata. No physical power,
current, temperature, energy consumption or real-board latency is measured.
The lab uses the core default 30/120/20 profile; it does not persist settings.
The existing native preview still owns configurable profiles. Hardware checks
and simulated peripheral-loss controls stay in their own modes.

The normal tests cover malformed packets, explicit opt-in, exact controls,
legacy modes, bounded timeline and webview behavior. For genuine local host
acceptance set `BSST_BRIDGE_HOST_ROOT` to the compiled companion and
`BSST_ENERGY_HOST=1` before the existing host smoke command.

Compatibility note: the native companion journal adds codes 35–38 for
battery saver enabled/disabled, settings saved and busy sessions. Critical
5% battery produces the valid BSF4 off observation and code 35. Studio
decodes this bounded extended vocabulary (BSF3–7), while BSF2 keeps its
original 0–30 limit and unknown codes remain errors. This correction was
reproduced against companion binaries both before and after the ADV
standby feature.
