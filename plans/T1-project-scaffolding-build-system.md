# T1 — Project Scaffolding & Build System

## Context

Setting up the foundational tooling for `browser-signal-sdk`. The SDK must be deliverable two ways (per product spec):
1. **CDN script tag** — a single minified IIFE bundle PAs embed with a 4-5 line snippet
2. **Bundled into PA's own SDK** — an ESM/CJS package PAs import into their build pipeline

This task produces no functional SDK code — just the scaffolding that makes T2–T8 possible.

---

## Key Decisions

### Build tool: esbuild
- Handles TypeScript natively (no separate transpile step for JS bundles)
- Produces IIFE, ESM, and CJS outputs with minimal config
- Significantly faster than rollup/webpack for iteration
- Type declarations (`.d.ts`) still require `tsc --emitDeclarationOnly` as a separate step — esbuild doesn't emit them

### TypeScript: strict mode
- Payments-adjacent SDK — strict types catch bugs early
- Target: `ES2019`, lib `DOM` (browser-only, no Node built-ins)
- Output declarations alongside ESM build for PA consumers who import via npm

### ESLint: v9 flat config (`eslint.config.js`)
- `@typescript-eslint` plugin for TS-aware linting
- No formatting rules — keep it focused on correctness

### Browser targets
- Modern browsers, last 2 years (covers the merchant checkout use-case)
- esbuild target: `chrome80,firefox80,safari13,edge80`

### Dependency versioning
- All devDependencies pinned to exact versions — no `^` or `~` ranges

---

## Directory Structure After T1

```
browser-signal-sdk/
├── src/
│   └── index.ts          # minimal stub (T2 fills this in)
├── dist/                 # gitignored build output
├── build.js              # esbuild build script (produces all 3 formats)
├── tsconfig.json
├── eslint.config.js
├── .gitignore
├── package.json          # updated
└── tasks.md
```

---

## Files Created / Modified

| File | Action |
|------|--------|
| `.gitignore` | Created — ignores `node_modules/`, `dist/` |
| `tsconfig.json` | Created — strict TS, ES2019 target, DOM lib, emitDeclarationOnly |
| `build.js` | Created — esbuild script producing IIFE, ESM, CJS + `tsc` for `.d.ts` |
| `eslint.config.js` | Created — v9 flat config, `@typescript-eslint/recommended` |
| `src/index.ts` | Created — minimal stub |
| `package.json` | Updated — `main`/`module`/`browser`/`types` fields, scripts, pinned devDependencies |

### devDependencies (pinned)
```json
{
  "@typescript-eslint/eslint-plugin": "8.58.2",
  "@typescript-eslint/parser": "8.58.2",
  "esbuild": "0.25.12",
  "eslint": "9.39.4",
  "typescript": "5.9.3"
}
```

### Build outputs
| Output | Path | Purpose |
|--------|------|---------|
| IIFE minified | `dist/browser-signal-sdk.min.js` | CDN delivery, `window.ZovenSDK` global |
| ESM | `dist/esm/index.js` | PA npm import |
| CJS | `dist/cjs/index.js` | Testing / Node tooling |
| Type declarations | `dist/types/index.d.ts` | TypeScript consumers |

---

## Verification

1. `npm install` — installs all devDependencies
2. `npm run build` — all four dist outputs produced
3. `npm run type-check` — no errors
4. `npm run lint` — no errors
