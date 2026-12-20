/**
 * Rewrites the internal `@/` source alias in emitted declaration files to
 * relative paths.
 *
 * `vue-tsc --declaration` copies import specifiers verbatim, so a source import
 * such as `@/types/componentTypes/DataTableTypes` would ship unchanged in
 * `dist/**\/*.d.ts`. In a consumer project `@/` means *the consumer's* `src/`,
 * which silently resolves to the wrong file or to nothing (hidden by
 * `skipLibCheck`). This step makes the published declarations self-contained.
 *
 * Usage: bun scripts/rewrite-declaration-aliases.mjs [distDir]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const distRoot = resolve(repositoryRoot, process.argv[2] ?? 'dist');

/** Matches `from '@/x'`, `import('@/x')` and `import '@/x'` specifiers. */
const ALIAS_SPECIFIER = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])@\/([^'"]+)\2/g;

function* declarationFiles(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) yield* declarationFiles(path);
    else if (path.endsWith('.d.ts')) yield path;
  }
}

function toRelativeSpecifier(fromFile, target) {
  const specifier = relative(dirname(fromFile), join(distRoot, target)).split(sep).join('/');
  return specifier.startsWith('.') ? specifier : `./${specifier}`;
}

let rewrittenFiles = 0;
let rewrittenSpecifiers = 0;
for (const file of declarationFiles(distRoot)) {
  const source = readFileSync(file, 'utf8');
  let count = 0;
  const output = source.replace(ALIAS_SPECIFIER, (_match, prefix, quote, target) => {
    count++;
    return `${prefix}${quote}${toRelativeSpecifier(file, target)}${quote}`;
  });
  if (count > 0) {
    writeFileSync(file, output);
    rewrittenFiles++;
    rewrittenSpecifiers += count;
  }
}

console.log(`Declaration aliases rewritten: ${rewrittenSpecifiers} specifier(s) in ${rewrittenFiles} file(s).`);
