# BSST-011 - Firmware panel

Open a trusted local BasaltOS checkout in VS Code. In BasaltOS Studio,
use the **FIRMWARE** section and choose **Configure/build ADV firmware**.
Select Interactive, Smoke or Diagnostics; no build starts merely by
opening the panel. In multi-root workspaces select the intended checkout.

The existing official Cardputer workflow runs in the cached ESP-IDF
immutable project-pinned Linux/amd64 image on the local Docker engine. It does not install or
download anything, start the engine, mount a device or flash firmware.
The checkout is mounted read-only and the container has resource and
network restrictions. If unavailable, prepare the local Linux engine
and cached image manually and retry. The full stream is visible in the
native VS Code task terminal, with its native scrollback limit. Studio
retains only the last bounded factory budget and linked DIRAM rows.

The panel displays exit status, application bytes, generated factory
partition capacity, free margin and required reserve. It displays the
linked DIRAM bytes and remaining linker capacity when ESP-IDF provides
a valid matching size table row; this is not physical RAM free or a
runtime heap measurement. Missing or invalid observations are labelled
unavailable. The **Cancel firmware build** command terminates only
Studio's selected project firmware task; use the native task terminal
for output and process control. No serial or physical device access is
part of this feature.

BSST-020 preserves the verified application BIN after a successful
build; see [firmware manager](firmware-manager.md) for storage limits and
explicit verification. Full task output and the existing status/metrics
remain unchanged.

For charts of recorded Flash reserve, linked RAM and ESP-IDF section sizes, use [Memory and partitions](memory-partition-analyzer.md).
