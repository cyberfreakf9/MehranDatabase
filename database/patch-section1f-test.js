const fs = require('fs');

const file = 'database/test-migration-026-section1f.js';

let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const replacements = [
    ["'1000', 'Cash Account'", "'98001', 'Cash Account'", "cash account"],
    ["'4000', 'Sales Income'", "'98002', 'Sales Income'", "income account"],
    ["'1100', 'Existing Asset Group'", "'98003', 'Existing Asset Group'", "existing parent"],
    ["'1110', 'Existing Asset Leaf'", "'98004', 'Existing Asset Leaf'", "existing child"],
    ["'1200', 'Future Parent Account'", "'98005', 'Future Parent Account'", "future parent"],
    ["'1210',", "'98006',", "future child"],
    ["'1300', 'Posted History Account'", "'98007', 'Posted History Account'", "protected parent"],
    ["'1310',", "'98008',", "forbidden child"],
    ["'1400', 'Protected Target Parent'", "'98009', 'Protected Target Parent'", "target parent"],
    ["'1500', 'Movable Account'", "'98010', 'Movable Account'", "movable account"],
    ["'1600', 'Unposted Parent Account'", "'98011', 'Unposted Parent Account'", "unposted parent"],
    ["'1610',", "'98012',", "allowed child"],
    ["'1700', 'Eligible Parent'", "'98013', 'Eligible Parent'", "eligible parent"],
    ["'1800', 'Movable Child'", "'98014', 'Movable Child'", "movable child"],
];

for (const [oldText, newText, label] of replacements) {
    const count = s.split(oldText).length - 1;

    if (count !== 1) {
        throw new Error(
            `${label}: expected 1 occurrence, found ${count}. No changes written.`
        );
    }

    s = s.replace(oldText, newText);
    console.log(`PASS: Prepared ${label}`);
}

fs.writeFileSync(file, s, 'utf8');

console.log('\nSection 1F test account codes updated successfully.');
