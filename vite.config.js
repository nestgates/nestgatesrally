import { defineConfig } from 'vite';

export default defineConfig({
	base: './', // the build works from any folder on any host
	build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
	test: { include: ['tests/**/*.test.js'], environment: 'node', testTimeout: 60000 },
});
