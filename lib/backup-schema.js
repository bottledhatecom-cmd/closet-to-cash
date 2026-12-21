/* Local backup schema checks. Validates shape only. Never uploads the file. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CTCBackup = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FORMATS = { 'closet-to-cash-backup': 1, 'closet-to-cash-drive': 1 };
  const DANGEROUS = { __proto__: 1, prototype: 1, constructor: 1 };
  const ITEM_NUMS = ['cost', 'price', 'soldPrice'];
  const CSV_REQUIRED = ['sku'];

  function dangerousKey(key) {
    return Object.prototype.hasOwnProperty.call(DANGEROUS, key);
  }
  function walkDangerous(value, depth) {
    if (!value || typeof value !== 'object' || depth > 6) return false;
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      if (dangerousKey(keys[i])) return true;
      if (walkDangerous(value[keys[i]], depth + 1)) return true;
    }
    return false;
  }
  function isNumberish(v) {
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string' && v.trim() !== '') return Number.isFinite(Number(v));
    return false;
  }

  function validateBackup(data) {
    const errors = [];
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, errors: ['Backup must be a JSON object.'] };
    }
    if (walkDangerous(data, 0)) errors.push('Backup contains a forbidden key.');
    if (data.format != null && !FORMATS[data.format]) errors.push('Unknown backup format.');
    if (data.version != null && data.version !== 1) errors.push('Unsupported backup version.');
    if (!Array.isArray(data.items)) errors.push('Backup is missing an items array.');
    else {
      if (data.items.length > 20000) errors.push('Backup has too many items.');
      data.items.forEach(function (it, i) {
        const n = i + 1;
        if (!it || typeof it !== 'object' || Array.isArray(it)) {
          errors.push('Item ' + n + ' is not an object.');
          return;
        }
        if (typeof it.id !== 'string' || !it.id.trim()) errors.push('Item ' + n + ' is missing an id.');
        if (it.sku != null && typeof it.sku !== 'string') errors.push('Item ' + n + ' sku must be text.');
        ITEM_NUMS.forEach(function (k) {
          if (it[k] != null && !isNumberish(it[k])) errors.push('Item ' + n + ' ' + k + ' must be a number.');
        });
      });
    }
    if (data.photos != null) {
      if (!Array.isArray(data.photos)) errors.push('photos must be an array.');
      else data.photos.forEach(function (p, i) {
        const n = i + 1;
        if (!p || typeof p !== 'object' || Array.isArray(p)) {
          errors.push('Photo ' + n + ' is not an object.');
          return;
        }
        if (typeof p.id !== 'string' || !p.id) errors.push('Photo ' + n + ' is missing an id.');
        if (p.itemId != null && typeof p.itemId !== 'string') errors.push('Photo ' + n + ' itemId must be text.');
        if (p.data != null && typeof p.data !== 'string') errors.push('Photo ' + n + ' data must be text.');
        if (typeof p.data === 'string' && p.data && !/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(p.data)) {
          errors.push('Photo ' + n + ' must be an image data URL.');
        }
      });
    }
    if (data.accounts != null && (typeof data.accounts !== 'object' || Array.isArray(data.accounts))) {
      errors.push('accounts must be an object.');
    }
    if (data.skuCounter != null && !isNumberish(data.skuCounter)) errors.push('skuCounter must be a number.');
    return { ok: errors.length === 0, errors: errors };
  }

  function parseCsv(text) {
    const src = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const rows = [];
    let row = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cur += '"'; i++; }
          else quoted = false;
        } else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  function validateCsv(text) {
    const errors = [];
    const table = parseCsv(text);
    if (!table.length) return { ok: false, errors: ['Spreadsheet is empty.'], rows: [] };
    const header = table[0].map(function (h) { return String(h).trim(); });
    const seen = {};
    header.forEach(function (h) { if (h) seen[h] = (seen[h] || 0) + 1; });
    CSV_REQUIRED.forEach(function (h) {
      if (!seen[h]) errors.push('Spreadsheet is missing the ' + h + ' column.');
    });
    Object.keys(seen).forEach(function (h) {
      if (seen[h] > 1) errors.push('Spreadsheet column "' + h + '" is duplicated.');
    });
    const rows = [];
    for (let i = 1; i < table.length; i++) {
      const cells = table[i];
      const obj = {};
      header.forEach(function (h, idx) { if (h) obj[h] = cells[idx] == null ? '' : String(cells[idx]).trim(); });
      if (!obj.sku) errors.push('Row ' + (i + 1) + ' is missing a SKU.');
      else if (obj.sku.length > 40) errors.push('Row ' + (i + 1) + ' SKU is too long.');
      ['cost', 'price', 'soldPrice'].forEach(function (k) {
        if (obj[k] && !isNumberish(obj[k])) errors.push('Row ' + (i + 1) + ' ' + k + ' must be a number.');
      });
      rows.push(obj);
    }
    if (rows.length > 20000) errors.push('Spreadsheet has too many rows.');
    return { ok: errors.length === 0, errors: errors, rows: errors.length ? [] : rows };
  }

  return { validateBackup: validateBackup, validateCsv: validateCsv, parseCsv: parseCsv };
});
