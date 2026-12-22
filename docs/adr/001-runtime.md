# ADR 001 — Compile directly with TypeScript

Accepted for BSST-001. A desktop extension with no runtime dependencies needs one CommonJS entry point. Compile with tsc and package only the emitted module and required metadata. This avoids bundler complexity. Revisit packaging and the VSIX allowlist before adding runtime dependencies. Keep VS Code APIs aligned with the declared minimum.
