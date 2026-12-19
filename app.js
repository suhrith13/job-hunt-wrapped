/* Job Hunt Wrapped — app: screens, story slides, share card. */
{
  const E = window.WrappedEngine;
  const { Music, VIBES } = window.WrappedMusic;
  const SITE = 'job-hunt-wrapped.onrender.com';
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = E.fmt, pct = E.pct;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const music = new Music();
  const C = { lime: '#D4FF3A', violet: '#B9A6FF', coral: '#FF8A65', dark: '#0E0E12', ink: '#F4F4F0', card: '#17171D' };

  let state = { rows: null, fileName: '', columns: null, stats: null, demo: false, vibe: 'lofi', sound: true };
  try { const v = localStorage.getItem('wrapped.vibe'); if (VIBES[v]) state.vibe = v; if (localStorage.getItem('wrapped.sound') === '0') state.sound = false; } catch (e) {}

  // ---------- screens ----------
  const SCREENS = ['landing', 'summary', 'quick'];
  function show(id) { SCREENS.forEach(s => { $(s).hidden = s !== id; }); window.scrollTo(0, 0); }
  $('back1').onclick = $('back2').onclick = () => show('landing');
  $('goQuick').onclick = () => show('quick');

  // ---------- soundtrack picker ----------
  function renderVibes() {
    $('vibes').innerHTML = Object.entries(VIBES).map(([id, v]) =>
      `<button class="vibe" type="button" data-v="${id}" aria-pressed="${id === state.vibe}"><b>${esc(v.name)}</b><small>${esc(v.blurb)}</small></button>`).join('');
    $('soundSwitch').setAttribute('aria-checked', String(state.sound));
  }
  $('vibes').onclick = async e => {
    const b = e.target.closest('.vibe'); if (!b) return;
    state.vibe = b.dataset.v; save(); renderVibes();
    if (state.sound) { try { await music.play(state.vibe); clearTimeout(previewT); previewT = setTimeout(() => { if ($('story').hidden) music.mute(); }, 6000); } catch (err) {} }
  };
  let previewT;
  $('soundSwitch').onclick = () => { state.sound = !state.sound; save(); renderVibes(); if (!state.sound) music.mute(); };
  function save() { try { localStorage.setItem('wrapped.vibe', state.vibe); localStorage.setItem('wrapped.sound', state.sound ? '1' : '0'); } catch (e) {} }
  renderVibes();

  // ---------- file loading ----------
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  $('file').onchange = e => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ''; };

  function fail(msg) { const el = $('loadErr'); el.textContent = msg; el.hidden = false; }

  async function loadFile(f) {
    $('loadErr').hidden = true;
    if (f.size > 25 * 1024 * 1024) return fail('That file is over 25 MB. Export just your applications and try again.');
    try {
      let rows;
      if (/\.(xlsx|xls)$/i.test(f.name)) {
        if (!window.XLSX) return fail('The Excel reader did not load. Check your connection, or save the sheet as CSV.');
        const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true });
      } else {
        if (!window.Papa) return fail('The CSV reader did not load. Check your connection and try again.');
        const text = await f.text();
        rows = Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim() }).data;
      }
      rows = rows.filter(r => Object.values(r).some(v => String(v).trim() !== ''));
      if (!rows.length) return fail("We couldn't find any rows in that file.");
      state.rows = rows; state.fileName = f.name; state.columns = null; state.demo = false;
      runAnalysis();
      show('summary');
    } catch (err) {
      console.error(err);
      fail("We couldn't read that file. If it's from a tracker, export it as CSV and try again.");
    }
  }

  function runAnalysis() {
    state.base = E.analyze(state.rows, { columns: state.columns || undefined });
    state.columns = state.base.columns;
    renderSummary();
  }

  function renderSummary() {
    const s = state.base;
    $('fileCard').innerHTML = `<span style="width:40px;height:40px;flex:none;border-radius:10px;background:var(--lime);color:var(--dark);display:grid;place-items:center;font-size:11px;font-weight:700">${/\.xlsx?$/i.test(state.fileName) ? 'XLS' : 'CSV'}</span>
      <span style="display:flex;flex-direction:column;gap:2px;min-width:0"><b style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(state.fileName)}</b>
      <span style="font-size:12px;color:var(--mute)">Detected: ${esc(s.source)} export</span></span>`;
    const tick = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#D4FF3A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex:none;margin-top:1px"><path d="M20 6 9 17l-5-5"/></svg>';
    const warn = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF8A65" stroke-width="2.4" stroke-linecap="round" style="flex:none;margin-top:1px"><path d="M12 8v5M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg>';
    const items = [[true, `${fmt(s.rawCount)} rows`, 'read from your file']];
    if (s.dupes > 0) items.push([true, `${fmt(s.dupes)} duplicates merged`, 'trackers often log one job more than once']);
    items.push([s.total > 0, `${fmt(s.total)} unique jobs`, s.first ? `${monthYear(s.first)} to ${monthYear(s.last)}` : 'no dates found, so timing slides are skipped']);
    if (s.companies) items.push([true, `${fmt(s.companies)} companies`, `across ${s.lanes.filter(l => l.name !== 'Other').length} kinds of role`]);
    else items.push([false, 'No company column found', 'pick it below to unlock the company slides']);
    if (s.detectedInterviews) items.push([true, `${s.detectedInterviews} interviews`, 'found in your statuses']);
    $('checks').innerHTML = items.map(([ok, b, t]) => `<li style="display:flex;gap:12px;align-items:flex-start">${ok ? tick : warn}<span style="font-size:15px;line-height:1.4"><b>${esc(b)}</b> <span style="color:var(--dim)">${esc(t)}</span></span></li>`).join('');

    const headers = Object.keys(state.rows[0]);
    const fields = [['title', 'Job title'], ['company', 'Company'], ['date', 'Date applied'], ['status', 'Status']];
    $('mapFields').innerHTML = fields.map(([k, label]) => `<label class="field">${label}<select data-k="${k}"><option value="">Not in my file</option>${headers.map(h => `<option ${state.columns[k] === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('');
    $('mapBox').open = !s.columns.company || !s.columns.date;
    $('inInterviews').value = s.detectedInterviews || '';
    $('inOffers').value = s.detectedOffers || '';
  }
  $('mapFields').onchange = e => {
    const k = e.target.dataset.k; if (!k) return;
    state.columns = Object.assign({}, state.columns, { [k]: e.target.value || undefined });
    if (!e.target.value) delete state.columns[k];
    runAnalysis();
  };
  $('unwrapFile').onclick = () => {
    warmSound();
    state.stats = E.withOutcomes(state.base, $('inInterviews').value, $('inOffers').value);
    startStory();
  };

  $('quickForm').onsubmit = e => {
    e.preventDefault();
    warmSound();
    state.stats = E.fromQuick({ applications: $('qApps').value, replies: $('qReplies').value, rejections: $('qRej').value, longestWait: $('qWait').value, interviews: $('qInt').value, offers: $('qOff').value, topCompany: $('qTop').value.trim() });
    state.demo = false;
    startStory();
  };

  $('goDemo').onclick = async () => {
    warmSound();
    try {
      const r = await fetch('demo.json'); const d = await r.json();
      if (d.oldestDate) { const t = new Date(); d.oldestWaitDays = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - toDate(d.oldestDate)) / 86400000); }
      state.stats = d; state.demo = true; startStory();
    } catch (err) { fail('The demo could not load. Try again in a moment.'); }
  };

  function warmSound() { if (state.sound) music.play(state.vibe).then(renderSoundUI, () => {}); else music.mute(); }

  // ---------- helpers ----------
  function toDate(d) { if (d instanceof Date) return d; if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); } return d ? new Date(d) : null; }
  function monthName(bm) { return bm.key ? new Date(+bm.key.slice(0, 4), +bm.key.slice(5) - 1, 1).toLocaleString('en', { month: 'long' }) : bm.label; }
  function monthYear(d) { d = toDate(d); return d ? d.toLocaleString('en', { month: 'long', year: 'numeric' }) : ''; }
  function niceDay(k) { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d).toLocaleString('en', { month: 'long', day: 'numeric' }); }
  function plural(n, w) { return `${fmt(n)} ${w}${n === 1 ? '' : 's'}`; }
  function word(n) { return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] || String(n); }

  // ---------- slides ----------
  function buildSlides(s) {
    const out = [];
    const dark = (bg, fg) => ({ bg, fg });
    const yearLabel = s.first ? (toDate(s.first).getFullYear() === toDate(s.last).getFullYear() ? String(toDate(s.first).getFullYear()) : `${toDate(s.first).getFullYear()}–${String(toDate(s.last).getFullYear()).slice(2)}`) : 'this year';

    out.push({ ...dark(C.dark, C.ink), dur: 3500, html: `
      <div style="margin-top:auto;margin-bottom:auto;display:flex;flex-direction:column;gap:16px">
        <p class="label rise" style="color:${C.lime}">${state.demo ? "Demo: the creator's real data" : 'Your job hunt'}</p>
        <h1 class="rise" style="font-size:52px">Let's look back at <span style="color:${C.lime}">${esc(yearLabel)}.</span></h1>
        <p class="t rise" style="color:${'#C4C4CC'}">Every application, every ghosting, every "we'll keep your resume on file".</p>
      </div>` });

    // applications
    const maxM = s.months && s.months.length ? Math.max(...s.months.map(m => m.n)) : 0;
    const bars = s.months && s.months.length > 1 ? `
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:10px">
        <span class="label" style="color:inherit">Applications per month</span>
        <div class="bars" role="img" aria-label="Applications per month">${s.months.map((m, i) => `<div><i style="height:${Math.max(3, Math.round(m.n / maxM * 100))}%;background:${m.n === maxM ? C.dark : 'rgba(14,14,18,.35)'};animation-delay:${i * 30}ms"></i><span>${esc(m.label[0])}</span></div>`).join('')}</div>
        ${s.busiestMonth ? `<p class="t" style="font-size:15px"><b>${esc(monthName(s.busiestMonth))} was your villain arc:</b> ${fmt(s.busiestMonth.n)} applications.${s.recordDay && s.recordDay.n > 3 ? ` Record day: ${s.recordDay.n} on ${niceDay(s.recordDay.day)}.` : ''}</p>` : ''}
      </div>` : '';
    out.push({ ...dark(C.lime, C.dark), html: `
      <div style="display:flex;flex-direction:column;gap:4px;margin-top:8px">
        <p class="t rise" style="font-size:18px;font-weight:500">${s.first ? `Between ${monthYear(s.first)} and ${monthYear(s.last)} you applied to` : 'You applied to'}</p>
        <h1 class="big rise">${fmt(s.total)}</h1>
        <p class="gs rise" style="font-size:34px">${s.total === 1 ? 'job.' : 'jobs.'}</p>
      </div>
      ${s.perWeek && s.spanWeeks > 2 ? `<p class="t rise">${s.perWeek >= 1 ? `About ${Math.round(s.perWeek)} a week, for ${s.spanWeeks} weeks.` : `Slow and steady, over ${s.spanWeeks} weeks.`}</p>` : ''}
      ${bars}` });

    // ghosted
    if (s.total >= 5) {
      const share = s.stillApplied / s.total;
      out.push({ ...dark(C.dark, C.ink), html: `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
          <h1 class="big rise" style="color:${C.violet};font-size:clamp(76px,26vw,112px)">${pct(share)}</h1>
          <p class="h gs rise">${s.mode === 'quick' ? 'of companies never replied.' : 'of your applications still say "Applied".'}</p>
        </div>
        <p class="t rise" style="color:#C4C4CC">${s.mode === 'quick' ? `${fmt(s.stillApplied)} silences out of ${fmt(s.total)}. Not even an "unfortunately".` : `${fmt(s.stillApplied)} of ${fmt(s.total)}. Only ${plural(s.rejected, 'rejection')} ever made it into your tracker. The rest? Silence.`}</p>
        <div class="grid2">
          <div class="card" style="background:${C.card}"><span style="font-size:12px;color:#A9A9B2">Rejections logged</span><span class="num">${fmt(s.rejected)}</span></div>
          <div class="card" style="background:${C.card}"><span style="font-size:12px;color:#A9A9B2">${s.mode === 'quick' ? 'Ghosted' : 'Still "Applied"'}</span><span class="num">${fmt(s.stillApplied)}</span></div>
        </div>
        ${s.oldestWaitDays ? `<div class="card" style="margin-top:auto;background:${C.card}"><span class="label">${s.mode === 'quick' ? 'Longest wait' : 'Oldest one still waiting'}</span><span class="num" style="font-size:32px">${fmt(s.oldestWaitDays)} days</span><span style="font-size:14px;color:#C4C4CC">${s.oldestDate ? `Applied ${toDate(s.oldestDate).toLocaleString('en', { month: 'long', day: 'numeric', year: 'numeric' })}. Any day now.` : 'Any day now.'}</span></div>` : ''}` });
    }

    // companies
    if (s.companies > 1 && s.topCompanies.length) {
      const tc = s.topCompanies;
      out.push({ ...dark(C.violet, C.dark), html: `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
          <p class="t rise" style="font-size:18px;font-weight:500">You shot your shot at</p>
          <h1 class="rise" style="font-size:60px">${fmt(s.companies)} companies.</h1>
          ${tc[0].n > 1 ? `<p class="t rise" style="font-size:16px">Your ride-or-die: <b>${esc(tc[0].name)}</b>, ${tc[0].n} different roles.</p>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <span class="label" style="color:inherit">Your top ${tc.length}</span>
          ${tc.map((c, i) => `<div class="rise" style="display:flex;align-items:center;gap:14px;background:rgba(255,255,255,.45);border-radius:14px;padding:11px 16px"><span class="gs" style="font-size:20px;width:20px">${i + 1}</span><span style="flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.name)}</span><span class="gs" style="font-size:18px">×${c.n}</span></div>`).join('')}
        </div>
        ${s.topTitle || (s.topCities && s.topCities.length) ? `<p class="t" style="margin-top:auto;font-size:15px">${s.topTitle && s.topTitle.n > 2 ? `Most-chased title: <b>${esc(s.topTitle.name)}</b>, ${s.topTitle.n} times. ` : ''}${s.topCities && s.topCities.length ? `Favourite cit${s.topCities.length > 1 ? 'ies' : 'y'}: ${s.topCities.map(c => `${esc(c.name)} (${c.n})`).join(' and ')}.` : ''}</p>` : ''}` });
    } else if (s.topCompanies && s.topCompanies[0]) {
      out.push({ ...dark(C.violet, C.dark), html: `<div style="margin:auto 0;display:flex;flex-direction:column;gap:12px"><p class="t rise" style="font-size:18px">The company you couldn't let go of</p><h1 class="rise" style="font-size:60px">${esc(s.topCompanies[0].name)}</h1><p class="t rise">Respect.</p></div>` });
    }

    // lanes
    const real = (s.lanes || []).filter(l => l.name !== 'Other' && l.n >= Math.max(3, s.total * 0.03));
    if (real.length >= 1 && s.lanes.length >= 2) {
      const top = s.lanes[0].n; const colors = [C.lime, C.violet, C.coral, C.violet, C.violet, C.violet];
      out.push({ ...dark(C.dark, C.ink), html: `
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
          ${real.length >= 4 ? `<p class="label rise" style="color:#A9A9B2">Badge unlocked: Shape-Shifter</p>` : ''}
          <h1 class="rise" style="font-size:44px">${real.length >= 3 ? `You didn't pick a lane. <span style="color:${C.lime}">You picked ${word(real.length)}.</span>` : `You knew what you wanted: <span style="color:${C.lime}">${esc(s.lanes[0].name)}.</span>`}</h1>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px">${s.lanes.filter(l => l.name === 'Other' || l.n >= Math.max(3, s.total * 0.03)).slice(0, 6).map((l, i) => `<div class="lane rise"><div style="display:flex;justify-content:space-between;font-size:14px"><b>${esc(l.name)}</b><span style="color:#C4C4CC">${fmt(l.n)}</span></div><div class="tr"><i style="width:${Math.round(l.n / top * 100)}%;background:${l.name === 'Other' ? '#5A5A66' : colors[i]}"></i></div></div>`).join('')}</div>
        <p class="t" style="margin-top:auto;font-size:15px;color:#C4C4CC">${s.lanes[0].n / s.total > 0.5 ? 'More than half' : pct(s.lanes[0].n / s.total)} of your applications were ${esc(s.lanes[0].name.toLowerCase())}.</p>` });
    }

    // funnel
    const every = s.interviewEvery;
    const dotsN = every ? Math.min(every, 120) : 0;
    out.push({ ...dark(C.coral, C.dark), html: `
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
        <p class="t rise" style="font-size:18px;font-weight:500">${fmt(s.total)} applications turned into</p>
        <h1 class="rise" style="font-size:58px">${s.interviews ? `${plural(s.interviews, 'interview')}.` : 'zero interviews, yet.'}</h1>
        <p class="t rise">${s.offers ? `And ${plural(s.offers, 'offer')}. <b>You did it.</b>` : s.interviews ? `0 offers, <b>yet</b>. One yes is all it takes.` : `The next chapter starts with one call back.`}</p>
      </div>
      ${dotsN > 1 ? `<div style="display:flex;flex-direction:column;gap:10px"><span class="label" style="color:inherit">Every dot is one application</span>
        <div class="dots" role="img" aria-label="${dotsN} applications, one highlighted as an interview">${Array.from({ length: dotsN }, (_, i) => `<i style="background:${i === dotsN - 1 ? C.dark : 'rgba(255,255,255,.55)'}"></i>`).join('')}</div>
        <p class="t" style="font-size:15px">For every <b>${fmt(every)} applications</b>, you landed <b>1 interview</b>.</p></div>` : ''}
      <div style="margin-top:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
        <div class="card" style="background:rgba(255,255,255,.4);padding:12px"><span style="font-size:12px;font-weight:600">Applied</span><span class="num" style="font-size:22px">${fmt(s.total)}</span></div>
        <div class="card" style="background:rgba(255,255,255,.4);padding:12px"><span style="font-size:12px;font-weight:600">Interviews</span><span class="num" style="font-size:22px">${fmt(s.interviews)}</span></div>
        <div class="card" style="background:${C.dark};color:${C.ink};padding:12px"><span style="font-size:12px;font-weight:600">Offers</span><span class="num" style="font-size:22px">${s.offers ? fmt(s.offers) : '0 yet'}</span></div>
      </div>` });

    // personality
    const tiles = [];
    if (s.favDay) tiles.push(['Favourite day', s.favDay]);
    if (s.streak > 1) tiles.push(['Longest streak', `${s.streak} days`]);
    if (s.mode === 'file' && s.weekend) tiles.push(['Weekend apps', fmt(s.weekend)]);
    if (s.activeDays) tiles.push(['Days spent applying', fmt(s.activeDays)]);
    const chipCol = [[C.violet, C.dark], [C.coral, C.dark], ['#22222A', C.ink]];
    out.push({ ...dark(C.dark, C.ink), html: `
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
        <p class="label rise">Your job-hunt personality</p>
        <h1 class="rise" style="font-size:50px;color:${C.lime}">${esc(s.tag.name)}</h1>
        <p class="t rise" style="font-size:16px;color:#C4C4CC">${esc(s.tag.line)}</p>
      </div>
      ${s.badges.length ? `<div class="chipz rise">${s.badges.map((b, i) => `<span style="background:${chipCol[i][0]};color:${chipCol[i][1]}">${esc(b.name)}</span>`).join('')}</div>` : ''}
      ${tiles.length ? `<div class="grid2">${tiles.slice(0, 4).map(([l, v]) => `<div class="card rise" style="background:${C.card};padding:14px"><span style="font-size:12px;color:#A9A9B2">${l}</span><span class="num" style="font-size:22px">${esc(v)}</span></div>`).join('')}</div>` : ''}` });

    // share
    out.push({ ...dark(C.dark, C.ink), dur: 0, share: true, html: `
      <div style="margin-top:64px;display:flex;flex-direction:column;gap:14px;flex:1;min-height:0">
        <div class="cardWrap" id="cardPreview"></div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:auto;position:relative;z-index:4;flex:none">
          <button class="btn" type="button" data-act="share">Save my card</button>
          <div class="grid2"><button class="btn ghost" type="button" data-act="caption">Copy caption</button><button class="btn ghost" type="button" data-act="again">Start over</button></div>
        </div>
      </div>` });
    return out;
  }

  // ---------- share card (1080 x 1350) ----------
  function cardHTML(s) {
    const maxM = s.months && s.months.length ? Math.max(...s.months.map(m => m.n)) : 0;
    const tiles = [];
    if (s.companies) tiles.push([C.violet, C.dark, 'Companies', fmt(s.companies)]);
    tiles.push([C.coral, C.dark, 'Interviews', fmt(s.interviews)]);
    if (s.busiestMonth && s.busiestMonth.n) tiles.push([C.card, C.ink, 'Busiest month', s.busiestMonth.label]);
    else tiles.push([C.card, C.ink, 'Ghosted', pct(s.stillApplied / Math.max(1, s.total))]);
    if (s.streak > 1) tiles.push([C.card, C.ink, 'Longest streak', `${s.streak}d`]);
    else tiles.push([C.card, C.ink, 'Offers', s.offers ? fmt(s.offers) : '0 yet']);
    return `<div style="width:1080px;height:1350px;background:#0E0E12;color:#F4F4F0;font-family:Inter,sans-serif;padding:76px;display:flex;flex-direction:column;gap:40px;box-sizing:border-box;overflow:hidden">
      <div style="font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:36px">wrapped<span style="color:${C.lime}">.</span> <span style="font-weight:500;color:#A9A9B2">job hunt</span></div>
      <div style="display:flex;flex-direction:column;gap:22px">
        <div style="font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:112px;line-height:1;letter-spacing:-.04em">I applied to <span style="color:${C.lime}">${fmt(s.total)} jobs.</span></div>
        <div style="font-size:38px;line-height:1.35;color:#C4C4CC">${s.offers ? `${plural(s.interviews, 'interview')}. ${plural(s.offers, 'offer')}. Worth it.` : `${plural(s.interviews, 'interview')}. The offer is loading…`}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:24px">${tiles.map(t => `<div style="background:${t[0]};color:${t[1]};border-radius:32px;padding:34px;display:flex;flex-direction:column;gap:8px"><span style="font-size:26px;font-weight:600;opacity:.85">${t[2]}</span><span style="font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:72px;line-height:1">${esc(t[3])}</span></div>`).join('')}</div>
      ${s.months && s.months.length > 1 ? `<div style="display:flex;align-items:flex-end;gap:10px;height:150px;flex:none">${s.months.map(m => `<div style="flex:1;border-radius:6px;background:${m.n === maxM ? C.lime : '#3A3A44'};height:${Math.max(4, Math.round(m.n / maxM * 100))}%"></div>`).join('')}</div>` : ''}
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:26px">
        <div style="display:flex;flex-direction:column;align-items:flex-start;gap:16px"><span style="background:${C.lime};color:#0E0E12;font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:40px;border-radius:999px;padding:18px 34px">${esc(s.tag.name)}</span>${s.badges.length ? `<span style="font-size:28px;color:#C4C4CC">${s.badges.map(b => esc(b.name)).join(' · ')}</span>` : ''}</div>
        <div style="font-size:28px;color:#A9A9B2">Get yours at <span style="color:${C.lime};font-weight:600">${SITE}</span></div>
      </div></div>`;
  }

  function caption(s) {
    const bits = [`I applied to ${fmt(s.total)} jobs this year.`];
    const parts = [];
    if (s.companies) parts.push(`${fmt(s.companies)} companies`);
    parts.push(plural(s.interviews, 'interview'));
    parts.push(s.offers ? plural(s.offers, 'offer') : '0 offers (yet)');
    bits.push(parts.join(', ') + '.');
    bits.push(`My job-hunt personality: ${s.tag.name}.`);
    bits.push(`\nMade my Job Hunt Wrapped at ${SITE}. Your file never leaves your browser. What's your personality?\n\n#OpenToWork #JobSearch`);
    return bits.join(' ');
  }

  // ---------- story player ----------
  let slides = [], idx = 0, timer = null, held = false;
  function startStory() {
    slides = buildSlides(state.stats);
    $('slides').innerHTML = slides.map((sl, i) => `<div class="slide" data-i="${i}" style="background:${sl.bg};color:${sl.fg};padding-top:${sl.share ? 18 : 112}px">${sl.html}</div>`).join('');
    $('prog').innerHTML = slides.map(() => '<span><b></b></span>').join('');
    $('story').hidden = false; document.body.style.overflow = 'hidden';
    renderCard();
    go(0);
    renderSoundUI();
  }
  function go(i) {
    idx = Math.max(0, Math.min(slides.length - 1, i));
    const els = $('slides').children;
    Array.from(els).forEach((el, j) => { el.classList.toggle('on', j === idx); el.classList.toggle('in', j === idx); });
    const sl = slides[idx];
    $('chrome').style.color = sl.fg;
    Array.from($('prog').children).forEach((p, j) => { p.className = j < idx ? 'done' : j === idx ? 'now' : ''; });
    const now = $('prog').children[idx]; const dur = sl.dur === 0 ? 0 : (sl.dur || 7000);
    now.style.setProperty('--dur', dur + 'ms');
    if (!dur || reduced) now.className = reduced && dur ? 'now' : 'done';
    // restart CSS fill animation
    const b = now.firstChild; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(timer);
    $('tapPrev').hidden = idx === 0; $('tapNext').hidden = !!sl.share;
    if (dur && !reduced) schedule(dur);
  }
  let remaining = 0, startedAt = 0;
  function schedule(ms) { remaining = ms; startedAt = Date.now(); timer = setTimeout(() => go(idx + 1), ms); }
  $('tapNext').onclick = () => { if (!held) go(idx + 1); };
  $('tapPrev').onclick = () => { if (!held) go(idx - 1); };
  // hold to pause
  let holdT;
  $('stage').addEventListener('pointerdown', e => {
    if (e.target.closest('button:not(.tap)')) return;
    holdT = setTimeout(() => { held = true; clearTimeout(timer); remaining -= Date.now() - startedAt; $('stage').classList.add('paused'); }, 250);
  });
  const release = () => { clearTimeout(holdT); if (held) { $('stage').classList.remove('paused'); setTimeout(() => { held = false; }, 50); if (remaining > 0 && !slides[idx].share) schedule(remaining); } };
  $('stage').addEventListener('pointerup', release); $('stage').addEventListener('pointercancel', release);
  document.addEventListener('keydown', e => {
    if ($('story').hidden) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(idx + 1); }
    else if (e.key === 'ArrowLeft') go(idx - 1);
    else if (e.key === 'Escape') closeStory();
  });
  function closeStory() { clearTimeout(timer); $('story').hidden = true; document.body.style.overflow = ''; music.mute(); }
  $('closeBtn').onclick = closeStory;

  // sound controls in the story
  const SPK = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
  const MUTED = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>';
  function renderSoundUI() {
    const on = !music.muted;
    $('muteBtn').innerHTML = on ? SPK : MUTED;
    $('muteBtn').setAttribute('aria-label', on ? 'Mute music' : 'Turn music on');
    $('vibeBtn').innerHTML = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>${esc(VIBES[state.vibe].name)}`;
  }
  $('muteBtn').onclick = async () => { try { const on = await music.toggle(); state.sound = on; save(); } catch (e) { toast('Sound is not supported in this browser'); } renderSoundUI(); };
  $('vibeBtn').onclick = async () => {
    const ids = Object.keys(VIBES); state.vibe = ids[(ids.indexOf(state.vibe) + 1) % ids.length]; save();
    try { await music.play(state.vibe); state.sound = true; } catch (e) {}
    renderSoundUI(); renderVibes();
  };

  // share actions
  function renderCard() {
    $('cardHost').innerHTML = cardHTML(state.stats);
    const wrap = document.getElementById('cardPreview');
    if (!wrap) return;
    wrap.innerHTML = `<div style="transform-origin:0 0;position:absolute;left:0;top:0">${cardHTML(state.stats)}</div>`;
    const fit = () => { const w = wrap.clientWidth; wrap.firstChild.style.transform = `scale(${w / 1080})`; };
    fit(); new ResizeObserver(fit).observe(wrap);
  }
  $('slides').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'again') { closeStory(); show('landing'); return; }
    if (act === 'caption') {
      try { await navigator.clipboard.writeText(caption(state.stats)); toast('Caption copied'); } catch (err) { toast('Copy was blocked here'); }
      return;
    }
    if (act === 'share') {
      b.disabled = true; b.textContent = 'Making your card…';
      try {
        const node = $('cardHost').firstChild;
        let url;
        try { url = await htmlToImage.toPng(node, { pixelRatio: 1, cacheBust: true }); }
        catch (fontErr) { url = await htmlToImage.toPng(node, { pixelRatio: 1, skipFonts: true }); }
        const blob = await (await fetch(url)).blob();
        const file = new File([blob], 'job-hunt-wrapped.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], text: caption(state.stats) }); b.textContent = 'Save my card'; b.disabled = false; return; } catch (shareErr) { if (shareErr.name === 'AbortError') { b.textContent = 'Save my card'; b.disabled = false; return; } }
        }
        const a = document.createElement('a'); a.href = url; a.download = 'job-hunt-wrapped.png'; document.body.appendChild(a); a.click(); a.remove();
        toast('Card saved');
      } catch (err) { console.error(err); toast('Saving was blocked here. It works on the live site.'); }
      b.textContent = 'Save my card'; b.disabled = false;
    }
  });

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
    $('stage').appendChild(t); setTimeout(() => t.remove(), 2400);
  }
}
