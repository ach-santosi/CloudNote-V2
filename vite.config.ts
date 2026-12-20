import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        designPreview: 'design-preview.html',
      },
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;

          if (id.includes('/node_modules/@codemirror/lang-')) {
            return 'codemirror-languages';
          }

          if (id.includes('/node_modules/@codemirror/view/')) {
            return 'codemirror-view';
          }

          if (id.includes('/node_modules/@codemirror/state/')) {
            return 'codemirror-state';
          }

          if (id.includes('/node_modules/@lezer/')) {
            return 'lezer';
          }

          if (id.includes('/node_modules/@codemirror/')) {
            return 'codemirror-extensions';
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
