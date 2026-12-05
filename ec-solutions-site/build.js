#!/usr/bin/env node
/*
 * Builds the finished pages from src/.
 *
 *   node build.js
 *
 * - src/layout.html        wraps every page (<head>, header, footer)
 * - src/pages/<name>.html  English pages -> ./<name>.html
 * - src/pages/es/<name>.html  Spanish pages -> ./es/<name>.html
 * - src/partials/*.html    shared sections, included with {{> name}}
 * - robots.txt, sitemap.xml  written next to the English pages
 *
 * Template syntax:
 *   {{> cta heading="Want a quote?"}}   include src/partials/cta.html, passing values
 *                                        (values can't contain straight double quotes)
 *   {{heading}}                          print a value (page front matter, include
 *                                        arguments, chrome strings, or the built-ins)
 *   Built-ins: {{content}} {{file}} {{year}} {{lang}} {{root}} {{canonical}}
 *              {{href_en}} {{href_es}} {{switch_en}} {{switch_es}}
 *   <!-- comments --> in pages and partials are notes for editors and are not published.
 *
 * Each page starts with front matter:
 *   ---
 *   title: Page title
 *   description: Meta description
 *   ---
 *
 * SITE URL
 * --------
 * Canonical links, Open Graph / Twitter URLs, hreflang alternates, robots.txt
 * and sitemap.xml all use SITE_URL below. Paths in the HTML stay relative, so
 * the same build works on GitHub Pages and on a custom domain.
 *
 * When the site moves off https://tvuvb.github.io/E-C-Site/ , change SITE_URL
 * (no trailing slash) and run `node build.js` again. That is the only place
 * the public origin lives.
 */
const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://tvuvb.github.io/E-C-Site';

const root = __dirname;
const src = path.join(root, 'src');
const origin = SITE_URL.replace(/\/+$/, '');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripComments = (html) => html.replace(/[ \t]*<!--[\s\S]*?-->[ \t]*\r?\n?/g, '');

const chrome = {
  en: {
    nav_home: 'Home',
    nav_services: 'Services',
    nav_about: 'About',
    nav_pricing: 'Pricing',
    nav_contact: 'Contact',
    nav_cta: 'Book a call →',
    nav_cta_short: 'Book a call →',
    nav_privacy: 'Privacy Notice',
    aria_home: 'E&amp;C Solutions home',
    aria_main: 'Main',
    aria_mobile: 'Mobile',
    aria_footer: 'Footer',
    menu_open: 'Open menu',
    menu_close: 'Close menu',
    footer_blurb: 'Consulting, strategy and process automation for growing businesses in Katy and the greater Houston area.',
    cta_button: 'Let’s talk →',
    next_label: 'Next',
    lang_label: 'Language',
    og_locale: 'en_US',
    og_locale_alt: 'es_US',
  },
  es: {
    nav_home: 'Inicio',
    nav_services: 'Servicios',
    nav_about: 'Nosotros',
    nav_pricing: 'Precios',
    nav_contact: 'Contacto',
    nav_cta: 'Agendar llamada →',
    nav_cta_short: 'Agendar →',
    nav_privacy: 'Aviso de privacidad',
    aria_home: 'Inicio de E&amp;C Solutions',
    aria_main: 'Principal',
    aria_mobile: 'Móvil',
    aria_footer: 'Pie de página',
    menu_open: 'Abrir menú',
    menu_close: 'Cerrar menú',
    footer_blurb: 'Consultoría, estrategia y automatización de procesos para negocios en crecimiento en Katy y el área de Houston.',
    cta_button: 'Hablemos →',
    next_label: 'Siguiente',
    lang_label: 'Idioma',
    og_locale: 'es_US',
    og_locale_alt: 'en_US',
  },
};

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
  if (!m) throw new Error(`${name}: missing front matter (--- title/description ---)`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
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

function listPages(dir) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
}

function canonicalURL(lang, file) {
  if (file === 'index.html') return lang === 'en' ? `${origin}/` : `${origin}/es/`;
  return lang === 'en' ? `${origin}/${file}` : `${origin}/es/${file}`;
}

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const languages = [
  { lang: 'en', pagesDir: path.join(src, 'pages'), outDir: root, rootPrefix: '' },
  { lang: 'es', pagesDir: path.join(src, 'pages', 'es'), outDir: path.join(root, 'es'), rootPrefix: '../' },
];

const pagesByLang = {};
for (const language of languages) {
  pagesByLang[language.lang] = listPages(language.pagesDir);
}
if (pagesByLang.en.join('\n') !== pagesByLang.es.join('\n')) {
  throw new Error(
    'English and Spanish pages do not match.\n' +
    `en: ${pagesByLang.en.join(', ')}\nes: ${pagesByLang.es.join(', ')}`
  );
}

const layout = read(path.join(src, 'layout.html'));
const built = [];

for (const language of languages) {
  fs.mkdirSync(language.outDir, { recursive: true });
  if (language.lang !== 'en') {
    for (const existing of fs.readdirSync(language.outDir)) {
      if (existing.endsWith('.html')) fs.unlinkSync(path.join(language.outDir, existing));
    }
  }
  const titles = new Set();
  for (const file of pagesByLang[language.lang]) {
    const sourceName = language.lang === 'en' ? `src/pages/${file}` : `src/pages/es/${file}`;
    const { meta, body } = parsePage(read(path.join(language.pagesDir, file)), sourceName);
    if (!meta.title || !meta.description) {
      throw new Error(`${sourceName}: front matter needs both title and description`);
    }
    if (titles.has(meta.title)) throw new Error(`${sourceName}: duplicate title "${meta.title}"`);
    titles.add(meta.title);

    const hrefEn = canonicalURL('en', file);
    const hrefEs = canonicalURL('es', file);
    const vars = {
      ...chrome[language.lang],
      ...meta,
      lang: language.lang,
      file,
      year: String(new Date().getFullYear()),
      root: language.rootPrefix,
      source: sourceName,
      canonical: canonicalURL(language.lang, file),
      href_en: hrefEn,
      href_es: hrefEs,
      switch_en: language.lang === 'en' ? file : `../${file}`,
      switch_es: language.lang === 'es' ? file : `es/${file}`,
      en_current: language.lang === 'en' ? ' aria-current="true"' : '',
      es_current: language.lang === 'es' ? ' aria-current="true"' : '',
    };
    vars.content = render(stripComments(body), vars);
    const html = markCurrent(render(layout, vars), file);
    fs.writeFileSync(path.join(language.outDir, file), html.trim() + '\n');
    built.push({ lang: language.lang, file, hrefEn, hrefEs, loc: vars.canonical });
    console.log('built', language.lang === 'en' ? file : `es/${file}`);
  }
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...built.map(({ hrefEn, hrefEs, loc }) => [
    '  <url>',
    `    <loc>${escapeXml(loc)}</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(hrefEn)}"/>`,
    `    <xhtml:link rel="alternate" hreflang="es" href="${escapeXml(hrefEs)}"/>`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(hrefEn)}"/>`,
    '  </url>',
  ].join('\n')),
  '</urlset>',
  '',
].join('\n');

const robots = [
  '# Generated by build.js. The Sitemap URL comes from SITE_URL in that file.',
  'User-agent: *',
  'Allow: /',
  '',
  `Sitemap: ${origin}/sitemap.xml`,
  '',
].join('\n');

fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap);
fs.writeFileSync(path.join(root, 'robots.txt'), robots);
console.log('built robots.txt sitemap.xml');
