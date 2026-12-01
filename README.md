# MCP TypeScript schema compatibility inspector

Inspect the tool definitions in a bundled synthetic MCP fixture and compare their input shapes with a local allowlist manifest. The CLI uses the SDK's modern protocol 2026-07-28 with an injected, in-process transport. Its fixture accepts only discovery and list operations. No discovered tools execute, and the example opens no network connection or listener.

## Setup and run

Use Node.js 24, npm, and Git. Clone the public SDK into a separate directory, then check out commit 39ae8e6192cf43273aaaf2de4169dfa9f7216e28. From this repository root, provision the dependencies. Replace the sample SDK path with the full path to that checkout.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run setup:sdk -- /path/to/typescript-sdk
npm run check
npm run inspect -- matching manifest.json
npm run inspect -- incompatible manifest.json
```

The install step fetches public npm packages. Setup verifies the SDK checkout's origin and commit, then reads its committed source into local node_modules. The SDK license is copied byte-for-byte beside each provisioned component. On subsequent runs, use a fresh npm ci to reprovision. The check command runs strict TypeScript checking and the tests with a small execution environment, telemetry disabled, and network and listener APIs blocked in the test process.

## Reading the result

CLI output is JSON, sorted by tool name. The matching fixture reports both tools as compatible and exits 0. The incompatible fixture exits 1 if any shape is incompatible or unsupported. Invalid input or discovery failure exits 2 with a fixed diagnostic.

Compatibility means exact equality within this study's request-schema subset. Both sides specify an object with additionalProperties set to false. Property names, string or number types, and required-name sets must match. Property order, required-name order and string annotations do not affect comparison. A missing or unknown tool is incompatible. Unsupported keywords, primitive types, unions, arrays, constraints, nested shapes and references return unsupported-schema.

## License and dependency provenance

The study uses Apache-2.0. See LICENSE for its terms and LICENSES.md for npm dependency declarations.

The [MCP TypeScript SDK reference commit](https://github.com/modelcontextprotocol/typescript-sdk/commit/39ae8e6192cf43273aaaf2de4169dfa9f7216e28) supplies core, client and server 2.4.0 and core-internal 2.0.5. The setup uses those exact source blobs. The [SDK's pinned license](https://github.com/modelcontextprotocol/typescript-sdk/blob/39ae8e6192cf43273aaaf2de4169dfa9f7216e28/LICENSE) describes its MIT-to-Apache-2.0 transition and documentation terms. This repository contains the study and obtains dependencies during local setup.
