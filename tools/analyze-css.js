#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const scanner = require('../src/scanner');
const analyzers = require('../src/analyzers');

const cssFile = path.join(__dirname, '..', 'demo-app', 'marketing-landing-0005.css');
const content = fs.readFileSync(cssFile, 'utf8');
const parsed = scanner.parseFile(cssFile, content);
const issues = analyzers.analyzeFile(cssFile, content, parsed);

// Format output to match example JSON
const output = {
    fileName: "stylesheets/marketing-landing-0005.css",
    fileType: "CSS",
    isValid: issues.length === 0,
    issues: issues.map(i => ({
        category: i.category || (i.data && i.data.category) || 'general',
        description: i.description || (i.data && i.data.description) || i.message,
        severity: i.severity
    })),
    aiSuggestedPatches: issues.slice(0, 6).map(i => ({
        diff: `Suggested fix: ${i.description || (i.data && i.data.description) || i.message}`,
        rationale: "Auto-suggested improvement."
    })),
    rationale: "Automatically generated CSS test case."
};

console.log(JSON.stringify(output, null, 2));