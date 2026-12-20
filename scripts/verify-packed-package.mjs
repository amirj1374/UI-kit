import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixtureRoot = join(repositoryRoot, 'tests', 'consumer');

function run(command, args, cwd) {
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit'
  });
}

if (!existsSync(join(repositoryRoot, 'dist', 'ui-kit.es.js'))) {
  throw new Error('dist is missing. Run "bun run build:lib" before "bun run test:consumer".');
}

const temporaryRoot = mkdtempSync(join(tmpdir(), 'ui-kit-consumer-'));
try {
  const filename = execFileSync('bun', ['pm', 'pack', '--quiet', '--ignore-scripts', '--destination', temporaryRoot], {
    cwd: repositoryRoot,
    encoding: 'utf8'
  })
    .trim()
    .split(/\r?\n/)
    .at(-1);
  if (!filename) throw new Error('Bun did not return the packed archive filename.');
  const tarball = isAbsolute(filename) ? filename : join(temporaryRoot, filename);
  const consumerRoot = join(temporaryRoot, 'consumer');
  cpSync(fixtureRoot, consumerRoot, { recursive: true });

  const consumerPackagePath = join(consumerRoot, 'package.json');
  const consumerPackage = JSON.parse(readFileSync(consumerPackagePath, 'utf8'));
  consumerPackage.dependencies['@amirjalili1374/ui-kit'] = `file:${tarball.replaceAll('\\', '/')}`;
  writeFileSync(consumerPackagePath, `${JSON.stringify(consumerPackage, null, 2)}\n`);

  run('bun', ['install', '--ignore-scripts'], consumerRoot);
  run('bun', ['run', 'typecheck'], consumerRoot);
  run('bun', ['run', 'build'], consumerRoot);
  run('bun', ['--eval', "if (!import.meta.resolve('@amirjalili1374/ui-kit').endsWith('ui-kit.es.js')) process.exit(1)"], consumerRoot);
  run('bun', ['--eval', "if (!require.resolve('@amirjalili1374/ui-kit').endsWith('ui-kit.cjs')) process.exit(1)"], consumerRoot);

  const installedPackage = JSON.parse(
    readFileSync(join(consumerRoot, 'node_modules', '@amirjalili1374', 'ui-kit', 'package.json'), 'utf8')
  );
  const packageRoot = join(consumerRoot, 'node_modules', '@amirjalili1374', 'ui-kit');
  for (const expected of ['dist/ui-kit.es.js', 'dist/ui-kit.cjs', 'dist/index.d.ts', 'dist/style.css', 'LICENSE']) {
    if (!existsSync(join(packageRoot, expected))) throw new Error(`Packed package is missing ${expected}`);
  }
  if (existsSync(join(packageRoot, 'src'))) throw new Error('Packed package unexpectedly includes private src files.');

  // Published declarations must be self-contained: the internal `@/` alias means
  // the *consumer's* src/ once installed, so any survivor is a broken type import.
  const unresolvedAliases = [];
  const walkDeclarations = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walkDeclarations(path);
      else if (entry.name.endsWith('.d.ts') && /(?:from\s+|import\s*\(\s*|import\s+)['"]@\//.test(readFileSync(path, 'utf8'))) {
        unresolvedAliases.push(path.slice(packageRoot.length + 1));
      }
    }
  };
  walkDeclarations(join(packageRoot, 'dist'));
  if (unresolvedAliases.length) {
    throw new Error(`Packed declarations contain unresolved "@/" imports:\n  ${unresolvedAliases.join('\n  ')}`);
  }

  // The library must stay free of application/banking authorization code.
  if (existsSync(join(packageRoot, 'dist', 'stores', 'permissions.d.ts'))) {
    throw new Error('Packed package ships the application-specific permissions store declarations.');
  }
  if (!installedPackage.exports?.['./dist/style.css']) throw new Error('CSS is not exposed through package exports.');
  const builtCss = readFileSync(join(packageRoot, 'dist', 'style.css'), 'utf8');
  for (const token of [
    '--ui-color-surface',
    '--ui-space-md',
    '--ui-radius-md',
    '--ui-elevation-dialog',
    '--ui-duration-normal',
    '--ui-easing-standard',
    '--ui-z-dialog',
    '--ui-focus-ring',
    'prefers-reduced-motion'
  ]) {
    if (!builtCss.includes(token)) throw new Error(`Packed CSS is missing semantic token ${token}`);
  }

  // Fonts ship as files next to style.css (not base64), every Customizer family the kit
  // provides is still declared, and the consumer's bundler resolves and emits them.
  if (builtCss.includes('data:font/')) throw new Error('Packed CSS still embeds fonts as base64.');
  for (const family of ['vazir', 'iranSans', 'kalamehLight', 'yekanLight']) {
    if (!new RegExp(`@font-face\\s*{[^}]*font-family:\\s*['"]?${family}['"]?`).test(builtCss)) {
      throw new Error(`Packed CSS is missing @font-face for ${family}`);
    }
  }
  const fontUrls = [...builtCss.matchAll(/url\((?:["']?)(\.\/fonts\/[^)"']+)/g)].map((match) => match[1]);
  if (fontUrls.length === 0) throw new Error('Packed CSS references no font files.');
  for (const fontUrl of fontUrls) {
    if (!existsSync(join(packageRoot, 'dist', fontUrl))) throw new Error(`Packed package is missing ${fontUrl}`);
  }
  const consumerFonts = readdirSync(join(consumerRoot, 'dist', 'assets')).filter((name) => /\.(woff2?|ttf|otf)$/.test(name));
  if (consumerFonts.length < new Set(fontUrls).size) {
    throw new Error(`Consumer build emitted ${consumerFonts.length} font files, expected ${new Set(fontUrls).size}.`);
  }

  console.log(`Packed consumer verification passed: ${basename(tarball)}`);
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
