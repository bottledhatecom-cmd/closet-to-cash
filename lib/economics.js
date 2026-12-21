/* Profit, margin, and ROI. Pure math: no storage, no network.
   Margin = profit / sale price. ROI = profit / cost.
   Fee is subtracted before profit so the figure is take-home, not sticker price. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CTCEconomics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function finite(n) { const x = typeof n === 'number' ? n : parseFloat(n); return Number.isFinite(x) ? x : 0; }

  function economics(input) {
    const src = input || {};
    const cost = finite(src.cost);
    const price = finite(src.price);
    const fee = Math.max(0, finite(src.fee));
    const net = round2(price - fee);
    const profit = round2(net - cost);
    return {
      cost: round2(cost),
      price: round2(price),
      fee: round2(fee),
      net: net,
      profit: profit,
      margin: price > 0 ? profit / price : null,
      roi: cost > 0 ? profit / cost : null,
      sold: !!src.sold
    };
  }

  function summarize(deals) {
    const list = Array.isArray(deals) ? deals : [];
    const sold = list.filter(d => d && d.sold);
    const stock = list.filter(d => d && !d.sold);
    const sum = (arr, key) => arr.reduce((acc, d) => acc + finite(d[key]), 0);
    const pack = (arr) => {
      const profit = sum(arr, 'profit');
      const price = sum(arr, 'price');
      const cost = sum(arr, 'cost');
      return {
        profit: round2(profit),
        margin: price > 0 ? profit / price : null,
        roi: cost > 0 ? profit / cost : null,
        count: arr.length
      };
    };
    const realized = pack(sold);
    const potential = pack(stock);
    return {
      realizedProfit: realized.profit,
      realizedMargin: realized.margin,
      realizedRoi: realized.roi,
      potentialProfit: potential.profit,
      potentialMargin: potential.margin,
      potentialRoi: potential.roi,
      soldCount: realized.count,
      stockCount: potential.count
    };
  }

  function formatPct(x) {
    if (x == null || !Number.isFinite(x)) return '\u2014';
    const n = Math.round(x * 1000) / 10;
    return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + '%';
  }

  return { economics: economics, summarize: summarize, formatPct: formatPct };
});
