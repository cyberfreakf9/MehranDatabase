const fs = require('fs');

const file = 'database/patch-section1e-test.js';
let s = fs.readFileSync(file, 'utf8');

const oldText = '    const count = [...s.matchAll(pattern)].length;';

const newText = `    const globalPattern = new RegExp(
        pattern.source,
        pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'
    );
    const count = [...s.matchAll(globalPattern)].length;`;

if (!s.includes(oldText)) {
    throw new Error('Expected counting line was not found.');
}

s = s.replace(oldText, newText);
fs.writeFileSync(file, s, 'utf8');

console.log('PASS: Regular expression counting corrected.');
