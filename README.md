# TapeForge — X Layer TapeOut DeWEB Verifier, Purity Auditor & 24KB Chunk Studio

> **Built for the X Layer TapeOut Accelerate Hackathon** (`web3.okx.com`) · Chain ID `196` (`X Layer Mainnet`) · Zero external dependencies · Self-audited `100/100` TapeKit SPEC §8 100%-On-Chain Pure static bundle (`8 files`, `92,390 bytes`, `8 chunks`, `~0.002058 OKB`).
>
> **Live Demo**: <https://17291856.github.io/xlayer-tapeforge/> · **GitHub Repo**: <https://github.com/17291856/xlayer-tapeforge> · **Demo Video**: <https://youtu.be/oQ77B4S_tpc>

![TapeForge Live X Layer DeWEB Inspector](docs/screenshots/01-live-xlayer-inspector.png)

## Why TapeForge?

The TapeOut protocol brings permanently hosted, zero-server **DeWEB** websites directly onto **X Layer (`chainId: 196`)**, backed by immutable ERC-6551 circuit containers and `SiteRegistry` storage chunks. However, builders publishing onto X Layer face three recurring operational gaps:

1. **Silent "100% On-Chain Badge" failures**: A single Google Font, unpkg CDN script, external CSS `url()`, `<meta http-equiv="refresh">`, or macOS NFD filename breaks TapeKit SPEC §8 purity guarantees only *after* a developer has already spent gas deploying chunks.
2. **Opaque 24,000-byte `SiteRegistry` chunk planning**: Files larger than `24,000` bytes must be hashed with SHA-256 and deterministically split across `putFile(...)` + sequential `appendChunk(..., expectIndex)` calls.
3. **Trustless Proof-of-Data verification**: Users and judges need a fast way to confirm that an on-chain `.tape` site resolves identically across independent X Layer RPC operators (`OKX` + `dRPC`), matches pinned ERC-1967 implementations, and hashes byte-for-byte against its declared on-chain `SHA-256`.

**TapeForge** solves all three in a lightweight web studio + zero-dependency Node.js CLI — and is itself written with **0 external URLs** in HTML/CSS so TapeForge can be deployed both on standard static hosts (GitHub Pages / Render) *and* directly into an X Layer TapeOut container.

![SPEC §8 Purity Audit and 24KB Chunk Lab](docs/screenshots/02-purity-chunk-auditor.png)

## Verified X Layer Mainnet Integration

| Component | Live X Layer Address (`chainId: 196`) | How TapeForge Uses It |
|---|---|---|
| **Processor Factory** | `0x1f09daefa827f02cbb40967cc91b259763760761` | Queries `cpuCount()` (`486+`), browses `cpuAt(i)` + `name()` directory |
| **Container Opener** | `0x536add8f30f03b69f6fbf29d425a816a0dc50106` | Resolves deterministic `accountOf(cpu, tokenId)` & `isOpened()` |
| **SiteRegistry (UUPS)** | `0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6` | Pins ERC-1967 impl (`0xa85c...a45f`), fetches `fileInfo`/`read`/`readRange`, encodes `putFile`, `appendChunk`, `setFallback` |
| **DomainBinding (UUPS)** | `0x68809fd2fb343aa57d0aeb7f33defe477c9666f9` | Pins ERC-1967 impl (`0x5ebf...47df`), queries `isContainerLive` / `monthlyFee`, encodes `bind()` |

Live X Layer `.tape` sites verified during live smoke testing:
- `1.2.2.tape` (`Xehemoth`, container `0xfe3218367d05c32654cf9b60c82c39c2bef448f2`, `2` files, `live: true`, `pureOnChain: true`)
- `2.2.0.tape` (`OnlyTestXLayer`, container `0x25b20d3ea6b207506340eab2eb0f45edc800f6b3`, `1` file, `live: true`, `pureOnChain: true`)
- `1.2.0.tape` (`OnlyTestXLayer`, container `0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab`, `1` file, `live: false`, `pureOnChain: true`)

![SiteRegistry Calldata Queue & CLI](docs/screenshots/03-publish-calldata-studio.png)

## Quick Start (Zero `npm install` Needed)

Requires **Node.js >= 20** (tested on Node `v24.21.0`). No external dependencies.

```bash
# Start the local studio (http://127.0.0.1:4196)
npm start

# Run automated unit, Keccak-256 selector, ABI, purity, and self-audit tests (8/8 pass)
npm test

# Run live X Layer Mainnet verification smoke suite
npm run smoke
```

### Zero-Dependency CLI

```bash
# Inspect & byte-for-byte SHA-256 verify any X Layer DeWEB site
node bin/tapeforge.mjs inspect 1.2.2.tape

# Audit a static folder against TapeKit SPEC §8 + compute 24KB chunks & OKB gas
node bin/tapeforge.mjs audit ./public

# Export deterministic SiteRegistry putFile/appendChunk transaction queue JSON
node bin/tapeforge.mjs plan ./public --container 0xfe3218367d05c32654cf9b60c82c39c2bef448f2 --fallback index.html --out tapeforge-plan.json
```

## Business, Adoption & Sustainability Model

- **Target Users**: Developers building DeWEB frontends, tools, games, and documentation on X Layer TapeOut, plus protocol reviewers and DAO operators needing deterministic pre-deployment verification.
- **Customer Acquisition**:
  1. Direct integration as a free CI pre-flight check (`npx` / `node bin/tapeforge.mjs audit ./dist`) exiting non-zero on SPEC §8 violations before gas is spent.
  2. Open-source MIT toolkit (`public/js/*` runs standalone in any static browser tab or directly inside a TapeOut `.tape` container).
- **Revenue & Sustainability**:
  - Core verifier, purity auditor, and CLI remain 100% free open-source public goods.
  - Sustainable monetization via hosted team CI/batch deployment orchestration (multi-chunk transaction relayer with automatic retry + container activation renewals) and audited DeWEB badge attestations for commercial dApps migrating frontends onto X Layer.

## License

MIT
