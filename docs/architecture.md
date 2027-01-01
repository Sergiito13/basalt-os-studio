# Architecture

The extension uses an ordinary VS Code Activity Bar view. `src/extension.ts` is the composition root and owns subscriptions; `core/studioIds.ts` defines stable contribution IDs. `views/projectTree.ts` is the VS Code boundary. `workspace/projectDetection.ts` recognizes repository markers independently of VS Code; `workspace/localMarkers.ts` reads only bounded, fixed-name regular files from opened local roots.

Each folder is shown independently. Detection requires a BasaltOS CMake project declaration and the desktop-debug configure preset from CMakePresets.json. This is recognition, not proof of authenticity or build readiness. Non-local folders, inaccessible markers and unrelated projects are distinguished. Refresh manually or on workspace folder changes. Recognition alone never executes commands, and there is no recursive discovery, background watcher, telemetry or hardware access.

BSST-003 separates simulator planning and VS Code task registration. The planner uses fixed desktop-debug CMake arguments and a fixed platform-specific executable path, verifies local file types and resolved containment, and rejects links or missing builds. The command boundary rechecks trusted local folders, asks the user to select among multiple projects and starts only explicitly invoked ProcessExecution tasks. A Windows preview opens its native window; Linux/macOS run the console target. VS Code owns task termination. CMake configuration/build executes the trusted project source by design. No remote access, device flashing or embedded display. Future modules: firmware, serial and SDK. No empty service stubs or speculative interfaces. Keep VS Code APIs at the boundary, strict domain types, explicit failure states and disposable registration.

BSST-004 adds a native grouped tree (project recognition, simulator actions, and visibly unavailable firmware/device features) and a single script-free webview. A fixed HTML/CSS illustration keeps the display at 240:135 and models four keyboard rows. No workspace data is interpolated, no scripts/resources or messages are enabled, and opening this view launches no process. The panel is revealed on repeated commands and disposed with the extension. Live rendering/input, appearance switching and hardware detection remain future phases.

BSST-005 launches a fixed validated local bridge only after explicit Start. A nonce-restricted webview receives bounded RGB565 frames over a single stdio child process. One in-flight request, a bounded input queue and a five-second frame timeout avoid unbounded buffering; hidden panels stop ticks, closed panels terminate the child. No external resources, shell invocation, host credential store or hardware access. The native simulator remains distinct.

BSST-006 preserves one canvas and its existing keyboard nodes; a validated appearance enum switches CSS geometry only. `AppearancePreference` uses the VS Code global Memento at the composition boundary, with ordered writes, ADV fallback for missing/corrupt values and no project file edits. A selection does not send process or simulator input actions.

BSST-007 runs host build/CTest and Cardputer ADV firmware through fixed ProcessExecution tasks. A per-project reservation prevents concurrent Studio tasks and embedded simulation. Firmware uses the existing offline Docker script with local engine socket, cached ESP-IDF image ID, read-only source, isolated result mount, no network/device/socket/credential mounts, no privilege escalation or automatic pulls. It keeps only the bounded summary line from the actual partition budget check. CTest uses a per-run JUnit result; parsers read only bounded regular files, recognize no external entities, and validate counts and flash arithmetic. Exit status is authoritative; missing metrics are not fabricated. Result directories are removed on completion and only owned tasks terminate on close.

See [ADR 001](adr/001-runtime.md).

BSST-008 uses original CSS artwork informed by the manufacturer Cardputer-ADV frontal reference and the classic Cardputer shape; physical legends, casing and module details remain cosmetic and share the existing 56 key controls. The printed secondary legends do not imply full hardware or modifier emulation.

The ADV preview also includes an experimental local WebGL scene based on the manufacturer's MIT-licensed CAD (see media/cardputer-adv.LICENSE.txt). The deterministic extractor retains the 67,756 assembled triangles, sorted into six solids for materials. The three-dimensional viewport uses the existing live LCD canvas and 56 virtual key controls; the flat preview remains available. The scene uses original vector decals and passive visual connector geometry positioned from CAD cavities. Individual exposed CAD key-cap vertices move during a pointer press; Fn/Aa remain physically depressed in the scene until their simulated held state is released. The original black cap geometry is retained, and the keyboard protocol is unchanged. The underside includes decorative fasteners, recessed inserts and original vector artwork with cutouts at the screw positions. The recessed illustrative interior (board laminate, insulating layer, support volumes and pack) fills gaps without extending outside the official shell. It is not a reconstruction of the manufacturer PCB or an electrical design. The model does not simulate connector electrical behavior or access physical hardware. Orbit input and frame updates render on demand; no external web assets or physical devices are used.

BSST-014 adds the opt-in [energy laboratory](energy-lab.md): the existing child bridge brings a validated BSF4 trailer with the genuine portable power policy, host timings and RAM-only checkpoint. The extension records only a bounded timeline of observed changes; it has no physical power provider or device access.

BSST-015 adds the opt-in [microSD laboratory](storage-lab.md). BSF5 carries a bounded storage trailer from the real manager and RAM card; no physical provider or extra process.

BSST-020 extends that explicit successful-build path to the
[firmware manager](firmware-manager.md). The domain archive validates
bounded ESP32-S3 application images and stores immutable-by-convention
copies and metadata in workspace storage; its VS Code boundary lists,
verifies and explicitly deletes selected records. Build status and archive
status remain independent. No flash or hardware service is added.

BSST-022 replaces the earlier serial OutputChannel with a RAM-only
webview over the unchanged receive-only local transport. Bounded
snapshots are classified by explicit prefixes in domain code; the view
coalesces sends, renders inert text and validates user actions. No
log history, network or device writes. An explicit local export includes
only the shown filtered snapshot. See [serial analyzer](serial-monitor.md).

The visual regression laboratory keeps at most two validated RGB565 snapshots and one change mask in the preview panel. Explicit capture actions use only the trusted local bridge's latest post-boot frame. Printable input invalidates capture eligibility until restart. Closing or changing projects releases snapshots; no host filesystem storage, hardware or network provider is added.
The [test replay](test-replay.md) is a bounded, ACK-paced navigation workload on the existing normal RAM-only bridge. The host owns the fixed sequence and lifecycle; the webview sends only preset or cancellation actions. No input recording or hardware access.

The [ESP-IDF configuration inspector](esp-idf-inspector.md) separates literal source declarations, profile overrides, an optional local generated config, and bounded historical evidence from successful authorized builds. Its script-free view does not evaluate Kconfig or trigger tasks.
