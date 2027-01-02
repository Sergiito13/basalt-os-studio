# SDK pin compatibility

Studio reads `firmware/cardputer-adv/sdk-pin.json` from an explicitly trusted
and recognized local BasaltOS workspace. The file is a strict, bounded JSON
manifest (4096 bytes maximum, UTF-8, no duplicate or unknown keys):

- `schemaVersion`: integer `1`.
- `version`: stable ESP-IDF `5.5.N` patch version.
- `repository`: exactly `espressif/idf` (official Docker Hub repository).
- `indexDigest`: lower-case `sha256:` plus 64 hexadecimal digits.
- `linuxAmd64Digest`: distinct lower-case SHA-256 platform manifest digest.

The declared version must match the explicit `ESP_IDF_VERSION` compile-time
guard in the fixed `firmware/cardputer-adv/main/main.cpp` file. No script is
executed or YAML interpreted to read a manifest. Missing/malformed, linked or
oversized declarations fail closed. For an older checkout with no manifest,
Studio recognizes **only** the exact historical 5.5.4 digest declaration in
`.github/workflows/cardputer-adv.yml`, its literal offline Docker commands,
and the matching C++ version guard. It never falls back from an invalid
manifest or a mutable tag.

Verified release pins:

| SDK              | OCI index digest                                                          | Linux/amd64 manifest digest                                               |
| ---------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 5.5.4 historical | `sha256:b9f2d6ea1c19e0c9f7959bdb74a9e3c775642f9d0f3b841937c5fa3363db892b` | N/D; index only                                                           |
| 5.5.7            | `sha256:aa17bee083eb2dddc80b9e42303da1b37c2339cec539fcb38ebf32c5c3e5cafe` | `sha256:0c586ef0d297a8f38ff30a7e43916173599c185733d1300c32fe4ed3d2078e6b` |

See the [official ESP-IDF v5.5.7 release](https://github.com/espressif/esp-idf/releases/tag/v5.5.7),
[Docker Hub linux/amd64 image manifest](https://hub.docker.com/layers/espressif/idf/v5.5.7/images/sha256-0c586ef0d297a8f38ff30a7e43916173599c185733d1300c32fe4ed3d2078e6b)
and earlier BasaltOS [5.5.4 CI evidence](https://github.com/Sergiito13/basalt-os/actions/runs/51335990243).
Future stable 5.5 patch releases after 5.5.7 can use a reviewed project lock
without changing Studio; their exact index digest must be cached locally.
Studio does not claim independent registry verification for future locks and
will not substitute their unverified platform manifest if the index is absent.

The Docker CLI is located on the absolute local PATH outside the workspace.
Studio inspects exactly `espressif/idf@sha256:…` at the local Docker endpoint;
for 5.5.7 only, the independently verified platform digest is an alternative
if the index reference is unavailable. It reads only ID, OS, architecture and
repository digests, requires the requested official digest and Linux/amd64,
and executes the observed local image ID. A mismatched response is rejected,
not retried under another reference. It never pulls, starts an engine, queries
a registry or mounts a Docker socket. Existing read-only checkout, isolated
result directory, no network, `--pull=never`, low resource limits, capability
drop and project process reservation remain in force. There is no proof of
protection against external modifications by a trusted local user between
preflight and process launch; the declaration is revalidated before launch,
and the real firmware build enforces its exact SDK version.

Setup distinguishes the declared SDK and observed cached image identity and
platform. The actual compiled SDK version is N/D before compiling; no
container is started to guess it. The configuration inspector shows both
new security options (compiler stack protection and DNS host address limit),
recognizes the explicit BLE profile switch, and does not assign a modern SDK
version to historical configuration evidence. Old firmware archives are not
rewritten. Missing local image or Docker CLI remains unavailable; acquire
and approve the required image separately if desired.

Local unit tests use inert fixtures/mocked Docker inspection; the real
ESP-IDF compilation, physical card and platform image storage are not tested
by those fixtures. See the separate BasaltOS firmware CI.
