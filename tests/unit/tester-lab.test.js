const test = require('node:test');
const assert = require('node:assert/strict');
const lab = require('../../lib/tester-lab.js');

const GOOD = 'https://members.mudmodecrew.com/testers/api/feedback';
const BLOCKED = [
  'http://members.mudmodecrew.com/testers/api/feedback',
  'javascript:alert(1)',
  'https://user:pass@members.mudmodecrew.com/testers/api/feedback',
  'https://localhost/testers/api/feedback',
  'https://localhost./testers/api/feedback',
  'https://127.0.0.1/testers/api/feedback',
  'https://[::1]/testers/api/feedback',
  'https://[::ffff:127.0.0.1]/testers/api/feedback',
  'https://0.0.0.0/testers/api/feedback',
  'https://members.mudmodecrew.com:8765/testers/api/feedback',
  'https://members.mudmodecrew.com:8770/testers/api/feedback',
  'https://members.mudmodecrew.com:8771/testers/api/feedback',
  'https://members.mudmodecrew.com:8775/testers/api/feedback',
  'https://members.mudmodecrew.com:18787/testers/api/feedback',
  'https://members.mudmodecrew.com:11434/testers/api/feedback',
  'https://127.0.0.1:11434/',
  'https://evil.example/testers/api/feedback',
  'https://members.mudmodecrew.com.evil.com/testers/api/feedback'
];

test('feedback URL allows only the https tester endpoint', () => {
  assert.equal(lab.validateFeedbackUrl(GOOD).ok, true);
  assert.equal(lab.validateFeedbackUrl(GOOD).href, GOOD);
  for (const url of BLOCKED) {
    const result = lab.validateFeedbackUrl(url);
    assert.equal(result.ok, false, url);
  }
});

test('payload keys match the tester contract and website stays empty', () => {
  const payload = lab.buildPayload({
    name: 'Ada',
    device: 'Linux Chrome',
    rating: 5,
    worked: 'Search',
    broke: 'None',
    comments: 'Fine',
    appVersion: '2.0.0',
    website: 'https://secret.example',
    elapsedMs: 1200
  });
  assert.deepEqual(Object.keys(payload).sort(), lab.PAYLOAD_KEYS.slice().sort());
  assert.equal(payload.project, 'closet-to-cash');
  assert.equal(payload.website, '');
  assert.equal(payload.elapsedMs, 1200);
  assert.equal(payload.rating, 5);
});

test('diagnostics keep error type only and drop inventory fields', () => {
  const err = new Error('buyer jane paid $40 for SKU V-0001');
  err.code = 'E_TEST';
  const clean = lab.sanitizeDiagnostics({
    version: '2.0.0',
    runtime: 'Web',
    osBrowser: 'Linux Chrome',
    viewport: '390x844',
    accessibility: { text: 'xl', contrast: 'high', motion: 'reduce' },
    error: err,
    items: [{ sku: 'V-0001', price: 40, brand: 'Secret', notes: 'buyer jane' }],
    photos: ['data:image/jpeg;base64,aaaa'],
    email: 'person@example.com',
    cost: 10
  });
  const blob = JSON.stringify(clean);
  assert.equal(clean.error.type, 'Error');
  assert.equal(clean.error.code, 'E_TEST');
  assert.equal(blob.includes('jane'), false);
  assert.equal(blob.includes('V-0001'), false);
  assert.equal(blob.includes('Secret'), false);
  assert.equal(blob.includes('photos'), false);
  assert.equal(blob.includes('email'), false);
  assert.deepEqual(Object.keys(clean).sort(), ['accessibility', 'error', 'osBrowser', 'runtime', 'version', 'viewport']);
});

test('opt-in diagnostics are visible in comments and omitted when off', () => {
  const diag = lab.sanitizeDiagnostics({
    version: '2.0.0', runtime: 'Tauri', osBrowser: 'Linux Chrome', viewport: '1280x800',
    accessibility: { text: 'large', contrast: 'normal', motion: 'full' }
  });
  const on = lab.withDiagnostics('Looks good', diag, true);
  assert.match(on, /diagnostics: version=2\.0\.0/);
  assert.match(on, /runtime=Tauri/);
  assert.equal(lab.withDiagnostics('Looks good', diag, false), 'Looks good');
});

test('node tests never send a real request, even to the real endpoint', async () => {
  let called = false;
  const blocked = await lab.sendFeedback(lab.buildPayload({ name: 'Ada' }), {
    fetchImpl: async () => { called = true; return { ok: true, status: 200 }; }
  });
  assert.equal(blocked.sent, false);
  assert.equal(called, false);

  const mock = await lab.sendFeedback(lab.buildPayload({ name: 'Ada', appVersion: '2.0.0' }), {
    allowNetwork: true,
    fetchImpl: async (url, init) => {
      called = true;
      assert.equal(url, GOOD);
      assert.equal(init.mode, 'cors');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      const body = JSON.parse(init.body);
      assert.equal(body.project, 'closet-to-cash');
      assert.equal(body.website, '');
      return { ok: true, status: 204 };
    }
  });
  assert.equal(mock.sent, true);
  assert.equal(mock.ok, true);
});

test('report markdown lists checks and states that inventory is excluded', () => {
  const md = lab.reportMarkdown(lab.buildPayload({ worked: 'Add', broke: '', appVersion: '2.0.0' }), [
    { title: 'Add a piece', result: 'pass', note: '' },
    { title: 'Find it again', result: 'issue', note: 'Search cleared the field' }
  ], null, false);
  assert.match(md, /Add a piece: Pass/);
  assert.match(md, /Find it again: Issue/);
  assert.match(md, /inventory, prices, photos/i);
  assert.equal(md.includes('members.mudmodecrew.com'), false);
  assert.match(lab.mailtoHref(md), /^mailto:\?subject=/);
});
