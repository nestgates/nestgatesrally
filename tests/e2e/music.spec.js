// The owner's songs, in the installed Google Chrome, the browser players use (the other browser tests use Playwright's
// own Chromium, which also plays them). After the first key the
// title plays UMUDIHO; a race switches to a race song; pause lowers it; the Music slider is in Settings.
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
test.use({ channel: 'chrome' });
const music = (page) => page.evaluate(() => window.nest.sound.levels()?.music ?? null);
const until = (page, fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout, polling: 250 });

test('music: the title song after the first key, a race song in the race, lower when paused, a Music slider', async ({ page }) => {
	test.skip(!existsSync(CHROME), 'needs the installed Google Chrome');
	const bad = []; page.on('pageerror', (e) => bad.push(e.message));
	await page.goto('/?q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	await page.keyboard.press('KeyQ'); // the first key starts the sound
	await until(page, () => { const m = window.nest.sound.levels()?.music; return m && m.playing && m.time > .5; });
	const title = await music(page);
	// a race: a race song, fully up
	await page.locator('button[data-mode=easy]').click();
	if (await page.locator('button[data-mode=go]').count()) await page.locator('button[data-mode=go]').click();
	await until(page, () => { const m = window.nest.sound.levels()?.music; return m && m.mode === 'race' && m.song !== 'UMUDIHO' && m.playing && m.time > .5 && m.level > .53; }); // full: .7 music times .8 master, .56
	const race = await music(page);
	// pause: lower, still playing
	await page.keyboard.press('Escape');
	await until(page, () => { const m = window.nest.sound.levels()?.music; return m && m.mode === 'pause' && m.level < .22; }); // .35 of full
	const paused = await music(page);
	await page.keyboard.press('Escape');
	// the end of a race song: the next one, a different one
	await until(page, () => window.nest.sound.levels()?.music?.mode === 'race');
	await page.evaluate(() => { const el = window.nest.sound.music.element; el.currentTime = el.duration - 1; });
	await until(page, (was) => { const m = window.nest.sound.levels()?.music; return m && m.song !== was && m.playing && m.time > .3; }, race.song, 30000);
	const after = await music(page);
	expect(after.song).not.toBe('UMUDIHO');
	console.log('after the end of', race.song, 'came', after.song);
	console.log('music', JSON.stringify({ title, race, paused }));
	expect(title).toMatchObject({ available: true, song: 'UMUDIHO', mode: 'title', playing: true });
	expect(race.level).toBeGreaterThan(paused.level*2);
	expect(paused.playing).toBe(true);
	// the slider
	await page.evaluate(() => window.nest.toMenu());
	await page.locator('button[data-mode=settings]').click();
	expect(await page.locator('.setRow', { hasText: 'Music' }).count()).toBe(1);
	expect(bad).toEqual([]);
});
