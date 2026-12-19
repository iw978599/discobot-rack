import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({ base: '/discobot-rack/', plugins: [react()], server: { port: 3100 } });
