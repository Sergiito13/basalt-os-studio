# BSST-012 · Firmware history

The FIRMWARE section keeps the latest five terminal builds of each
checkout and profile, at most 60 in the workspace. Interactive, Smoke
and Diagnostics are separate; host tests/builds are not included.
Each row has completion timestamp, status and validated flash/linker
budget where available. Missing or invalid metrics remain unavailable.

The last two successful builds with valid flash measurements for the
same checkout/profile form the comparison. Failed, cancelled and
unavailable attempts remain visible but are never baselines. If the
factory capacity changed, no flash delta is shown. Linked DIRAM is
compared independently only when both rows have equal linker capacity
and valid measurements. It is not physical free RAM. Deltas are
newest minus previous, with explicit timestamps.

Records are stored in VS Code local workspaceState under a versioned
key; no logs, build paths, credentials, reason text, names or raw
checkout URI are persisted. A SHA-256 checkout identifier separates
workspaces. Stored input is sanitized and bounded; storage failures
leave the current session usable. Only currently open checkout
histories are shown. Clear firmware history asks for confirmation
and clears only the selected project's history (all three profiles).
No compilation, Docker, serial or flash begins from viewing history.

The [firmware manager](firmware-manager.md) retains successful application
BINs separately. Clearing this history does not delete archived BINs.
