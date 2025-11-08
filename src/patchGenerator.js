const diff = require('diff');

// For now generate simple patches for missing alt: insert alt="descriptive text"
function generatePatches(issues) {
  const byFile = {};
  for (const i of issues) {
    if (i.ruleId === 'missingAlt') {
      byFile[i.file] = byFile[i.file] || [];
      byFile[i.file].push(i);
    }
  }
  const patches = [];
  for (const file of Object.keys(byFile)) {
    try {
      const fs = require('fs');
      const content = fs.readFileSync(file, 'utf8');
      let modified = content;
      for (const issue of byFile[file]) {
        if (issue.data && issue.data.outer) {
          const orig = issue.data.outer;
          // create a best-effort replacement: add alt attribute
          const replacement = orig.replace(/<img(?![^>]*alt=)([^>]*)>/i, (m, g1) => `<img${g1} alt=\"descriptive text\">`);
          if (orig !== replacement) {
            modified = modified.replace(orig, replacement);
          }
        }
      }
      if (modified !== content) {
        const patchText = diff.createPatch(file, content, modified, 'a/'+file, 'b/'+file);
        patches.push({ file, patch: patchText });
      }
    } catch (e) {
      // ignore
    }
  }
  return patches;
}

module.exports = { generatePatches };
