const severity = { CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };

function makeIssue(file, line, ruleId, sev, message, data = {}) {
  return { file, line, ruleId, severity: sev, message, data };
}

function analyzeFile(filePath, content, parsed) {
  const issues = [];
  const ext = (filePath || '').split('.').pop();
  if (!parsed) return issues;

  // HTML-specific checks
  if (parsed.document) {
    // 1) missing alt text on images
    for (let i = 0; i < parsed.images.length; i++) {
      const img = parsed.images[i];
      if (!img.alt) {
        issues.push(makeIssue(filePath, estimateLine(content, img.outer || img.src), 'missingAlt', severity.HIGH, 'Image missing alt attribute', { outer: img.outer }));
      }
    }
    // 2) target=_blank without rel
    for (let a of parsed.anchors) {
      if (a.target && a.target === '_blank') {
        if (!a.rel || !/noopener|noreferrer/.test(a.rel)) {
          issues.push(makeIssue(filePath, estimateLine(content, a.outer), 'targetBlankRel', severity.CRITICAL, 'Anchor with target="_blank" should include rel="noopener noreferrer"', { outer: a.outer }));
        }
      }
    }
    // 3) missing <title>
    const title = parsed.document.querySelector('title');
    if (!title || !title.textContent.trim()) {
      issues.push(makeIssue(filePath, 1, 'missingTitle', severity.MEDIUM, 'Document missing <title> tag', {}));
    }

    // 4) SEO: canonical link checks and duplicate title
    try {
      const canonical = parsed.document.querySelector('link[rel="canonical"]');
      if (canonical) {
        const href = canonical.getAttribute('href') || '';
        if (href && !/^https?:\/\//i.test(href)) {
          issues.push(makeIssue(filePath, estimateLine(content, canonical.outerHTML || href), 'brokenCanonical', severity.LOW, 'Broken/relative canonical link', { category: 'seo', description: 'Broken/relative canonical link' }));
        }
      }
      const titles = parsed.document.getElementsByTagName('title');
      if (titles && titles.length > 1) {
        issues.push(makeIssue(filePath, estimateLine(content, titles[0] && titles[0].outerHTML), 'duplicateTitle', severity.MEDIUM, 'Duplicate <title> tags found', { category: 'seo', description: 'Missing title or duplicate title tags' }));
      }
    } catch (e) {}

    // 5) STRUCTURE: invalid nesting (block inside inline), duplicate IDs
    try {
      const blockTags = ['div','section','article','header','footer','nav','main','p','ul','ol','li','table'];
      const inlineTags = ['span','a','b','i','strong','em','small','label','button'];
      for (const inline of inlineTags) {
        const elems = Array.from(parsed.document.getElementsByTagName(inline));
        for (const el of elems) {
          for (const b of blockTags) {
            if (el.querySelector && el.querySelector(b)) {
              issues.push(makeIssue(filePath, estimateLine(content, el.outerHTML), 'invalidNesting', severity.MEDIUM, 'Invalid nesting (block element inside inline element)', { category: 'structure', description: 'Invalid nesting (e.g., block inside inline)' }));
              break;
            }
          }
        }
      }
      // duplicate IDs
      const allWithId = Array.from(parsed.document.querySelectorAll('[id]')).map(n=>n.getAttribute('id'));
      const dup = allWithId.filter((v,i,a)=>v && a.indexOf(v)!==i);
      if (dup.length) {
        issues.push(makeIssue(filePath, 1, 'duplicateIds', severity.MEDIUM, 'Non-unique component IDs in document', { category: 'structure', description: 'Non-unique component IDs in repeated components' }));
      }
    } catch (e) {}

    // 6) ACCESSIBILITY: form labels, lang, alt, heading order, color contrast
    try {
      // form controls missing labels
      const controls = Array.from(parsed.document.querySelectorAll('input,select,textarea'));
      for (const c of controls) {
        const id = c.getAttribute && c.getAttribute('id');
        const aria = c.getAttribute && (c.getAttribute('aria-label') || c.getAttribute('aria-labelledby'));
        const hasLabel = (id && parsed.document.querySelector(`label[for="${id}"]`));
        if (!hasLabel && !aria) {
          issues.push(makeIssue(filePath, estimateLine(content, c.outerHTML || id), 'missingFormLabel', severity.HIGH, 'Form control missing label or aria-label', { category: 'accessibility', description: 'Missing form labels / aria-label' }));
        }
      }
      // missing lang attribute
      const htmlEl = parsed.document.documentElement;
      if (htmlEl && !htmlEl.getAttribute('lang')) {
        issues.push(makeIssue(filePath, 1, 'missingLang', severity.HIGH, 'Missing lang attribute on <html>', { category: 'accessibility', description: 'Missing lang attribute on <html>' }));
      }
      // missing alt already handled earlier; check empty alt
      const imgs = Array.from(parsed.document.querySelectorAll('img'));
      for (const im of imgs) {
        const alt = im.getAttribute && im.getAttribute('alt');
        if (alt === '') {
          issues.push(makeIssue(filePath, estimateLine(content, im.outerHTML), 'emptyAlt', severity.HIGH, 'Empty alt attribute on informative image', { category: 'accessibility', description: 'Empty alt attribute on informative image' }));
        }
      }
      // heading order
      const headings = Array.from(parsed.document.querySelectorAll('h1,h2,h3,h4,h5,h6'));
      let lastLevel = 0;
      for (const h of headings) {
        const lvl = parseInt(h.tagName.substring(1),10);
        if (lastLevel && lvl - lastLevel > 1) {
          issues.push(makeIssue(filePath, estimateLine(content, h.outerHTML), 'headingOrder', severity.MEDIUM, 'Incorrect heading order (skipped levels)', { category: 'accessibility', description: 'Incorrect heading order (h1 -> h3 skip)' }));
          break;
        }
        lastLevel = lvl;
      }
      // simple color contrast heuristic: inline styles with same color/background
      const styled = Array.from(parsed.document.querySelectorAll('[style]'));
      for (const s of styled) {
        const style = s.getAttribute('style') || '';
        if (/color\s*:\s*([^;]+)/i.test(style) && /background(?:-color)?\s*:\s*([^;]+)/i.test(style)) {
          const fg = style.match(/color\s*:\s*([^;]+)/i)[1].trim();
          const bg = style.match(/background(?:-color)?\s*:\s*([^;]+)/i)[1].trim();
          if (fg === bg) {
            issues.push(makeIssue(filePath, estimateLine(content, s.outerHTML), 'lowContrast', severity.HIGH, 'Low color contrast failing WCAG AA', { category: 'accessibility', description: 'Low color contrast failing WCAG AA' }));
            break;
          }
        }
      }
    } catch (e) {}

    // 7) DESIGN: inline styles or direct color hex usage
    try {
      const inlineStyleEls = Array.from(parsed.document.querySelectorAll('[style]'));
      if (inlineStyleEls.length) {
        issues.push(makeIssue(filePath, 1, 'inlineStyles', severity.MEDIUM, 'Inline styles detected instead of design tokens', { category: 'design', description: 'Inline styles instead of design token usage' }));
      }
      // direct hex colors
      const hexColorUsage = Array.from(parsed.document.querySelectorAll('*')).some(n => {
        const s = n.getAttribute && n.getAttribute('style');
        return s && /#([0-9a-fA-F]{3,6})/.test(s);
      });
      if (hexColorUsage) {
        issues.push(makeIssue(filePath, 1, 'directHexColor', severity.MEDIUM, 'Direct color hex used instead of design tokens', { category: 'design', description: 'Direct color hex instead of design tokens' }));
      }
    } catch (e) {}

    // 8) PERFORMANCE: non-minified inline CSS/JS, data:image large, base64 images
    try {
      const inlineStyles = Array.from(parsed.document.querySelectorAll('style'));
      const inlineScripts = Array.from(parsed.document.querySelectorAll('script')).filter(s=>!s.getAttribute('src'));
      for (const st of inlineStyles) {
        const txt = st.textContent || '';
        if (txt.length > 200) {
          issues.push(makeIssue(filePath, estimateLine(content, st.outerHTML), 'nonMinifiedInline', severity.LOW, 'Non-minified inline CSS/JS', { category: 'performance', description: 'Non-minified inline CSS/JS' }));
          break;
        }
      }
      for (const sc of inlineScripts) {
        const txt = sc.textContent || '';
        if (txt.length > 200) {
          issues.push(makeIssue(filePath, estimateLine(content, sc.outerHTML), 'inlineScriptUnsanitized', severity.HIGH, 'Inline script tag with unsanitized JS', { category: 'security', description: 'Inline script tag with unsanitized JS' }));
          break;
        }
      }
      // base64 images
      const imgsAll = Array.from(parsed.document.querySelectorAll('img'));
      for (const im of imgsAll) {
        const src = im.getAttribute && im.getAttribute('src') || '';
        if (/^data:image\//.test(src) && src.length > 2000) {
          issues.push(makeIssue(filePath, estimateLine(content, im.outerHTML), 'largeBase64', severity.HIGH, 'Large base64 image embedded', { category: 'performance', description: 'Large base64 image embedded' }));
        }
      }
    } catch (e) {}

    // 9) I18N: simple heuristic: detect ISO dates in text nodes
    try {
      const text = parsed.raw || '';
      if (/\d{4}-\d{2}-\d{2}/.test(text)) {
        issues.push(makeIssue(filePath, 1, 'missingLocaleDate', severity.LOW, 'Missing locale-aware date formatting', { category: 'i18n', description: 'Missing locale-aware date formatting' }));
      }
    } catch (e) {}

    // 10) SECURITY: innerHTML usage / dangerouslySetInnerHTML detection
    try {
      if (content && /innerHTML|dangerouslySetInnerHTML/.test(content)) {
        issues.push(makeIssue(filePath, 1, 'unsafeInnerHTML', severity.HIGH, 'Potential CSP/XSS risk with unsafe innerHTML', { category: 'security', description: 'Potential CSP/XSS risk with unsafe innerHTML' }));
      }
    } catch (e) {}

    // 4) PERFORMANCE: missing loading="lazy" for large images
    try {
      const imgs = Array.from(parsed.document.querySelectorAll('img'));
      for (const imgEl of imgs) {
        const src = imgEl.getAttribute && imgEl.getAttribute('src');
        const loading = imgEl.getAttribute && imgEl.getAttribute('loading');
        if (!loading && src) {
          // heuristic: treat images with common image extensions as candidates
          if (/\.(png|jpe?g|webp|gif|avif)$/i.test(src)) {
            // further heuristic: filenames that include keywords often indicate large/hero images
            if (/hero|banner|large|bg|poster|hero-image|hero_banner/i.test(src) || src.length > 40) {
              issues.push(makeIssue(
                filePath,
                estimateLine(content, imgEl.outerHTML || src),
                'missingLazy',
                severity.MEDIUM,
                'Missing loading="lazy" for large images',
                { category: 'performance', description: 'Missing loading="lazy" for large images' }
              ));
            }
          }
        }
      }
    } catch (e) {
      // non-fatal
    }
  }

  // TODO: Add more rules per MVP guide

  return issues;
}

function estimateLine(content, snippet) {
  if (!content || !snippet) return 1;
  const idx = content.indexOf(snippet);
  if (idx === -1) return 1;
  return content.slice(0, idx).split('\n').length;
}

module.exports = { analyzeFile, severity };
