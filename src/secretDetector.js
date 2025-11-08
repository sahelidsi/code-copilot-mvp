// Simple redaction: mask likely API key patterns (basic heuristics)

const KEY_PATTERNS = [
  /(?:api[_-]?key|secret|token)\s*[:=]\s*['\"]?([A-Za-z0-9_-]{16,})['\"]?/gi,
  /[A-Za-z0-9_-]{32,}/g
];

function redact(content) {
  if (!content) return content;
  let out = content;
  for (const re of KEY_PATTERNS) {
    out = out.replace(re, (m, g1) => {
      if (g1) {
        return m.replace(g1, 'REDACTED_KEY');
      }
      return m;
    });
  }
  return out;
}

module.exports = { redact };
