import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Security guard (A9): xlsx 0.18.5 (last npm release) has advisories in its PARSER
// (GHSA-4r6h-8v6p-xvw6 prototype pollution, GHSA-5pgg-2g8v-p4x9 ReDoS). UI Kit only
// WRITES workbooks, so those code paths are unreachable. This test fails if source
// code starts parsing spreadsheets; upgrade/replace xlsx before adding import.
// See docs/security/EXCEL.md.
const SRC = path.resolve(__dirname, '../../src');
const PARSE_API = /\b(?:XLSX|xlsx|XLSXmod)\s*\.\s*(?:read|readFile)\s*\(|\butils\s*\.\s*sheet_to_\w+\s*\(/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|vue)$/.test(entry) && !/\.spec\.ts$/.test(entry) ? [full] : [];
  });
}

describe('xlsx is used for writing only', () => {
  it('no UI Kit source file calls a SheetJS parsing API', () => {
    const offenders = sourceFiles(SRC).filter((file) => PARSE_API.test(readFileSync(file, 'utf8')));
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  it('the guard pattern detects parsing calls', () => {
    expect(PARSE_API.test('const wb = XLSX.read(data)')).toBe(true);
    expect(PARSE_API.test('XLSX.utils.sheet_to_json(ws)')).toBe(true);
    expect(PARSE_API.test('XLSX.writeFile(wb, name)')).toBe(false);
  });
});
