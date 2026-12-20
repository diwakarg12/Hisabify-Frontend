// helpers/upi.js: the Scan & Pay QR parser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUpiQr } from '../src/helpers/upi.js';

test('a full UPI payment link', () => {
  assert.deepEqual(parseUpiQr('upi://pay?pa=shop@okaxis&pn=Chai%20Point&am=40.00&tn=Tea&cu=INR'), {
    pa: 'shop@okaxis',
    pn: 'Chai Point',
    am: '40.00',
    tn: 'Tea',
    cu: 'INR',
    raw: 'upi://pay?pa=shop@okaxis&pn=Chai%20Point&am=40.00&tn=Tea&cu=INR',
  });
});

test('upper-case scheme and missing fields', () => {
  assert.deepEqual(parseUpiQr('UPI://PAY?pa=a@b'), {
    pa: 'a@b',
    pn: '',
    am: '',
    tn: '',
    cu: 'INR',
    raw: 'UPI://PAY?pa=a@b',
  });
});

test('a bare UPI id', () => {
  assert.deepEqual(parseUpiQr(' 9876543210@paytm '), {
    pa: '9876543210@paytm',
    pn: '9876543210',
    am: '',
    tn: '',
    cu: 'INR',
    raw: 'upi://pay?pa=9876543210@paytm&cu=INR',
  });
});

test('anything else is not a UPI code', () => {
  for (const v of ['hello', 'https://example.com', '', null, undefined]) assert.equal(parseUpiQr(v), null);
});
