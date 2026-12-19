// Fetches jackpot/next-draw/latest-result data server-side (GitHub Actions),
// where the NY Lottery API's browser CORS block does not apply.
import fs from 'node:fs';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; lotto-app data feed)' };
const GAMES = {
  powerball: { nyl: 'powerball', socrata: 'd6yy-54nr' },
  megamillions: { nyl: 'megamillions', socrata: '5xaw-6ayf' },
};

async function getJson(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

const out = { updatedAt: new Date().toISOString(), games: {} };
for (const [key, cfg] of Object.entries(GAMES)) {
  const nyl = await getJson(`https://nylottery.ny.gov/nyl-api/games/${cfg.nyl}/draws`);
  const draws = nyl.data.draws;
  const upcoming = draws.find((d) => d.status === 4) || draws[0];
  const lastDone = draws.find((d) => d.results?.length);
  // A draw whose time has passed but whose results are not posted yet
  // (status 5). The app keeps showing it as pending instead of jumping
  // ahead to the next draw.
  const pending = draws.find((d) => d.status === 5 && !d.results?.length);
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(new URL('../data/latest.json', import.meta.url), 'utf8')).games[key]; } catch {}
  const pendingDate = pending ? new Date(pending.drawTime).toISOString().slice(0, 10) : null;
  const pendingJackpot = pendingDate && prev?.nextDrawDate === pendingDate ? prev.jackpot : (prev?.pendingDraw?.date === pendingDate ? prev.pendingDraw.jackpot : null);
  const reg = lastDone?.results?.find((r) => r.prizeTierId === 'Regular') || lastDone?.results?.[0];
  out.games[key] = {
    nextDrawDate: new Date(upcoming.drawTime).toISOString().slice(0, 10),
    jackpot: upcoming.estimatedJackpot || null,
    cashValue: upcoming.jackpots?.[0]?.cashAmount || null,
    pendingDraw: pending ? { date: pendingDate, jackpot: pendingJackpot || null } : null,
    lastDraw: lastDone ? {
      date: new Date(lastDone.drawTime).toISOString().slice(0, 10),
      numbers: reg.primary.map(Number),
      bonus: Number(reg.secondary[0]),
      multiplier: reg.multiplier || null,
    } : null,
  };
}
fs.mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../data/latest.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
