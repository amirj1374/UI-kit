import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const kit = '@amirjalili1374/ui-kit/';
for (const name of ['inputs', 'shared', 'loading', 'table', 'forms', 'layout', 'form-tools', 'runtime', 'chat', 'pdf-viewer', 'stepper', 'utils']) {
  assert.ok(import.meta.resolve(kit + name).endsWith(name + '.es.js'), name + ' ESM');
  assert.ok(require.resolve(kit + name).endsWith(name + '.cjs'), name + ' CJS');
}
const pkg = require(kit + 'package.json');
for (const name of Object.values(pkg.exports)) {
  if (name.types) assert.ok(require('node:fs').existsSync(new URL(name.types, import.meta.resolve(kit + 'package.json'))), name.types);
}
const runtime = await import(kit + 'runtime');
assert.equal(typeof runtime.UiKitPlugin.tableClientKey, 'symbol');
assert.equal(typeof runtime.UiKitPlugin.tableReadMessageKey, 'symbol');
const utils = await import(kit + 'utils');
assert.equal(utils.formatNumberWithCommas(12345), '12,345');
assert.equal(require(kit + 'utils').formatNumberWithCommas(12345), '12,345');

const forms = await import(kit + 'form-tools');
assert.equal(forms.normalizeDigits('۲٣'), '23');
assert.equal(forms.isEmptyValue(0), false);
assert.equal(typeof require(kit + 'form-tools').useFormFields, 'function');

const root = await import('@amirjalili1374/ui-kit');
for (const [entry, names] of Object.entries({
  inputs: ['MoneyInput', 'ShamsiDatePicker'],
  shared: ['AppStatusBadge', 'AppFilePreview'],
  loading: ['Loading'],
  chat: ['UiChatShell'],
  'pdf-viewer': ['PdfViewer'],
  stepper: ['AppStepper']
})) {
  const standalone = await import(kit + entry);
  for (const name of names) {
    assert.ok(root[name], name + ' missing from root');
    assert.equal(standalone[name], root[name], name + ' identity');
  }
}
