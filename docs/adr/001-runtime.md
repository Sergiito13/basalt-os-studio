# ADR 001 - Compile directly with TypeScript

Accepted for BSST-001, extended for BSST-002. A desktop extension with no runtime dependencies compiles to CommonJS modules with tsc. Package only explicitly inspected emitted modules, the sidebar icon and required metadata. This avoids bundler complexity. Update the VSIX allowlist with new runtime files. Keep VS Code APIs aligned with the declared minimum.
