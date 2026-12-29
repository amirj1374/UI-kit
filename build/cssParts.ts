import postcss, { type ChildNode } from 'postcss';

type Part = 'core' | 'chat' | 'pdf-viewer' | 'stepper';

function owner(selector: string): Part {
  if (selector.startsWith('.ui-chat-')) return 'chat';
  if (selector.startsWith('.pdf-viewer-')) return 'pdf-viewer';
  if (selector.startsWith('.app-stepper-') || /^\.badge-(active|pending|resolved)$/.test(selector)) return 'stepper';
  return 'core';
}

// Never move a mixed selector list or conditional group out of core.
function classify(node: ChildNode): Part {
  if (node.type === 'atrule' && node.name === 'keyframes' && node.params.startsWith('ui-chat-')) return 'chat';
  const parts =
    node.type === 'rule'
      ? node.selectors.map(owner)
      : node.type === 'atrule' && node.name === 'media'
        ? node.nodes?.map(classify)
        : undefined;
  return parts?.length && parts.every((name) => name === parts[0]) ? parts[0] : 'core';
}

// Partition the final stylesheet once, after Vue scoping, minification and font extraction.
// The original file stays untouched for consumers of the full CSS contract.
export function splitStyles(css: string) {
  const files = { core: '', chat: '', 'pdf-viewer': '', stepper: '' };
  for (const node of postcss.parse(css).nodes) {
    files[classify(node)] += node.toString();
  }
  return files;
}

// Optional alternative to core.css. Keep shared rules, fonts and mixed groups in the shell.
export function splitTableStyles(core: string) {
  function belongsToTable(node: ChildNode): boolean {
    if (node.type === 'rule') {
      return node.selectors.every((selector) =>
        /^(?:\.surface-[\w-]+ )?\.(?:data-table-|atlas-toolbar|mobile-data-card|mobile-card-list|desktop-data-table|bulk-select-table)/.test(
          selector
        )
      );
    }
    return node.type === 'atrule' && node.name === 'media' && !!node.nodes?.length && node.nodes.every(belongsToTable);
  }
  let shell = '';
  let table = '';
  for (const node of postcss.parse(core).nodes) {
    if (belongsToTable(node)) table += node.toString();
    else shell += node.toString();
  }
  return { shell, table };
}
