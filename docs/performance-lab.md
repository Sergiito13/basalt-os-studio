# Performance laboratory (BSST-018)

1. Build the embedded desktop simulator bridge from the compatible BasaltOS
   checkout (BSF7), then open the simulator's **Performance laboratory**.
2. Stop any previous lab, select **Run performance benchmark**, keep the panel
   visible and wait for completion. The native menu receives 24 alternating
   Down/Up requests after boot; the first four warm up the bridge. No user
   keystrokes, simulated device faults, files or network are used by this workload.
3. Restart to repeat; stop and rebuild the bridge to compare a changed binary.
   The latest and previous completed results remain in memory during the same
   Studio instance. Each is identified by the SHA-256 of the executable read
   before launch. There is no telemetry, disk persistence or cross-device comparison.

Metrics are actual host observations, not synthetic ratings:

- Keyboard roundtrip: time from one input request to the decoded LCD response.
  It includes bridge IPC, native processing and host receipt; it excludes
  physical keyboard delay, webview compositor and 3D rendering.
- Native dispatch: time spent processing the native menu input and polling
  existing local cooperative tasks, reported in milliseconds.
- Native render: time to generate the RGB565 frame and diagnostics metadata;
  it excludes writing the response pipe and the webview paint.
- p50/p95/max (nearest rank) over exactly 20 measured samples. Response
  throughput is measured responses divided by elapsed sample time, not display
  or GPU FPS.
- Peak resident/working-set memory of the bridge process (MiB), obtained
  directly from the host operating system. This includes runtime and process
  overhead and is not the ESP32 RAM footprint. N/D if unavailable.

The same workload, same machine and units are required; compare equivalent
Debug builds and similar background load, since the operating system can
schedule tasks differently. No absolute CI timing thresholds are asserted.
A hidden panel cancels an incomplete benchmark, and incomplete samples never
replace a completed comparison. Stop/restart is always available, and no
background measurement runs after the 24 requests.

Physical keyboard/LCD latency, firmware memory, current and 3D GPU frame rate
are deliberately not reported. BSF1–6 behavior remains unchanged; a legacy
bridge cannot produce BSF7 measurements.
