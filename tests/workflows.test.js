// The daily/weekly data jobs commit what scripts/build-pages.mjs writes. A generated file missing from a job's
// `git add` list stays modified, `git pull --rebase` refuses to run and the whole run's work is lost (this happened to
// week.html in Nov 2026). Checks every job that runs build-pages lists every folder/file the builder writes.
// Usage: node tests/workflows.test.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
let failures = 0;
const check = (l, ok, x) => { console.log((ok ? 'PASS' : 'FAIL') + '  ' + l + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) failures++; };
const builder = fs.readFileSync(path.join(root, 'scripts/build-pages.mjs'), 'utf8');
// outputs: files.set(path.join('<dir>', ...)) / files.set('<file>', ...) plus the cleaned-up folders
const outs = new Set();
for (const m of builder.matchAll(/files\.set\(\s*path\.join\(\s*'([^']+)'/g)) outs.add(m[1]);
for (const m of builder.matchAll(/files\.set\(\s*'([^']+)'/g)) outs.add(m[1]);
for (const m of builder.matchAll(/for \(const d of \[([^\]]+)\]\)/g)) for (const d of m[1].matchAll(/'([^']+)'/g)) outs.add(d[1]);
check('found the builder\'s outputs', outs.has('week.html') && outs.has('tcgdata') && outs.has('sitemap.xml'), [...outs]);
const covers = (list, out) => list.some(a => out === a || out.startsWith(a + '/'));
for (const f of fs.readdirSync(path.join(root, '.github/workflows')).filter(f => /\.ya?ml$/.test(f))) {
  const y = fs.readFileSync(path.join(root, '.github/workflows', f), 'utf8');
  if (!/scripts\/build-pages\.mjs/.test(y)) continue;
  const add = (y.match(/git add -A ([^\n]+)/) || [])[1]; const list = add ? add.trim().split(/\s+/) : [];
  const missing = [...outs].filter(o => !covers(list, o) && !(o === 'assets' && list.some(a => a.startsWith('assets/'))));
  check(`${f}: commits everything build-pages writes`, list.length && !missing.length, missing);
  check(`${f}: pull --rebase --autostash (a stray file can't block the push)`, /git pull --rebase --autostash/.test(y));
}
console.log(failures ? `\n${failures} WORKFLOW CHECK(S) FAILED` : '\nALL WORKFLOW CHECKS PASSED');
process.exit(failures ? 1 : 0);
