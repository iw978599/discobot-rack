import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const here = (file: string) => path.resolve(import.meta.dirname, file);

// An audio worklet must be one script of its own, so it is bundled apart from the page, into
// public/ where both the dev server and the build find it.
function audioWorklet(): Plugin {
  const bundle = () => build({
    entryPoints: [here('src/audio/worklet.ts')], outfile: here('public/audio-worklet.js'),
    bundle: true, format: 'iife', target: 'es2022', minify: true, logLevel: 'warning',
  });
  return {
    name: 'rack-audio-worklet',
    buildStart: async () => { await bundle(); },
    configureServer(server) {
      server.watcher.on('change', async (file) => {
        if (!['engine', 'modules', 'audio'].some(folder => path.resolve(file).startsWith(here(`src/${folder}`)))) return;
        await bundle();
        server.ws.send({ type: 'full-reload' });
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
        // Every browser that can run the rack takes the smaller woff2.
        if (!name.endsWith('.woff')) files.push(name);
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
