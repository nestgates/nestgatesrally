// The production build in dist, served by scripts/serve.js exactly as StartGame.bat serves it.
// Run: npm run build, then npx playwright test -c playwright.dist.config.js
import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/built',
	outputDir: 'tests/output',
	reporter: 'list',
	timeout: 900000,
	workers: 1,
	use: {
		baseURL: 'http://localhost:5180',
		viewport: { width: 1280, height: 720 },
		launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
	},
	webServer: { command: 'node scripts/serve.js --port 5180 --no-open', url: 'http://localhost:5180', reuseExistingServer: false, timeout: 60000 },
});
