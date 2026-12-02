// Card pages (card/<slug>.html, built by scripts/build-pages.mjs from data/tcg.json + prices/): one per valuable English
// card, with facts (no card text), today's price, a price chart, affiliate buy links with the disclosure, links from the
// set pages and the sitemap; phone layout and dark mode. Usage: node tests/card-pages.test.js
const { chromium } = require('playwright');
const { serve } = require('./serve');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
let failures = 0;
const check = (l, ok, x) => { console.log((ok ? 'PASS' : 'FAIL') + '  ' + l + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) failures++; };
(async () => {
  const files = fs.existsSync(path.join(root, 'card')) ? fs.readdirSync(path.join(root, 'card')).filter(f => f.endsWith('.html')) : [];
  check('hundreds of card pages built', files.length >= 500, files.length);
  const pick = files.find(f => /^charizard-ex-151-199\.html$/.test(f)) || files[0];
  const html = fs.readFileSync(path.join(root, 'card', pick), 'utf8');
  check('title and description name the card, its set and its price', /<title>[^<]+#\d+[^<]+Price/.test(html) && /<meta name="description" content="[^"]+ is worth about \$[\d,]+\.\d\d on TCGplayer/.test(html));
  check('price, chart, facts, breadcrumb data', /class="card-price"><b>\$[\d,]+\.\d\d<\/b>/.test(html) && /<figure class="pchart"><svg/.test(html) && /<dt>Rarity<\/dt>/.test(html) && /"@type":"BreadcrumbList"/.test(html));
  const shop = [...html.matchAll(/<a [^>]*href="https:\/\/www\.(tcgplayer|ebay)\.com[^"]*"[^>]*>/g)].map(m => m[0]);
  check('shop links are rel="sponsored" with the commission disclosure', shop.length >= 2 && shop.every(a => /rel="sponsored noopener"/.test(a)) && /may earn a small commission/.test(html), shop);
  check('card credit, not the Pokédex one', /Card data from the community/.test(html) && !/sprites are linked from PokéAPI/.test(html));
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data/tcg.json'), 'utf8'));
  check('no card text in the page (the dataset has none either)', !/"(attacks|abilities|flavorText|rules)"/.test(fs.readFileSync(path.join(root, 'data/tcg.json'), 'utf8').slice(0, 2e6)) && !/Explosive Vortex|Brave Wing/.test(html));
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  check('every card page is in the sitemap, plus the most valuable list', files.every(f => sitemap.includes(`/card/${f.replace(/\.html$/, '')}</loc>`)) && sitemap.includes('/tcg/most-valuable-cards</loc>'));
  const setPages = fs.readdirSync(path.join(root, 'tcg')).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(path.join(root, 'tcg', f), 'utf8'));
  check('set pages link their valuable cards to the card pages', setPages.some(h => /href="\/card\/[a-z0-9-]+"/.test(h)));
  const mv = fs.readFileSync(path.join(root, 'tcg/most-valuable-cards.html'), 'utf8');
  check('most valuable list: 100 cards linking to their pages', (mv.match(/<li><a href="\/card\//g) || []).length === Math.min(100, files.length));
  const { base, close } = await serve();
  const b = await chromium.launch();
  for (const scheme of ['light', 'dark']) for (const w of [320, 375, 1024]) {
    const page = await b.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme }); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + '/card/' + pick.replace(/\.html$/, ''));
    const lay = await page.evaluate(() => { const small = [...document.querySelectorAll('a.btn, .links a, .top-cards a')].filter(a => { const r = a.getBoundingClientRect(); return r.width && r.height < 44; }).map(a => a.textContent.slice(0, 20));
      const b = getComputedStyle(document.querySelector('.card-price b')), box = getComputedStyle(document.querySelector('.box'));
      return { small, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, price: b.color, bg: box.backgroundColor }; });
    check(`${w}px ${scheme}: 44px tap targets, no sideways scroll, price readable`, !lay.small.length && lay.overflow <= 0 && lay.price !== lay.bg, lay);
    check(`${w}px ${scheme}: no JS errors`, !errors.length, errors);
    await page.close();
  }
  await b.close(); close();
  console.log(failures ? `\n${failures} CARD PAGE CHECK(S) FAILED` : '\nALL CARD PAGE CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})();
