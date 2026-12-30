import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/e2e',
	outputDir: 'tests/output',
	reporter: 'list',
	timeout: 240000,
	workers: 1,
	use: {
		baseURL: 'http://localhost:5179',
		viewport: { width: 1280, height: 720 },
		launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
	},
	webServer: { command: 'npx vite --port 5179 --strictPort --bypass-lock', url: 'http://localhost:5179', reuseExistingServer: true, timeout: 120000 },
});
