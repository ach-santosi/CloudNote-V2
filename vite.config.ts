import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;

          if (id.includes('/node_modules/@codemirror/lang-')) {
            return 'codemirror-languages';
          }

          if (
            id.includes('/node_modules/@codemirror/') ||
            id.includes('/node_modules/@lezer/')
          ) {
            return 'codemirror-core';
          }

          if (id.includes('/node_modules/@uiw/')) {
            return 'codemirror-react';
          }

          if (id.includes('/node_modules/@supabase/')) {
            return 'supabase';
          }

          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
        },
      },
    },
  },
});
