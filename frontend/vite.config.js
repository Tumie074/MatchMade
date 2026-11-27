import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' lets the build run from any folder or host (no server rewrites needed — we use hash routing).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { target: 'es2019', cssCodeSplit: true },
});
