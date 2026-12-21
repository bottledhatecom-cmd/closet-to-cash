const test = require('node:test');
const assert = require('node:assert/strict');
const { economics, summarize, formatPct } = require('../../lib/economics.js');

test('profit margin and ROI after fees', () => {
  const deal = economics({ cost: 20, price: 80, fee: 16, sold: true });
  assert.equal(deal.net, 64);
  assert.equal(deal.profit, 44);
  assert.equal(Math.round(deal.margin * 1000) / 1000, 0.55);
  assert.equal(deal.roi, 2.2);
  assert.equal(deal.sold, true);
});

test('ROI is empty without a cost and margin is empty without a price', () => {
  const deal = economics({ cost: 0, price: 0, fee: 0 });
  assert.equal(deal.roi, null);
  assert.equal(deal.margin, null);
  assert.equal(deal.profit, 0);
});

test('totals split sold take-home from in-stock potential', () => {
  const sold = economics({ cost: 10, price: 40, fee: 8, sold: true });
  const stock = economics({ cost: 5, price: 30, fee: 6, sold: false });
  const sum = summarize([sold, stock]);
  assert.equal(sum.soldCount, 1);
  assert.equal(sum.stockCount, 1);
  assert.equal(sum.realizedProfit, sold.profit);
  assert.equal(sum.potentialProfit, stock.profit);
  assert.ok(sum.realizedMargin > 0);
  assert.ok(sum.potentialRoi > 0);
});

test('formatPct prints a dash when the ratio is missing', () => {
  assert.equal(formatPct(null), '\u2014');
  assert.equal(formatPct(0.5), '50%');
  assert.equal(formatPct(0.125), '12.5%');
});
