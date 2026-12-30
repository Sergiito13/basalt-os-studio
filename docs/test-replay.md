# Simulator test replay

Open the existing embedded simulator, press **Start**, unlock the public
RAM-only demo manually and return to the launcher. Expand **Test replay**.
Choose Down / up ×3 or Right / left ×3. The controls send only six fixed
navigation key codes to the existing local bridge, never OS keyboard events.
No typing, PINs, commands, recording, arbitrary sequences, files, hardware,
serial or network are involved. The test only counts acknowledged native
frames; it does not assert what screen was rendered or physical performance.

Each next request waits for the previous frame and the existing 250 ms poll.
A slow response postpones the next step rather than queueing inputs. The
five-second protocol timeout still applies. Manual keyboard or fault input,
cancel, hiding/closing the preview, stopping, restarting or a bridge error
ends the remaining sequence. A sent request cannot be undone. Progress counts
only acknowledged inputs before cancellation and is reset in a fresh session.
Normal diagnostics mode with a ready, fault-free snapshot is required; other
laboratories and legacy bridges are excluded. Results are not persisted.
