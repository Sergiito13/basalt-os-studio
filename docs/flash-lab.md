# Cardputer ADV flash and recovery lab (first-board candidate)

This is a manual local Windows workflow, not an installer or unattended update.
No real board has been used to validate this flow. The tests use synthetic
memory, synthetic esptool output and a fake command executor. Physical bring-up
is a separate approval gate. Use the existing physical checklist HW-011 after
the first boot. Do not select or write any device until the operator approves.

## Before the first connection

1. Obtain the exact approved CI artifact and compare its commit, image digest,
   application SHA-256, bootloader SHA-256 and partition-table SHA-256 with CI.
   Import the extracted folder with **Import verified CI candidate**. A local
   manifest is self-consistency evidence, not a signature or proof of GitHub
   provenance. Do not use an unknown build.
2. Use a user-installed **esptool v5** Windows executable from the official
   Espressif distribution or Python environment; Studio does not download,
   install or auto-discover an executable. Select an absolute local
   `esptool.exe`, outside the project. Its bytes are hashed and rechecked for
   each process. No shell is used. See [official ESP32-S3 esptool documentation](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/).
3. Disconnect other ESP devices, close other serial applications, supply
   stable USB power and keep the same board attached. Use the physical
   Cardputer bootloader instructions if automatic reset fails. Do not
   bypass safeguards or change eFuses, Secure Boot or flash encryption.

## Use Flash and recovery lab in DEVICE

- **Inspect board identity**: select the executable and COM port, explicitly
  confirm reading. Expected ESP32-S3 chip ID, an unambiguous MAC and 8 MiB
  detected flash. The ROM security query must say Secure Boot and encryption
  disabled, with no secure-download flag. Unknown output blocks the flow.
  The port may reset to ROM loader; this is not a flash write. Chip identity
  does not authenticate the Cardputer hardware model.
- **Back up factory flash (no write)**: operator attests the factory image is
  still installed. Read all 8 MiB twice, compare bytes and store an immutable
  per-MAC backup and SHA-256 in Studio workspace-private storage. Reopen and
  verify the archive. A partial/corrupt backup blocks the operation and is
  never silently replaced. An original full-flash backup can contain NVS
  settings, credentials or other private data; never share or commit it.
- **Install archived candidate**: only an imported CI candidate with exact
  commit and verified full three-segment recovery package is accepted. An
  application BIN alone is not bootable from factory firmware. Before any
  write, the backup must exist and verify (or be created with explicit
  factory-state confirmation). The final modal lists the board, MAC, commit,
  application and all segment hashes. No approval means no write.
- esptool writes bootloader at 0x0000, partition table at 0x8000 and application
  at 0x10000 only; flash parameters are kept, not rewritten. Existing NVS and
  other regions are not erased deliberately; partition-layout compatibility
  must be validated on the actual device. The staged bytes are rehashed,
  the COM/MAC rechecked, and every written range is read back and checked
  against SHA-256. No --force, erase-all, encryption or eFuse operations.
- After readback is verified, Studio opens serial receive-only and asks
  the operator to reset the same board manually when ready. Save the observed
  first-boot capture without entering a PIN or secrets. The capture is bounded
  to 60 seconds / 64K characters and local-only; boot log capture is not
  proof of successful boot or firmware health.
- **Restore factory backup**: only the verified original full image for
  the same MAC is allowed; explicitly confirm destructive restoration and
  verify full 8 MiB readback. This overwrites current settings. **Restore
  archived recovery** requires the same archive checks and explicit modal.
- A failed or interrupted write is _uncertain_. There is no auto retry.
  Studio blocks further flash/serial operations in that session. Ensure the
  esptool process and any launcher descendants have actually stopped, keep the
  factory backup, restart Studio, re-identify the board, then use recovery.
  Do not interrupt a write deliberately.

## Evidence and limits

The workspace-private journal is append-only per operation and flushed to disk
before proceeding; it records identity, commit, SHA-256, backup, approval,
write, readback and boot capture outcome. The Diagnostic Report offers an
opt-in Flash journal section, including private MAC; review before sharing.
Raw serial and full flash bytes are not included in exported reports.
A failed journal write blocks subsequent irreversible work. Local files
are not cryptographically signed or encrypted; protect the Windows account
and backups. The CLI uses separate serial connections; even rechecks cannot
absolutely eliminate a physical swap or COM reassignment between processes.
The operator must keep a single device connected. A real esptool installation,
bootloader entry, serial port behavior, flash layout and readback remain
pending on the actual Cardputer ADV; do not claim a bench pass until observed.
