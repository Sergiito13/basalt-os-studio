# BSST-010 / BSST-022 — Read-only USB serial and analyzer

In a trusted local VS Code window, open **DEVICE → Open serial analyzer**.
The analyzer opens with no session and never enumerates ports itself.
Use **Start synthetic demo** to inspect labelled synthetic boot, warning,
error, info and unclassified lines without connecting a device. For
your Cardputer ADV on Windows, explicitly choose **Connect USB serial
(read-only)**, select the intended COM port at 115200 baud / 8N1, and
observe the incoming data. The sidebar commands remain available.

The existing native Windows SerialPort transport uses a fixed local
PowerShell program, with no writes to the device and no automatic
input, flashing, terminal commands, network access or packages. DTR/RTS
are disabled, but opening a physical serial port can still have
device-specific electrical side effects. No hardware testing is claimed.

The analyzer retains a 16,384 UTF-16-character tail in process RAM, with
at most 256 displayed rows and 1,024 characters per row. Split UTF-8 is
decoded incrementally. Nonprinting controls are stripped; no ANSI
interpretation, markup execution or clickable device-supplied links.
A cut leading row, incomplete final row or shortened overlong row is
labelled partial rather than classified as a severity. Empty line separators are omitted. The dashboard
counts only retained nonempty rows, not unseen earlier records. Host rendering
is coalesced, at most one outbound frame; hidden panels do not receive
snapshots. No polling of COM begins without explicit connection.

Classification is conservative: uppercase ESP-IDF severity prefix with
timestamp/tag, explicit uppercase bracket/colon labels and literal boot
markers. A bare word such as "error" in a message does not imply failure.
Boot is a category, not an inferred severity; explicit error or warning
prefixes take priority. Search is literal and case-insensitive, bounded
to 128 characters. Filters and search affect shown rows, not the retained
counts.

Unlike the earlier OutputChannel monitor, serial text is **not written
to VS Code output logs or persisted**. No telemetry or automatic
exports. Disconnect stops the transport, keeping the bounded last view
available in RAM for inspection. Clear discards the buffer; reconnect
starts a fresh buffer. Closing the analyzer, changing workspace or
disposing the extension disconnects its own transport and discards data.
Selecting synthetic demo replaces the old view and never enumerates ports.

**Export shown lines (.txt)** writes only the last delivered filtered view
with source/categories and truncation markers, after an explicit warning
and local save dialog. Review the visible text because a live log can
contain secrets. Export refuses existing files, remote URIs and closed
or cleared sessions. No timestamps, paths or port names are added to
the export. The file is the user's explicit local copy; there is no
automatic history. Demo output is labelled synthetic.

Physical serial remains local Windows only. The first hardware test
must confirm the firmware exposes the expected serial output and baud
rate; no physical port is opened in automated tests.
