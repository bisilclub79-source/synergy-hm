import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: false,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react-icons')) {
                return 'auth-icons';
              }
              if (id.includes('@firebase/storage') || id.includes('firebase/storage')) {
                return 'firebase-storage';
              }
              if (id.includes('@firebase/firestore') || id.includes('firebase/firestore')) {
                return 'firebase-firestore';
              }
              if (id.includes('@firebase/auth') || id.includes('firebase/auth')) {
                return 'firebase-auth';
              }
              if (id.includes('@firebase') || id.includes('firebase')) {
                return 'firebase-core';
              }
              if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) {
                return 'react-vendor';
              }
              if (id.includes('lucide-react') || id.includes('motion') || id.includes('framer-motion')) {
                return 'ui-vendor';
              }
              return 'vendor';
            }
            if (id.includes('/src/admin/')) {
              return 'admin';
            }
          },
        },
      },
    },
  };
});
