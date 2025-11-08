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
