#!/usr/bin/env node
/*
 * Builds the finished pages from src/.
 *
 *   node build.js
 *
 * - src/layout.html        wraps every page (<head>, header, footer)
 * - src/pages/<name>.html  one file per page -> written to ./<name>.html
 * - src/partials/*.html    shared sections, included with {{> name}}
 *
 * Template syntax:
 *   {{> cta heading="Want a quote?"}}   include src/partials/cta.html, passing values
 *                                        (values can't contain straight double quotes)
 *   {{heading}}                          print a value (page front matter, include
 *                                        arguments, or the built-ins below)
 *   Built-ins: {{content}} {{file}} {{year}}
 *   <!-- comments --> in pages and partials are notes for editors and are not published.
 *
 * Each page starts with front matter:
 *   ---
 *   title: Page title
 *   description: Meta description
 *   ---
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const src = path.join(root, 'src');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripComments = (html) => html.replace(/[ \t]*<!--[\s\S]*?-->[ \t]*\r?\n?/g, '');

function render(template, vars, depth = 0) {
  if (depth > 10) throw new Error('Partials nested too deeply (circular include?)');
  return template
    .replace(/\{\{>\s*([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*\}\}/g, (_, name, argText) => {
      const file = path.join(src, 'partials', name + '.html');
      if (!fs.existsSync(file)) throw new Error(`Missing partial: src/partials/${name}.html`);
      const args = {};
      for (const [, k, v] of argText.matchAll(/([\w-]+)="([^"]*)"/g)) args[k] = v;
      return render(stripComments(read(file)).trim(), { ...vars, ...args }, depth + 1);
    })
    .replace(/\{\{\s*([\w-]+)\s*\}\}/g, (match, key) => {
      if (!(key in vars)) throw new Error(`Unknown value {{${key}}}`);
      return vars[key];
    });
}

function parsePage(text, name) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(`src/pages/${name}: missing front matter (--- title/description ---)`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: text.slice(m[0].length).trim() };
}

// Marks the nav links that point at the current page.
function markCurrent(html, file) {
  return html.replace(/<a class="(nav-link|menu-link)" href="([^"]+)"/g, (tag, cls, href) =>
    href === file ? `<a class="${cls}" href="${href}" aria-current="page"` : tag);
}

const layout = read(path.join(src, 'layout.html'));
const pages = fs.readdirSync(path.join(src, 'pages')).filter((f) => f.endsWith('.html'));

for (const file of pages) {
  const { meta, body } = parsePage(read(path.join(src, 'pages', file)), file);
  const vars = { ...meta, file, year: String(new Date().getFullYear()) };
  vars.content = render(stripComments(body), vars);
  const html = markCurrent(render(layout, vars), file);
  fs.writeFileSync(path.join(root, file), html.trim() + '\n');
  console.log('built', file);
}
