// Makes an account from a name, an email and a password, ready to use at once. The usual sign up sends a letter to confirm
// the address, and this project has no letter sender, so nobody checks that the address belongs to the player.
// What keeps it from being flooded: at most 8 new accounts an hour from one address and 500 a day in all.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const url = Deno.env.get('SUPABASE_URL')!, secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' };
const scramble = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret.slice(-20) + text)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req: Request) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return say(405, { why: 'method' });
	let q; try { q = JSON.parse((await req.text()).slice(0, 2000)); } catch { return say(400, { why: 'form' }); }
	const text = (v: unknown) => typeof v === 'string' ? v : '';
	const name = [...text(q?.name).replace(/[\p{C}\p{Pd}\u2212]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
	const email = text(q?.email).trim().toLowerCase(), password = text(q?.password);
	if (!name) return say(400, { why: 'name' });
	if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say(400, { why: 'email' });
	if (password.length < 8 || password.length > 72) return say(400, { why: 'password' });
	try {
		const from = req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
		const may = await fetch(`${url}/rest/v1/rpc/may_sign_up`, { method: 'POST', headers, body: JSON.stringify({ p_who: await scramble(from) }) });
		if (!may.ok) throw new Error(`limit check ${may.status}`);
		if (await may.json() !== true) return say(429, { why: 'many' });
		const made = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers, body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } }) });
		if (made.ok) return say(200, { ok: true });
		const e = await made.json().catch(() => ({})), code = e.error_code ?? e.code;
		if (code === 'email_exists' || code === 'user_already_exists') return say(409, { why: 'exists' });
		if (code === 'weak_password') return say(400, { why: 'password' });
		if (code === 'validation_failed' || code === 'email_address_invalid') return say(400, { why: 'email' });
		throw new Error(`make user ${made.status} ${code}`);
	} catch (e) { console.error('signup:', (e as Error).message); return say(500, { why: 'server' }); }
});
