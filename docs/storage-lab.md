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

## File workflow bank (SIM)

In the same microSD panel, stop any simulator mode and select **Run file
workflow bank**. Studio starts a fresh `--storage-lab` RAM session (BSF5),
not the active manual demo. It dispatches only a fixed synthetic path and fixed
text, one request per completed frame. The route has 186 requests after boot
and ten checkpoints:

1. Observe the native manager's baseline used space at 8 GiB synthetic capacity.
2. Create `/sd/lab.txt` and acknowledge the initial read.
3. Edit it, confirm saving `LAB-OK` and compare the resulting native read raster.
4. Observe exactly six additional used bytes via the native storage manager.
5. Edit again, inject the existing metadata failure, and only after observing
   the fault flag, attempt the native editor's confirmed save.
6. Restore metadata, discard the uncommitted draft and re-read. The output
   region must match the earlier read byte-for-byte; the blinking cursor,
   header and footer are excluded.
7. Inject the existing read fault; the native read output must differ and the
   flag must be present. Restore reads and require the previous output again.
8. Re-open the manager and verify the same six-byte used delta after recovery.

The ten timeline observations are ACK-backed. Pass means the fixed route's
storage and pixel comparisons succeeded, not a parsed file-content checksum,
physical FAT transaction, latency, or power-loss test. Unsupported or changed
companion routes can fail conservatively; the panel does not guess whether
what appeared on the LCD was a particular message. No new native bridge
commands or firmware changes are required.

Manual simulator keys cancel the bank and are not dispatched; in this mode
manual storage controls are blocked, even after the bank completes. Hide the
panel, Cancel, Stop, or remove the workspace to interrupt. Restart launches a
new demo; Stop discards the RAM file. No user text, host path, physical media,
automatic screenshot/export, or persistent contents are accessed by the bank.

Optional native VS Code smoke: set `BSST_BRIDGE_HOST_ROOT` to a trusted built
BSF5 companion and `BSST_STORAGE_FILE_HOST=1`, then run `npm run test:host`.
The host uses the real bridge to check the full route and cancellation.
