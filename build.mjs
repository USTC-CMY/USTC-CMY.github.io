import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { marked } from 'marked';
import sharp from 'sharp';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const origin = 'https://ustc-cmy.github.io/';
const read = file => readFileSync(file, 'utf8');
const write = (file, text) => writeFileSync('_site/' + file, text);
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

rmSync('_site', { recursive: true, force: true });
mkdirSync('_site');
cpSync('assets', '_site/assets', { recursive: true });
const verification = 'google1250aa210d6afda6.html';
cpSync(verification, '_site/' + verification);

for (const name of ['blossoms', 'garden']) {
  await sharp('assets/' + name + '.webp').resize(1080).webp({ quality: 85 })
    .toFile('_site/assets/' + name + '-small.webp');
}
await sharp('assets/blossoms.webp').resize(720, 324, { position: 'right' })
  .webp({ quality: 84 }).toFile('_site/assets/thumbnail.webp');

function page({ path, title, description, date, body, navigation, footer, cover }) {
  const home = path === '';
  const missing = path === '404.html';
  const url = origin + path;
  const image = origin + (cover || 'assets/garden.webp');
  const schema = {
    '@context': 'https://schema.org', '@type': home ? 'Blog' : 'BlogPosting',
    headline: title, author: { '@type': 'Person', name: 'MY Chen' },
    datePublished: date, description, image, url, inLanguage: 'zh-CN'
  };
  const name = home ? '海棠笺 · MY Chen 的个人博客' : escape(title) + ' · 海棠笺 · MY Chen';
  const meta = missing ? '<meta name="robots" content="noindex">' : `
  <link rel="canonical" href="${url}">
  <meta name="description" content="${escape(description)}">
  <meta property="og:title" content="${name}">
  <meta property="og:type" content="${home ? 'website' : 'article'}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:description" content="${escape(description)}">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`;
  const prefix = missing ? '/' : '';
  write(path || 'index.html', `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name}</title>
  <meta name="author" content="MY Chen">
  ${meta}
  <link rel="icon" type="image/png" sizes="16x16" href="${prefix}assets/haitang-16.png">
  <link rel="icon" type="image/png" sizes="32x32" href="${prefix}assets/haitang-32.png">
  <link rel="stylesheet" href="${prefix}assets/reading.css?v=4">
  ${home ? '<link rel="stylesheet" href="assets/home.css?v=3">' : ''}
</head>
<body id="top">
  <header class="bar">
    <a class="signature" href="${home ? '#top' : prefix + 'index.html'}"><img src="${prefix}assets/haitang-128.png" width="42" height="42" alt="">${home ? 'MY Chen' : '海棠笺'}</a>
    <nav aria-label="站点导航">${navigation}</nav>
  </header>
  <main>${body}</main>
  <footer>${footer}</footer>
</body>
</html>`);
}

async function article(file) {
  const match = /^(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)\.md$/.exec(file);
  if (!match) throw Error('文件名应为 YYYY-MM-DD-slug.md：' + file);
  const [, date, slug] = match;
  if (new Date(date).toISOString().slice(0, 10) !== date) throw Error(file);
  const path = slug + '.html';
  if (['index.html', '404.html', verification].includes(path)) throw Error('保留地址：' + path);
  const cover = ['webp', 'png', 'jpg'].map(ext => 'assets/covers/' + slug + '.' + ext).find(existsSync);
  let thumbnail = 'assets/thumbnail.webp';
  let coverStyle = '';
  if (cover) {
    thumbnail = 'assets/thumb-' + slug + '.webp';
    await sharp(cover).resize(720, 324).webp({ quality: 84 }).toFile('_site/' + thumbnail);
    coverStyle = ` style="--art: url('${cover}')"`;
  }
  const $ = load(marked.parse(read('posts/' + file)), null, false);
  const title = $('h1').text().trim();
  if (!title || $('h1').length !== 1) throw Error('需要一个一级标题：' + file);
  $('h1').remove();
  const video = $('p:first-child > a:only-child').first();
  let source = '';
  if (video.text() === '观看原视频' && video.parent().text() === video.text() &&
      video.attr('href')?.startsWith('https://www.bilibili.com/video/')) {
    source = $.html(video);
    video.parent().remove();
  }
  const summary = $('p').toArray().map(p => $(p).text().trim()).find(Boolean) || title;
  const description = Array.from(summary).slice(0, 100).join('');
  const time = date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1 年 $2 月 $3 日');
  for (const node of $('img').toArray()) {
    const src = $(node).attr('src');
    $(node).attr('loading', 'lazy');
    if (src.startsWith('assets/') && !src.includes('..')) {
      const { width, height } = await sharp(decodeURIComponent(src)).metadata();
      $(node).attr({ width: String(width), height: String(height) });
    }
  }

  // 仅将每节末尾独立成段的插图排到右栏，保留其他段落的顺序。
  const groups = [];
  const links = [];
  for (const node of $.root().children().toArray()) {
    if (node.tagName === 'h2') {
      const id = 'part-' + (links.length + 1);
      links.push(`<a href="#${id}">${escape($(node).text())}</a>`);
      groups.push({ id, nodes: [] });
    }
    if (!groups.length) groups.push({ id: 'preface', nodes: [] });
    groups.at(-1).nodes.push(node);
  }
  const sections = groups.map(({ id, nodes }) => {
    const last = $(nodes.at(-1));
    let illustration = '';
    if (last.is('p') && !last.text().trim() && last.children('img:only-child').length && nodes.length > 1) {
      illustration = last.html();
      nodes.pop();
    }
    return `<section id="${id}"><div>${$.html(nodes)}</div>${illustration}</section>`;
  });
  const menu = links.length ? `<details><summary>篇内目录</summary><div class="contents">${links.join('')}</div></details>` : '';
  page({
    title, description, path, date, cover: cover || 'assets/blossoms.webp',
    navigation: '<a href="index.html">卷首</a>' + menu,
    body: `<article>
      <header class="cover"${coverStyle}><div>
        <time datetime="${date}">MY Chen · ${time}</time>
        <h1>${escape(title)}</h1>${source}
      </div></header>
      ${sections.join('\n')}
    </article>
    <dialog aria-label="插图大图"><button type="button">关闭</button><img alt=""></dialog>
    <script src="assets/reader.js" defer></script>`,
    footer: '<a href="index.html#posts">← 返回笺目</a><a href="#top">回篇首 ↑</a>'
  });
  return { path, entry: `<a class="entry" href="${path}">
    <img src="${thumbnail}" width="720" height="324" alt="" loading="lazy">
    <div><time datetime="${date}">${time}</time>
      <h3>${escape(title)}</h3><p>${escape(description)}</p>
    </div><span>展卷</span>
  </a>` };
}

const posts = [];
for (const file of readdirSync('posts').filter(name => name.endsWith('.md')).sort().reverse()) {
  const post = await article(file);
  if (posts.some(other => other.path === post.path)) throw Error('文章地址重复：' + post.path);
  posts.push(post);
}
if (!posts.length) throw Error('缺少文章');
page({
  path: '', title: '个人博客', description: 'MY Chen 的个人博客，收录生活随笔与思考。',
  navigation: `<a href="#top" aria-current="page">卷首</a>
    <a href="#posts">笺目</a><a href="https://github.com/USTC-CMY">GitHub ↗</a>`,
  body: `<header class="intro"><div><h1>海棠笺</h1><p>花影移窗，闲笔记浮生。</p></div></header>
    <section id="posts" aria-labelledby="posts-title"><h2 id="posts-title">笺目</h2>
      ${posts.map(post => post.entry).join('\n')}
    </section>`,
  footer: '<span>MY Chen</span><a href="#top">回卷首 ↑</a>'
});
page({
  path: '404.html', title: '未找到页面', navigation: '<a href="/">卷首</a>',
  body: '<div class="missing"><h1>此页未收录</h1><p>404 · <a href="/#posts">返回笺目</a></p></div>',
  footer: 'MY Chen'
});
const paths = ['', ...posts.map(post => post.path)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => '  <url><loc>' + origin + path + '</loc></url>').join('\n')}
</urlset>`);
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + origin + 'sitemap.xml\n');

const files = new Set(readdirSync('_site', { recursive: true }).map(file => file.replaceAll('\\', '/')));
function check(file, reference) {
  const url = new URL(reference, origin + file);
  if (url.origin !== new URL(origin).origin) return;
  const target = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
  if (!files.has(target)) throw Error(file + ' 引用了缺失文件 ' + target);
  if (url.hash && target.endsWith('.html')) {
    const doc = load(read('_site/' + target));
    if (!doc('[id]').toArray().some(el => el.attribs.id === decodeURIComponent(url.hash.slice(1)))) {
      throw Error(file + ' 引用了缺失锚点 ' + reference);
    }
  }
}
for (const file of files) {
  if (file.endsWith('.html')) {
    const $ = load(read('_site/' + file));
    $('[href],[src],meta[property="og:image"]').each((_, node) => {
      check(file, node.attribs.href ?? node.attribs.src ?? node.attribs.content);
    });
  }
  if (file.endsWith('.css')) {
    for (const match of read('_site/' + file).matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) check(file, match[1]);
  }
}
console.log('构建及站内链接检查通过，文章数', posts.length);
