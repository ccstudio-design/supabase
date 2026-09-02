// ── AURA ONE · single-file build ─────────────────────────────────
// Concatenates the ES modules into one inline module, inlines the CSS
// and the two typefaces, and resolves three through an import map.
//
//   node build-artifact.mjs            → dist/aura-one.html   (jsdelivr)
//   node build-artifact.mjs --local    → dist/aura-local.html (vendor/, for testing)
import fs from 'fs';
import path from 'path';

const LOCAL = process.argv.includes('--local');
const ORDER = ['utils', 'materials', 'headphone-build', 'headphone', 'particles',
  'waves', 'atmosphere', 'text3d', 'postfx', 'overlay', 'scroll', 'timeline', 'main'];

const IMPORTS = LOCAL
  ? { three: '../vendor/three/three.module.js', 'three/addons/': '../vendor/three/addons/' }
  : {
    three: 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
    'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/',
  };

/* ── the three surface the film actually uses ─────────────────── */
const HEAD_IMPORTS = `
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
`.trim();

const strip = (src) => src
  .replace(/^\s*import\s[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, '')
  .replace(/^\s*import\s+['"][^'"]+['"];?[ \t]*$/gm, '')
  .replace(/^export\s+\{[^}]*\};?[ \t]*$/gm, '')
  .replace(/^export\s+/gm, '');

/* ── css, with the typefaces embedded ─────────────────────────── */
let css = fs.readFileSync('css/style.css', 'utf8');
for (const f of fs.readdirSync('fonts')) {
  const b64 = fs.readFileSync(path.join('fonts', f)).toString('base64');
  css = css.split(`url('../fonts/${f}')`).join(`url(data:font/woff2;base64,${b64})`);
}

/* ── body, minus the loader-side script tag ───────────────────── */
const html = fs.readFileSync('index.html', 'utf8');
const body = html
  .slice(html.indexOf('<body>') + 6, html.indexOf('</body>'))
  .replace(/<script type="module"[\s\S]*?<\/script>/, '')
  .trim();

const js = [HEAD_IMPORTS, ...ORDER.map(m =>
  `\n/* ── ${m}.js ${'─'.repeat(Math.max(0, 58 - m.length))} */\n` +
  strip(fs.readFileSync(`src/${m}.js`, 'utf8')).trim())].join('\n');

/* charset-proof: entities in markup, \u escapes in the module */
const htmlEsc = (t) => t.replace(/[^\x00-\x7F]/g, c => `&#x${c.codePointAt(0).toString(16)};`);
const jsEsc = (t) => t.replace(/[^\x00-\x7F]/g, c => '\\u' + c.codePointAt(0).toString(16).padStart(4, '0'));

const out = `<meta charset="utf-8" />
<title>AURA ONE</title>
<meta name="description" content="An interactive product film for a headphone that does not exist." />
<style>
${css}
</style>

<script type="importmap">
${JSON.stringify({ imports: IMPORTS }, null, 2)}
</script>

${htmlEsc(body)}

<script type="module">
${jsEsc(js)}
</script>
`;

fs.mkdirSync('dist', { recursive: true });
const file = LOCAL ? 'dist/aura-local.html' : 'dist/aura-one.html';
fs.writeFileSync(file, out);
console.log(`${file} · ${(out.length / 1024).toFixed(0)} KB`);
