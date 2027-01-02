# Recovery package manager

Open a trusted local BasaltOS checkout in the Control Center. Run an explicit **Configure/build ADV firmware** with the project-pinned offline ESP-IDF workflow. A successful build still retains its application archive (12-entry shared limit). Studio also copies three fixed build outputs: the bootloader, partition table, and generated `flasher_args.json`; no metadata-supplied path is read. The app comes from the same disposable build directory. No raw flasher metadata is retained.

**Recovery packages** selects an archived build and rechecks every artifact. The current supported profile is the 8 MiB ESP32-S3 Cardputer ADV factory-only layout, with NVS and PHY partitions as specified by BasaltOS. The addresses must appear in the generated metadata: bootloader at 0x0, partition table at 0x8000, app at 0x10000. Studio rejects a different/ambiguous setup rather than inventing addresses. It validates image checksums, any embedded SHA-256, partition-table MD5, partition layout and reserve, and the SHA-256 and exact length of all archived binaries; MD5 is the IDF partition-table format check, not an authenticity guarantee. Missing or malformed companions leave the application-only archive available, but complete-package export is blocked. Historical archives report unavailable (N/D).

**Export verified recovery package** asks explicitly for a new local directory. It verifies again after selection and creates the following files with no overwrites:

- `bootloader.bin`
- `partition-table.bin`
- `application.bin`
- `recovery-manifest.json` (schema 1, chip, flash settings, capacity, per-file byte count, load address and SHA-256, profile/version/date and observed source provenance)

The manifest is written last. If export is interrupted, the directory may contain incomplete files but no manifest; choose another new directory when retrying. No build path, raw metadata, executable script, user data, token or device flash readback is exported. As with all firmware archives, deleting a saved build explicitly deletes its own package files, not originals. Exported copies are independent.

This is a local recovery artifact set, not a flasher, complete raw flash dump, device backup or guarantee of compatibility. It deliberately omits NVS, PHY data and personal settings. Studio never opens a COM port, erases, flashes, downloads or installs software through the package manager. Verification establishes byte integrity and expected generated layout, not signature/authenticity or a physically bootable device. The native host fixture is synthetic and **not flashable**; real Docker build and ADV hardware recovery require separate validation.

Sources: [IDF 5.5.4 generated flasher metadata template](https://github.com/espressif/esp-idf/blob/v5.5.4/components/esptool_py/flasher_args.json.in), [IDF 5.5.4 partition tool](https://github.com/espressif/esp-idf/blob/v5.5.4/components/partition_table/gen_esp32part.py), BasaltOS `tools/check-cardputer.sh`, `firmware/cardputer-adv/partitions.csv` and `sdkconfig.defaults`. A changed partition profile remains unsupported until verified deliberately.
