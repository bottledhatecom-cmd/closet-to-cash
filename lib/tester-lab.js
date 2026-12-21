/* Tester Lab: guided checks + optional feedback.
   Inventory, prices, photos, and notes are never read here.
   Real requests to members.mudmodecrew.com are refused from Node and from automated browsers
   unless a test passes both allowNetwork:true and its own fetch implementation. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CTCTester = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PROJECT = 'closet-to-cash';
  const FEEDBACK_URL = 'https://members.mudmodecrew.com/testers/api/feedback';
  const BLOCKED_HOSTS = {
    'localhost': 1,
    '127.0.0.1': 1,
    '0.0.0.0': 1,
    '::1': 1,
    '::ffff:127.0.0.1': 1
  };
  const BLOCKED_PORTS = { 8765: 1, 8770: 1, 8771: 1, 8775: 1, 18787: 1, 11434: 1 };
  const PAYLOAD_KEYS = ['project', 'name', 'device', 'rating', 'worked', 'broke', 'comments', 'appVersion', 'website', 'elapsedMs'];
  const STEPS = [
    { id: 'add', title: 'Add a piece', body: 'Open Add, enter a cost and an asking price, and save. Photos are optional for this check.' },
    { id: 'find', title: 'Find it again', body: 'Use search and the status chips (All, Listed, Sold, Needs delist). The list should match what you just saved.' },
    { id: 'listing', title: 'Listing copy', body: 'Open the piece and copy a title or description. The text should be readable and ready to paste.' },
    { id: 'profit', title: 'Profit, margin, ROI', body: 'On the piece, and on the inventory totals, confirm profit, margin, and ROI update when the price changes.' },
    { id: 'sold', title: 'Sold and delist', body: 'Mark one site Sold. If it is still listed elsewhere, the delist reminder should appear. Mark Removed when you have taken it down.' },
    { id: 'backup', title: 'Backup and restore', body: 'Export JSON or CSV. A valid file should restore. A file that is not a Closet to Cash backup should be refused with a plain explanation.' },
    { id: 'display', title: 'Display settings', body: 'Set text size, high contrast, or reduce motion. Reload. The choice should still be on.' }
  ];

  function clip(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function hostBare(hostname) {
    let host = String(hostname || '').toLowerCase();
    if (host.endsWith('.')) host = host.slice(0, -1);
    if (host.charAt(0) === '[') host = host.slice(1);
    if (host.charAt(host.length - 1) === ']') host = host.slice(0, -1);
    return host;
  }
  function validateFeedbackUrl(input) {
    let url;
    try { url = new URL(String(input)); }
    catch (e) { return { ok: false, reason: 'unparseable' }; }
    const protocol = url.protocol;
    if (protocol === 'http:' || protocol === 'javascript:' || protocol !== 'https:') {
      return { ok: false, reason: 'protocol' };
    }
    if (url.username || url.password) return { ok: false, reason: 'credentials' };
    const bare = hostBare(url.hostname);
    if (BLOCKED_HOSTS[bare] || BLOCKED_HOSTS[String(url.hostname || '').toLowerCase()]) {
      return { ok: false, reason: 'blocked-host' };
    }
    const portNum = url.port ? Number(url.port) : 443;
    if (!Number.isFinite(portNum) || BLOCKED_PORTS[portNum]) return { ok: false, reason: 'blocked-port' };
    if (portNum !== 443) return { ok: false, reason: 'port' };
    if (bare !== 'members.mudmodecrew.com') return { ok: false, reason: 'host' };
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/testers/api/feedback') return { ok: false, reason: 'path' };
    if (url.search || url.hash) return { ok: false, reason: 'extra' };
    return { ok: true, href: 'https://members.mudmodecrew.com/testers/api/feedback' };
  }

  function sanitizeError(err) {
    const out = { type: 'Error', code: '' };
    if (!err || typeof err !== 'object') return out;
    const type = String(err.name || 'Error').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    out.type = type || 'Error';
    if (typeof err.code === 'string' || typeof err.code === 'number') {
      out.code = String(err.code).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
    } else if (typeof err.status === 'number' && Number.isFinite(err.status)) {
      out.code = String(err.status);
    }
    return out;
  }

  function sanitizeDiagnostics(input) {
    const src = input && typeof input === 'object' ? input : {};
    const text = src.accessibility && src.accessibility.text;
    const contrast = src.accessibility && src.accessibility.contrast;
    const motion = src.accessibility && src.accessibility.motion;
    const out = {
      version: clip(src.version, 40),
      runtime: ['Web', 'Tauri', 'Mobile'].indexOf(src.runtime) >= 0 ? src.runtime : 'Web',
      osBrowser: clip(src.osBrowser, 40),
      viewport: clip(src.viewport, 20),
      accessibility: {
        text: text === 'large' || text === 'xl' ? text : 'standard',
        contrast: contrast === 'high' ? 'high' : 'normal',
        motion: motion === 'reduce' ? 'reduce' : 'full'
      }
    };
    if (src.error) out.error = sanitizeError(src.error);
    return out;
  }

  function osBrowserLabel() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    let os = 'Unknown OS';
    if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';
    let browser = 'Browser';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    return os + ' ' + browser;
  }

  function runtimeLabel() {
    const w = typeof window !== 'undefined' ? window : {};
    if (w.__TAURI_INTERNALS__ || w.__TAURI__ || w.isTauri) return 'Tauri';
    if (w.Capacitor) return 'Mobile';
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    try {
      if (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches && /Android|iPhone|iPad/i.test(ua)) return 'Mobile';
    } catch (e) {}
    return 'Web';
  }

  function collectDiagnostics(prefs) {
    const p = prefs || {};
    let viewport = '';
    try { viewport = window.innerWidth + 'x' + window.innerHeight; } catch (e) { viewport = ''; }
    return sanitizeDiagnostics({
      version: p.appVersion || p.version || '',
      runtime: runtimeLabel(),
      osBrowser: osBrowserLabel(),
      viewport: viewport,
      accessibility: {
        text: p.text,
        contrast: p.contrast,
        motion: p.motion
      },
      error: p.error || null
    });
  }

  function withDiagnostics(comments, diag, include) {
    const base = String(comments == null ? '' : comments).trim();
    if (!include) return base;
    const d = sanitizeDiagnostics(diag);
    const err = d.error ? (d.error.code ? d.error.type + ':' + d.error.code : d.error.type) : 'none';
    const line = 'diagnostics: version=' + d.version + '; runtime=' + d.runtime + '; system=' + d.osBrowser + '; viewport=' + d.viewport + '; text=' + d.accessibility.text + '; contrast=' + d.accessibility.contrast + '; motion=' + d.accessibility.motion + '; error=' + err;
    return base ? base + '\n\n' + line : line;
  }

  function buildPayload(form) {
    const src = form || {};
    const rating = Math.max(0, Math.min(5, Math.round(Number(src.rating) || 0)));
    const elapsed = Math.max(0, Math.round(Number(src.elapsedMs) || 0));
    return {
      project: PROJECT,
      name: clip(src.name, 80),
      device: clip(src.device, 80),
      rating: rating,
      worked: clip(src.worked, 2000),
      broke: clip(src.broke, 2000),
      comments: clip(src.comments, 4000),
      appVersion: clip(src.appVersion, 40),
      website: '',
      elapsedMs: elapsed
    };
  }

  function isAutomatedRuntime() {
    try {
      if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
    } catch (e) {}
    if (typeof process !== 'undefined' && process.release && process.release.name === 'node') return true;
    return false;
  }

  function networkPermitted(opts) {
    const o = opts || {};
    if (o.allowNetwork === true && typeof o.fetchImpl === 'function') return true;
    if (o.allowNetwork === false) return false;
    if (isAutomatedRuntime()) return false;
    return true;
  }

  async function sendFeedback(payload, opts) {
    const o = opts || {};
    const url = o.url || FEEDBACK_URL;
    const check = validateFeedbackUrl(url);
    if (!check.ok) return { sent: false, ok: false, reason: check.reason };
    if (!networkPermitted(o)) return { sent: false, ok: false, reason: 'not-sent' };
    const fetchImpl = o.fetchImpl || globalThis.fetch;
    const res = await fetchImpl(check.href, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json', 'accept': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { sent: true, ok: !!(res && res.ok), status: res && res.status };
  }

  function issueLines(checks) {
    return (checks || []).filter(function (c) { return c && c.result === 'issue'; }).map(function (c) {
      return c.title + (c.note ? ': ' + clip(c.note, 500) : '');
    });
  }

  function reportMarkdown(payload, checks, diag, includeDiag) {
    const p = payload || buildPayload({});
    const lines = [];
    lines.push('# Closet to Cash tester report');
    lines.push('');
    lines.push('- Project: ' + p.project);
    lines.push('- App version: ' + (p.appVersion || ''));
    lines.push('- Name: ' + (p.name || ''));
    lines.push('- Device: ' + (p.device || ''));
    lines.push('- Rating: ' + (p.rating || ''));
    lines.push('- Elapsed ms: ' + p.elapsedMs);
    lines.push('');
    lines.push('## Checks');
    (checks || []).forEach(function (c) {
      const mark = c.result === 'pass' ? 'Pass' : c.result === 'issue' ? 'Issue' : 'Not checked';
      lines.push('- ' + c.title + ': ' + mark + (c.result === 'issue' && c.note ? ' — ' + clip(c.note, 500) : ''));
    });
    lines.push('');
    lines.push('## What worked');
    lines.push(p.worked || '');
    lines.push('');
    lines.push('## What broke');
    lines.push(p.broke || '');
    lines.push('');
    lines.push('## Comments');
    lines.push(p.comments || '');
    if (includeDiag && diag) {
      lines.push('');
      lines.push('## Diagnostics');
      lines.push(JSON.stringify(sanitizeDiagnostics(diag), null, 2));
    }
    lines.push('');
    lines.push('Inventory, prices, photos, and personal notes are not part of this report.');
    return lines.join('\n');
  }

  function mailtoHref(markdown) {
    const body = String(markdown || '').slice(0, 1500);
    return 'mailto:?subject=' + encodeURIComponent('Closet to Cash tester report') + '&body=' + encodeURIComponent(body);
  }

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'className') node.className = attrs[k];
      else if (k === 'hidden') node.hidden = !!attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    if (text != null) node.textContent = text;
    return node;
  }

  function mount(root, deps) {
    if (!root) return;
    const d = deps || {};
    const started = Date.now();
    const state = STEPS.map(function (s) { return { id: s.id, title: s.title, result: '', note: '' }; });
    let step = 0;
    root.replaceChildren();
    const live = el('p', { className: 'lab-live', 'aria-live': 'polite' });
    const stepBox = el('section', { className: 'lab-step', 'aria-label': 'Guided check' });
    const form = el('form', { className: 'lab-form', id: 'testerForm' });
    const preview = el('pre', { className: 'lab-preview', id: 'testerPreview' });
    const status = el('p', { className: 'lab-status', role: 'status' });

    function prefs() {
      const p = typeof d.prefs === 'function' ? d.prefs() : {};
      return {
        appVersion: d.appVersion || '',
        text: p.text || 'standard',
        contrast: p.contrast || 'normal',
        motion: p.motion || 'full'
      };
    }
    function readForm() {
      const issues = issueLines(state);
      const brokeExtra = issues.length ? issues.join('\n') : '';
      const brokeField = form.querySelector('[name=broke]').value.trim();
      const broke = [brokeExtra, brokeField].filter(Boolean).join('\n');
      const include = !!form.querySelector('[name=diag]').checked;
      const comments = withDiagnostics(form.querySelector('[name=comments]').value, collectDiagnostics(prefs()), include);
      return buildPayload({
        name: form.querySelector('[name=name]').value,
        device: form.querySelector('[name=device]').value,
        rating: form.querySelector('[name=rating]').value,
        worked: form.querySelector('[name=worked]').value,
        broke: broke,
        comments: comments,
        appVersion: d.appVersion || '',
        elapsedMs: Date.now() - started
      });
    }
    function paintPreview() {
      const include = !!form.querySelector('[name=diag]').checked;
      const payload = readForm();
      const diag = include ? collectDiagnostics(prefs()) : null;
      preview.textContent = JSON.stringify(payload, null, 2) + (diag ? '\n\n' + JSON.stringify(diag, null, 2) : '');
      return { payload: payload, diag: diag, include: include };
    }
    function paintStep() {
      stepBox.replaceChildren();
      const s = STEPS[step];
      const st = state[step];
      stepBox.appendChild(el('p', { className: 'lab-kicker' }, 'Step ' + (step + 1) + ' of ' + STEPS.length));
      stepBox.appendChild(el('h2', null, s.title));
      stepBox.appendChild(el('p', null, s.body));
      const row = el('div', { className: 'lab-actions', role: 'group', 'aria-label': 'Result for ' + s.title });
      const pass = el('button', { type: 'button', className: 'btn ' + (st.result === 'pass' ? 'primary' : ''), 'aria-pressed': String(st.result === 'pass') }, 'Pass');
      const issue = el('button', { type: 'button', className: 'btn ' + (st.result === 'issue' ? 'rust' : ''), 'aria-pressed': String(st.result === 'issue') }, 'Issue');
      pass.addEventListener('click', function () { st.result = 'pass'; st.note = ''; paintStep(); });
      issue.addEventListener('click', function () { st.result = 'issue'; paintStep(); });
      row.append(pass, issue);
      stepBox.appendChild(row);
      if (st.result === 'issue') {
        const label = el('label', { className: 'f' });
        label.appendChild(el('span', null, 'What went wrong in this step?'));
        const area = el('textarea', { className: 'inp', rows: '3', maxlength: '500' });
        area.value = st.note;
        area.addEventListener('input', function () { st.note = area.value; paintPreview(); });
        label.appendChild(area);
        stepBox.appendChild(label);
        stepBox.appendChild(el('p', { className: 'note' }, 'Describe the app, not a buyer, a price, or a photo.'));
      }
      const nav = el('div', { className: 'lab-actions' });
      const prev = el('button', { type: 'button', className: 'btn ghost' }, 'Back');
      const next = el('button', { type: 'button', className: 'btn' }, step === STEPS.length - 1 ? 'Review feedback' : 'Next');
      prev.disabled = step === 0;
      prev.addEventListener('click', function () { if (step > 0) { step--; paintStep(); } });
      next.addEventListener('click', function () {
        if (step < STEPS.length - 1) { step++; paintStep(); }
        else { const name = form.querySelector('[name=name]'); try { name.focus(); } catch (e) {} }
      });
      nav.append(prev, next);
      stepBox.appendChild(nav);
      const done = state.filter(function (c) { return c.result; }).length;
      live.textContent = done + ' of ' + STEPS.length + ' checks marked.';
    }

    root.appendChild(el('p', { className: 'lab-lead' }, 'Walk the core Closet to Cash flows. Mark Pass or Issue. Nothing on this page reads your rack.'));
    root.appendChild(live);
    root.appendChild(stepBox);

    form.appendChild(el('h2', null, 'Feedback'));
    form.appendChild(el('p', { className: 'note' }, 'Optional. Leave item prices, photos, SKUs, and buyer names out.'));
    function field(name, label, tag) {
      const wrap = el('label', { className: 'f' });
      wrap.appendChild(el('span', null, label));
      const input = el(tag || 'input', { name: name, className: tag === 'textarea' ? 'inp' : '', autocomplete: 'off' });
      if (tag === 'textarea') input.rows = 4;
      wrap.appendChild(input);
      return wrap;
    }
    form.appendChild(field('name', 'Name (optional)'));
    const device = field('device', 'Device');
    device.querySelector('input').value = clip(runtimeLabel() + ' · ' + osBrowserLabel(), 80);
    form.appendChild(device);
    const ratingWrap = el('fieldset', { className: 'lab-rating' });
    ratingWrap.appendChild(el('legend', null, 'Rating'));
    const ratingRow = el('div', { className: 'lab-actions', role: 'radiogroup', 'aria-label': 'Rating from 1 to 5' });
    const ratingInput = el('input', { type: 'hidden', name: 'rating', value: '0' });
    for (let n = 1; n <= 5; n++) {
      const b = el('button', { type: 'button', className: 'btn sm', 'aria-pressed': 'false' }, String(n));
      b.addEventListener('click', function () {
        ratingInput.value = String(n);
        ratingRow.querySelectorAll('button').forEach(function (btn, i) {
          const on = i + 1 === n;
          btn.setAttribute('aria-pressed', String(on));
          btn.classList.toggle('primary', on);
        });
        paintPreview();
      });
      ratingRow.appendChild(b);
    }
    ratingWrap.append(ratingInput, ratingRow);
    form.appendChild(ratingWrap);
    form.appendChild(field('worked', 'What worked', 'textarea'));
    form.appendChild(field('broke', 'What broke', 'textarea'));
    form.appendChild(field('comments', 'Anything else', 'textarea'));
    const diagLabel = el('label', { className: 'row lab-check' });
    const diagBox = el('input', { type: 'checkbox', name: 'diag' });
    diagLabel.append(diagBox, el('span', null, 'Include device diagnostics (version, Web/Tauri/Mobile, system, viewport, display settings, error type only)'));
    form.appendChild(diagLabel);
    form.appendChild(el('p', { className: 'note' }, 'Diagnostics never include inventory, prices, photos, or notes. Preview them before you send.'));
    form.appendChild(preview);
    const actions = el('div', { className: 'lab-actions' });
    const sendBtn = el('button', { type: 'submit', className: 'btn primary' }, 'Send feedback');
    const copyBtn = el('button', { type: 'button', className: 'btn' }, 'Copy report');
    const downBtn = el('button', { type: 'button', className: 'btn' }, 'Download report');
    const mail = el('a', { className: 'btn', href: 'mailto:?subject=Closet%20to%20Cash%20tester%20report' }, 'Email report');
    actions.append(sendBtn, copyBtn, downBtn, mail);
    form.appendChild(actions);
    form.appendChild(status);
    root.appendChild(form);

    function currentReport() {
      const snap = paintPreview();
      return reportMarkdown(snap.payload, state, snap.diag, snap.include);
    }
    form.addEventListener('input', paintPreview);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      sendBtn.disabled = true;
      const snap = paintPreview();
      try {
        const result = await sendFeedback(snap.payload, {});
        if (!result.sent) {
          status.textContent = 'Report was not sent. Use Copy report, Download report, or Email. Automated sessions never contact the tester desk.';
        } else if (result.ok) status.textContent = 'Feedback sent. Thank you.';
        else status.textContent = 'The tester desk did not accept the report (' + (result.status || 'offline') + '). Your copy is still here to download or email.';
      } catch (err) {
        status.textContent = 'Could not send (' + sanitizeError(err).type + '). Use Copy report, Download report, or Email.';
      }
      sendBtn.disabled = false;
    });
    copyBtn.addEventListener('click', async function () {
      const md = currentReport();
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(md); ok = true; }
      } catch (e) {}
      status.textContent = ok ? 'Report copied.' : 'Copy was blocked. Use Download report.';
    });
    downBtn.addEventListener('click', function () {
      const md = currentReport();
      const blob = new Blob([md], { type: 'text/markdown' });
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'closet-to-cash-tester-report.md';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      status.textContent = 'Report downloaded.';
    });
    mail.addEventListener('click', function () { mail.href = mailtoHref(currentReport()); });
    paintStep();
    paintPreview();
  }

  return {
    PROJECT: PROJECT,
    FEEDBACK_URL: FEEDBACK_URL,
    STEPS: STEPS,
    PAYLOAD_KEYS: PAYLOAD_KEYS,
    validateFeedbackUrl: validateFeedbackUrl,
    sanitizeError: sanitizeError,
    sanitizeDiagnostics: sanitizeDiagnostics,
    collectDiagnostics: collectDiagnostics,
    withDiagnostics: withDiagnostics,
    buildPayload: buildPayload,
    sendFeedback: sendFeedback,
    networkPermitted: networkPermitted,
    reportMarkdown: reportMarkdown,
    mailtoHref: mailtoHref,
    issueLines: issueLines,
    mount: mount
  };
});
