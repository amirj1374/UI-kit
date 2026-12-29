import { describe, expect, it } from 'vitest';
import { splitStyles, splitTableStyles } from '../../build/cssParts';

describe('CSS entry points', () => {
  it('keeps Vue scopes, RTL and shared responsive rules in order', () => {
    const core = '@font-face{src:url(./fonts/font.woff)}[dir=rtl] .action-buttons{gap:6px}.app-form__step-item{display:flex}';
    const chat = '.ui-chat-message[data-v-123]{animation:ui-chat-bounce-123 1s}@keyframes ui-chat-bounce-123{30%{opacity:0}}';
    const pdf = '@media (prefers-color-scheme:dark){.pdf-viewer-header[data-v-abc]{color:white}}';
    const stepper = '.badge-active{color:red}@media (width<=600px){.app-stepper-actions{gap:10px}}';
    expect(splitStyles(core + chat + pdf + stepper)).toEqual({ core, chat, 'pdf-viewer': pdf, stepper });
  });

  it('keeps mixed groups and unrelated keyframes available to core consumers', () => {
    const css =
      '.ui-chat-a,.other{color:red}@media print{.pdf-viewer-header{display:none}.other{display:block}}@keyframes ui-spin{to{opacity:1}}';
    expect(splitStyles(css)).toEqual({ core: css, chat: '', stepper: '', 'pdf-viewer': '' });
  });
});

it('extracts table-only rules without moving shared selectors, media groups or fonts', () => {
  const shell =
    '@font-face{src:url(./fonts/a.woff)}.data-table-cell,.other{padding:0}@media print{.other{display:none}.data-table-cell{margin:0}}';
  const table =
    '.data-table-container{display:flex}.surface-rounded .data-table-settings-button{padding:2px}@media print{.data-table-cell{display:block}}';
  expect(splitTableStyles(shell + table)).toEqual({ shell, table });
  expect(splitStyles(shell + table).core).toBe(shell + table);
});
