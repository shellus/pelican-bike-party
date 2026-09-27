import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'], react: ['react', 'react-dom'], controls: ['@radix-ui/react-dialog'] },
      },
    },
  },
});
