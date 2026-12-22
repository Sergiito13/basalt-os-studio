# Architecture

The extension uses an ordinary VS Code Activity Bar view. `src/extension.ts` is the composition root and owns subscriptions; `core/studioIds.ts` defines stable contribution IDs. `views/projectTree.ts` is the VS Code boundary. `workspace/projectDetection.ts` recognizes repository markers independently of VS Code; `workspace/localMarkers.ts` reads only bounded, fixed-name regular files from opened local roots.

Each folder is shown independently. Detection requires a BasaltOS CMake project declaration and the desktop-debug configure preset from CMakePresets.json. This is recognition, not proof of authenticity or build readiness. Non-local folders, inaccessible markers and unrelated projects are distinguished. Refresh manually or on workspace folder changes. No command execution, recursive discovery, background watchers, telemetry, network calls or hardware access.

Future feature modules will be introduced when implemented: simulator (preview), firmware (build metadata), serial (diagnostic output) and sdk (application development). No empty service stubs or speculative interfaces. Keep VS Code APIs at the boundary, strict domain types, explicit failure states and disposable registration.

See [ADR 001](adr/001-runtime.md).
