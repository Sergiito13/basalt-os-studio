# First connection setup (BSST-019)

In the **DEVICE** section of BasaltOS Studio, select **First connection setup**
(or invoke the same Command Palette command). Choose the trusted local BasaltOS
project and one firmware profile: interactive, smoke or diagnostics. Studio
opens a read-only readiness snapshot. Rerun the command after changing tools,
source or profile; there is no background polling.

- CMake, Ninja, clang++/g++/cl and Docker CLI are looked up on absolute local PATH
  entries outside the workspace. A present executable is not a version check or
  evidence that configure/build works. Only the existing local Docker engine
  image-inspect query is executed, against the fixed local socket, for the
  supported cached ESP-IDF image. No start, pull, remote context or container run.
- Project recognition and fixed firmware workflow paths use the existing
  workspace/build services. Only the selected profile's latest completed
  history entry can supply flash metrics. The minimum floor comes
  from BasaltOS's actual build report, not this panel. Historical status and
  date are displayed; metrics are not a guarantee of current source/firmware.
- Existing Studio firmware builds capture metrics and dispose of the output.
  If a conventional local
  firmware/cardputer-adv/build/basalt_cardputer_adv.bin exists, the bounded
  reader reports its actual byte count, SHA-256 fingerprint, ESP32-S3 segment
  structure and checksum (including embedded SHA-256 when present). Redirected,
  absent, unreadable, empty or oversized candidates are unavailable. Signed or
  extended image formats are not validated; neither a checksum nor a filename
  establishes provenance, selected profile, authenticity or flash readiness.
- An absent candidate or absent history is N/D. No fallback numeric reserve is
  invented. The panel links the next steps conceptually to the existing host
  and firmware commands, which the user invokes separately.
- Serial state reflects an existing Studio session; the wizard never scans,
  opens or closes a COM port or other device. Hardware checks remain pending:
  board revision, power, USB, actual boot, keyboard/LCD, SD, battery, runtime
  heap/stack and recovery. No flash, NVS writes, deployment or device operation
  is implemented by this phase.

Tests exercise genuine temporary local files, wrong chip IDs, truncated segment
bounds, bad checksum/digest, oversized and redirected artifacts, absent tools,
cached-image states, profile filtering, untrusted workspaces and panel lifecycle.
With the cached supported VS Code host use **npm run build** then
**node scripts/host.mjs --setup** to open, reuse and close the actual script-free
panel against an inert local project, without building firmware.
