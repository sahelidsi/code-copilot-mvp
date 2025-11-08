#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const minimist = require('minimist');
const scanner = require('./scanner');
const analyzers = require('./analyzers');
const secretDetector = require('./secretDetector');
const reporter = require('./reporter');
const patchGenerator = require('./patchGenerator');
const clarify = require('./clarify');

async function main() {
  const argv = minimist(process.argv.slice(2), {
    boolean: ['json','patches','interactive','help'],
    alias: { s: 'scan' }
  });

  if (argv.help) {
    console.log('Usage: node src/index.js --scan <path> [--json] [--patches] [--interactive]');
    process.exit(0);
  }

  const scanPath = argv.scan || '.';
  const files = scanner.discoverFiles(scanPath);
  const issues = [];

  for (const file of files) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      const redacted = secretDetector.redact(content);
      const parsed = scanner.parseFile(file, redacted);
      const fileIssues = analyzers.analyzeFile(file, redacted, parsed);
      issues.push(...fileIssues);
    } catch (err) {
      console.error(`Error reading/parsing ${file}: ${err.message}`);
    }
  }

  if (argv.interactive) {
    // placeholder: ask a single clarification if there are ambiguous issues
    if (issues.length > 0) {
      const q = `There are ${issues.length} issues detected. Continue and generate patches? (y/n)`;
      const answer = await clarify.askQuestion(q);
      if (!/^y/i.test(answer)) {
        console.log('Scan aborted by user.');
        process.exit(0);
      }
    }
  }

  reporter.report(issues, { json: argv.json });

  if (argv.patches) {
    const patches = patchGenerator.generatePatches(issues);
    if (patches && patches.length) {
      for (const p of patches) {
        console.log('========== PATCH:', p.file, '==========');
        console.log(p.patch);
      }
    } else {
      console.log('No patches generated.');
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
