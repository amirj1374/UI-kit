import { staticGraph } from './static-graph.mjs';
import postcss from 'postcss';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixtureRoot = join(repositoryRoot, 'tests', 'consumer');

function buildConsumer(root) {
  run('bun', ['run', 'build'], root);
  const assets = join(root, 'dist', 'assets');
  const chunks = readdirSync(assets).filter((file) => file.endsWith('.js'));
  const main = chunks.find((file) => file.startsWith('index-'));
  if (!main) throw new Error('No consumer entry emitted');
  const scanner = new globalThis.Bun.Transpiler({ loader: 'js' });
  const initial = staticGraph(
    [main],
    (file) => readFileSync(join(assets, file), 'utf8'),
    (code) => scanner.scanImports(code)
  );
  console.log('Consumer startup JS', initial.bytes, 'gzip bytes');
  if (initial.bytes > 300_000) throw new Error('Consumer startup exceeds 300 kB gzip');
  if (
    !chunks.some((file) => file.startsWith('optional-')) ||
    [...initial.files].some((file) => /^(optional-|xlsx-|lottie_light-)/.test(file))
  ) {
    throw new Error('Optional consumer features must remain on demand');
  }
  for (const file of chunks) {
    const bytes = readFileSync(join(assets, file)).length;
    if (bytes > 500_000) throw new Error(file + ' exceeds the consumer chunk limit: ' + bytes + ' bytes');
  }
}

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
  buildConsumer(consumerRoot);
  run('bun', ['--eval', "if (!import.meta.resolve('@amirjalili1374/ui-kit').endsWith('ui-kit.es.js')) process.exit(1)"], consumerRoot);
  run('bun', ['--eval', "if (!require.resolve('@amirjalili1374/ui-kit').endsWith('ui-kit.cjs')) process.exit(1)"], consumerRoot);

  run('bun', ['check-entries.mjs'], consumerRoot);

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
    '.ps__rail-x',
    '.ps__rail-y',
    '.app-stepper-actions',
    '.data-table-settings-button',
    'prefers-reduced-motion'
  ]) {
    if (!builtCss.includes(token)) throw new Error(`Packed CSS is missing semantic token ${token}`);
  }

  // Both mobile layouts must survive even if their source import is moved.
  const sheet = postcss.parse(builtCss);
  for (const [selector, prop, value] of [
    ['.action-buttons', 'flex-wrap', 'wrap'],
    ['.app-stepper-actions', 'flex-direction', 'column']
  ]) {
    let count = 0;
    sheet.walkAtRules('media', (media) => {
      if (!['(width<=600px)', '(max-width:600px)'].includes(media.params.replace(/\s/g, ''))) return;
      media.walkRules(selector, (rule) => {
        rule.walkDecls(prop, (decl) => {
          if (decl.value === value) count++;
        });
      });
    });
    if (count !== 1) throw new Error(`Expected one mobile layout for ${selector}, got ${count}`);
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

  const entries = [
    ['core.css', '.app-form__', '.data-table-settings-button', '--ui-color-surface', '.ps__rail-x'],
    ['styles/chat.css', '.ui-chat-message', '.ui-chat-markdown', 'ui-chat-bounce'],
    ['styles/pdf-viewer.css', '.pdf-viewer-container'],
    ['styles/stepper.css', '.app-stepper-actions', '.badge-active']
  ];
  const splitRules = [];
  for (const [file, ...markers] of entries) {
    const css = readFileSync(join(packageRoot, 'dist', file), 'utf8');
    for (const marker of markers) {
      if (!css.includes(marker)) throw new Error(file + ' missing ' + marker);
    }
    // Check the final minified output, including conditional rules. A leading
    // :is() can otherwise move an entire dark-mode block into the core.
    if (file === 'core.css' && css.includes('.pdf-viewer-')) throw new Error('PDF styles leaked into core');
    if (file === 'styles/pdf-viewer.css') {
      const pdf = postcss.parse(css);
      const dark = new Set();
      pdf.walkAtRules('media', (media) => {
        if (!/prefers-color-scheme:\s*dark/.test(media.params)) return;
        media.walkRules((rule) => {
          for (const part of ['header', 'footer', 'content']) {
            if (rule.selector.includes('.pdf-viewer-' + part)) dark.add(part);
          }
        });
      });
      if (dark.size !== 3) throw new Error('Incomplete packed PDF dark styles');
    }
    splitRules.push(...postcss.parse(css).nodes.map((node) => node.toString()));
  }
  const fullRules = sheet.nodes.map((node) => node.toString());
  if (JSON.stringify(fullRules.sort()) !== JSON.stringify(splitRules.sort())) throw new Error('CSS partition lost or duplicated rules.');

  // Rebuild only the temporary consumer through the public modular exports.
  const main = join(consumerRoot, 'src/main.ts');
  const imports = entries.map(([file]) => "import '@amirjalili1374/ui-kit/" + file + "';").join('\n');
  const fullImport = "import '@amirjalili1374/ui-kit/dist/style.css';";
  const entry = readFileSync(main, 'utf8');
  if (!entry.includes(fullImport)) throw new Error('Missing full CSS import in consumer fixture');
  writeFileSync(main, entry.replace(fullImport, imports));
  buildConsumer(consumerRoot);
  const assets = join(consumerRoot, 'dist', 'assets');
  const outputCss = readdirSync(assets)
    .filter((file) => file.endsWith('.css'))
    .map((file) => readFileSync(join(assets, file), 'utf8'))
    .join('');
  for (const [, marker] of entries) {
    if (!outputCss.includes(marker)) throw new Error('Missing modular consumer CSS: ' + marker);
  }
  if (readdirSync(assets).filter((file) => /\.(woff2?|ttf|otf)$/.test(file)).length < new Set(fontUrls).size) {
    throw new Error('Missing modular consumer fonts');
  }

  console.log(`Packed consumer verification passed: ${basename(tarball)}`);
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
