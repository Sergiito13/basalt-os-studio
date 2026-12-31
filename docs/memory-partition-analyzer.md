# Memory and partitions

Choose **Memory and partitions** under Firmware in BasaltOS Studio, then select
an ADV build profile. The report is a read-only snapshot of that checkout's five
most recent terminal build records for the selected profile. If a build is
running, the panel explicitly shows the last completed record, never a live
estimate. Reopen after completion to refresh.

## Meaning of the charts

- **Factory app partition:** exact application BIN bytes and generated factory
  partition capacity from the existing firmware budget gate. The reported
  reserve and minimum produce a signed margin, including negative values when
  the build fails. The percent bar saturates visually at 100%; the numeric
  percentage and reserve still expose an overrun.
- **Linked DIRAM:** allocation and remaining linker capacity from the actual
  ESP-IDF 5.5.4 size table. Not runtime heap, PC memory, or measured hardware.
- **Regions and sections:** allowlisted regions in the captured Memory Type Usage
  Summary table (for example Flash Code, Flash Data, DIRAM, IRAM, RTC SLOW and
  RTC FAST). Regions can have no reported capacity; those show N/D. Section
  bars are relative to the parent region allocation, and repeated names are
  kept separate by region. These linked allocations are not additive with the
  BIN size, which includes image formatting/padding, nor with each other as a
  total physical memory measurement.
- **History:** actual terminal results and independent measured usage bars per
  build, same profile and checkout only. Cancelled or unavailable runs never
  display stale measurements as if they were new.

The existing explicit Docker build remains isolated, offline and authoritative.
Studio captures up to 64 bounded table rows from the latest completed size
summary before its Total image size footer; the temporary read-only parser
rejects malformed, oversized, duplicate, inconsistent arithmetic or conflicting
DIRAM values. Only validated numeric measurements and section identifiers are
stored in the existing bounded workspace history, without raw logs or paths.
Historical entries lacking a section table remain N/D; no backfill or inference
from an archived BIN. Missing and unsupported/new table layouts fail closed.
No new build, dependency, network, device access, flash, or serial operation is
triggered by the analyzer.

The fixture for the parser follows the actual ESP-IDF output from BasaltOS
[interactive firmware CI job 162474109715](https://github.com/Sergiito13/basalt-os/actions/runs/52516260263/job/162474109715).
That fixture is historic compiler evidence, not proof of the current board's
runtime usage or a new firmware build.

Native panel smoke test on an explicit disposable fixture: build Studio then run
`node scripts/host.mjs --memory-analyzer` with the already installed VS Code test host.
