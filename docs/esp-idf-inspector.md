# ESP-IDF configuration inspector

Open **FIRMWARE → ESP-IDF configuration inspector** from a trusted local BasaltOS
workspace. It is an explicit, read-only snapshot of twelve reviewed public
configuration options, not a simulator or editor. Open it again to refresh it.

## Evidence layers

- **Common declarations:** reads only the fixed regular file
  `firmware/cardputer-adv/sdkconfig.defaults`.
- **Profile projection:** recognizes the literal profile block and ordered
  defaults argument of `tools/check-cardputer.sh`. Interactive sets all three
  Basalt selectors to n; smoke sets SD smoke to y and the other two to n;
  diagnostics sets mock networking and battery voltage to y and smoke to n.
  No shell code is evaluated and no other Kconfig defaults or dependencies
  are inferred. If the recognized block/argument is absent, profiles are N/D.
- **Last successful Studio build:** after an already-authorized successful
  firmware build, Studio captures only the reviewed symbols from that run's
  disposable generated sdkconfig, as a bounded excerpt. The values and
  observation time are kept with the existing bounded per-profile history.
  Failed, cancelled, older builds without this evidence, and missing values
  are N/D. A build's authoritative exit status is not changed by optional
  evidence failure. Historical evidence is not proof of the current checkout,
  the current firmware binary, runtime options, or the physical device.
- **Local sdkconfig (unassociated):** reads a regular file at the fixed
  firmware project path if it exists. It is not automatically attributed
  to a profile or to the currently installed firmware.

The inspector marks explicit differences between declarations and captured
results. It reports documented incompatibilities for smoke with mock networking
or battery voltage (Kconfig.projbuild), and mismatches with ESP32-S3 target or
the 16384-byte main stack requirement (check-cardputer.sh). It does not claim
that absence of warnings proves a valid Kconfig or compatible hardware.

## Limits and safety

No hardware, serial, Docker invocation, network, automatic pulls, build
trigger, flash, or local configuration edits are added by the inspector.
The existing build command remains explicit, offline and isolated. The
optional result capture excludes all unreviewed symbols and arbitrary
string values, and does not archive the whole sdkconfig. Generated evidence
is parsed and sanitized again when history is restored. Only exact reviewed
values are displayed. Unknown, unsupported, malformed or oversized evidence
is N/D. Source reads are regular, fixed-name bounded files (256 KiB),
rejecting links and escaped resolution; capture excerpt is limited to 8 KiB.
The webview is script-free and has no local resources or external connections.

## Validation

Tests exercise the real parser, profile projections, source path guards,
missing and malformed data, incompatible options, actual Bash capture with
an inert synthetic successful build, history and the VS Code command.

Run `npm run test:host -- --esp-idf-inspector` to open the real native webview
with a disposable synthetic config fixture. This does not build the firmware.
The actual ESP-IDF container and ADV remain pending physical/toolchain checks.
