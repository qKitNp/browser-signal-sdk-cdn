const esbuild = require('esbuild');
const { execSync } = require('child_process');

const watch = process.argv.includes('--watch');

const sharedOptions = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  target: ['chrome80', 'firefox80', 'safari13', 'edge80'],
};

async function build() {
  // IIFE bundle for CDN delivery.
  // Keep module exports on a separate global to avoid clobbering
  // `window.ZovenSDK`, which should hold the initialized instance.
  await esbuild.build({
    ...sharedOptions,
    format: 'iife',
    globalName: '__ZovenSDKModule',
    outfile: 'dist/browser-signal-sdk.min.js',
    minify: true,
  });

  // ESM bundle for PAs who import via npm
  await esbuild.build({
    ...sharedOptions,
    format: 'esm',
    outfile: 'dist/esm/index.js',
  });

  // CJS bundle for testing / Node-based tooling
  await esbuild.build({
    ...sharedOptions,
    format: 'cjs',
    outfile: 'dist/cjs/index.js',
  });

  // TypeScript declarations
  execSync('npx tsc --emitDeclarationOnly', { stdio: 'inherit' });

  console.log('Build complete.');
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
