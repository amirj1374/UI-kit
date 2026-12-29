import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { auditCss } from '../../scripts/css-audit.mjs';
import { compile } from 'sass';
import postcss from 'postcss';

describe('CSS budget audit', () => {
  it('reports exact repeated rules and media blocks, without merging different contexts', () => {
    const rule = '.app-stepper-actions{gap:10px}';
    const media = '@media (width<=600px){' + rule + '}';
    const other = '@media (width<=959px){' + rule + '}';
    const css = rule + media + other + rule + media;
    const { duplicates, sizes } = auditCss(css);
    expect(duplicates).toEqual([rule, media]);
    expect(sizes).toEqual([{ label: 'Stepper', raw: css.length, gzip: expect.any(Number) }]);
  });

  it('keeps distinct declarations and measures UTF-8 bytes', () => {
    const css = '.a{content:"الف"}.a{content:"ب"}';
    const { duplicates, sizes } = auditCss(css);
    expect(duplicates).toEqual([]);
    expect(sizes[0].raw).toBe(Buffer.byteLength(css));
  });

  it('preserves keyboard focus, spinner animation and reduced motion for both controls', () => {
    const root = postcss.parse(compile('src/scss/foundation/_tokens.scss').css);
    function properties(selector, reduced = false) {
      const result = {};
      root.walkRules((rule) => {
        if (!rule.selectors.includes(selector)) return;
        if (reduced ? rule.parent.params !== '(prefers-reduced-motion: reduce)' : rule.parent.type !== 'root') return;
        rule.walkDecls((decl) => {
          result[decl.prop] = decl.value;
        });
      });
      return result;
    }
    for (const selector of ['.ui-state__icon--spin', '.ui-form-actions__spinner']) {
      expect(properties(selector).animation).toBe('ui-spin 1s linear infinite');
      expect(properties(selector, true)).toEqual({ 'animation-duration': '1ms', 'animation-iteration-count': '1' });
    }
    for (const selector of ['.ui-state__button', '.base-icon-button', '.theme-toggle', '.ui-form-actions__button']) {
      expect(properties(selector + ':focus-visible')).toMatchObject({ outline: '0', 'box-shadow': 'var(--ui-focus-ring)' });
    }
  });
});
