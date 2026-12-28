# Physical validation laboratory (BSST-021)

Open a trusted local BasaltOS project. In Studio's **DEVICE** section choose
**Physical validation lab** and select the intended/installed firmware profile.
Use **First connection setup** separately to review local tools and build
readiness. The laboratory uses the latest historical build record for the
selected checkout and profile, if available; that record is not proof of
current binary provenance, installation or physical operation.

The eight checks cover boot/lock, LCD/backlight, keyboard, battery reading,
microSD read-only access, Wi-Fi capability, Bluetooth capability and audio.
Each describes safe manual observations. This panel itself runs no tests,
firmware or scripts on a device: no COM or USB enumeration, no flashing, no
NVS or SD writes, no network scan or pairing. Unsupported drivers, absent
hardware and unsafe/unapproved procedures should be marked unavailable.
Battery readings are not battery health, charging state or capacity.

Choose an evidence note and press **Record**. Each result starts Pending.
**Physical pass/fail (manual)** means the operator personally observed the
board; **Simulation only** and **Unavailable** are distinct and never count as
physical passes. Nothing is imported automatically from simulator or serial
state. The evidence choices are deliberately bounded, test-specific and
predefined, not free-text logs. Do not enter credentials, PINs, paths, SSIDs,
MACs, private content or device identifiers.

**Export local report (.txt)** opens the native Save dialog, then writes a new
local text file only at the explicitly chosen destination. Existing files are
not overwritten; a remote destination, invalid extension or Windows device
name is rejected. The report contains the selected profile, the historical
build observation (separate from manual results), per-state counts and each
manual evidence note. It contains no workspace identifier/path or private
operator data. There is no telemetry, upload or implicit persistence.

**Reset checklist** requires confirmation and clears the current session.
Closing the panel, changing workspace or closing VS Code discards unexported
observations; export first if you need them. Reopening begins a new pending
record. A report is an operator's record, not a hardware certificate.

## Validation

Tests exercise the actual webview action script, trusted project selection,
status transitions and mixed physical/simulated/unavailable outcomes, bounded
evidence, cancellation, reset, local file writing and no-overwrite behavior.
The real extension host can verify a single panel opens, reuses and closes
with an inert local project: after the usual build, run
**node scripts/host.mjs --physical-lab**. No actual physical device or port
is needed for these tests; physical observations remain pending until the
Cardputer ADV is present and the operator explicitly records them.
