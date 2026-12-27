import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Writes sw.js beside the built game, listing every file the build made so the phone keeps them all.
// The version is a hash of those files, so each new build becomes an update and an unchanged one does not.
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = [...Object.keys(bundle).filter((name) => !name.endsWith('.map')), ...readdirSync('public')].sort();
      const hash = createHash('sha256');
      for (const name of files) {
        const item = bundle[name] ?? { type: 'asset' as const, source: readFileSync(`public/${name}`) };
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      const version = hash.digest('hex').slice(0, 12);
      const code = readFileSync('src/sw.js', 'utf8')
        .replace('self.__VERSION__', JSON.stringify(version))
        .replace('self.__FILES__', JSON.stringify(files.map((name) => `./${name}`)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}

export default defineConfig({
  base: './',
  build: { outDir: 'dist', target: 'es2022' },
  plugins: [serviceWorker()],
});
