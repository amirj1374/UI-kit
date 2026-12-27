import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..');

function vueFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? vueFiles(path) : entry.name.endsWith('.vue') ? [path] : [];
  });
}

describe('component styles', () => {
  it('keeps static styles in external files', () => {
    const offenders = vueFiles(join(root, 'src')).filter((file) => {
      const source = readFileSync(file, 'utf8');
      return /<style\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(source) || /(?:\s)style\s*=/.test(source);
    });
    expect(offenders.map((file) => relative(root, file))).toEqual([]);
  });
});
