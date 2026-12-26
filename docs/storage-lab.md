# BSST-015 · microSD laboratory

Prerequisite: a trusted BasaltOS workspace containing the rebuilt native
BSF5 bridge (`--storage-lab`). Open **BasaltOS Simulator → microSD laboratory
(SIM) → Start microSD lab**, using the same build and selection flow as the
existing laboratories. The LCD shows the real native pixels.

1. Open Terminal and type `monitor`, then OK; go down to page 2 and F2
   (Fn+2 on the virtual device). The observed manager fields become visible.
2. Select 8, 32 or 64 GiB. Capacity is only a simulated quota; it does not
   allocate gigabytes, and total/free/used come from the manager.
3. Inject a file-read or metadata error. File reads use the RAM provider;
   a metadata error clears total/free/used to N/D until recovered.
4. Try the actual eject operation: press OK twice. Inject cleanup failure
   before confirming; the observed state is pending, not safe removal.
   Restore cleanup and press OK to retry. After ejection, remove/insert
   and explicitly reconnect with OK. Unexpected removal exercises the
   actual core invalidation path. Esc closes the manager.
5. Stop or Restart clears the isolated simulation and resets the defaults.
   BSF1–4 remain backward compatible.

The panel explicitly labels simulated presence and state; it stays N/D
when the manager is closed, no valid capacity is observed, or the lab is
not running. A measured zero value is not N/D. Controls are scoped to
BSF5, boot-complete, trusted, visible sessions. Real microSD, host disk,
SPI teardown, FAT checks, hardware timing and power/temperature are
not measured or accessed. No new dependencies.

## Tests

`npm test`: BSF5 schema/64-bit limits, stale values, frame fragmentation,
version isolation, child-process mode/boot/visibility, native manager controls
and webview rendering. The native CTest validates the real bridge and
provider. Run the optional VS Code 1.100.0 host case with
`BSST_BRIDGE_HOST_ROOT` pointing to the built trusted BasaltOS checkout
and `BSST_STORAGE_HOST=1`, then `npm run test:host`. This uses genuine
native frames and does not connect to physical hardware.
