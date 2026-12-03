// Run after editing the TOOLS array in index.html:
//   node scripts/sync-lists.mjs
//
// TOOLS is the source of truth. This regenerates the <noscript> fallback list
// and llms.txt from it, and stamps today's date into the "Last updated" footer
// and sitemap.xml, so the lists can't drift apart.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(repo, 'index.html');
const llmsPath = path.join(repo, 'llms.txt');
const sitemapPath = path.join(repo, 'sitemap.xml');
let html = fs.readFileSync(htmlPath, 'utf8');

const m = html.match(/const TOOLS = (\[[\s\S]*?\n\]);/);
if (!m) throw new Error('TOOLS array not found');
const TOOLS = new Function(`return ${m[1]};`)();

// Same ordering as render() on the page
TOOLS.forEach(s => { if (s.sort !== false) s.tools.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })); });

const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// <noscript> fallback list
const noscript = TOOLS.map(sec =>
  `  <h2>${esc(sec.cat)}</h2>\n  <ul>\n` +
  sec.tools.map(t => `    <li><a href="${t.url}">${esc(t.name)}</a> — ${esc(t.d)}</li>`).join('\n') +
  `\n  </ul>`
).join('\n');
const blocks = html.split('  <noscript>\n').length - 1;
if (blocks !== 1) throw new Error(`expected one block <noscript>, found ${blocks}`);
html = html.replace(/  <noscript>\n[\s\S]*?\n  <\/noscript>/, `  <noscript>\n${noscript}\n  </noscript>`);

// "Last updated" footer + sitemap
const now = new Date();
const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const pretty = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const timeRe = /(<span id="updated">Last updated )<time datetime="[^"]*">[^<]*<\/time>/;
if (!timeRe.test(html)) throw new Error('"Last updated" footer not found');
html = html.replace(timeRe, `$1<time datetime="${iso}">${pretty}</time>`);
fs.writeFileSync(htmlPath, html);

const sitemap = fs.readFileSync(sitemapPath, 'utf8').replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${iso}</lastmod>`);
fs.writeFileSync(sitemapPath, sitemap);

// llms.txt (keeps the header above the first section)
const llmsOld = fs.readFileSync(llmsPath, 'utf8');
const header = llmsOld.slice(0, llmsOld.indexOf('\n## ') + 1);
const llms = header + TOOLS.map(sec =>
  `## ${sec.cat}\n` +
  sec.tools.map(t => `- ${t.name} (${t.url}) — ${t.d} ${t.p}.${t.m ? ' MCP.' : ''}`).join('\n')
).join('\n\n') + '\n';
fs.writeFileSync(llmsPath, llms);

const total = TOOLS.reduce((n, s) => n + s.tools.length, 0);
console.log(`synced ${TOOLS.length} categories, ${total} tools, last updated ${iso}`);
const urls = TOOLS.flatMap(s => s.tools.map(t => t.url));
const dupes = urls.filter((u, i) => urls.indexOf(u) !== i);
if (dupes.length) console.log('duplicate URLs:', dupes);
