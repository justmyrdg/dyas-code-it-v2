// Vendors monaco-editor's classic AMD "min/vs" bundle into public/assets/monaco/vs so
// the Angular asset pipeline picks it up as a static file (see MonacoEditorComponent,
// which loads it via a <script> tag at runtime rather than bundling it through esbuild).
// Resolved via createRequire instead of a fixed relative path because npm workspaces
// hoist monaco-editor to the repo root node_modules, not apps/web/node_modules.
import { createRequire } from 'node:module';
import { cpSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const monacoPkgPath = require.resolve('monaco-editor/package.json');
const monacoDir = dirname(monacoPkgPath);
const src = join(monacoDir, 'min', 'vs');

const webRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const dest = join(webRoot, 'public', 'assets', 'monaco', 'vs');

if (!existsSync(src)) {
  console.error(`[copy-monaco] source not found: ${src}`);
  process.exit(1);
}

cpSync(src, dest, { recursive: true });
console.log(`[copy-monaco] copied monaco-editor min/vs -> ${dest}`);
