// Phase 9: the account on this device, against a pretend server
import { describe, it, expect } from 'vitest';
import { createAccount } from '../src/net/account.js';

function setup(saved = {}) {
	const mem = { ...saved }, log = [], t = { now: 1e12 }; let n = 0;
	const srv = { refresh: 200, down: false, points: 50 };
	const fetch = async (url, o) => {
		if (srv.down) throw new TypeError('no network');
		const path = url.replace(/^https:\/\/[^/]+/, ''), body = o.body ? JSON.parse(o.body) : null; log.push({ path, body, key: o.headers.Authorization });
		const say = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
		if (path.includes('grant_type=password')) return body.password === 'right one' ? say({ access_token: 'a0', refresh_token: 'r0', expires_in: 3600, user: { id: 'u' } }) : say({}, 400);
		if (path.includes('grant_type=refresh')) { await null; return srv.refresh === 200 ? say({ access_token: `a${++n}`, refresh_token: `r${n}`, expires_in: 3600, user: { id: 'u' } }) : say({}, srv.refresh); }
		if (path.includes('/players')) return say([{ name: 'Ada', points: srv.points, earned: 50, races: 1, wins: 0 }]);
		if (path.includes('/upgrades')) return say([{ car: 'gt', part: 'nitro', level: 2 }]);
		return say({});
	};
	const store = { get: (k) => mem[k] ?? null, set: (k, v) => { mem[k] = v; } };
	return { mem, log, t, srv, account: createAccount({ store, fetch, now: () => t.now, server: { url: 'https://x.test', key: 'k' } }), again: () => createAccount({ store, fetch, now: () => t.now, server: { url: 'https://x.test', key: 'k' } }) };
}

describe('the account', () => {
	it('logs in once and stays logged in on the device, also a month later', async () => {
		const q = setup(); await q.account.logIn(' Ada@Example.com ', 'right one'); expect(q.log[0].body.email).toBe('ada@example.com');
		expect(q.account.player).toMatchObject({ name: 'Ada', points: 50, upgrades: { gt: { nitro: 2 } } });
		q.t.now += 30*864e5; const next = q.again(); expect(next.signedIn).toBe(true); expect(next.player.name).toBe('Ada'); // at once, before the server answers
		await next.load(); expect(q.log.filter((l) => l.path.includes('refresh'))).toHaveLength(1); // one renewal for both questions
		expect(q.log.at(-1).key).toBe('Bearer a1'); expect(q.mem.session.refresh).toBe('r1');
	});
	it('no connection never logs anybody out; a clear no does', async () => {
		const q = setup(); await q.account.logIn('a@b.co', 'right one'); q.t.now += 864e5;
		q.srv.down = true; await expect(q.account.load()).rejects.toMatchObject({ why: 'offline' }); expect(q.account.signedIn).toBe(true);
		q.srv.down = false; q.srv.refresh = 500; await expect(q.account.load()).rejects.toMatchObject({ why: 'server' }); expect(q.account.signedIn).toBe(true);
		q.srv.refresh = 400; await expect(q.account.load()).rejects.toMatchObject({ why: 'out' }); expect(q.account.signedIn).toBe(false); expect(q.mem.session).toBe(null);
	});
	it('a wrong password says so, and nothing is kept; the password is never stored', async () => {
		const q = setup(); await expect(q.account.logIn('a@b.co', 'wrong')).rejects.toThrow('wrong'); expect(q.account.signedIn).toBe(false);
		await q.account.logIn('a@b.co', 'right one'); expect(JSON.stringify(q.mem)).not.toContain('right one'); expect(JSON.stringify(q.mem)).not.toContain('a@b.co');
		await q.account.logOut(); expect(q.mem.session).toBe(null); expect(q.mem.player).toBe(null);
	});
});
