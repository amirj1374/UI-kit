import { gzipSync } from 'node:zlib';

// Only follow static imports. A shared module is counted once even across cycles.
export function staticGraph(entries, read, imports) {
  const files = new Set(entries);
  let bytes = 0;
  let joined = '';
  for (const file of files) {
    const source = read(file);
    bytes += gzipSync(source).length;
    joined += source;
    for (const dep of imports(source)) {
      if (dep.kind === 'import-statement' && dep.path.startsWith('./')) files.add(dep.path.slice(2));
    }
  }
  return { files, bytes, joined };
}
