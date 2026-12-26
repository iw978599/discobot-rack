import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const here = (file: string) => path.resolve(import.meta.dirname, file);

// An audio worklet must be one script of its own, so it is bundled apart from the page. In a build it
// is named after what is in it, so that a new page never gets an old one from a cache. The page
// imports its address from virtual:audio-worklet.
function audioWorklet(): Plugin {
  const ID = '\0audio-worklet';
  const bundle = async () => (await build({
    entryPoints: [here('src/audio/worklet.ts')], bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, logLevel: 'warning',
  })).outputFiles[0].text;
  let building = false;
  return {
    name: 'rack-audio-worklet',
    configResolved(config) { building = config.command === 'build'; },
    resolveId: id => (id === 'virtual:audio-worklet' ? ID : undefined),
    async load(id) {
      if (id !== ID) return undefined;
      if (!building) return `export default ${JSON.stringify('/discobot-rack/audio-worklet.js')}`;
      const file = this.emitFile({ type: 'asset', name: 'audio-worklet.js', source: await bundle() });
      return `export default import.meta.ROLLUP_FILE_URL_${file}`;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/discobot-rack/audio-worklet.js') { next(); return; }
        bundle().then((source) => { response.setHeader('Content-Type', 'text/javascript'); response.end(source); }, next);
      });
      server.watcher.on('change', (file) => {
        if (['engine', 'modules', 'audio'].some(folder => path.resolve(file).startsWith(here(`src/${folder}`)))) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

// Writes sw.js with the list of files in this build, all of which are kept on the first visit.
function serviceWorker(): Plugin {
  return {
    name: 'rack-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256'), files = ['./'];
      for (const [name, output] of Object.entries(bundle)) {
        if (name === 'index.html') continue;
        // Every browser that can run the rack takes the smaller woff2, and few racks need all the .wasm or a dictionary.
        if (!/\.(woff|wasm|txt)$/.test(name)) files.push(name);
        hash.update(name).update(output.type === 'chunk' ? output.code : output.source);
      }
      for (const name of readdirSync(here('public'))) { files.push(name); hash.update(name).update(readFileSync(here(`public/${name}`))); }
      const source = readFileSync(here('pwa/service-worker.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files.sort()));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({ base: '/discobot-rack/', plugins: [audioWorklet(), react(), serviceWorker()], server: { port: 3100 } });
