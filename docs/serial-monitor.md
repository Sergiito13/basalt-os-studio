# BSST-010 · Read-only USB serial monitor

On a trusted, local Windows VS Code session, open a BasaltOS project.
Connect Cardputer ADV using USB, identify its COM port and choose
**Device → Connect USB serial (read-only)**. The port selection is explicit
and never runs in the background. The monitor opens only the selected COM
port, at 115200 baud, 8N1. The native VS Code Output channel shows status and
incoming text; the last 16 KiB characters remain in process memory. Binary
or nonprinting controls are not interpreted. **Disconnect USB serial** closes
the connection; extension disposal also closes its own transport.

The native Windows SerialPort transport uses a fixed local PowerShell
program, with no writes to the device and no automatic input, flashing,
terminal, network access or external packages. DTR/RTS are disabled, but
opening a physical serial port can still have device-specific electrical
side effects. No hardware testing is claimed; transport lifecycle, parsing,
buffer limits and disconnection are tested against explicitly simulated
processes. Linux/macOS and remote VS Code workspaces are not supported.

The first physical test must confirm the Cardputer firmware actually exposes
the expected UART/USB serial output and baud rate. No port is opened
automatically or for testing.
