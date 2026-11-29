# CENC parser source and scope

`internal/cenc/layout.go` and its deterministic tests are copied from this project owner’s `xiaobei206/beixiaoguo-CF/edge-cenc/cenc` implementation. The original Go parser is itself documented as a port of the project’s Android CENC implementation.

The current scope is progressive MP4 with the `cenc` AES-CTR protection scheme and the sample layouts represented by the native tests. This is not HLS/DASH support and is not a claim that every upstream stream is supported.

`cmd/cenc-wasm` exposes a small Go/WASM bridge. The browser-side runtime is loaded only after a user clicks the explicit self-test control. A successful runtime ping proves only that the WASM module starts and exposes its API; it does not prove that a real episode key, media layout, decryption, or playback is correct.

Never log or export a real content key. Keep byte-range fetch callbacks session-scoped and use bounded, exact-length Range reads.
