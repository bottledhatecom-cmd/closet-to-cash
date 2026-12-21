const test = require('node:test');
const assert = require('node:assert/strict');
const { validateBackup, validateCsv } = require('../../lib/backup-schema.js');

function sample() {
  return {
    app: 'Hanger Hustle',
    format: 'closet-to-cash-backup',
    version: 1,
    exportedAt: '2026-12-21T00:00:00.000Z',
    skuCounter: 2,
    items: [{
      id: 'abc',
      sku: 'V-0001',
      brand: 'Sample',
      cost: 12,
      price: 40,
      soldPrice: null,
      status: { poshmark: { state: 'listed', url: '' } }
    }],
    photos: [{ id: 'p1', itemId: 'abc', idx: 0, data: 'data:image/jpeg;base64,aaaa' }]
  };
}

test('accepts a current backup and a legacy file that only has items', () => {
  assert.equal(validateBackup(sample()).ok, true);
  const legacy = { items: [{ id: 'old', sku: 'V-0002' }] };
  assert.equal(validateBackup(legacy).ok, true);
});

test('rejects a missing items array, a bad photo, and a forbidden key', () => {
  assert.equal(validateBackup({ format: 'closet-to-cash-backup' }).ok, false);
  const badPhoto = sample();
  badPhoto.photos[0].data = 'javascript:alert(1)';
  const photo = validateBackup(badPhoto);
  assert.equal(photo.ok, false);
  assert.match(photo.errors.join(' '), /image data URL/);
  const polluted = sample();
  polluted.constructor = { admin: true };
  assert.equal(validateBackup(polluted).ok, false);
});

test('CSV restore requires sku and refuses a duplicated column', () => {
  const ok = validateCsv('\uFEFFsku,brand,cost,price\nV-0001,"Wool, coat",10,40\n');
  assert.equal(ok.ok, true);
  assert.equal(ok.rows[0].brand, 'Wool, coat');
  assert.equal(ok.rows[0].cost, '10');
  const missing = validateCsv('brand,price\nCoat,40\n');
  assert.equal(missing.ok, false);
  const dup = validateCsv('sku,sku\nV-1,V-1\n');
  assert.equal(dup.ok, false);
});
