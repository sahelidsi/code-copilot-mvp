const chalk = require('chalk');

function report(issues, opts = {}) {
  if (!issues) issues = [];
  const summary = {
    total: issues.length,
    bySeverity: issues.reduce((acc, i) => { acc[i.severity] = (acc[i.severity]||0)+1; return acc; }, {})
  };

  if (opts.json) {
    const out = { timestamp: new Date().toISOString(), summary, issues };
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
