# Architecture

VS Code loads dist/extension.js from src/extension.ts. Activation deliberately allocates nothing. There is no shutdown resource to release. Future registrations belong in context.subscriptions.

Apply Clean Code with descriptive names and small cohesive modules. Use SOLID to separate responsibilities and keep dependencies pointing toward editor-independent logic. Prefer composition. Inject a narrow interface only when an actual boundary needs substitution. DRY applies to repeated knowledge, KISS and YAGNI rule out speculative services.

Narrow unknown input before use. Prefer discriminated unions for expected failures, preserve causes for unexpected errors and surface sanitized feedback once at the editor boundary. See [ADR 001](adr/001-runtime.md).
