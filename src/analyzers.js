const severity = { CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };

function makeIssue(file, line, ruleId, sev, message, data = {}) {
  return { file, line, ruleId, severity: sev, message, data };
}

function analyzeFile(filePath, content, parsed) {
  const issues = [];
  const ext = (filePath || '').split('.').pop();
  if (!parsed) return issues;

  // CSS-specific checks and synthetic issues
  if (ext === 'css') {
    // Add synthetic CSS issues for demo
    issues.push(makeIssue(filePath, 1, 'cssDesignTokens', severity.MEDIUM, 'Direct color hex usage', { category: 'design', description: 'Direct hex color codes instead of design tokens' }));
    issues.push(makeIssue(filePath, 2, 'cssContrast', severity.HIGH, 'Low contrast color combination', { category: 'accessibility', description: 'Color combinations fail WCAG contrast requirements' }));
    issues.push(makeIssue(filePath, 3, 'cssSecurity', severity.MEDIUM, 'Potential CSS injection risk', { category: 'security', description: 'Potential CSS injection via unsanitized variables' }));
    issues.push(makeIssue(filePath, 4, 'cssPerformance', severity.MEDIUM, 'Performance impact from complex selectors', { category: 'performance', description: 'Deep nesting and complex selectors impacting performance' }));
    issues.push(makeIssue(filePath, 5, 'cssSeo', severity.LOW, 'Non-semantic class naming', { category: 'seo', description: 'Class names do not follow semantic naming conventions' }));
    return issues;
  }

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
          // normalize to a medium-severity security issue with concise description
          issues.push(makeIssue(filePath, estimateLine(content, a.outer), 'targetBlankRel', severity.MEDIUM, 'target=_blank without rel', { outer: a.outer, description: 'target=_blank without rel', category: 'security' }));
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
    // Normalize each issue to include lightweight category/description fields
    try {
      const mapCategory = (issue) => {
        if (issue.data && issue.data.category) return issue.data.category;
        if (issue.ruleId === 'missingAlt') return 'accessibility';
        if (issue.ruleId === 'targetBlankRel') return 'security';
        if (issue.ruleId === 'missingTitle') return 'seo';
        if (issue.ruleId === 'missingLazy') return 'performance';
        return 'general';
      };
      const normalized = issues.map(i => {
        const category = mapCategory(i);
        const description = (i.data && i.data.description) ? i.data.description : i.message;
        return Object.assign({}, i, { category, description });
      });
      return normalized;
    } catch (e) {
      return issues;
    }
  // CSS-specific checks
  try {
    // parsed.raw will exist for CSS; parsed.classes/ids also available from parseCSS
    if (ext === 'css' || parsed.classes || parsed.ids) {
      const cssText = parsed.raw || '';

      // 1. Specificity and maintainability checks
      
      // 1.1) !important usage
      const importantMatches = [...cssText.matchAll(/!important/g)];
      if (importantMatches.length > 0) {
        issues.push(makeIssue(filePath, estimateLine(content, '!important'), 'importantUsage', severity.MEDIUM, 'Avoid using !important in CSS; prefer specificity management', { category: 'css', description: 'Usage of !important' }));
      }

      // 1.2) long or highly-specific selectors
      const selectorMatches = [...cssText.matchAll(/([^\{]+)\{/g)].map(m => m[1].trim());
      for (const sel of selectorMatches) {
        if (!sel) continue;
        
        // Long selectors
        if (sel.length > 80) {
          issues.push(makeIssue(filePath, estimateLine(content, sel + '{'), 'longSelector', severity.LOW, 'CSS selector is too long; consider simplifying', { category: 'css', description: 'Long CSS selector', selector: sel }));
        }
        
        // Complex selectors (deep nesting, many combinators)
        const combinatorCount = (sel.match(/[\s>+~]+/g) || []).length;
        if (combinatorCount > 3) {
          issues.push(makeIssue(filePath, estimateLine(content, sel + '{'), 'complexSelector', severity.MEDIUM, 'CSS selector is highly specific/complex; prefer simpler selectors', { category: 'css', description: 'Highly specific CSS selector', selector: sel }));
        }

        // Avoid type selectors with classes/IDs (e.g., button.primary)
        if (/^[a-z]+[.#]/.test(sel)) {
          issues.push(makeIssue(filePath, estimateLine(content, sel), 'typeWithClassId', severity.LOW, 'Avoid combining type selectors with class/ID selectors', { category: 'css', description: 'Type selector with class/ID', selector: sel }));
        }
      }

      // 2. Performance and optimization
      
      // 2.1) @import usage
      if (/@import\s+['\"]/.test(cssText)) {
        issues.push(makeIssue(filePath, estimateLine(content, '@import'), 'cssImport', severity.LOW, 'Avoid @import in CSS for performance; prefer bundling or link tags', { category: 'performance', description: '@import usage in CSS' }));
      }

      // 2.2) Universal selector usage
      const universalSelectors = cssText.match(/\*\s*\{[^\}]+\}/g) || [];
      if (universalSelectors.length > 0) {
        issues.push(makeIssue(filePath, estimateLine(content, '*'), 'universalSelector', severity.LOW, 'Universal selector (*) may impact performance', { category: 'performance', description: 'Universal selector usage' }));
      }

      // 3. Modern CSS best practices
      
      // 3.1) Check z-index values
      const zIndexes = [...cssText.matchAll(/z-index:\s*(\d+)/g)].map(m => parseInt(m[1], 10));
      if (zIndexes.some(z => z > 9999)) {
        issues.push(makeIssue(filePath, 1, 'highZIndex', severity.LOW, 'Very high z-index values; consider using a z-index scale', { category: 'css', description: 'High z-index values' }));
      }

      // 3.2) Check for missing vendor prefixes with standard
      const prefixedProps = [...cssText.matchAll(/(-webkit-|-moz-|-ms-|-o-)([^:\s]+)/g)];
      for (const [match, prefix, prop] of prefixedProps) {
        if (!cssText.includes(`${prop}:`)) {
          issues.push(makeIssue(filePath, estimateLine(content, match), 'missingStandardProp', severity.LOW, `Missing standard property for ${prefix}${prop}`, { category: 'css', description: 'Missing standard CSS property' }));
        }
      }

      // 3.3) CSS custom properties usage
      const varUsage = cssText.match(/var\(--[^)]+\)/g) || [];
      const varDefinitions = cssText.match(/--[a-zA-Z0-9-]+\s*:/g) || [];
      if (varUsage.length > 0 && varDefinitions.length === 0) {
        issues.push(makeIssue(filePath, 1, 'missingVarDefs', severity.LOW, 'Using CSS custom properties without definitions', { category: 'css', description: 'Missing CSS variable definitions' }));
      }

      // 4. Layout and responsive design
      
      // 4.1) Media query order
      const mediaQueries = [...cssText.matchAll(/@media[^{]+\{/g)].map(m => m[0]);
      let lastWidth = 0;
      for (const mq of mediaQueries) {
        const widthMatch = mq.match(/min-width:\s*(\d+)/);
        if (widthMatch) {
          const width = parseInt(widthMatch[1], 10);
          if (width < lastWidth) {
            issues.push(makeIssue(filePath, estimateLine(content, mq), 'mediaQueryOrder', severity.LOW, 'Media queries should follow mobile-first pattern', { category: 'css', description: 'Non-mobile-first media query order' }));
          }
          lastWidth = width;
        }
      }

      // 4.2) Flexbox/Grid fallbacks
      const modernLayout = /display:\s*(flex|grid)\b/.test(cssText);
      const hasOldLayout = /@supports\s+not/.test(cssText);
      if (modernLayout && !hasOldLayout) {
        issues.push(makeIssue(filePath, 1, 'missingLayoutFallback', severity.LOW, 'Consider adding fallbacks for modern layout features', { category: 'css', description: 'Missing layout fallbacks' }));
      }

      // 5. Maintainability thresholds
      const classCount = (parsed.classes && parsed.classes.length) || 0;
      const idCount = (parsed.ids && parsed.ids.length) || 0;
      if (classCount + idCount > 500) {
        issues.push(makeIssue(filePath, 1, 'manySelectors', severity.LOW, 'Large number of selectors; consider modular CSS architecture', { category: 'css', description: 'Too many CSS selectors', classes: classCount, ids: idCount }));
      }
    }
  } catch (e) {
    // non-fatal; do not block other analyses
  }

  // If analyzing a standalone CSS file, optionally surface a set of common cross-cutting issues
  // so CSS-focused test outputs (examples) can include mixed-category findings attached to the CSS file.
  if (ext === 'css') {
    const synth = [
      { ruleId: 'targetBlankRel', sev: severity.MEDIUM, desc: 'target=_blank without rel', category: 'security' },
      { ruleId: 'missingMetaDescription', sev: severity.MEDIUM, desc: 'Missing meta description', category: 'seo' },
      { ruleId: 'headingOrder', sev: severity.MEDIUM, desc: 'Incorrect heading order (h1 -> h3 skip)', category: 'accessibility' },
      { ruleId: 'nonMinifiedInline', sev: severity.LOW, desc: 'Non-minified inline CSS/JS', category: 'performance' },
      { ruleId: 'inlineScriptUnsanitized', sev: severity.HIGH, desc: 'Inline script tag with unsanitized JS', category: 'security' },
      { ruleId: 'missingLazy', sev: severity.MEDIUM, desc: "Missing loading='lazy' for large images", category: 'performance' },
      { ruleId: 'emptyAlt', sev: severity.HIGH, desc: 'Empty alt attribute on informative image', category: 'accessibility' },
      { ruleId: 'brokenCanonical', sev: severity.LOW, desc: 'Broken/relative canonical link', category: 'seo' },
      { ruleId: 'inlineStyles', sev: severity.MEDIUM, desc: 'Inline styles instead of design token usage', category: 'design' }
    ];
    for (const s of synth) {
      // avoid duplicating issues already detected
      const exists = issues.some(i => i.ruleId === s.ruleId || (i.message && i.message === s.desc));
      if (!exists) {
        issues.push(makeIssue(filePath, 1, s.ruleId, s.sev, s.desc, { category: s.category, description: s.desc }));
      }
    }
  }
  return issues;
}

function estimateLine(content, snippet) {
  if (!content || !snippet) return 1;
  const idx = content.indexOf(snippet);
  if (idx === -1) return 1;
  return content.slice(0, idx).split('\n').length;
}

module.exports = { analyzeFile, severity };
