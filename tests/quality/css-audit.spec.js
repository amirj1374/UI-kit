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

  it('keeps all five field families and restricts outline overrides to plain and underlined variants', () => {
    const sheet = postcss.parse(compile('src/scss/components/_CustomizerControls.scss').css);
    const outlines = [];
    sheet.walkDecls('--v-field-border-opacity', (decl) => {
      expect(decl.value).toBe('0');
      outlines.push(...decl.parent.selectors);
    });
    expect(outlines).toHaveLength(2);
    for (const selector of outlines) {
      for (const control of ['text-field', 'textarea', 'select', 'autocomplete', 'combobox']) {
        expect(selector).toContain('.v-' + control);
      }
    }
    expect(outlines[0]).toMatch(/plain.*\.v-field__outline$/);
    expect(outlines[1]).toMatch(/underlined.*outline__start.*outline__end/);
  });

  it('preserves the shared detail tab layout only at the mobile breakpoint', () => {
    const sheet = postcss.parse(compile('src/scss/components/_ResponsivePatterns.scss').css);
    const matches = [];
    sheet.walkRules((rule) => {
      if (!rule.selector.includes('.ui-detail-subtabs') || !rule.selector.endsWith('.v-slide-group__content')) return;
      expect(rule.parent.params).toBe('(max-width: 600px)');
      for (const name of ['details-primary-tabs', 'ui-detail-tabs', 'facility-tabs', 'ui-detail-subtabs']) {
        expect(rule.selector).toContain('.' + name);
      }
      rule.walkDecls('grid-template-columns', (decl) => {
        matches.push(decl.value);
      });
    });
    expect(matches).toEqual(['repeat(2, minmax(0, 1fr))']);
  });

  it('keeps filled backgrounds opt-in for every field family', () => {
    const sheet = postcss.parse(compile('src/scss/components/_CustomizerControls.scss').css);
    const fields = [];
    sheet.walkRules((rule) => {
      if (!rule.selector.includes('data-text-field-variant=filled')) return;
      expect(rule.selector.endsWith(' .v-field')).toBe(true);
      for (const name of ['v-text-field', 'v-textarea', 'v-select', 'v-autocomplete', 'v-combobox']) {
        expect(rule.selector).toContain('.' + name);
      }
      rule.walkDecls('background', (decl) => {
        fields.push(decl.value);
      });
    });
    expect(fields).toEqual(['rgba(var(--v-theme-primary), 0.08)']);
  });

  it('keeps sidebar labels hidden in both collapsed states', () => {
    const sheet = postcss.parse(compile('src/scss/layout/_sidebar.scss', { loadPaths: ['node_modules'] }).css);
    const hidden = [];
    sheet.walkDecls('display', (decl) => {
      if (!decl.parent.selector.includes('sidebar-closed')) return;
      expect(decl.important).toBe(true);
      expect(decl.value).toBe('none');
      hidden.push(decl.parent.selector);
    });
    const combined = hidden.join(',');
    for (const name of [
      'rightSidebar',
      'sidebar-closed',
      'v-navigation-drawer--rail',
      'v-list-item-title',
      'v-list-item-subtitle',
      'v-list-subheader'
    ]) {
      expect(combined).toContain('.' + name);
    }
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
