import { staticGraph } from './static-graph.mjs';
import { auditCss } from './css-audit.mjs';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const cssBudget = 22000;
function check(name, bytes, limit, warning = 0.95) {
  console.log(name, bytes, 'gzip bytes, budget', limit);
  if (bytes >= limit * warning) {
    const threshold = bytes >= limit * 0.95 ? 95 : warning * 100;
    console.warn(name, '>=' + threshold + '%, remaining bytes', limit - bytes);
  }
  if (bytes > limit) process.exitCode = 1;
}

const scanner = new globalThis.Bun.Transpiler({ loader: 'js' });
const graph = (entries) =>
  staticGraph(
    entries,
    (file) => readFileSync('dist/' + file, 'utf8'),
    (s) => scanner.scanImports(s)
  );
const root = graph(['ui-kit.es.js']);
const runtime = graph(['runtime.es.js']);
// Retain the single-stream baseline and also gate actual per-file compression.
check('Root static JS, single stream', gzipSync(root.joined).length, 90000);
check('Root static JS, separate files', root.bytes, 95000);
check('Runtime', runtime.bytes, 10000);
for (const [name, budget] of [
  ['inputs', 18000],
  ['shared', 16000],
  ['loading', 13000],
  ['layout', 30000],
  ['forms', 15000],
  ['table', 40000],
  ['chat', 6000],
  ['pdf-viewer', 11000],
  ['stepper', 2100],
  ['form-tools', 1500],
  ['utils', 2200]
]) {
  check(name, graph([name + '.es.js']).bytes, budget);
}
if (/markdown-it|highlight\.js|xlsx|pdf-viewer-container|app-stepper-root|ui-chat-|vue3-lottie|lottie-web/.test(runtime.joined)) {
  throw new Error('Optional feature imported by UI Kit runtime');
}
// Check dynamic edges too: merely parsing the full player triggers the eval advisory.
for (const name of ['inputs', 'shared', 'layout', 'forms', 'table', 'runtime']) {
  const entry = graph([name + '.es.js']);
  if (/vue3-lottie|lottie-web/.test(entry.joined) || entry.files.has('ui-kit.es.js')) {
    throw new Error('Unexpected root or animation dependency in ' + name);
  }
}
const lightPlayer = 'lottie-web/build/player/lottie_light';
const loadingImports = [...graph(['loading.es.js']).files].flatMap((file) => scanner.scanImports(readFileSync('dist/' + file, 'utf8')));
if (
  !loadingImports.some((d) => d.kind === 'dynamic-import' && d.path === lightPlayer) ||
  loadingImports.some((d) => /^(vue3-lottie|lottie-web)(\/|$)/.test(d.path) && (d.path !== lightPlayer || d.kind !== 'dynamic-import'))
) {
  throw new Error('Loading must only import the light SVG player on demand');
}
const dynamic = [...root.files]
  .flatMap((file) => scanner.scanImports(readFileSync('dist/' + file, 'utf8')))
  .filter((d) => d.kind === 'dynamic-import')
  .map((d) => d.path);
const writer = dynamic.find((p) => p.startsWith('./writeWorkbook-'));
if (!writer || !dynamic.includes('xlsx') || root.files.has(writer.slice(2))) throw new Error('Excel must stay on demand');
check('Excel writer', graph([writer.slice(2)]).bytes, 2000);
check(
  'All library JS including on-demand code',
  graph([
    'ui-kit.es.js',
    'chat.es.js',
    'pdf-viewer.es.js',
    'stepper.es.js',
    'runtime.es.js',
    'utils.es.js',
    'form-tools.es.js',
    'layout.es.js',
    'forms.es.js',
    'table.es.js',
    writer.slice(2)
  ]).bytes,
  97000
);

const css = readFileSync('dist/style.css', 'utf8');
const { sizes, duplicates } = auditCss(css);
const gzip = gzipSync(css).length;
console.log('CSS raw bytes', Buffer.byteLength(css), 'gzip headroom', cssBudget - gzip);
check('dist/style.css', gzip, cssBudget, 0.9);
console.log('Approximate CSS families (isolated gzip sizes are not additive)');
for (const { label, raw, gzip } of sizes) console.log(label, raw, 'raw', gzip, 'gzip');
if (process.argv[2]) console.log('CSS gzip delta vs baseline', gzip - gzipSync(readFileSync(process.argv[2])).length);
if (duplicates.length) throw new Error('Duplicate CSS blocks: ' + duplicates.join(', '));

// Core is the initial payload. Keep the compatibility file under its original independent limit.
let combined = 0;
for (const [file, limit] of [
  ['dist/core.css', 19800],
  ['dist/styles/chat.css', 2700],
  ['dist/styles/pdf-viewer.css', 900],
  ['dist/styles/stepper.css', 1200]
]) {
  const part = readFileSync(file, 'utf8');
  if (file === 'dist/core.css' && /\.(ui-chat-|pdf-viewer-|app-stepper-)/.test(part)) throw new Error('Optional CSS leaked into core');
  const bytes = gzipSync(part).length;
  combined += bytes;
  console.log(file, bytes, 'gzip bytes, budget', limit);
  if (!part.trim() || bytes > limit) process.exitCode = 1;
}
console.log('All modular CSS', combined, 'gzip bytes, budget', 24000);
if (combined > 24000) process.exitCode = 1;

for (const entry of ['layout', 'forms']) {
  if (graph([entry + '.es.js']).joined.includes('formOwnsSubmit')) throw new Error('AtlasTable loaded by ' + entry);
}
const shell = readFileSync('dist/shell.css', 'utf8');
const tableStyles = readFileSync('dist/styles/table.css', 'utf8');
if (shell.includes('.data-table-container .v-table') || !tableStyles.includes('.data-table-settings-button'))
  throw new Error('Table CSS partition failed');
check('Shell CSS', gzipSync(shell).length, 18500);
check('Table CSS', gzipSync(tableStyles).length, 6500);

for (const css of [shell, readFileSync('dist/core.css', 'utf8')]) {
  const palette = css.match(/\.surface-premium-executive\[class\*=v-theme--Dark\]\{[^}]+\}/g);
  if (palette?.length !== 1 || !palette[0].includes('color:#b5c2d2') || !palette[0].includes('background:#182333')) {
    throw new Error('Unexpected dark executive palette or duplicate root styles');
  }
}
