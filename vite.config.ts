import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // relative asset paths so the same build works on Vercel and on GitHub Pages (/Animation/)
  base: './',
  plugins: [react()],
});
