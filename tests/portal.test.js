// Phase 8: the portal's rules, over a room with a delay. Real time does not pass: vitest's clock is moved by hand
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createOnline } from '../src/net/online.js';
import { newCode, cleanCode, codeOk, cleanName } from '../src/net/portal.js';
import { RIVALS } from '../src/race/raceSim.js';
import { fakeNet } from './net.js';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] }));
afterEach(() => vi.useRealTimers());
const pass = (s) => vi.advanceTimersByTimeAsync(s*1000);
function people(net, ...names) {
	return names.map((name, i) => {
		const log = { starts: [], closed: null };
		const o = createOnline({ ...net, me: { id: `p${i}`, name, car: 'hatch' }, rivals: RIVALS, on: { change() {}, start: (s) => log.starts.push(s), closed: (why) => { log.closed = why; } } });
		return Object.assign(o, { log });
	});
}
const names = (list) => list.map((p) => p.name);

describe('the portal', () => {
	it('host and guests meet by code, and see the same list and settings', async () => {
		const [a, b, c] = people(fakeNet(), 'Ada', 'Ben', 'Cleo');
		a.open('host', 'HILLS'); b.open('guest', 'HILLS'); c.open('guest', 'OTHER'); await pass(4);
		expect(names(a.state.players)).toEqual(['Ada', 'Ben']); expect(names(b.state.players)).toEqual(['Ada', 'Ben']);
		expect(b.mine).toBe('player'); expect(c.state.phase).toBe('searching');
		a.set({ laps: 5, ai: false }); await pass(.5);
		expect(b.state.settings).toMatchObject({ laps: 5, ai: false });
		b.set({ laps: 10 }); await pass(.5); expect(a.state.settings.laps).toBe(5); // only the host sets the race
		expect(b.startRace()).toBeFalsy();
	});
	it('a guest who searches first is found when the host opens', async () => {
		const [a, b] = people(fakeNet(), 'Ada', 'Ben'); b.open('guest', 'HILLS'); await pass(6); expect(b.state.phase).toBe('searching');
		a.open('host', 'HILLS'); await pass(4); expect(b.mine).toBe('player');
	});
	it('late joiners wait on the list while a race is on, and get a place when it ends', async () => {
		const [a, b, c] = people(fakeNet(), 'Ada', 'Ben', 'Cleo'); a.open('host', 'HILLS'); b.open('guest', 'HILLS'); await pass(3);
		a.detach(); a.startRace(); a.detach(); await pass(.5); expect(a.state.phase).toBe('racing'); expect(b.log.starts).toHaveLength(1); // drawing the portal again before the race is made must not end it
		a.attach({ sync() {}, events: [] }); expect(b.state.phase).toBe('racing');
		c.open('guest', 'HILLS'); await pass(3);
		expect(c.mine).toBe('pending'); expect(c.log.starts).toHaveLength(0); expect(names(b.state.pending)).toEqual(['Cleo']);
		a.detach(); await pass(1); // the host's race is over
		expect(c.mine).toBe('player'); expect(c.state.phase).toBe('lobby'); expect(a.state.pending).toHaveLength(0);
	});
	it('four seats: the fifth waits until somebody leaves', async () => {
		const all = people(fakeNet(), 'A', 'B', 'C', 'D', 'E'); all[0].open('host', 'HILLS'); await pass(2);
		for (const q of all.slice(1)) { q.open('guest', 'HILLS'); await pass(1); }
		expect(all[4].mine).toBe('pending'); all[2].leave(); await pass(1);
		expect(all[4].mine).toBe('player'); expect(names(all[0].state.players)).toEqual(['A', 'B', 'D', 'E']);
	});
	it('computer rivals fill the free seats only when the host wants them, in front', async () => {
		const [a, b] = people(fakeNet(), 'Ada', 'Ben'); a.open('host', 'HILLS'); await pass(2);
		expect(a.ready).toBe(true); a.set({ ai: false }); expect(a.ready).toBe(false); // nobody to race
		b.open('guest', 'HILLS'); await pass(2); expect(a.ready).toBe(true);
		a.startRace(); await pass(1); expect(b.log.starts[0].entrants.map((e) => e.human)).toEqual([true, true]);
		a.attach({}); a.detach(); a.set({ ai: true }); a.startRace(); await pass(1); expect(b.log.starts[1].entrants.map((e) => e.human)).toEqual([false, false, true, true]);
		expect(new Set(b.log.starts[1].entrants.map((e) => e.number)).size).toBe(4);
	});
	it('a code that is in use cannot be opened again', async () => {
		const [a, b] = people(fakeNet(), 'Ada', 'Ben'); a.open('host', 'HILLS'); await pass(3); b.open('host', 'HILLS'); await pass(3);
		expect(b.log.closed).toBe('taken'); expect(a.state.phase).toBe('lobby');
		const [c, d] = people(fakeNet(), 'Cleo', 'Dan'); c.open('host', 'SAME'); d.open('host', 'SAME'); await pass(3);
		expect([c, d].filter((q) => q.state?.phase === 'lobby')).toHaveLength(1);
	});
	it('the portal closes for everyone when the host leaves, and says so when there is no server', async () => {
		const [a, b] = people(fakeNet(), 'Ada', 'Ben'); a.open('host', 'HILLS'); b.open('guest', 'HILLS'); await pass(3); a.leave(); await pass(1);
		expect(b.log.closed).toBe('hostLeft'); expect(b.state).toBe(null);
		const [c] = people({ openRoom: () => Promise.reject(new Error('no')), makeLinks: fakeNet().makeLinks }, 'Cleo'); await c.open('guest', 'HILLS'); expect(c.log.closed).toBe('noServer');
	});
	it('a start from somebody who is not the host is ignored', async () => {
		const net = fakeNet(), [a, b] = people(net, 'Ada', 'Ben'); a.open('host', 'HILLS'); b.open('guest', 'HILLS'); await pass(3);
		const bad = await Promise.all([net.openRoom('portal:HILLS', 'evil', { on() {}, left() {} }), pass(1)]).then((r) => r[0]);
		bad.send('start', { host: 'evil', entrants: [{ id: 'p1' }] }); await pass(1); expect(b.log.starts).toHaveLength(0);
	});
	it('codes and names are cleaned', () => {
		for (let i = 0; i < 50; i++) expect(codeOk(newCode())).toBe(true);
		expect(cleanCode(' ki gali\u20117 ')).toBe('KIGALI7'); expect(codeOk('AB')).toBe(false);
		expect(cleanName('  Jean\u2011Paul\n<b> \u2014 a very long name')).toBe('Jean Paul <b> a'); expect(cleanName(null)).toBe('');
	});
});
