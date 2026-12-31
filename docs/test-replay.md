# Simulator test replay and sequence editor

Open the embedded simulator, press **Start**, unlock the public
RAM-only demo manually and return to the launcher. Expand **Test replay**.

- Presets: Down / up x3 or Right / left x3.
- Sequence editor: add Up, Down, Left or Right using the direction buttons,
  up to 24 steps. **Undo last** removes one step; **Clear draft** resets the
  draft, not the saved route. **Run route** replays the current draft.
- **Save route** explicitly replaces the one saved route for the current
  VS Code workspace. **Restore saved** replaces the draft with that route.
  The saved route also loads when a fresh panel opens. No run auto-starts.
  Only a version marker and 1–24 allowlisted direction codes are held in
  local workspaceState. No names, PINs, text, file paths, input history,
  frame images, results or device information are stored. No network sync.

The host validates the complete route and persisted data again; invalid,
oversized and empty routes cannot be saved or run. The runner receives a
copy, so editing cannot change the active route. The editor sends only
direction keys, never OS keyboard events, confirmation, deletion,
arbitrary commands, hardware or serial operations.

Each next request waits for the previous frame and the existing 250 ms poll.
A slow response postpones the next step rather than queueing inputs. The
five-second protocol timeout still applies. Manual keyboard or fault input,
cancel, hiding/closing the preview, stopping, restarting or a bridge error
ends the remaining sequence. A sent request cannot be undone. Progress counts
only acknowledged inputs before cancellation and is reset in a fresh session.
Normal diagnostics mode with a ready, fault-free snapshot is required; other
laboratories and legacy bridges are excluded. ACK counts are not assertions
of screen contents, success of a workflow or physical hardware performance.
