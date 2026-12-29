import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const kit = '@amirjalili1374/ui-kit/';
for (const name of ['runtime', 'chat', 'pdf-viewer', 'stepper', 'utils']) {
  assert.ok(import.meta.resolve(kit + name).endsWith(name + '.es.js'), name + ' ESM');
  assert.ok(require.resolve(kit + name).endsWith(name + '.cjs'), name + ' CJS');
}
const runtime = await import(kit + 'runtime');
assert.equal(typeof runtime.UiKitPlugin.tableClientKey, 'symbol');
const utils = await import(kit + 'utils');
assert.equal(utils.formatNumberWithCommas(12345), '12,345');
assert.equal(require(kit + 'utils').formatNumberWithCommas(12345), '12,345');
