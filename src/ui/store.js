// Saved between visits: best laps, the ghost and settings. Private browsing or a full disk must never stop the game.
const PREFIX = 'nestRally.';
export const store = {
	get(key) { try { const v = localStorage.getItem(PREFIX + key); return v === null ? null : JSON.parse(v); } catch { return null; } },
	set(key, value) { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } },
};
