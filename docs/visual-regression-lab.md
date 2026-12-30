# Visual regression laboratory

Open the embedded simulator in a trusted recognized project. Expand **Visual
regression laboratory**. Start the RAM-only demo and wait for boot to finish.
Navigate using arrows, Enter, Escape or function keys. Select **Set baseline**
on the screen to protect. Select **Capture current** after navigation, or stop
the simulator, rebuild the bridge and restart it in the same project before
returning to the same screen. The panel retains the baseline across stops and
restarts; closing it, changing projects or clicking **Clear snapshots** removes
the captures. A new baseline replaces both old snapshots. Nothing is written
to disk, exported, logged or sent over the network.

The extension compares the exact 32,400 little-endian RGB565 pixel values,
not screenshots of the Cardputer case or CSS renderer. The two native captures
are displayed alongside a binary difference mask (orange changed, black
unchanged), with exact count and percentage. A different clock, cursor,
selection, or screen is a real difference, not necessarily a regression.
Use the same simulator configuration and navigation on both versions.
No automated pass threshold, image rescaling, anti-aliasing or comparison of
physical display colors is implied.

Only explicitly selected snapshots from the isolated demo bridge are compared.
Starting a session enables captures after boot, and any printable key disables
further captures until a fresh demo. Nothing records keystrokes or captures
typed text. The bridge itself is a RAM-only demo with no real owner credentials,
host files or hardware; no physical validation is inferred. Two RGB565 captures
and one bounded mask occupy at most 194,400 decoded bytes (259,200 base64
characters), plus fixed-size temporary buffers when comparing. No unbounded
history, new dependencies or filesystem permissions are needed.
