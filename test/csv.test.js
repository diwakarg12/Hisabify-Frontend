// helpers/csv.js (#12 export). Moved from dev-tools/csv-check.mjs in #14.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  csvCell,
  toCsv,
  rowCells,
  exportFileName,
  totals,
  monthsBetween,
  rupees,
  HEADERS,
} from '../src/helpers/csv.js';

test('csvCell quotes, doubles quotes and neutralises formulas', () => {
  assert.equal(csvCell('Dinner'), 'Dinner');
  assert.equal(csvCell('Food, drinks'), '"Food, drinks"');
  assert.equal(csvCell('He said "hi"'), '"He said ""hi"""');
  assert.equal(csvCell('a\nb'), '"a\nb"');
  assert.equal(csvCell(' x'), '" x"');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+91 call'), "'+91 call");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('-1,2'), `"'-1,2"`);
  assert.equal(csvCell('-12.50'), '-12.50');
  assert.deepEqual([csvCell(null), csvCell(undefined)], ['', '']);
  assert.equal(csvCell('Chai ₹ café'), 'Chai ₹ café');
});

test('rupees from paise', () => {
  assert.deepEqual([rupees(4550), rupees(120000), rupees(1), rupees(undefined)], ['45.50', '1200.00', '0.01', '']);
});

const rows = [
  {
    date: '2026-12-01',
    kind: 'expense',
    group: 'Goa',
    description: 'Dinner, beach',
    category: 'foodDining',
    amountPaise: 40000,
    paidBy: 'You',
    paidTo: '',
    direction: '',
    counterparty: '',
    yourSharePaise: 8000,
    note: '',
  },
  {
    date: '2026-12-02',
    kind: 'settlement',
    group: 'Goa',
    description: 'Settlement',
    category: 'settlement',
    amountPaise: 1000,
    paidBy: 'You',
    paidTo: 'Alice',
    direction: '',
    counterparty: '',
    yourSharePaise: null,
    note: '',
  },
  {
    date: '2026-12-03',
    kind: 'lendBorrow',
    group: '',
    description: 'Lent to Ravi',
    category: '',
    amountPaise: 7000,
    paidBy: '',
    paidTo: '',
    direction: 'lent',
    counterparty: 'Ravi',
    yourSharePaise: null,
    note: 'cab',
  },
  {
    date: '2026-12-04',
    kind: 'lendBorrow',
    group: '',
    description: 'Borrowed',
    category: '',
    amountPaise: 500,
    direction: 'borrowed',
    counterparty: 'Mom',
    yourSharePaise: null,
  },
];
const label = (v) => ({ foodDining: 'Food & Dining' })[v] || v;

test('row cells', () => {
  assert.deepEqual(rowCells(rows[0], label), [
    '2026-12-01',
    'Expense',
    'Goa',
    'Dinner, beach',
    'Food & Dining',
    '400.00',
    'You',
    '',
    '',
    '',
    '80.00',
    '',
  ]);
  assert.deepEqual(rowCells(rows[1], label), [
    '2026-12-02',
    'Settlement',
    'Goa',
    'Settlement',
    'Settlement',
    '10.00',
    'You',
    'Alice',
    '',
    '',
    '',
    '',
  ]);
  assert.deepEqual(rowCells(rows[2], label), [
    '2026-12-03',
    'Lend & Borrow',
    '',
    'Lent to Ravi',
    '',
    '70.00',
    '',
    '',
    'Lent',
    'Ravi',
    '',
    'cab',
  ]);
});

test('the CSV file', () => {
  const csv = toCsv(rows, label);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.slice(1).split('\r\n').length, 6);
  assert.equal(csv.slice(1).split('\r\n')[0], HEADERS.join(','));
  assert.ok(csv.includes('"Dinner, beach"'));
  assert.equal(toCsv([], label).slice(1), `${HEADERS.join(',')}\r\n`);
});

test('file names', () => {
  assert.equal(exportFileName('Goa Trip!', '2026-01', '2026-12'), 'hisabify-goa-trip-2026-01-to-2026-12.csv');
  assert.equal(exportFileName('Personal', '2026-12', '2026-12'), 'hisabify-personal-2026-12.csv');
  assert.equal(exportFileName('गोवा', '2026-12', '2026-12'), 'hisabify-export-2026-12.csv');
});

test('totals and month counting', () => {
  assert.deepEqual(totals(rows), {
    count: 4,
    spentPaise: 40000,
    mySharePaise: 8000,
    lentPaise: 7000,
    borrowedPaise: 500,
    settledPaise: 1000,
  });
  assert.deepEqual(
    [monthsBetween('2026-01', '2026-12'), monthsBetween('2025-12', '2026-01'), monthsBetween('2025-01', '2026-12')],
    [12, 2, 24],
  );
});
