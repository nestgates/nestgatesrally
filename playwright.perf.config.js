// Frame time on this computer's real graphics chip (not the software renderer the other checks use).
// Run: npx playwright test -c playwright.perf.config.js
import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/perf',
	outputDir: 'tests/output',
	reporter: 'list',
	timeout: 900000,
	workers: 1,
	use: {
		baseURL: 'http://localhost:5179',
		viewport: { width: 1280, height: 720 },
		// HEADLESS=1: no window to cover or close (the soak was cut short twice that way); the graphics chip is still used
		headless: !!process.env.HEADLESS,
		// the hardware route, and no 60 Hz cap, so the real cost of a frame shows
		// VSYNC=1: a normal 60 Hz browser, to count the frames a player would see drop
		// the three backgrounding switches: a covered window or a locked screen otherwise drops to one picture a second
		// (it ruined a soak at minute 6.5)
		launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--window-size=1296,800', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...(process.env.VSYNC ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])] },
	},
	webServer: { command: 'npx vite --port 5179 --strictPort --bypass-lock', url: 'http://localhost:5179', reuseExistingServer: true, timeout: 120000 },
});
