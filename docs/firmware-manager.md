# BSST-020 — Local firmware manager

Use **FIRMWARE → Configure/build ADV firmware** in a trusted recognized
local BasaltOS checkout. Select Interactive, Smoke or Diagnostics as usual.
After a successful run of the project-pinned offline ESP-IDF Cardputer
ADV workflow, Studio copies only its freshly generated application BIN
before the disposable container and result directory are removed. A failed
or cancelled build is recorded in existing firmware history, but does not
produce a selectable archive. The original source checkout is not modified.

Studio verifies the factory reserve and image size reported by the
official build checker, the ESP32-S3 image checksum and embedded SHA-256
when present, and the ESP-IDF application descriptor naming
basalt_cardputer_adv. The archive records the descriptor's version,
profile, successful status, timestamp, byte size and independently
calculated SHA-256. It observes Git HEAD and dirty status before and
after the build: a matching clean revision is **clean at build
boundaries**, not a reproducible build attestation. Dirty or changed
source is labelled as such, and unavailable Git evidence is not guessed.
The archive is separate from build history, which still records all
attempts and comparisons.

Choose **FIRMWARE → Select and verify saved firmware** to see a searchable
list for the selected checkout. Select the intended profile and revision.
Studio rechecks the exact stored BIN against its recorded SHA-256,
size, descriptor and ESP checksum before revealing the local file path.
A missing or altered BIN is rejected. A verified app is not a complete
flash package: bootloader, partition table, upload addresses, device
configuration and physical compatibility still require independent
validation. A hash is integrity evidence, not authentication or a
signature. Nothing connects to a device, sends serial data or flashes.

The application and bounded metadata live under the extension's local
VS Code workspace storage, not Git or a cloud service. The limit is
12 entries per workspace, each at most 8 MiB (96 MiB of BINs plus
bounded metadata). Invalid or unreadable records are not offered for
selection. No existing archive is automatically overwritten or evicted.
If the archive fills or the copy fails, the build result remains intact
and Studio warns separately that its BIN was not saved. **Delete saved
firmware** asks for explicit confirmation and removes only the chosen
entry, not its original or the historical build record. A corrupt
metadata record is not silently discarded; recover the workspace storage
manually if needed. Clearing firmware history never deletes saved BINs.
Workspace storage is per VS Code workspace, so moving to another
workspace does not silently migrate its archive.

No firmware build or device operation is initiated by browsing the archive.
The physical ADV workflow remains pending actual hardware validation.

## Compare archived firmware

Choose **Compare saved firmware** under Firmware in the Control Center (or
from the Command Palette). Select a baseline A and another successful saved
ADV application B of the same workspace and profile. Both BINs are
re-verified before the read-only, theme-aware report opens.

The report shows the signed size delta B minus A, SHA-256, source commit
and provenance, version, date, and build status. Identical sizes do not
establish identical binaries. Matching hashes indicate identical archived
application bytes, not identical build settings. New archive records also
retain validated partition capacity, free bytes and minimum reserve from
the originating successful build. Older records have no partition measurement:
the report shows Unavailable without guessing from current history.
Free-reserve deltas are available only for equal recorded capacities.

The report is a snapshot, not a new verification or build. No flashing,
serial operation, network access, automatic deletion or archive modification
is performed by comparison.
