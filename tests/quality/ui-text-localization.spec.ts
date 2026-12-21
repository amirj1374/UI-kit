import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultMessages } from '@/platform/defaults';
import { createUiKit } from '@/platform/uiKit';

// UI Kit is generic: user-facing text comes from the `ui.t()` catalog (src/platform/defaults.ts),
// which consumers can override per locale. Hard-coded Persian in generic components would ignore
// the consumer's locale. Customizer components keep their own documented `language` prop
// contract (paired fa/en label maps), so they are listed explicitly.
const SRC = path.resolve(__dirname, '../../src');
const SCANNED = ['components', 'composables', 'directives'];
const OWN_LANGUAGE_CONTRACT = new Set([
  'components/layout/AppCustomizer.vue',
  'components/layout/AppCustomizerControls.vue',
  'components/layout/AppCustomizerPanel.vue',
  'components/layout/AppCustomizerSubmit.vue'
]);
const ARABIC_SCRIPT = /[؀-ۿ]/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|vue)$/.test(entry) && !/\.spec\.ts$/.test(entry) ? [full] : [];
  });
}

/** Lines of code with comments removed (line, block and HTML comments). */
function codeLines(source: string): string[] {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|[^:'"`])\/\/.*$/, '$1'));
}

describe('generic UI Kit text is localized', () => {
  it('generic components and composables contain no hard-coded Persian text', () => {
    const offenders = SCANNED.flatMap((dir) => sourceFiles(path.join(SRC, dir)))
      .map((file) => path.relative(SRC, file).replace(/\\/g, '/'))
      .filter((file) => !OWN_LANGUAGE_CONTRACT.has(file))
      .flatMap((file) =>
        codeLines(readFileSync(path.join(SRC, file), 'utf8'))
          .map((line) => line.trim())
          .filter((text) => ARABIC_SCRIPT.test(text))
          .map((text) => `${file}: ${text}`)
      );
    expect(offenders).toEqual([]);
  });

  it('the fa-IR and en-US catalogs define the same keys with the same placeholders', () => {
    const fa = defaultMessages['fa-IR'];
    const en = defaultMessages['en-US'];
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
    const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(en[key].trim(), `en-US ${key}`).not.toBe('');
      expect(fa[key].trim(), `fa-IR ${key}`).not.toBe('');
      expect(placeholders(fa[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
    }
  });

  it('resolves messages per locale, interpolates parameters and honours consumer overrides', () => {
    expect(createUiKit().t('itemsDeleted', { count: 3 })).toBe('3 آیتم با موفقیت حذف شد.');
    expect(createUiKit({ locale: 'en-US' }).t('pageOf', { page: 2, total: 5 })).toBe('Page 2 of 5');
    const kit = createUiKit({ locale: 'en-US', messages: { 'en-US': { exportFailed: 'Report could not be created.' } } });
    expect(kit.t('exportFailed')).toBe('Report could not be created.');
  });
});
