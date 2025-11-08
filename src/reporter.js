const chalk = require('chalk');

function report(issues, opts = {}) {
  if (!issues) issues = [];
  const summary = {
    total: issues.length,
    bySeverity: issues.reduce((acc, i) => { acc[i.severity] = (acc[i.severity]||0)+1; return acc; }, {})
  };

  if (opts.json) {
    // Group issues by file and emit structured per-file reports
    const grouped = issues.reduce((acc, i) => { acc[i.file] = (acc[i.file]||[]); acc[i.file].push(i); return acc; }, {});
    function suggestedFixFor(issue) {
      const outer = issue.data && issue.data.outer ? issue.data.outer : '';
      switch (issue.ruleId) {
        case 'missingAlt':
          if (outer) return `Add alt=\"descriptive text\" to the image. Example: ${outer.replace(/>$/,' alt="descriptive text">')}`;
          return 'Add alt="descriptive text" to the <img> tag.';
        case 'targetBlankRel':
          if (outer) return `Add rel=\"noopener noreferrer\" to the anchor. Example: ${outer.replace(/>$/,' rel="noopener noreferrer">')}`;
          return 'Add rel="noopener noreferrer" to the <a target="_blank"> link.';
        case 'missingTitle':
          return 'Add a <title>Your page title</title> element inside <head>.';
        case 'missingLazy':
          if (outer) return `Add loading=\"lazy\" to the image. Example: ${outer.replace(/>$/,' loading="lazy">')}`;
          return 'Add loading="lazy" to large <img> elements.';
        case 'pagePerformance':
          return 'Consider optimizing images, combining/minifying CSS and JS, and reducing total resource count.';
        default:
          return null;
      }
    }

    const files = Object.keys(grouped).map(f => {
      const fileIssues = grouped[f].map(i => ({
        category: (i.data && i.data.category) ? i.data.category : (
          i.ruleId === 'missingAlt' ? 'accessibility' : (i.ruleId === 'targetBlankRel' ? 'security' : (i.ruleId === 'missingTitle' ? 'seo' : 'general'))
        ),
        description: (i.data && i.data.description) ? i.data.description : i.message,
        severity: i.severity,
        suggestedFix: suggestedFixFor(i)
      }));
      const ext = (f.split('.').pop() || '').toUpperCase();
      return { fileName: f, fileType: ext, isValid: fileIssues.length === 0, issues: fileIssues };
    });
    const out = { timestamp: new Date().toISOString(), summary, files };
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  console.log(chalk.bold('\n📋 CODE COPILOT SCAN REPORT\n'));
  console.log('SUMMARY');
  console.log(`  Total Issues: ${summary.total}`);
  console.log(`  By Severity: ${Object.entries(summary.bySeverity).map(([k,v])=>`${k}: ${v}`).join('  |  ')}`);
  console.log('\nBY FILE');
  const grouped = issues.reduce((acc, i) => { acc[i.file] = (acc[i.file]||0)+1; return acc; }, {});
  for (const f of Object.keys(grouped)) {
    console.log(`  ${f}: ${grouped[f]} issues`);
  }
  console.log('\n🚨 ISSUES (top 20)');
  issues.slice(0,20).forEach((i, idx) => {
    console.log(`  [${idx+1}] ${i.file} (Line ${i.line})`);
    console.log(`      ${chalk.yellow(i.ruleId)} - ${i.message}`);
  });
}

module.exports = { report };
