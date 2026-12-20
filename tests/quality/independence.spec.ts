import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// A4: UI Kit must stay generic. Its reusable tiers may not depend on the
// application-specific authentication/bootstrap modules, which are deprecated
// and scheduled for removal in the next major (docs/MIGRATION_NEXT_MAJOR.md).
// The generic HTTP-client injection point (services/axiosInstance) is allowed.
const SRC = path.resolve(__dirname, '../../src');
const GENERIC_TIERS = ['components', 'composables', 'platform', 'directives', 'validators'];
const APP_SPECIFIC = /from\s+['"][^'"]*(plugins\/key-clock|utils\/appInitializer|utils\/helpers\/fetch-wrapper|stores\/auth(User)?)['"]/;

function files(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(ts|vue)$/.test(entry) && !/\.spec\.ts$/.test(entry) ? [full] : [];
  });
}

describe('UI Kit independence from application-specific auth/bootstrap', () => {
  it.each(GENERIC_TIERS)('src/%s does not import auth/bootstrap modules', (tier) => {
    const offenders = files(path.join(SRC, tier)).filter((file) => APP_SPECIFIC.test(readFileSync(file, 'utf8')));
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  it('deprecated exports carry a @deprecated tag with the migration pointer', () => {
    const declarations: Array<[string, string]> = [
      ['plugins/key-clock.ts', 'export function setupKeycloak'],
      ['utils/helpers/fetch-wrapper.ts', 'export function configureAuth'],
      ['utils/appInitializer/AppBootstrap.ts', 'export async function bootstrapApp']
    ];
    for (const [file, declaration] of declarations) {
      const source = readFileSync(path.join(SRC, file), 'utf8');
      const before = source.slice(0, source.indexOf(declaration));
      expect(before.slice(before.lastIndexOf('/**'))).toContain('@deprecated');
      expect(before.slice(before.lastIndexOf('/**'))).toContain('MIGRATION_NEXT_MAJOR.md');
    }
  });
});
