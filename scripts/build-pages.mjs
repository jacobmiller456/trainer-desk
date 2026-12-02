// Builds the static, plain-HTML pages that sit alongside the app (no JavaScript needed to read them):
//   pokedex/<slug>.html  one page per Pokémon      (data/pokedex.json, from PokéAPI's open data)
//   tcg/<slug>.html      one page per English set  (data/tcg.json, from the open Pokémon TCG data)
//   tcg/sets.html        index of every set, plus sitemap.xml
//   go/<eventID>.html    one page per GO event with hand-written notes (EVENT_NOTES in index.html), go/events.html index
// Facts only: no flavor text or attack text; sprites and card images are hotlinked, never copied.
//   node scripts/build-pages.mjs          regenerate
//   node scripts/build-pages.mjs --check  exit 1 if anything is out of date (npm test / CI)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadHistory } from './price-movers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.trainerdesk.net';
const dex = JSON.parse(fs.readFileSync(path.join(root, 'data/pokedex.json'), 'utf8'));
const tcg = JSON.parse(fs.readFileSync(path.join(root, 'data/tcg.json'), 'utf8'));
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const SHOW_SPRITES = /const SHOW_SPRITES=true/.test(indexHtml);
// Daily TCGplayer market prices (USD) saved by prices.yml, for each set page's "most valuable cards" list.
// prices.yml rebuilds the pages after each save, so --check stays deterministic.
const priceHist = fs.existsSync(path.join(root, 'prices')) ? loadHistory(path.join(root, 'prices')) : {};
let priceSince = ''; try { priceSince = JSON.parse(fs.readFileSync(path.join(root, 'prices/latest.json'), 'utf8')).sourceSince || ''; } catch (e) {} // weekly changes only within one price source
const priceDay = Object.values(priceHist).reduce((m, pts) => (pts.length && pts[pts.length - 1][0] > m ? pts[pts.length - 1][0] : m), '');
// Last day any saved price actually moved: the source can stop refreshing (pokemontcg.io froze its prices on Oct 16, 2026),
// so pages say when prices last changed rather than claiming they're current.
const priceChanged = Object.values(priceHist).reduce((m, pts) => { for (let k = pts.length - 1; k > 0; k--) if (pts[k][1] !== pts[k - 1][1]) return pts[k][0] > m ? pts[k][0] : m; return m; }, '');
// Shop links (TCGplayer / eBay affiliate programs, owner-approved Nov 2026): same settings as the app (AFFILIATE in index.html)
// and the TCGplayer product IDs saved by the daily price job (prices/ids/<set>.json).
const AFFILIATE = Function('return ' + (indexHtml.match(/const AFFILIATE=(\{[^;]*\});/) || [, '{}'])[1])();
// the IDs the TCG tab uses: pokemontcg.io's, also for sets added from TCGdex that it lists too (ptcgId/ptcgNums)
const siteSet = s => s.ptcgId || s.id;
const siteCard = (s, c) => `${siteSet(s)}-${s.ptcgId ? (s.ptcgNums || {})[c[0]] || c[0] : c[0]}`;
const tcgpIdsFor = setId => { try { return JSON.parse(fs.readFileSync(path.join(root, 'prices/ids', setId + '.json'), 'utf8')); } catch (e) { return {}; } };
function tcgUrl(pid, q) {
  const u = pid ? `https://www.tcgplayer.com/product/${pid}` : `https://www.tcgplayer.com/search/pokemon/product?productLineName=pokemon&q=${encodeURIComponent(q)}`;
  return AFFILIATE.tcgplayerBase ? `${AFFILIATE.tcgplayerBase}?u=${encodeURIComponent(u)}` : u;
}
function ebayUrl(q) {
  const u = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`;
  return AFFILIATE.ebayCampid ? u + `&mkcid=1&mkrid=711-53200-19255-0&siteid=0&campid=${encodeURIComponent(AFFILIATE.ebayCampid)}&toolid=10001&mkevt=1` : u;
}
const ROUTES = Function('return ' + indexHtml.match(/const ROUTES=(\{[\s\S]*?\n\});/)[1])();

const REGION = { 1: 'Kanto', 2: 'Johto', 3: 'Hoenn', 4: 'Sinnoh', 5: 'Unova', 6: 'Kalos', 7: 'Alola', 8: 'Galar', 9: 'Paldea' };
const TYPE_COLORS = { normal: '#A8A77A', fire: '#EE8130', water: '#6390F0', electric: '#F7D02C', grass: '#7AC74C', ice: '#96D9D6', fighting: '#C22E28', poison: '#A33EA1', ground: '#E2BF65', flying: '#A98FF3', psychic: '#F95587', bug: '#A6B91A', rock: '#B6A136', ghost: '#735797', dragon: '#6F35FC', dark: '#705746', steel: '#B7B7CE', fairy: '#D685AD' };
const STAT = [['hp', 'HP'], ['attack', 'Attack'], ['defense', 'Defense'], ['special-attack', 'Sp. Atk'], ['special-defense', 'Sp. Def'], ['speed', 'Speed']];
// Attacking type -> defending types: double / half / no damage (standard chart).
const CHART = {
  normal: { half: ['rock', 'steel'], zero: ['ghost'] }, fire: { dbl: ['grass', 'ice', 'bug', 'steel'], half: ['fire', 'water', 'rock', 'dragon'] },
  water: { dbl: ['fire', 'ground', 'rock'], half: ['water', 'grass', 'dragon'] }, electric: { dbl: ['water', 'flying'], half: ['electric', 'grass', 'dragon'], zero: ['ground'] },
  grass: { dbl: ['water', 'ground', 'rock'], half: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'] }, ice: { dbl: ['grass', 'ground', 'flying', 'dragon'], half: ['fire', 'water', 'ice', 'steel'] },
  fighting: { dbl: ['normal', 'ice', 'rock', 'dark', 'steel'], half: ['poison', 'flying', 'psychic', 'bug', 'fairy'], zero: ['ghost'] }, poison: { dbl: ['grass', 'fairy'], half: ['poison', 'ground', 'rock', 'ghost'], zero: ['steel'] },
  ground: { dbl: ['fire', 'electric', 'poison', 'rock', 'steel'], half: ['grass', 'bug'], zero: ['flying'] }, flying: { dbl: ['grass', 'fighting', 'bug'], half: ['electric', 'rock', 'steel'] },
  psychic: { dbl: ['fighting', 'poison'], half: ['psychic', 'steel'], zero: ['dark'] }, bug: { dbl: ['grass', 'psychic', 'dark'], half: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'] },
  rock: { dbl: ['fire', 'ice', 'flying', 'bug'], half: ['fighting', 'ground', 'steel'] }, ghost: { dbl: ['psychic', 'ghost'], half: ['dark'], zero: ['normal'] },
  dragon: { dbl: ['dragon'], half: ['steel'], zero: ['fairy'] }, dark: { dbl: ['psychic', 'ghost'], half: ['fighting', 'dark', 'fairy'] },
  steel: { dbl: ['ice', 'rock', 'fairy'], half: ['fire', 'water', 'electric', 'steel'] }, fairy: { dbl: ['fighting', 'dragon', 'dark'], half: ['fire', 'poison', 'steel'] }
};
const TYPES = Object.keys(CHART);
function matchups(def) {
  const out = {};
  for (const atk of TYPES) {
    let m = 1; const c = CHART[atk];
    for (const t of def) { if (c.zero?.includes(t)) m *= 0; else if (c.dbl?.includes(t)) m *= 2; else if (c.half?.includes(t)) m *= 0.5; }
    out[atk] = m;
  }
  return out;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pad = n => String(n).padStart(3, '0');
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const typeLabel = p => p.types.map(cap).join('/');
const an = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
const sprite = id => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const byId = new Map(dex.map(p => [p.id, p]));
const byChain = dex.reduce((m, p) => (m.get(p.chain) || m.set(p.chain, []).get(p.chain)).push(p) && m, new Map());
const trim = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
const badge = t => `<span class="type" style="background:${TYPE_COLORS[t] || '#888'}">${esc(cap(t))}</span>`;
const link = p => `<a href="/pokedex/${p.slug}">${esc(p.name)}</a>`;

function doc({ title, desc, url, ld, img, current, ogType, body, credit }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<!-- GENERATED by scripts/build-pages.mjs from data/. Do not edit by hand. -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#1B4332">
<meta property="og:type" content="${ogType || 'website'}">
<meta property="og:site_name" content="Trainer Desk">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/assets/${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/assets/${img}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/assets/dex-page.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<!-- Analytics only if the visitor already accepted cookies on the main site (Consent Mode: denied by default) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-S7NHPZKHJQ"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});try{if(localStorage.getItem('td-cookie-consent')==='granted')gtag('consent','update',{analytics_storage:'granted'});}catch(e){}gtag('js',new Date());gtag('config','G-S7NHPZKHJQ');</script>
</head>
<body>
<header><nav class="wrap" aria-label="Site">
  <a class="logo" href="/"><span class="mark" aria-hidden="true">✦</span> TRAINER DESK</a>
  <span class="links">${[['go','/go','GO'],['tcg','/tcg','TCG'],['dex','/pokedex','DEX'],['arena','/arena','ARENA']].map(([k,h,l])=>`<a href="${h}"${k===current?' aria-current="page"':''}>${l}</a>`).join('')}</span>
</nav></header>
${body}
<footer class="wrap">
  Trainer Desk is an unofficial fan project, not affiliated with, endorsed, sponsored, or approved by Nintendo, Game Freak, Creatures Inc., or The Pokémon Company International.
  Pokémon and all related names are trademarks of their respective owners. ${credit || `Data from <a href="https://pokeapi.co">PokéAPI</a>; sprites are linked from PokéAPI's sprite repository and belong to their respective owners.`}
</footer>
</body>
</html>
`;
}

function evolutionStages(p) {
  const members = byChain.get(p.chain) || [p];
  const depth = q => { let d = 0, c = q; while (c.evolvesFrom && byId.has(c.evolvesFrom) && d < 5) { c = byId.get(c.evolvesFrom); d++; } return d; };
  const stages = [];
  members.forEach(q => { const d = depth(q); (stages[d] = stages[d] || []).push(q); });
  return stages.filter(Boolean).map(s => s.sort((a, b) => a.id - b.id));
}

function page(p) {
  const total = STAT.reduce((n, [k]) => n + (p.stats[k] || 0), 0);
  const top = STAT.reduce((a, b) => (p.stats[b[0]] || 0) > (p.stats[a[0]] || 0) ? b : a);
  const region = REGION[p.gen] || `Generation ${p.gen}`;
  const m = matchups(p.types);
  const weak = TYPES.filter(t => m[t] > 1).sort((a, b) => m[b] - m[a]);
  const resist = TYPES.filter(t => m[t] > 0 && m[t] < 1);
  const immune = TYPES.filter(t => m[t] === 0);
  const from = p.evolvesFrom && byId.get(p.evolvesFrom);
  const into = dex.filter(q => q.evolvesFrom === p.id);
  const stages = evolutionStages(p);
  const status = p.mythical ? 'Mythical Pokémon' : p.legendary ? 'Legendary Pokémon' : p.baby ? 'Baby Pokémon' : '';
  const abil = p.abilities.map(a => a.name + (a.hidden ? ' (hidden)' : ''));

  const title0 = `${p.name} (#${pad(p.id)}) Pokédex: Type, Stats & Weaknesses | Trainer Desk`;
  const title = title0.length <= 65 ? title0 : `${p.name} (#${pad(p.id)}): Type, Stats & Weaknesses`;
  const desc = trim(`${p.name} is ${an(typeLabel(p))} ${typeLabel(p)}-type ${p.genus || 'Pokémon'} from ${region}. Base stat total ${total}${weak.length ? `; weak to ${list(weak.slice(0, 3).map(cap))}` : ''}. Abilities: ${abil.join(', ')}.`, 160);
  const url = `${SITE}/pokedex/${p.slug}`;
  const intro = `${p.name} is ${an(typeLabel(p))} ${typeLabel(p)}-type ${p.genus || 'Pokémon'} first found in ${region} (Generation ${p.gen})${status ? `, and is classed as a ${status}` : ''}. ` +
    `It stands ${p.height} m tall and weighs ${p.weight} kg. ` +
    (from ? `It evolves from ${from.name}${into.length ? ` and into ${list(into.map(q => q.name))}` : ''}. ` : into.length ? `It evolves into ${list(into.map(q => q.name))}. ` : 'It does not evolve. ') +
    `Its highest base stat is ${top[1]} (${p.stats[top[0]]}), with a base stat total of ${total}.`;
  const prev = byId.get(p.id - 1), next = byId.get(p.id + 1);
  const sameType = dex.filter(q => q.id !== p.id && q.types[0] === p.types[0]).sort((a, b) => Math.abs(a.id - p.id) - Math.abs(b.id - p.id)).slice(0, 8).sort((a, b) => a.id - b.id);
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: 'Pokédex', item: SITE + '/pokedex' },
    { '@type': 'ListItem', position: 3, name: p.name, item: url }] };
  
  return doc({ title, desc, url, ld, img: ROUTES.dex.img, current: 'dex', ogType: 'article', body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/pokedex">Pokédex</a> › <span>${esc(p.name)}</span></nav>
  <section class="hero box">
    ${SHOW_SPRITES ? `<img class="sprite" src="${sprite(p.id)}" alt="${esc(p.name)} sprite" width="160" height="160">` : `<span class="sprite mono" aria-hidden="true" style="background:${TYPE_COLORS[p.types[0]]}">${esc(p.name.charAt(0))}</span>`}
    <div>
      <p class="num">#${pad(p.id)}${p.genus ? ' · ' + esc(p.genus) : ''}</p>
      <h1>${esc(p.name)}</h1>
      <p class="types">${p.types.map(badge).join(' ')}</p>
      <p class="meta">${esc(region)} · Generation ${p.gen}${status ? ' · ' + esc(status) : ''}</p>
    </div>
  </section>
  <p class="intro">${esc(intro)}</p>

  <section class="box">
    <h2>Base stats</h2>
    <table class="stats">
      ${STAT.map(([k, l]) => { const v = p.stats[k] || 0; return `<tr><th scope="row">${l}</th><td class="v">${v}</td><td class="bar"><span style="width:${Math.min(100, Math.round(v / 255 * 100))}%"></span></td></tr>`; }).join('\n      ')}
      <tr class="total"><th scope="row">Total</th><td class="v">${total}</td><td></td></tr>
    </table>
  </section>

  <section class="box">
    <h2>Type matchups</h2>
    <p><b>Weak to:</b> ${weak.length ? weak.map(t => badge(t) + (m[t] === 4 ? '<small>×4</small>' : '')).join(' ') : 'nothing'}</p>
    <p><b>Resists:</b> ${resist.length ? resist.map(t => badge(t) + (m[t] === 0.25 ? '<small>×¼</small>' : '')).join(' ') : 'nothing'}</p>
    ${immune.length ? `<p><b>Immune to:</b> ${immune.map(badge).join(' ')}</p>` : ''}
  </section>

  <section class="box two">
    <div>
      <h2>Abilities</h2>
      <ul>${p.abilities.map(a => `<li>${esc(a.name)}${a.hidden ? ' <small>(hidden ability)</small>' : ''}</li>`).join('')}</ul>
    </div>
    <div>
      <h2>Size</h2>
      <ul><li>Height: ${p.height} m</li><li>Weight: ${p.weight} kg</li>${p.habitat ? `<li>Habitat: ${esc(cap(p.habitat.replace(/-/g, ' ')))}</li>` : ''}<li>Catch rate: ${p.captureRate}</li></ul>
    </div>
  </section>

  <section class="box">
    <h2>Evolution</h2>
    ${stages.length > 1 ? `<ol class="evo">${stages.map(s => `<li>${s.map(q => q.id === p.id ? `<b>${esc(q.name)}</b>` : link(q)).join(' / ')}</li>`).join('')}</ol>` : `<p>${esc(p.name)} does not evolve.</p>`}
  </section>

${cardsSection(p)}
  <nav class="pager" aria-label="Pokédex order">
    ${prev ? `<a href="/pokedex/${prev.slug}">← #${pad(prev.id)} ${esc(prev.name)}</a>` : '<span></span>'}
    ${next ? `<a href="/pokedex/${next.slug}">#${pad(next.id)} ${esc(next.name)} →</a>` : '<span></span>'}
  </nav>

  <section class="box">
    <h2>More ${esc(cap(p.types[0]))}-type Pokémon</h2>
    <p class="related">${sameType.map(link).join(' ')}</p>
  </section>

  <p class="cta"><a class="btn" href="/pokedex">Open the interactive Pokédex</a><a class="btn" href="/arena">Play Pixel Arena</a><a class="btn" href="/">Today's events</a></p>
</main>` });
}


// ---------- TCG ----------
const slugify = t => t.toLowerCase().replace(/['’]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const setSlug = new Map();
{ const seen = new Set(['sets']); for (const s of tcg) { let sl = slugify(s.name) || s.id; if (seen.has(sl)) sl = sl + '-' + s.id; seen.add(sl); setSlug.set(s.id, sl); } }
const dexSlug = new Map(dex.map(p => [p.id, p.slug]));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${dd}, ${y}`; };
const setLink = s => `<a href="/tcg/${setSlug.get(s.id)}">${esc(s.name)}</a>`;
// cards per Pokédex number, newest set first
const cardsByDex = new Map();
for (const s of [...tcg].reverse()) for (const c of s.cards) if (c[5]) { const a = cardsByDex.get(c[5]) || cardsByDex.set(c[5], []).get(c[5]); a.push(s); }
function cardsSection(p) {
  const sets = cardsByDex.get(p.id); if (!sets || !sets.length) return '';
  const counts = new Map(); sets.forEach(s => counts.set(s, (counts.get(s) || 0) + 1));
  const top = [...counts.keys()].slice(0, 12);
  return `
  <section class="box">
    <h2>${esc(p.name)} Pokémon TCG cards</h2>
    <p>${esc(p.name)} appears on ${sets.length} English card${sets.length === 1 ? '' : 's'} across ${counts.size} set${counts.size === 1 ? '' : 's'}. Most recent:</p>
    <p class="related">${top.map(s => `${setLink(s)}<small>${counts.get(s) > 1 ? '×' + counts.get(s) : ''}</small>`).join(' ')}</p>
  </section>
`;
}
const dayShift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const usd = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// The set's priciest cards on the latest saved day (cards not priced in the last 8 days are left out; older sets are priced weekly), with the change
// over about a week when there's at least 5 days of history.
export function topCards(s, hist = priceHist, day = priceDay, n = 10) {
  if (!day) return [];
  const fresh = dayShift(day, -8), wk = dayShift(day, -7), rows = [], seen = new Set();
  for (const c of s.cards) {
    const id = siteCard(s, c), pts = hist[id]; if (!pts || !pts.length || seen.has(id)) continue; seen.add(id);
    const last = pts[pts.length - 1]; if (last[0] < fresh) continue;
    const start = pts.find(p => p[0] >= wk && p[0] >= priceSince), span = start ? (Date.parse(last[0]) - Date.parse(start[0])) / 864e5 : 0;
    rows.push({ c, id, price: last[1], pct: span >= 5 ? Math.round((last[1] - start[1]) / start[1] * 100) : null });
  }
  return rows.sort((a, b) => b.price - a.price || (parseInt(a.c[0], 10) || 0) - (parseInt(b.c[0], 10) || 0)).slice(0, n);
}
function topCardsBox(s) {
  const top = topCards(s); if (top.length < 3) return '';
  const pids = tcgpIdsFor(siteSet(s));
  const trend = p => !p ? '' : p > 0 ? `<small class="up">▲ ${p}% this week</small>` : `<small class="down">▼ ${-p}% this week</small>`;
  return `<section class="box">
    <h2>Most valuable ${esc(s.name)} cards</h2>
    <p class="note">TCGplayer market prices in US dollars${priceChanged ? `, as last updated by our price source on ${fmtDate(priceChanged)}` : ''}. Market estimates, not offers to sell.</p>
    <ol class="top-cards">${top.map(({ c, id, price, pct }) => `<li><a href="${cardHref(id) || `/tcg?set=${encodeURIComponent(siteSet(s))}&amp;card=${encodeURIComponent(id)}`}">${c[6] ? `<img src="${esc(c[6])}" alt="" loading="lazy" decoding="async" width="61" height="85">` : '<span class="noimg"></span>'}<span class="tc-name">${esc(c[1])}<small>#${esc(c[0])}${c[2] ? ' · ' + esc(c[2]) : ''}</small></span></a><span class="tc-price">${usd(price)}${trend(pct)}</span><a class="tc-buy" href="${esc(tcgUrl(pids[id], c[1] + ' ' + s.name))}" target="_blank" rel="sponsored noopener" aria-label="Buy ${esc(c[1])} on TCGplayer">Buy</a></li>`).join('')}</ol>
    <p class="note shop">Shop ${esc(s.name)}: <a href="${esc(tcgUrl(null, s.name))}" target="_blank" rel="sponsored noopener">TCGplayer</a> · <a href="${esc(ebayUrl(s.name + ' pokemon card'))}" target="_blank" rel="sponsored noopener">eBay</a>. Shop links are affiliate links: Trainer Desk may earn a small commission if you buy through them, at no extra cost to you.</p>
  </section>
`;
}
// ---- Card pages (card/<slug>.html): one page per valuable English card, so searches like "Charizard ex 199 price" can
// find the site. Cards with a current saved price (last 8 days) of CARD_MIN or more, most valuable first, up to
// CARD_MAX. Facts and the hotlinked picture only (never card text), today's TCGplayer price, its weekly/monthly change and
// a price chart drawn here as SVG. Rebuilt with the prices every day (prices.yml), so --check stays deterministic.
const CARD_MIN = 25, CARD_MAX = 2500;
const tcgCredit = 'Card data from the community <a href="https://pokemontcg.io">Pokémon TCG API</a> and <a href="https://tcgdex.dev">TCGdex</a>; card pictures are linked from their image servers and belong to their respective owners. Prices are TCGplayer market prices saved daily by Trainer Desk.';
const tcgIdMap = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data/tcg-id-map.json'), 'utf8')); } catch (e) { return { sets: {} }; } })();
const cardPages = new Map(); // site card id -> {s, c, slug, pts}
{
  const fresh = priceDay ? dayShift(priceDay, -8) : '', rows = [];
  for (const st of tcg) for (const c of st.cards) {
    const id = siteCard(st, c), pts = (priceHist[id] || []).filter(p => !priceSince || p[0] >= priceSince);
    if (!pts.length) continue; const last = pts[pts.length - 1];
    if (last[0] >= fresh && last[1] >= CARD_MIN) rows.push({ s: st, c, id, pts, price: last[1] });
  }
  rows.sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
  const seen = new Set();
  for (const r of rows.slice(0, CARD_MAX)) {
    if (cardPages.has(r.id)) continue;
    let slug = slugify(`${r.c[1]} ${setSlug.get(r.s.id)} ${r.c[0]}`) || slugify(r.id);
    if (seen.has(slug)) slug = slugify(r.id); seen.add(slug);
    cardPages.set(r.id, { ...r, slug });
  }
}
const cardHref = id => cardPages.has(id) ? `/card/${cardPages.get(id).slug}` : null;
// a bigger copy of the card picture where the source has one (hotlinked)
const bigPic = u => !u ? '' : /images\.pokemontcg\.io\/.+\.png$/.test(u) && !/_hires\.png$/.test(u) ? u.replace(/\.png$/, '_hires.png')
  : /images\.scrydex\.com\/.+\/small$/.test(u) ? u.replace(/\/small$/, '/large') : /assets\.tcgdex\.net\/.+\/low\.webp$/.test(u) ? u.replace(/\/low\.webp$/, '/high.webp') : u;
function priceSvg(pts) {
  if (pts.length < 2) return '';
  const W = 640, H = 200, P = 8, vals = pts.map(p => p[1]), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const t0 = Date.parse(pts[0][0]), t1 = Date.parse(pts[pts.length - 1][0]) || t0 + 1, tx = t => P + (Date.parse(t) - t0) / ((t1 - t0) || 1) * (W - 2 * P);
  const ty = v => P + (1 - (v - lo) / span) * (H - 2 * P), d = pts.map((p, i) => `${i ? 'L' : 'M'}${tx(p[0]).toFixed(1)} ${ty(p[1]).toFixed(1)}`).join(' ');
  return `<figure class="pchart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price from ${usd(pts[0][1])} on ${fmtDate(pts[0][0])} to ${usd(vals[vals.length - 1])} on ${fmtDate(pts[pts.length - 1][0])}" preserveAspectRatio="none"><path d="${d} L${tx(pts[pts.length - 1][0]).toFixed(1)} ${H} L${P} ${H} Z" class="area"/><path d="${d}" class="line"/></svg>
    <figcaption><span>${esc(fmtDate(pts[0][0]))}</span><span>high ${usd(hi)} · low ${usd(lo)}</span><span>${esc(fmtDate(pts[pts.length - 1][0]))}</span></figcaption></figure>`;
}
function cardPage(id) {
  const { s, c, slug, pts } = cardPages.get(id), [num, name, rarity, supertype, types, , pic, artist, hp] = c;
  const url = `${SITE}/card/${slug}`, setUrl = `/tcg/${setSlug.get(s.id)}`, last = pts[pts.length - 1];
  const change = days => { const from = dayShift(last[0], -days), start = pts.find(p => p[0] >= from); if (!start || start[0] === last[0] || (Date.parse(last[0]) - Date.parse(start[0])) / 864e5 < days * 0.6) return null; return (last[1] - start[1]) / start[1] * 100; };
  const pctTxt = v => v == null ? '' : `${v >= 0 ? '▲' : '▼'} ${Math.abs(v) >= 10 ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1)}%`;
  const wk = change(7), mo = change(30), pids = tcgpIdsFor(siteSet(s));
  const m = tcgIdMap.sets && tcgIdMap.sets[s.id], local = s.src === 'tcgdex' ? num : (m && m.cards && m.cards[num] ? m.cards[num].slice(m.cards[num].lastIndexOf('-') + 1) : '');
  const alt = m && m.img && local ? `${m.img}${local}/high.webp` : '';
  const img = bigPic(pic) || alt;
  const facts = [['Set', `<a href="${setUrl}">${esc(s.name)}</a>`], ['Number', `#${esc(num)}${s.printedTotal ? ' of ' + s.printedTotal : ''}`], ['Rarity', esc(rarity || '')],
    ['Card type', esc([supertype, (types || '').split('/').join(' / ')].filter(Boolean).join(' · '))], ['HP', esc(hp || '')], ['Illustrator', esc(artist || '')],
    ['Released', s.releaseDate ? esc(fmtDate(s.releaseDate)) : '']].filter(f => f[1]);
  const others = topCards(s, priceHist, priceDay, 9).filter(r => r.id !== id).slice(0, 8);
  const title0 = `${name} #${num} ${s.name} Price & Value | Trainer Desk`;
  const title = title0.length <= 70 ? title0 : `${name} #${num} (${s.name}) Price`;
  const desc = `${name} (${s.name} #${num}${rarity ? ', ' + rarity : ''}) is worth about ${usd(last[1])} on TCGplayer as of ${fmtDate(last[0])}${wk != null ? `, ${pctTxt(wk)} this week` : ''}. Price history chart, card details and where to buy.`.slice(0, 165);
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'TCG sets', item: SITE + '/tcg/sets' },
    { '@type': 'ListItem', position: 3, name: s.name, item: SITE + setUrl }, { '@type': 'ListItem', position: 4, name: `${name} #${num}`, item: url }] };
  const q = `${name} ${s.name} ${num}`;
  return doc({ title, desc, url, ld, img: ROUTES.tcg.img, current: 'tcg', credit: tcgCredit, ogType: 'article', body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/tcg/sets">TCG sets</a> › <a href="${setUrl}">${esc(s.name)}</a> › <span>${esc(name)} #${esc(num)}</span></nav>
  <section class="box card-hero">
    ${img ? `<img class="card-pic" src="${esc(img)}"${alt && alt !== img ? ` onerror="if(this.src!=='${esc(alt)}')this.src='${esc(alt)}'"` : ''} alt="${esc(name)} (${esc(s.name)} #${esc(num)})" width="300" height="418" decoding="async">` : '<div class="card-pic noimg" aria-hidden="true"></div>'}
    <div class="card-info">
      <h1>${esc(name)} <small>#${esc(num)}</small></h1>
      <p class="num">${esc(s.name)}${rarity ? ' · ' + esc(rarity) : ''}</p>
      <div class="card-price"><b>${usd(last[1])}</b><span>TCGplayer market price · ${esc(fmtDate(last[0]))}</span>
        ${wk != null || mo != null ? `<span class="chg">${wk != null ? `<i class="${wk >= 0 ? 'up' : 'down'}">${pctTxt(wk)}</i> this week` : ''}${wk != null && mo != null ? ' · ' : ''}${mo != null ? `<i class="${mo >= 0 ? 'up' : 'down'}">${pctTxt(mo)}</i> in 30 days` : ''}</span>` : ''}</div>
      <div class="cta"><a class="btn" href="${esc(tcgUrl(pids[id], q))}" target="_blank" rel="sponsored noopener">BUY ON TCGPLAYER</a> <a class="btn" href="${esc(ebayUrl(q))}" target="_blank" rel="sponsored noopener">FIND ON EBAY</a></div>
      <p class="note">Shop links are affiliate links: Trainer Desk may earn a small commission if you buy through them, at no extra cost to you.</p>
    </div>
  </section>
  <section class="box"><h2>Price history</h2>${priceSvg(pts) || '<p>The chart appears once we have saved two or more days of prices.</p>'}
    <p class="note">TCGplayer market prices in US dollars, saved daily by Trainer Desk${priceSince ? ` since ${esc(fmtDate(priceSince))}` : ''}. Market estimates, not offers to sell. <a href="/tcg?set=${encodeURIComponent(siteSet(s))}&amp;card=${encodeURIComponent(id)}">Open in the card browser</a> to add it to your watchlist or binder.</p></section>
  <section class="box"><h2>Card details</h2><dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>
  ${others.length ? `<section class="box"><h2>More valuable ${esc(s.name)} cards</h2><ol class="top-cards">${others.map(r => { const h = cardHref(r.id) || `/tcg?set=${encodeURIComponent(siteSet(s))}&amp;card=${encodeURIComponent(r.id)}`;
    return `<li><a href="${h}">${r.c[6] ? `<img src="${esc(r.c[6])}" alt="" loading="lazy" decoding="async" width="61" height="85">` : '<span class="noimg"></span>'}<span class="tc-name">${esc(r.c[1])}<small>#${esc(r.c[0])}${r.c[2] ? ' · ' + esc(r.c[2]) : ''}</small></span></a><span class="tc-price">${usd(r.price)}</span></li>`; }).join('')}</ol>
    <p class="note">See every card in <a href="${setUrl}">${esc(s.name)}</a> or the <a href="/tcg/most-valuable-cards">most valuable cards overall</a>.</p></section>` : ''}
</main>` });
}
function mostValuablePage() {
  const top = [...cardPages.values()].slice(0, 100), url = `${SITE}/tcg/most-valuable-cards`;
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'TCG sets', item: SITE + '/tcg/sets' },
    { '@type': 'ListItem', position: 3, name: 'Most valuable cards', item: url }] };
  return doc({ title: 'Most Valuable Pokémon Cards Right Now (Prices) | Trainer Desk',
    desc: `The 100 most valuable English Pokémon TCG cards by today's TCGplayer market price${top.length ? `, led by ${top[0].c[1]} (${top[0].s.name}) at ${usd(top[0].price)}` : ''}. Updated daily.`.slice(0, 165),
    url, ld, img: ROUTES.tcg.img, current: 'tcg', credit: tcgCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/tcg/sets">TCG sets</a> › <span>Most valuable cards</span></nav>
  <h1 class="page-h1">Most valuable Pokémon cards right now</h1>
  <p class="intro">The 100 most valuable English cards by TCGplayer market price${priceDay ? `, as of ${esc(fmtDate(priceDay))}` : ''}. Updated every day. Tap a card for its price history.</p>
  <section class="box"><ol class="top-cards">${top.map(r => `<li><a href="/card/${r.slug}">${r.c[6] ? `<img src="${esc(r.c[6])}" alt="" loading="lazy" decoding="async" width="61" height="85">` : '<span class="noimg"></span>'}<span class="tc-name">${esc(r.c[1])}<small>${esc(r.s.name)} #${esc(r.c[0])}</small></span></a><span class="tc-price">${usd(r.price)}</span></li>`).join('')}</ol>
  <p class="note">Market estimates, not offers to sell.</p></section>
</main>` });
}

function setPage(s, i) {
  const url = `${SITE}/tcg/${setSlug.get(s.id)}`;
  const n = s.cards.length, secret = Math.max(0, (s.total || n) - (s.printedTotal || 0));
  const by = (k, f = x => x) => s.cards.reduce((m, c) => { const v = f(c[k]); if (v) m.set(v, (m.get(v) || 0) + 1); return m; }, new Map());
  const rar = [...by(2)].sort((a, b) => b[1] - a[1]);
  const sup = by(3);
  const types = [...by(4, v => v.split('/')[0])].sort((a, b) => b[1] - a[1]);
  const artists = [...by(7)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const legal = s.standard ? 'legal in the Standard and Expanded formats' : s.expanded ? 'legal in the Expanded format (rotated out of Standard)' : 'not legal in Standard or Expanded';
  const y = s.releaseDate.slice(0, 4), mon = MONTHS[+s.releaseDate.slice(5, 7) - 1];
  const intro = `${s.name} is a Pokémon TCG expansion in the ${s.series} series, released in English on ${fmtDate(s.releaseDate)}. ` +
    (s.printedTotal && secret ? `Its main set has ${s.printedTotal} cards, plus ${secret} secret rare${secret === 1 ? '' : 's'} numbered beyond the set (${s.total} in total). ` : `It has ${s.total || n} cards. `) +
    `It includes ${sup.get('Pokémon') || 0} Pokémon, ${sup.get('Trainer') || 0} Trainer and ${sup.get('Energy') || 0} Energy cards, and is ${legal}.`;
  const t0 = `${s.name} Set List & Card Checklist | Trainer Desk`;
  const title = t0.length <= 65 ? t0 : (`${s.name}: Pokémon TCG Card List`.length <= 65 ? `${s.name}: Pokémon TCG Card List` : trim(s.name, 50) + ' Card List');
  const desc = trim(`${s.name}${s.ptcgoCode ? ` (${s.ptcgoCode})` : ''} is a ${s.series} Pokémon TCG set released ${mon} ${y} with ${s.total || n} cards. Full checklist with rarities, card images and live market prices.`, 160);
  const series = tcg.filter(x => x.series === s.series);
  const prev = tcg[i - 1], next = tcg[i + 1];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: 'Pokémon TCG sets', item: SITE + '/tcg/sets' },
    { '@type': 'ListItem', position: 3, name: s.name, item: url }] };
  const card = c => {
    const name = c[5] && dexSlug.has(c[5]) && c[3] === 'Pokémon' ? `<a href="/pokedex/${dexSlug.get(c[5])}">${esc(c[1])}</a>` : esc(c[1]);
    return `<li>${c[6] ? `<img src="${esc(c[6])}" alt="${esc(c[1])} #${esc(c[0])}" loading="lazy" decoding="async" width="245" height="342">` : '<span class="noimg"></span>'}<span class="cn">#${esc(c[0])}</span> ${name}${c[2] ? `<small>${esc(c[2])}</small>` : ''}</li>`;
  };
  return doc({ title, desc, url, ld, img: ROUTES.tcg.img, current: 'tcg', credit: tcgCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/tcg/sets">Pokémon TCG sets</a> › <span>${esc(s.name)}</span></nav>
  <section class="hero box">
    ${s.logo ? `<img class="logo-img" src="${esc(s.logo)}" alt="${esc(s.name)} logo" width="240" height="90">` : ''}
    <div>
      <p class="num">${esc(s.series)} series${s.ptcgoCode ? ' · ' + esc(s.ptcgoCode) : ''}</p>
      <h1>${esc(s.name)}</h1>
      <p class="meta">Released ${fmtDate(s.releaseDate)} · ${s.total || n} cards</p>
      <p class="types">${s.standard ? '<span class="type legal">Standard</span>' : ''}${s.expanded ? '<span class="type legal">Expanded</span>' : ''}</p>
    </div>
  </section>
  <p class="intro">${esc(intro)}</p>
  <p class="cta"><a class="btn" href="/tcg?set=${encodeURIComponent(siteSet(s))}">See live prices &amp; add cards to your binder</a></p>
  ${topCardsBox(s)}
  <section class="box two">
    <div>
      <h2>Cards by rarity</h2>
      <table class="stats">${rar.map(([r, c]) => `<tr><th scope="row">${esc(r)}</th><td class="v">${c}</td></tr>`).join('')}</table>
    </div>
    <div>
      <h2>Pokémon by type</h2>
      <p>${types.map(([t, c]) => `<span class="type" style="background:${TYPE_COLORS[t.toLowerCase()] || (t === 'Colorless' ? '#A8A77A' : t === 'Lightning' ? '#F7D02C' : t === 'Darkness' ? '#705746' : t === 'Metal' ? '#B7B7CE' : '#888')}">${esc(t)} ${c}</span>`).join(' ') || 'None'}</p>
    </div>
  </section>

  <section class="box">
    <h2>${esc(s.name)} card list</h2>
    <ul class="cards">${s.cards.map(card).join('')}</ul>
  </section>

  ${artists.length ? `<section class="box"><h2>Illustrators</h2><p>${artists.length} illustrator${artists.length === 1 ? '' : 's'} worked on ${esc(s.name)}. Most cards: ${esc(artists.slice(0, 8).map(([a, c]) => `${a} (${c})`).join(', '))}.</p></section>` : ''}

  <nav class="pager" aria-label="Release order">
    ${prev ? `<a href="/tcg/${setSlug.get(prev.id)}">← ${esc(prev.name)}</a>` : '<span></span>'}
    ${next ? `<a href="/tcg/${setSlug.get(next.id)}">${esc(next.name)} →</a>` : '<span></span>'}
  </nav>
  <section class="box">
    <h2>More ${esc(s.series)} sets</h2>
    <p class="related">${series.filter(x => x !== s).map(setLink).join(' ') || 'None'}</p>
    <p><a href="/tcg/sets">All Pokémon TCG sets →</a></p>
  </section>
</main>` });
}
function setsIndex() {
  const bySeries = new Map();
  for (const s of [...tcg].reverse()) (bySeries.get(s.series) || bySeries.set(s.series, []).get(s.series)).push(s);
  const url = SITE + '/tcg/sets';
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: 'Pokémon TCG sets', item: url }] };
  return doc({ title: 'All Pokémon TCG Sets: Release Dates & Card Lists | Trainer Desk',
    desc: `Every English Pokémon TCG set from Base Set to ${tcg[tcg.length - 1].name}: ${tcg.length} sets with release dates, card counts and full card checklists.`,
    url, ld, img: ROUTES.tcg.img, current: 'tcg', credit: tcgCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Pokémon TCG sets</span></nav>
  <h1 class="page-h1">All Pokémon TCG sets</h1>
  <p class="intro">${tcg.length} English Pokémon TCG sets, newest first, grouped by series. Each set page has the full card list with rarities and images; open the <a href="/tcg">TCG browser</a> for live market prices and your binder.</p>
  ${[...bySeries].map(([series, sets]) => `<section class="box"><h2>${esc(series)}</h2><ul class="setlist">${sets.map(s => `<li>${setLink(s)}<small>${fmtDate(s.releaseDate)} · ${s.total || s.cards.length} cards</small></li>`).join('')}</ul></section>`).join('\n  ')}
</main>` });
}


// ---------- GO event pages ----------
// Facts snapshot (scripts/fetch-events.mjs) + our hand-written notes, read straight out of index.html so the app and the
// pages always agree. "Today" is the snapshot date, so --check is deterministic. Pages stay up 30 days after an event ends.
const evData = fs.existsSync(path.join(root, 'data/events.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'data/events.json'), 'utf8')) : { fetchedAt: '1970-01-01', events: [] };
const notesSrc = indexHtml.slice(indexHtml.indexOf('const EVENT_NOTES={'), indexHtml.indexOf('function eventNote(ev)'));
const { EVENT_NOTES, EVENT_NOTE_PATTERNS } = Function(notesSrc + '\nreturn { EVENT_NOTES, EVENT_NOTE_PATTERNS };')();
const noteFor = id => EVENT_NOTES[id] || (EVENT_NOTE_PATTERNS.find(([re]) => re.test(id)) || [])[1] || null;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON3 = MONTHS.map(m => m.slice(0, 3));
const isLocal = t => !/(Z|[+-]\d\d:?\d\d)$/.test(t);
function when(t) { // deterministic, no locale: "Tue, Oct 27, 10:00 AM" (+ "UTC" for worldwide times)
  const d = new Date(isLocal(t) ? t + 'Z' : t); if (isNaN(d)) return t;
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${DAYS[d.getUTCDay()]}, ${MON3[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}, ${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}${isLocal(t) ? '' : ' UTC'}`;
}
const typeName = t => (t || 'event').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/^Go /, 'GO ').replace(/^Pokemon /, 'Pokémon ');
const dayNum = t => Math.floor(Date.parse((isLocal(t) ? t + 'Z' : t)) / 864e5);
const today = Math.floor(Date.parse(evData.fetchedAt + 'T00:00:00Z') / 864e5);
const IN_PERSON = /^(wild-area|city-safari|pokemon-go-tour|pokemon-go-fest|safari-zone)$/;
// specific notes (EVENT_NOTES) get a page until 30 days after the end; shared series notes only within 60 days of the
// start, so one note doesn't become many near-identical pages
const pagedEvents = evData.events.filter(e => (EVENT_NOTES[e.id] || (noteFor(e.id) && dayNum(e.start) <= today + 60)) && dayNum(e.end) >= today - 30);
const evPaged = new Set(pagedEvents.map(e => e.id));
const evUrl = e => evPaged.has(e.id) ? `/go/${e.id}` : `/go?event=${encodeURIComponent(e.id)}`;
const evCredit = 'Event dates and facts via the community <a href="https://github.com/bigfoott/ScrapedDuck">ScrapedDuck</a> feed (gathered by LeekDuck); notes written by Trainer Desk from the official announcements.';

function eventPage(e) {
  const n = noteFor(e.id), url = `${SITE}/go/${e.id}`, ended = dayNum(e.end) < today, local = isLocal(e.start);
  const desc = trim(`${e.name}: ${n.summary} Dates, bonuses and tips for this Pokémon GO event.`, 158);
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Pokémon GO events', item: SITE + '/go/events' },
      { '@type': 'ListItem', position: 3, name: e.name, item: url }] }];
  if (!IN_PERSON.test(e.type)) ld.push({ '@context': 'https://schema.org', '@type': 'Event', name: e.name, description: n.summary,
    startDate: e.start.replace(/\.000/, ''), endDate: e.end.replace(/\.000/, ''), eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', location: { '@type': 'VirtualLocation', url } });
  const facts = [];
  if (e.bosses.length) facts.push(['Raid bosses', e.bosses]);
  if (e.spotlight && e.spotlight.mons.length) facts.push(['Featured Pokémon', e.spotlight.mons.concat(e.spotlight.bonus ? [`Bonus during the hour: ${e.spotlight.bonus}`] : [])]);
  const checked = (() => { const [y, m, d] = n.checked.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; })();
  return doc({ title: `${e.name}: Pokémon GO Event Guide | Trainer Desk`, desc, url, ld, img: ROUTES.go.img, current: 'go', ogType: 'article', credit: evCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/go/events">GO events</a> › <span>${esc(e.name)}</span></nav>
  <section class="box ev-hero">
    <span class="type ev-kind">${esc(typeName(e.type))}</span>
    <h1>${esc(e.name)}</h1>
    <p class="meta">${esc(when(e.start))} → ${esc(when(e.end))}${local ? ' (your local time: it happens at local time everywhere)' : ' (the same moment worldwide)'}</p>
    ${ended ? '<p class="ev-ended">This event has ended.</p>' : ''}
    <p class="ev-sum">${esc(n.summary)}</p>
    <div class="cta"><a class="btn" href="/go?event=${encodeURIComponent(e.id)}">${ended ? 'SEE CURRENT EVENTS' : 'COUNTDOWN &amp; ADD TO CALENDAR'}</a></div>
  </section>
  ${n.lists.map(([h, items]) => `<section class="box"><h2>${esc(h)}</h2><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join('\n  ')}
  ${facts.map(([h, items]) => `<section class="box"><h2>${esc(h)}</h2><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join('\n  ')}
  ${n.tip ? `<section class="box"><h2>Tip</h2><p>${esc(n.tip)}</p></section>` : ''}
  <p class="intro">Written by Trainer Desk from the official announcement, checked ${checked}. Details can change, so check in game. See <a href="/go/events">all upcoming GO events</a> or the <a href="/go">live event tracker</a> for raid bosses and counters.</p>
</main>` });
}
function eventsIndex() {
  const live = evData.events.filter(e => dayNum(e.start) <= today && dayNum(e.end) >= today);
  const soon = evData.events.filter(e => dayNum(e.start) > today && dayNum(e.start) <= today + 60);
  const url = SITE + '/go/events';
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Pokémon GO events', item: url }] };
  const li = (e, live) => `<li><a href="${evUrl(e)}">${esc(e.name)}</a><small>${esc(typeName(e.type))} · ${live ? 'ends ' + esc(when(e.end).replace(/, \d{4},/, ',')) : esc(when(e.start).replace(/, \d{4},/, ','))}${evPaged.has(e.id) ? ' · guide' : ''}</small></li>`;
  return doc({ title: 'Pokémon GO Events: Current & Upcoming Schedule | Trainer Desk',
    desc: `Every current and upcoming Pokémon GO event (${live.length + soon.length} listed): dates, raid bosses, Spotlight Hours, Community Day and our own event guides.`,
    url, ld, img: ROUTES.go.img, current: 'go', credit: evCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>GO events</span></nav>
  <h1 class="page-h1">Pokémon GO events</h1>
  <p class="intro">Current and upcoming events for the next two months. Events marked "guide" have Trainer Desk notes; the <a href="/go">live tracker</a> has countdowns, raid bosses and counters. A short summary: <a href="/week">this week</a>. Updated ${fmtDate(evData.fetchedAt)}.</p>
  <section class="box"><h2>Happening now</h2>${live.length ? `<ul class="setlist">${live.map(e => li(e, true)).join('')}</ul>` : '<p>Nothing running right now.</p>'}</section>
  <section class="box"><h2>Coming up</h2>${soon.length ? `<ul class="setlist">${soon.map(e => li(e, false)).join('')}</ul>` : '<p>No upcoming events announced yet.</p>'}</section>
</main>` });
}

// /week: "This week in Pokémon GO & the Pokémon TCG": events starting in the next 7 days (linked to their guides) and the
// week's biggest price moves (prices/movers.json), with a ready-to-paste post for Reddit/Discord. Rebuilt daily by the
// event and price jobs; deterministic (event snapshot date, saved movers).
const moversData = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'prices/movers.json'), 'utf8')); } catch (e) { return null; } })();
const SKIP_WEEK = /raid-hour|spotlight|go-battle-league/;
function weekPage() {
  const until = today + 7, url = SITE + '/week';
  const RAIDS = /^(raid-battles|max-mondays)$/; // boss rotations: one line in the post, listed on the page
  const evs = evData.events.filter(e => dayNum(e.start) >= today && dayNum(e.start) < until && !SKIP_WEEK.test(e.type || '')).sort((a, b) => a.start.localeCompare(b.start));
  const live = evData.events.filter(e => dayNum(e.start) < today && dayNum(e.end) >= today && dayNum(e.end) < until && !SKIP_WEEK.test(e.type || '')).sort((a, b) => a.end.localeCompare(b.end));
  const big = evs.filter(e => !RAIDS.test(e.type || '')), bosses = evs.filter(e => RAIDS.test(e.type || ''));
  const bossName = e => e.name.replace(/\s*\((Normal|[A-Z][a-z]+ Forme?)[^)]*\)/, '').replace(/\s+in (5-star |Mega |Shadow )?Raid Battles$|\s+in (Mega|Shadow) Raids$|\s+during Max Monday$/, '').trim();
  const day = t => when(t).replace(/, \d{4},/, ',');
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const short = n => { const [, m, d] = iso(n).split('-').map(Number); return [MONTHS[m - 1].slice(0, 3), d]; };
  const [m1, d1] = short(today), [m2, d2] = short(until - 1), year = iso(until - 1).slice(0, 4);
  const fromTo = m1 === m2 ? `${m1} ${d1}–${d2}, ${year}` : `${m1} ${d1} – ${m2} ${d2}, ${year}`;
  const mv = moversData && !moversData.waiting ? moversData : null;
  const up = mv ? mv.risers.slice(0, 5) : [], down = mv ? mv.fallers.slice(0, 5) : [];
  const usd = n => '$' + n.toFixed(2), pct = r => `${r.pct > 0 ? '+' : '−'}${Math.abs(r.pct) >= 10 ? Math.round(Math.abs(r.pct)) : Math.abs(r.pct).toFixed(1)}%`;
  const cardUrl = r => `/tcg?set=${encodeURIComponent(r.set)}&card=${encodeURIComponent(r.id)}`;
  const post = [`**This week in Pokémon GO & the Pokémon TCG (${fromTo})**`, '',
    ...(evs.length || live.length ? ['**Pokémon GO**', ...big.map(e => `- ${day(e.start)}: ${e.name} ${SITE}${evUrl(e)}`),
      ...(bosses.length ? [`- New raid and Max Battle bosses: ${[...new Set(bosses.map(bossName))].join(', ')}`] : []),
      ...live.filter(e => !RAIDS.test(e.type || '')).map(e => `- Ends ${day(e.end)}: ${e.name} ${SITE}${evUrl(e)}`), ''] : []),
    ...(up.length ? [`**Biggest TCG price risers** (TCGplayer market, last ${mv.window} days)`, ...up.map(r => `- ${r.name} (${r.setName} #${r.num}): ${usd(r.from)} → ${usd(r.to)} (${pct(r)})`), ''] : []),
    ...(down.length ? ['**Biggest fallers**', ...down.map(r => `- ${r.name} (${r.setName} #${r.num}): ${usd(r.from)} → ${usd(r.to)} (${pct(r)})`), ''] : []),
    `Full schedule, event guides and card prices (free, unofficial fan site): ${SITE}/week`].join('\n');
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trainer Desk', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'This week', item: url }] };
  const evLi = (e, end) => `<li><a href="${evUrl(e)}">${esc(e.name)}</a><small>${esc(typeName(e.type))} · ${end ? 'ends ' + esc(day(e.end)) : esc(day(e.start))}${evPaged.has(e.id) ? ' · guide' : ''}</small></li>`;
  const mvLi = r => `<li><a href="${cardUrl(r)}">${esc(r.name)}</a><small>${esc(r.setName)} #${esc(r.num)} · ${usd(r.from)} → ${usd(r.to)} (${pct(r)})</small></li>`;
  return doc({ title: `This Week in Pokémon GO & the Pokémon TCG (${fromTo}) | Trainer Desk`,
    desc: `Pokémon GO events this week${evs.length ? ` (${evs.slice(0, 2).map(e => e.name).join(', ')})` : ''} and the biggest Pokémon TCG price moves, updated daily.`.slice(0, 160),
    url, ld, img: ROUTES.go.img, current: 'go', credit: evCredit, body: `<main class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>This week</span></nav>
  <h1 class="page-h1">This week in Pokémon GO &amp; the TCG</h1>
  <p class="intro">${esc(fromTo)}. Updated every day. See <a href="/go/events">all upcoming GO events</a> or the <a href="/tcg?view=movers">price movers</a> for more.</p>
  <section class="box"><h2>Pokémon GO: starting this week</h2>${evs.length ? `<ul class="setlist">${evs.map(e => evLi(e)).join('')}</ul>` : '<p>No new events start this week.</p>'}</section>
  ${live.length ? `<section class="box"><h2>Ending this week</h2><ul class="setlist">${live.map(e => evLi(e, true)).join('')}</ul></section>` : ''}
  <section class="box"><h2>TCG prices: biggest risers</h2>${up.length ? `<ul class="setlist">${up.map(mvLi).join('')}</ul><p class="meta">TCGplayer market prices, change over the last ${mv.window} days (cards worth $${mv.minPrice}+).</p>` : '<p>Not enough price history this week yet.</p>'}</section>
  ${down.length ? `<section class="box"><h2>TCG prices: biggest fallers</h2><ul class="setlist">${down.map(mvLi).join('')}</ul></section>` : ''}
  <section class="box"><h2>Share this week</h2><p>A ready-made post for Reddit or Discord (links included):</p>
    <textarea id="week-post" readonly rows="10" aria-label="Post text" style="width:100%;box-sizing:border-box;font-size:16px;font-family:inherit;padding:10px;border-radius:8px">${esc(post)}</textarea>
    <div class="cta"><button type="button" class="btn" id="week-copy">COPY FOR REDDIT / DISCORD</button> <span id="week-msg" role="status"></span></div>
    <script>document.getElementById("week-copy").addEventListener("click",async()=>{const t=document.getElementById("week-post"),m=document.getElementById("week-msg");try{await navigator.clipboard.writeText(t.value);m.textContent="Copied!";}catch(e){t.focus();t.select();m.textContent="Selected: press Ctrl+C / Cmd+C to copy.";}});</script>
  </section>
</main>` });
}

function sitemap() {
  const urls = [...Object.values(ROUTES).map(r => [r.path, r.path === '/' ? '1.0' : '0.8', 'daily']), ...dex.map(p => ['/pokedex/' + p.slug, '0.6', 'monthly']), ['/tcg/sets', '0.7', 'weekly'], ['/tcg/most-valuable-cards', '0.7', 'daily'], ...[...cardPages.values()].map(r => ['/card/' + r.slug, '0.5', 'daily']), ...[...tcg].reverse().map(t => ['/tcg/' + setSlug.get(t.id), '0.6', 'weekly']), ['/go/events', '0.7', 'daily'], ['/week', '0.7', 'daily'], ...pagedEvents.map(e => ['/go/' + e.id, '0.6', 'daily'])];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(([u, pr, f]) => `  <url><loc>${SITE}${u}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>\n`).join('') + '</urlset>\n';
}

const check = process.argv.includes('--check');
const files = new Map(dex.map(p => [path.join('pokedex', p.slug + '.html'), page(p)]));
tcg.forEach((t, i) => files.set(path.join('tcg', setSlug.get(t.id) + '.html'), setPage(t, i)));
files.set(path.join('tcg', 'sets.html'), setsIndex());
for (const id of cardPages.keys()) files.set(path.join('card', cardPages.get(id).slug + '.html'), cardPage(id));
files.set(path.join('tcg', 'most-valuable-cards.html'), mostValuablePage());
for (const e of pagedEvents) files.set(path.join('go', e.id + '.html'), eventPage(e));
files.set(path.join('go', 'events.html'), eventsIndex());
files.set('week.html', weekPage());
// compact name list for the Who's That Pokémon? puzzle: [id, name, types, generation, page slug]
files.set(path.join('assets', 'pokedex-names.json'), JSON.stringify(dex.map(p => [p.id, p.name, p.types, p.gen, p.slug])));
// sets only TCGdex has (newer than the pokemon-tcg-data snapshot): the TCG tab adds these to pokemontcg.io's set list
files.set(path.join('assets', 'tcg-new-sets.json'), JSON.stringify(tcg.filter(s => s.src === 'tcgdex').map(s => ({ id: s.id, name: s.name, releaseDate: s.releaseDate }))) + '\n');
files.set('sitemap.xml', sitemap());
// ---- tcgdata/: the TCG tab's own card catalog (facts + hotlinked picture links, from data/tcg.json; no card text),
// so it no longer depends on a live card API (pokemontcg.io shuts down March 1, 2027; TCGdex stays as the live backup).
// Card and set IDs are the site's (siteSet/siteCard), so binders, links and saved prices match. Not under assets/,
// which browsers cache for a week: new sets must show up the day they're added.
//   tcgdata/sets.json   [{id, name, series, releaseDate "YYYY/MM/DD", printedTotal, code, logo (hotlinked)}] newest first
//   tcgdata/<id>.json   {id, name, printedTotal, img, cards:[[num, name, rarity, supertype, types, hp, artist, picture, tcgdexLocalId]]}
//                       img + tcgdexLocalId + "/low.webp" = the card's TCGdex picture, the fallback if the main link fails
//   tcgdata/search.json {sets:{id:[name, printedTotal, code]}, cards:[[cardId, name, number]]} for the card finder/scanner
const idMap = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data/tcg-id-map.json'), 'utf8')); } catch (e) { return { sets: {} }; } })();
const catalog = [...tcg].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.id.localeCompare(b.id));
files.set(path.join('tcgdata', 'sets.json'), JSON.stringify(catalog.map(t => ({ id: siteSet(t), name: t.name, series: t.series, releaseDate: t.releaseDate.replace(/-/g, '/'), printedTotal: t.printedTotal || 0, code: t.ptcgoCode || '', logo: t.logo || '' }))) + '\n');
const search = { sets: {}, cards: [] };
for (const t of catalog) {
  const sid = siteSet(t), m = idMap.sets && idMap.sets[t.id];
  let img = (m && m.img) || '';
  const local = c => { if (t.src === 'tcgdex') return c[0]; const tid = m && m.cards && m.cards[c[0]]; return tid ? tid.slice(tid.lastIndexOf('-') + 1) : ''; };
  if (!img && t.src === 'tcgdex') { const one = t.cards.find(c => /^https:\/\/assets\.tcgdex\.net\/.+\/low\.webp$/.test(c[6])); if (one) img = one[6].replace(/[^/]+\/low\.webp$/, ''); }
  files.set(path.join('tcgdata', sid + '.json'), JSON.stringify({ id: sid, name: t.name, printedTotal: t.printedTotal || 0, img,
    cards: t.cards.map(c => [siteCard(t, c).slice(sid.length + 1), c[1], c[2], c[3], c[4], c[8] || '', c[7], c[6], img ? local(c) : '']) }) + '\n');
  search.sets[sid] = [t.name, t.printedTotal || 0, t.ptcgoCode || ''];
  for (const c of t.cards) search.cards.push([siteCard(t, c), c[1], siteCard(t, c).slice(sid.length + 1)]);
}
files.set(path.join('tcgdata', 'search.json'), JSON.stringify(search) + '\n');
// Japanese cards (data/tcg-ja.json, from scripts/fetch-japan.mjs): same file format with jp- IDs, plus the Japanese name.
//   tcgdata/jp-sets.json  [{id, name, nameJa, releaseDate, printedTotal, code}] newest first
//   tcgdata/jp-<id>.json  {id, name, printedTotal, img:"", cards:[[num, name, rarity, supertype, types, hp, "", picture, "", nameJa]]}
const tcgJa = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data/tcg-ja.json'), 'utf8')).sets || []; } catch (e) { return []; } })();
if (tcgJa.length) {
  files.set(path.join('tcgdata', 'jp-sets.json'), JSON.stringify(tcgJa.map(t => ({ id: t.id, name: t.name, nameJa: t.nameJa || '', releaseDate: String(t.releaseDate || '').replace(/-/g, '/'), printedTotal: t.printedTotal || 0, code: t.code || '' }))) + '\n');
  for (const t of tcgJa) {
    const nopic = new Set(t.nopic || []);
    files.set(path.join('tcgdata', t.id + '.json'), JSON.stringify({ id: t.id, name: t.name, printedTotal: t.printedTotal || 0, img: '',
      cards: t.cards.map(c => [c[0], c[1], c[2], c[3], c[4], c[5], '', t.img && !nopic.has(c[0]) ? t.img + encodeURIComponent(c[0]) + '/low.webp' : '', '', c[6] !== c[1] ? c[6] : '']) }) + '\n');
  }
}
const stale = [];
if (!check) for (const d of ['pokedex', 'tcg', 'go', 'tcgdata', 'card']) fs.mkdirSync(path.join(root, d), { recursive: true });
for (const [rel, html] of files) {
  const f = path.join(root, rel);
  if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) stale.push(rel); }
  else fs.writeFileSync(f, html);
}
if (!check) for (const d of ['pokedex', 'tcg', 'go', 'tcgdata', 'card']) for (const n of fs.readdirSync(path.join(root, d))) if (!files.has(path.join(d, n))) fs.unlinkSync(path.join(root, d, n));
if (check) {
  const extra = ['pokedex', 'tcg', 'go', 'tcgdata', 'card'].flatMap(d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter(n => !files.has(path.join(d, n))) : []);
  if (stale.length || extra.length) { console.error(`Static pages out of date (${stale.length} changed, ${extra.length} extra) — run: npm run static-pages`); process.exit(1); }
  console.log(`static pages up to date (${dex.length} Pokémon, ${tcg.length} sets, ${pagedEvents.length} event guides)`);
} else console.log(`wrote ${dex.length} Pokémon pages, ${tcg.length} set pages, the set index, ${pagedEvents.length} event guides + index and sitemap.xml`);
