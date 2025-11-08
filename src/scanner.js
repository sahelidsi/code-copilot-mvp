const fs = require('fs');
const path = require('path');
const glob = require('glob');
const { JSDOM } = require('jsdom');

function discoverFiles(root = '.') {
  const safeRoot = root.replace(/\\/g, '/');
  const pattern = `${safeRoot}/**/*.+(html|css|jsx|tsx)`;
  const files = glob.sync(pattern, {
    nodir: true,
    ignore: ['**/node_modules/**','**/dist/**','**/build/**']
  });
  return files.map(f => path.normalize(f));
}

function parseFile(filePath, content) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') {
    return parseHTML(content);
  }
  if (ext === '.css') {
    return parseCSS(content);
  }
  // For JSX/TSX we can do basic HTML-ish extraction as a fallback
  if (ext === '.jsx' || ext === '.tsx') {
    return parseHTML(content);
  }
  return { raw: content };
}

function parseHTML(content) {
  const dom = new JSDOM(content);
  const document = dom.window.document;
  // Collect images and anchors
  const images = Array.from(document.querySelectorAll('img')).map(img => ({
    outer: img.outerHTML,
    src: img.getAttribute('src') || null,
    alt: img.getAttribute('alt') || null
  }));
  const anchors = Array.from(document.querySelectorAll('a')).map(a => ({
    outer: a.outerHTML,
    href: a.getAttribute('href') || null,
    target: a.getAttribute('target') || null,
    rel: a.getAttribute('rel') || null
  }));
  // Return document for further checks
  return { document, images, anchors, raw: content };
}

function parseCSS(content) {
  // crude class/id extraction
  const classMatches = [...content.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map(m=>m[1]);
  const idMatches = [...content.matchAll(/#([a-zA-Z0-9_-]+)/g)].map(m=>m[1]);
  return { classes: Array.from(new Set(classMatches)), ids: Array.from(new Set(idMatches)), raw: content };
}

module.exports = { discoverFiles, parseFile, parseHTML, parseCSS };
