import { defineConfig } from 'vite';

// File names without dash characters (rule 3): underscores and hex hashes only
const output = { entryFileNames: 'assets/[name]_[hash].js', chunkFileNames: 'assets/[name]_[hash].js', assetFileNames: 'assets/[name]_[hash][extname]', hashCharacters: 'hex' };

export default defineConfig({
	base: './', // the build works from any folder on any host
	build: { target: 'es2022', chunkSizeWarningLimit: 2000, rollupOptions: { output }, rolldownOptions: { output } },
	test: { include: ['tests/**/*.test.js'], environment: 'node', testTimeout: 60000 },
});
