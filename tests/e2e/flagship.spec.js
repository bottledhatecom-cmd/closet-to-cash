const { test, expect } = require('@playwright/test');

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'small-phone', width: 375, height: 667 }
];

function lum(rgb) {
  const m = String(rgb).match(/[\d.]+/g);
  if (!m || m.length < 3) return null;
  const parts = m.slice(0, 3).map(Number).map(c => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
}
function contrast(a, b) {
  const L1 = lum(a), L2 = lum(b);
  if (L1 == null || L2 == null) return 0;
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

async function arm(page) {
  const bag = { errors: [], missing: [] };
  page.on('pageerror', err => bag.errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error') bag.errors.push(msg.text()); });
  page.on('response', res => {
    const url = res.url();
    if (url.startsWith('http://127.0.0.1:4173') && res.status() >= 400) bag.missing.push(res.status() + ' ' + url);
    if (/mudmodecrew\.com|:(8765|8770|8771|8775|18787|11434)\b/.test(url)) bag.errors.push('blocked request ' + url);
  });
  return bag;
}

async function layoutIssues(page) {
  return page.evaluate(() => {
    const issues = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) issues.push('page-overflow ' + doc.scrollWidth + '>' + doc.clientWidth);
    const vw = doc.clientWidth;
    const nodes = document.querySelectorAll('body *');
    for (const el of nodes) {
      if (el.closest('.sprite')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right > vw + 1 || r.left < -1) {
        let p = el.parentElement, clipped = false;
        while (p && p !== document.body) {
          const pcs = getComputedStyle(p);
          const pr = p.getBoundingClientRect();
          if (/(auto|scroll|hidden|clip)/.test(pcs.overflowX) && pr.left >= -1 && pr.right <= vw + 1) { clipped = true; break; }
          p = p.parentElement;
        }
        if (!clipped) issues.push('bleed ' + (el.id || el.className || el.tagName).toString().slice(0, 60));
      }
    }
    const nav = document.getElementById('nav');
    if (nav && getComputedStyle(nav).display !== 'none') {
      const nr = nav.getBoundingClientRect();
      document.querySelectorAll('#app button, #app a, #app input, #app select, #app textarea').forEach(el => {
        if (el.matches('input[type=file], input[type=hidden]')) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const visibleAbove = nr.top - r.top;
        const covered = Math.min(r.bottom, nr.bottom) - Math.max(r.top, nr.top);
        if (visibleAbove > 48 && covered > 16) issues.push('nav-overlap ' + (el.id || el.innerText || el.tagName).toString().replace(/\s+/g, ' ').slice(0, 40));
      });
      const search = document.getElementById('q');
      if (search && search.getBoundingClientRect().bottom > nr.top + 1) issues.push('search-under-nav');
      const addFirst = [...document.querySelectorAll('a')].find(a => (a.textContent || '').includes('Add first'));
      if (addFirst) {
        const ar = addFirst.getBoundingClientRect();
        if (ar.top < window.innerHeight && ar.bottom > nr.top + 1) issues.push('empty-cta-under-nav');
      }
    }
    document.querySelectorAll('button, .btn, .chip, nav a, input:not([type=checkbox]):not([type=file]), select, textarea').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      if (r.height < 43) issues.push('tap ' + Math.round(r.height) + ' ' + (el.id || el.className || el.tagName).toString().slice(0, 40));
    });
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    document.querySelectorAll('button, a, h1, h2, h3, legend, .nav, .chip, .toast, .lab-step, .lab-form').forEach(el => {
      const text = el.childNodes && [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ');
      if (emoji.test(text || '')) issues.push('emoji ' + text.slice(0, 40));
    });
    return issues.slice(0, 12);
  });
}

async function contrastOk(page) {
  const sample = await page.evaluate(() => {
    const input = [...document.querySelectorAll('input, textarea, select')].find(el => {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'file' || type === 'hidden' || type === 'checkbox' || type === 'radio') return false;
      const r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 20;
    });
    const muted = document.querySelector('.tag, .note, .sub');
    const ms = getComputedStyle(muted || document.body);
    const bg = getComputedStyle(document.body).backgroundColor;
    if (!input) return { hasInput: false, muted: ms.color, bg };
    const cs = getComputedStyle(input);
    return {
      hasInput: true,
      border: cs.borderTopColor,
      fill: cs.backgroundColor,
      text: cs.color,
      muted: ms.color,
      bg
    };
  });
  if (sample.hasInput) {
    expect(contrast(sample.border, sample.fill)).toBeGreaterThanOrEqual(3);
    expect(contrast(sample.text, sample.fill)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(sample.muted, sample.bg)).toBeGreaterThanOrEqual(4.5);
}

test('favicon and shell load without a 404', async ({ page }) => {
  const bag = await arm(page);
  const fav = await page.request.get('/favicon.ico');
  expect(fav.status()).toBe(200);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hanger Hustle' })).toBeVisible();
  expect(bag.missing).toEqual([]);
  expect(bag.errors).toEqual([]);
});

for (const vp of VIEWPORTS) {
  test(vp.name + ' standard and extra large text stay inside the screen', async ({ page }) => {
    const bag = await arm(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/#/');
    for (const size of ['standard', 'xl']) {
      await page.evaluate(value => localStorage.setItem('ctc-text', value), size);
      for (const path of ['/#/', '/#/add', '/#/backup']) {
        await page.goto(path);
        await page.waitForSelector('#app h1, #app .bar');
        const issues = await layoutIssues(page);
        expect(issues, path + ' ' + size).toEqual([]);
        await contrastOk(page);
      }
    }
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/#/');
    await contrastOk(page);
    expect(bag.missing).toEqual([]);
    expect(bag.errors).toEqual([]);
  });
}

test('display settings persist and dialogs trap focus', async ({ page }) => {
  const bag = await arm(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/backup');
  await page.getByRole('button', { name: 'Extra Large' }).click();
  await page.locator('#contrastToggle').check();
  await page.locator('#motionToggle').check();
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.text)).toBe('xl');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.contrast)).toBe('high');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduce');

  await page.goto('/#/');
  const info = page.locator('#aboutI');
  await info.click();
  const dialog = page.locator('#aboutPop');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  const inert = await page.evaluate(() => document.getElementById('nav').hasAttribute('inert'));
  expect(inert).toBe(true);
  await page.keyboard.press('Tab');
  const inside = await page.evaluate(() => document.getElementById('aboutPop').contains(document.activeElement));
  expect(inside).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(info).toBeFocused();
  expect(bag.errors).toEqual([]);
});

test('profit math, backup refusal, and tester lab stay on device', async ({ page }) => {
  const bag = await arm(page);
  const leaked = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (/mudmodecrew\.com/.test(url)) { leaked.push(url); return route.abort(); }
    return route.continue();
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/add');
  await page.locator('input[name=brand]').fill('Sample Wool');
  await page.locator('input[name=cost]').fill('10');
  await page.locator('input[name=price]').fill('50');
  await page.locator('#saveBtn').click();
  await expect(page.locator('#pfProfit')).toBeVisible();
  await expect(page.locator('#pfProfit')).not.toHaveText('\u2014');
  await page.locator('#profitPrice').fill('80');
  await expect(page.locator('#pfNote')).toContainText('80');
  for (const vp of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(vp);
    await page.evaluate(() => localStorage.setItem('ctc-text', 'xl'));
    await page.reload();
    await expect(page.locator('#pfProfit')).toBeVisible();
    expect(await layoutIssues(page), JSON.stringify(vp)).toEqual([]);
  }
  await page.goto('/#/');
  await expect(page.locator('#takehome')).toContainText('In stock');
  await expect(page.locator('#takehome')).toContainText('ROI');

  await page.goto('/#/backup');
  await page.locator('#impJson').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":true}') });
  await expect(page.locator('#importMsg')).toContainText(/items/i);

  await page.goto('/#/tester');
  await expect(page.getByRole('heading', { name: 'Tester Lab' })).toBeVisible();
  await page.getByRole('button', { name: 'Pass' }).click();
  await page.locator('input[name=name]').fill('Ada');
  await page.locator('textarea[name=worked]').fill('Search and filters');
  await page.locator('#testerForm').locator('input[name=diag]').check();
  await expect(page.locator('#testerPreview')).toContainText('closet-to-cash');
  await expect(page.locator('#testerPreview')).not.toContainText('Sample Wool');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.locator('.lab-status')).toContainText(/not sent|Automated/i);
  expect(leaked).toEqual([]);
  expect(bag.missing).toEqual([]);
  expect(bag.errors).toEqual([]);
});
