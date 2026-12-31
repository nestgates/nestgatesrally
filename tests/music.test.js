// The music order: each round plays every race song once, never the same song twice in a row (also where two rounds
// meet), and the title song is not one of the race songs. Without a browser there is no Audio: no music, no errors.
import { describe, it, expect } from 'vitest';
import { playOrder, createMusic, RACE_SONGS, TITLE_SONG } from '../src/audio/music.js';

const seeded = (seed) => () => ((seed = (seed*16807) % 2147483647) - 1)/2147483646;

describe('music', () => {
	it('plays every race song once a round and never one twice in a row, over 200 rounds', () => {
		const rnd = seeded(7); let last = -1;
		for (let round = 0; round < 200; round++) {
			const order = playOrder(RACE_SONGS.length, rnd, last);
			expect([...order].sort()).toEqual([...RACE_SONGS.keys()]);
			expect(order[0]).not.toBe(last);
			for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
			last = order.at(-1);
		}
	});
	it('the title song is separate, and every song file has a plain name', () => {
		expect(RACE_SONGS.some((s) => s.file === TITLE_SONG.file)).toBe(false);
		for (const s of [TITLE_SONG, ...RACE_SONGS]) expect(s.file).toMatch(/^[a-zA-Z0-9]+\.m4a$/);
	});
	it('without a browser it does nothing and throws nothing', () => {
		const m = createMusic();
		expect(m.available).toBe(false);
		for (const mode of ['title', 'race', 'pause', 'race', 'off']) m.set(mode);
		m.setVolume(.5); m.resume();
		expect(m.playing).toBe(false);
	});
});
