// Build-time only (#10): writes dist/sw.js from pwa/sw.template.js with the list
// of every file in the build. Does what Workbox's injectManifest does, without
// the dependency (npm install doesn't work behind the corporate proxy).
// - Hashed /assets/* files are listed by name (rev null); every other file gets
//   a SHA-256 revision of its content.
// - VERSION is a hash of the list and the template, so any change to any file
//   gives a new sw.js and the browser installs it. No cache names bumped by hand.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = fileURLToPath(new URL('./sw.template.js', import.meta.url));
const HASHED = /^assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;
const SKIP = /(^sw\.js$|\.map$)/;

const sha = (data) => createHash('sha256').update(data).digest('hex');

const listFiles = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return listFiles(full, base);
    return [path.relative(base, full).split(path.sep).join('/')];
  });

export const buildPrecache = (outDir) =>
  listFiles(outDir)
    .filter((f) => !SKIP.test(f))
    .sort()
    .map((f) => ({
      url: '/' + f,
      rev: HASHED.test(f) ? null : sha(fs.readFileSync(path.join(outDir, f))).slice(0, 16),
    }));

export default function swPlugin() {
  let outDir;
  return {
    name: 'hisabify-sw',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const precache = buildPrecache(outDir);
      if (!precache.some((e) => e.url === '/index.html')) {
        throw new Error('[hisabify-sw] index.html is missing from the build: sw.js not written');
      }
      const template = fs.readFileSync(TEMPLATE, 'utf8');
      const version = sha(JSON.stringify(precache) + template).slice(0, 12);
      const out = template
        .replace("'__SW_VERSION__'", () => JSON.stringify(version))
        .replace('/*__SW_PRECACHE__*/ []', () => JSON.stringify(precache));
      if (out.includes('__SW_VERSION__') || out.includes('__SW_PRECACHE__')) {
        throw new Error('[hisabify-sw] template placeholders not replaced');
      }
      fs.writeFileSync(path.join(outDir, 'sw.js'), out);
      console.log(`[hisabify-sw] sw.js ${version}: ${precache.length} files pre-cached`);
    },
  };
}
