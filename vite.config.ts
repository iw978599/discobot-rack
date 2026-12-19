import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { build } from 'esbuild';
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

export default defineConfig({ base: '/discobot-rack/', plugins: [audioWorklet(), react()], server: { port: 3100 } });
