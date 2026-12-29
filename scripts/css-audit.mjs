import postcss from 'postcss';
import { gzipSync } from 'node:zlib';

// Assign each compiled block once. Mixed media blocks belong to the first match.
const families = [
  ['Table', /data-table-|mobile-data-card|bulk-select-table|action-buttons|pagination-wrapper|groups-scroll-container|group-section/],
  ['Forms', /app-form__|app-adaptive-section|adaptive-dialog/],
  ['Chat', /\.ui-chat-/],
  ['Navigation', /app-nav-|app-command-palette/],
  ['Customizer', /customizer-panel|customizer-controls|customizer-submit|surface-preview|\.theme-toggle/],
  ['Date picker', /shamsi-date-picker/],
  ['PDF', /pdf-viewer|\.pdf-/],
  ['Stepper', /\.app-stepper/]
];

export function auditCss(css) {
  const groups = new Map();
  const seen = new Set();
  const duplicates = [];
  for (const node of postcss.parse(css).nodes) {
    const block = node.toString();
    if (node.type === 'rule' || (node.type === 'atrule' && node.name === 'media')) {
      if (seen.has(block)) duplicates.push(block.slice(0, 100));
      seen.add(block);
    }
    const label = families.find(([, pattern]) => pattern.test(block))?.[0] ?? 'Other';
    groups.set(label, (groups.get(label) ?? '') + block);
  }
  const sizes = [...groups].map(([label, content]) => ({
    label,
    raw: Buffer.byteLength(content),
    gzip: gzipSync(content).length
  }));
  return { duplicates, sizes };
}
