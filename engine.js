/* Job Hunt Wrapped — data engine.
   Turns rows from any job tracker export into stats and tags.
   Runs in the browser (window.WrappedEngine) and in Node (module.exports) for tests. */
(function (root) {
  'use strict';

  // ---------- column detection ----------
  const COLS = {
    title: [/^job ?title$/, /^title$/, /position/, /^role$/, /job ?name/, /title/],
    company: [/^company( name)?$/, /employer/, /organi[sz]ation/, /company/],
    date: [/appl(ied|ication)[ _]?(on|date)?$/, /^date ?applied$/, /appl.*date|date.*appl/, /^date$/, /created/, /date/],
    status: [/^status$/, /stage/, /^list$/, /status/, /outcome/],
    url: [/url/, /link/],
    location: [/location/, /city/]
  };

  function detectColumns(headers) {
    const clean = headers.map(h => String(h || '').trim().toLowerCase());
    const map = {};
    const used = new Set();
    for (const key of Object.keys(COLS)) {
      for (const re of COLS[key]) {
        const i = clean.findIndex((h, j) => !used.has(j) && re.test(h));
        if (i >= 0) { map[key] = headers[i]; used.add(i); break; }
      }
    }
    return map;
  }

  function detectSource(headers) {
    const h = headers.map(x => String(x || '').trim().toLowerCase()).join('|');
    if (h.includes('job url') && h.includes('applied date') && h.includes('archived')) return 'Simplify';
    if (h.includes('application date') && (h.includes('resume name') || h.includes('question and answers') || h.includes('contact email'))) return 'LinkedIn';
    if (h.includes('employer') && (h.includes('list') || h.includes('board'))) return 'Huntr';
    if (h.includes('excitement') || h.includes('teal')) return 'Teal';
    return 'Spreadsheet';
  }

  // ---------- dates ----------
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) {
      const hasTime = v.getHours() + v.getMinutes() > 0;
      return { date: new Date(v.getFullYear(), v.getMonth(), v.getDate()), hour: hasTime ? v.getHours() : null };
    }
    if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial date
      const d = new Date(Math.round((v - 25569) * 86400000));
      return { date: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), hour: null };
    }
    const s = String(v).trim();
    let hour = null;
    const t = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
    if (t) {
      hour = parseInt(t[1], 10);
      if (t[3]) { const pm = t[3].toLowerCase() === 'pm'; if (hour === 12) hour = pm ? 12 : 0; else if (pm) hour += 12; }
    }
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return ok(+m[1], +m[2] - 1, +m[3], hour);
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (m) {
      let a = +m[1], b = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (a > 12) return ok(y, b - 1, a, hour); // day first
      return ok(y, a - 1, b, hour); // month first (US exports)
    }
    m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
    if (m && MON[m[1].toLowerCase()] != null) return ok(+m[3], MON[m[1].toLowerCase()], +m[2], hour);
    m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/);
    if (m && MON[m[2].toLowerCase()] != null) return ok(+m[3], MON[m[2].toLowerCase()], +m[1], hour);
    const d = new Date(s);
    if (!isNaN(d)) return { date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), hour };
    return null;
    function ok(y, mo, da, h) {
      const d = new Date(y, mo, da);
      return isNaN(d) || d.getFullYear() < 2000 ? null : { date: d, hour: h };
    }
  }

  const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const DAY_MS = 86400000;

  // ---------- companies ----------
  const JUNK = new Set(['', 'unknown company', 'unknown', 'external', 'careers', 'candidate experience', 'candidate experience site - lateral',
    'search', 'searchjobs', 'ext', 'jobs', 'unavailable', 'global', 'n/a', 'na', 'none', 'confidential', 'stealth', 'company', 'bx_external', 'ant', '2']);
  const ALIAS = {
    'jpmc candidate experience page': 'JP Morgan Chase', 'jpmc': 'JP Morgan Chase', 'jpmorgan chase': 'JP Morgan Chase', 'jp morgan': 'JP Morgan Chase', 'chase': 'JP Morgan Chase',
    'doordash usa': 'DoorDash', 'abnormal ai': 'Abnormal Security', 'palantir technologies': 'Palantir', 'imc trading': 'IMC',
    'meta platforms': 'Meta', 'facebook': 'Meta', 'alphabet': 'Google', 'amazon web services': 'Amazon', 'aws': 'Amazon',
    'bytedance': 'TikTok', 'proxima beta u.s. llc': 'Tencent', 'tencent america llc': 'Tencent', 'expedia group': 'Expedia',
    'qode.world': 'Qode', 'newmark group': 'Newmark', 'roblox corporate': 'Roblox', 'cisco thousandeyes': 'ThousandEyes'
  };
  function cleanCompany(raw) {
    let c = String(raw || '').trim();
    if (c.includes(' | ')) c = c.split(' | ').pop().trim();
    c = c.replace(/\s+(candidate experience( page| site)?|talent acquisition team|university recruiting|campus|careers?|external)$/i, '')
         .replace(/,?\s+(inc\.?|llc|ltd\.?|corp\.?|corporation|co\.)$/i, '')
         .trim();
    const low = c.toLowerCase();
    if (JUNK.has(low)) return null;
    return ALIAS[low] || c;
  }
  const keyOf = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // ---------- roles ----------
  function lane(title) {
    const t = ' ' + String(title || '').toLowerCase() + ' ';
    if (/machine learning|\bml\b|ai\/ml|aiml|\bai\b|llm|research engineer|deep learning|computer vision|\bnlp\b/.test(t)) return 'ML / AI';
    if (/data scien|scientist/.test(t)) return 'Data Science';
    if (/data engineer|analytics engineer|data platform|etl|database/.test(t)) return 'Data Engineering';
    if (/analyst|analytics|business intelligence|\bbi\b/.test(t)) return 'Analyst';
    if (/product manager|\bapm\b|\bpm\b/.test(t)) return 'Product';
    if (/design|ux|ui /.test(t)) return 'Design';
    if (/software|engineer|developer|\bsde\b|\bswe\b|backend|back end|full.?stack|frontend|front end|devops|\bsre\b|reliab|programmer/.test(t)) return 'Software Engineering';
    return 'Other';
  }

  const BIG_TECH = new Set(['amazon', 'google', 'meta', 'apple', 'microsoft', 'netflix', 'nvidia', 'salesforce', 'adobe', 'oracle', 'ibm',
    'uber', 'linkedin', 'tiktok', 'stripe', 'airbnb', 'openai', 'anthropic', 'intel', 'cisco', 'qualcomm', 'paypal', 'tesla', 'spotify', 'snap',
    'pinterest', 'doordash', 'lyft', 'twitch', 'flipkart', 'infosys', 'tcs', 'wipro', 'accenture', 'deloitte']);

  // ---------- status ----------
  function statusKind(s) {
    const t = String(s || '').toLowerCase();
    if (/offer|accepted|hired/.test(t)) return 'offer';
    if (/interview|onsite|on-site|phone|screen|assessment|\boa\b|technical|final round/.test(t)) return 'interview';
    if (/reject|declin|not selected|unsuccess|no longer|closed|withdraw/.test(t)) return 'rejected';
    return 'applied';
  }

  // ---------- main analysis ----------
  function analyze(rows, opts) {
    opts = opts || {};
    const headers = rows.length ? Object.keys(rows[0]) : [];
    const cols = Object.assign(detectColumns(headers), opts.columns || {});
    const source = detectSource(headers);
    const today = opts.today || new Date();
    const todayD = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    const rawCount = rows.length;
    let items = [];
    for (const r of rows) {
      const title = cols.title ? String(r[cols.title] || '').trim() : '';
      if (/^not a real job application$/i.test(title)) continue;
      const pd = cols.date ? parseDate(r[cols.date]) : null;
      const companyRaw = cols.company ? r[cols.company] : '';
      if (!title && !companyRaw && !pd) continue;
      items.push({
        title, company: cleanCompany(companyRaw), date: pd && pd.date, hour: pd ? pd.hour : null,
        status: statusKind(cols.status ? r[cols.status] : ''), url: cols.url ? String(r[cols.url] || '').trim() : '',
        location: cols.location ? String(r[cols.location] || '') : ''
      });
    }
    const usable = items.length;

    // dedupe 1: same URL
    const rank = { applied: 0, rejected: 1, interview: 2, offer: 3 };
    const byUrl = new Map(); const noUrl = [];
    for (const it of items) {
      if (!it.url) { noUrl.push(it); continue; }
      const e = byUrl.get(it.url);
      if (!e) { byUrl.set(it.url, Object.assign({}, it)); continue; }
      if (it.date && (!e.date || it.date < e.date)) { e.date = it.date; e.hour = it.hour; }
      if (!e.company && it.company) e.company = it.company;
      if (rank[it.status] > rank[e.status]) e.status = it.status;
    }
    items = Array.from(byUrl.values()).concat(noUrl);
    // dedupe 2: same title + company (tracker link and company-site link for one job)
    items.sort((a, b) => (a.date || 0) - (b.date || 0));
    const seen = new Map(); const uniq = [];
    for (const it of items) {
      const k = it.company && it.title ? keyOf(it.title).slice(0, 25) + '@' + keyOf(it.company) : null;
      if (k && seen.has(k)) {
        const e = seen.get(k);
        if (rank[it.status] > rank[e.status]) e.status = it.status;
        continue;
      }
      if (k) seen.set(k, it);
      uniq.push(it);
    }
    const total = uniq.length;

    // dates
    const dated = uniq.filter(i => i.date);
    const dayCount = new Map();
    dated.forEach(i => { const k = dayKey(i.date); dayCount.set(k, (dayCount.get(k) || 0) + 1); });
    let first = null, last = null;
    dated.forEach(i => { if (!first || i.date < first) first = i.date; if (!last || i.date > last) last = i.date; });

    const months = [];
    if (first) {
      const mc = new Map();
      dated.forEach(i => { const k = monthKey(i.date); mc.set(k, (mc.get(k) || 0) + 1); });
      const cur = new Date(first.getFullYear(), first.getMonth(), 1);
      while (cur <= last) {
        const k = monthKey(cur);
        months.push({ key: k, label: cur.toLocaleString('en', { month: 'short' }), year: cur.getFullYear(), n: mc.get(k) || 0 });
        cur.setMonth(cur.getMonth() + 1);
      }
    }
    const busiestMonth = months.reduce((b, m) => (!b || m.n > b.n ? m : b), null);

    // record day: ignore suspected bulk-import days (> 4x the next biggest and over 40)
    const days = Array.from(dayCount.entries()).sort((a, b) => b[1] - a[1]);
    let recordDay = days[0] || null;
    if (days.length > 1 && days[0][1] > 40 && days[0][1] > days[1][1] * 3) recordDay = days[1];

    const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const wd = [0, 0, 0, 0, 0, 0, 0];
    dated.forEach(i => wd[i.date.getDay()]++);
    const favDayIdx = wd.indexOf(Math.max.apply(null, wd));
    const weekend = wd[0] + wd[6];

    const sortedDays = Array.from(dayCount.keys()).sort();
    let streak = sortedDays.length ? 1 : 0, cur = 1, streakEnd = sortedDays[0] || null;
    for (let i = 1; i < sortedDays.length; i++) {
      const gap = (new Date(sortedDays[i]) - new Date(sortedDays[i - 1])) / DAY_MS;
      cur = Math.round(gap) === 1 ? cur + 1 : 1;
      if (cur > streak) { streak = cur; streakEnd = sortedDays[i]; }
    }
    const spanWeeks = first ? Math.max(1, Math.round((last - first) / DAY_MS / 7)) : 0;

    const timed = dated.filter(i => i.hour != null);
    const night = timed.filter(i => i.hour >= 22 || i.hour < 4).length;

    // companies
    const cc = new Map(); const names = new Map();
    uniq.forEach(i => {
      if (!i.company) return;
      const k = keyOf(i.company); cc.set(k, (cc.get(k) || 0) + 1);
      if (!names.has(k)) names.set(k, i.company);
    });
    const topCompanies = Array.from(cc.entries()).sort((a, b) => b[1] - a[1] || names.get(a[0]).localeCompare(names.get(b[0])))
      .slice(0, 5).map(([k, n]) => ({ name: names.get(k), n }));
    const bigTech = Array.from(cc.entries()).filter(([k]) => BIG_TECH.has(k)).reduce((s, [, n]) => s + n, 0);

    // titles and lanes
    const lc = new Map(); const tc = new Map();
    uniq.forEach(i => {
      if (!i.title) return;
      const l = lane(i.title); lc.set(l, (lc.get(l) || 0) + 1);
      tc.set(i.title, (tc.get(i.title) || 0) + 1);
    });
    const lanes = Array.from(lc.entries()).sort((a, b) => (a[0] === 'Other') - (b[0] === 'Other') || b[1] - a[1]).map(([name, n]) => ({ name, n }));
    const topTitle = Array.from(tc.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    // cities
    const CITIES = ['New York', 'San Francisco', 'Seattle', 'Chicago', 'Austin', 'Boston', 'Los Angeles', 'Bengaluru', 'Bangalore', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi', 'Gurgaon', 'Gurugram', 'Noida', 'Chennai', 'London', 'Toronto', 'Remote'];
    const city = new Map();
    uniq.forEach(i => CITIES.forEach(c => { if (i.location.includes(c)) { const n = c === 'Bangalore' ? 'Bengaluru' : c === 'Gurgaon' ? 'Gurugram' : c; city.set(n, (city.get(n) || 0) + 1); } }));
    const topCities = Array.from(city.entries()).filter(([c]) => c !== 'Remote').sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name, n]) => ({ name, n }));

    // outcomes
    const cnt = { applied: 0, rejected: 0, interview: 0, offer: 0 };
    uniq.forEach(i => cnt[i.status]++);
    const stillApplied = uniq.filter(i => i.status === 'applied');
    const oldest = stillApplied.filter(i => i.date).reduce((o, i) => (!o || i.date < o.date ? i : o), null);

    return finish({
      mode: 'file', source, columns: cols,
      rawCount, usable, dupes: rawCount - total, total,
      first, last, spanWeeks, perWeek: spanWeeks ? total / spanWeeks : null,
      months, busiestMonth, recordDay: recordDay ? { day: recordDay[0], n: recordDay[1] } : null,
      weekdays: wd, favDay: dated.length ? WD[favDayIdx] : null, favDayN: wd[favDayIdx], weekend,
      streak, streakEnd, activeDays: dayCount.size,
      nightShare: timed.length >= 20 ? night / timed.length : null,
      companies: cc.size, topCompanies, bigTechShare: total ? bigTech / total : 0,
      lanes, topTitle: topTitle ? { name: topTitle[0], n: topTitle[1] } : null, topCities,
      stillApplied: stillApplied.length, rejected: cnt.rejected,
      oldestWaitDays: oldest ? Math.round((todayD - oldest.date) / DAY_MS) : null,
      oldestDate: oldest ? oldest.date : null,
      detectedInterviews: cnt.interview + cnt.offer, detectedOffers: cnt.offer,
      interviews: cnt.interview + cnt.offer, offers: cnt.offer
    });
  }

  // Quick mode: the person types rough numbers.
  function fromQuick(q) {
    const total = Math.max(0, Math.round(+q.applications || 0));
    const replies = Math.min(total, Math.max(0, Math.round(+q.replies || 0)));
    return finish({
      mode: 'quick', source: 'Quick mode', total, rawCount: total, dupes: 0,
      months: [], busiestMonth: q.busiestMonth ? { label: q.busiestMonth, n: null } : null,
      companies: null, topCompanies: q.topCompany ? [{ name: String(q.topCompany).slice(0, 40), n: null }] : [],
      lanes: [], stillApplied: total - replies, rejected: Math.max(0, Math.round(+q.rejections || 0)),
      oldestWaitDays: q.longestWait ? Math.round(+q.longestWait) : null,
      interviews: Math.max(0, Math.round(+q.interviews || 0)), offers: Math.max(0, Math.round(+q.offers || 0)),
      streak: 0, weekend: 0, activeDays: null, bigTechShare: 0, nightShare: null
    });
  }

  // Interviews/offers typed by the person override what the tracker says.
  function withOutcomes(stats, interviews, offers) {
    const s = Object.assign({}, stats);
    if (interviews != null && interviews !== '') s.interviews = Math.max(0, Math.round(+interviews));
    if (offers != null && offers !== '') s.offers = Math.max(0, Math.round(+offers));
    return finish(s);
  }

  // ---------- tags ----------
  const MAIN_TAGS = [
    { id: 'closer', name: 'The Closer', rule: 'Got an offer from at least 1 in 4 interviews.', test: s => s.offers > 0 && s.interviews > 0 && s.offers / s.interviews >= 0.25,
      line: s => `${s.offers} offer${s.offers === 1 ? '' : 's'} from ${s.interviews} interviews. When you get in the room, you close.` },
    { id: 'sniper', name: 'The Sniper', rule: 'Fewer than 60 applications, but 1 in 8 became an interview.', test: s => s.total > 0 && s.total < 60 && s.interviews / s.total >= 1 / 8,
      line: s => `Only ${s.total} applications, and ${s.interviews} interviews. You don't spray. You aim.` },
    { id: 'marathon', name: 'The Marathon Machine', rule: '1,000+ applications. You do not stop.', test: s => s.total >= 1000,
      line: s => `${fmt(s.total)} applications${s.activeDays ? ` across ${s.activeDays} days of applying` : ''}. Most people quit at 50. You didn't even slow down.` },
    { id: 'ghost', name: 'The Ghost Whisperer', rule: '70% or more of companies never replied.', test: s => s.total >= 30 && s.stillApplied / s.total >= 0.7,
      line: s => `${pct(s.stillApplied / s.total)} of companies went silent. You've seen more ghosts than a paranormal show.` },
    { id: 'magnet', name: 'The Interview Magnet', rule: 'Turned 1 in 12 applications into an interview.', test: s => s.total > 0 && s.interviews / s.total >= 1 / 12,
      line: s => `${s.interviews} interviews from ${fmt(s.total)} applications. Recruiters keep picking up the phone.` },
    { id: 'grinder', name: 'The Unbothered Grinder', rule: 'The default: you kept going all year.', test: () => true,
      line: s => `${fmt(s.total)} applications, zero quitting. The grind doesn't care about the market, and neither do you.` }
  ];
  const BADGES = [
    { id: 'shape', name: 'Shape-Shifter', rule: 'Applied to 4 or more kinds of role.', test: s => (s.lanes || []).filter(l => l.name !== 'Other' && l.n >= Math.max(5, s.total * 0.03)).length >= 4 },
    { id: 'loyal', name: 'The Loyalist', rule: '8 or more applications to one company.', test: s => s.topCompanies && s.topCompanies[0] && s.topCompanies[0].n >= 8, label: s => `${s.topCompanies[0].name} Loyalist` },
    { id: 'streak', name: 'Streak Lord', rule: 'Applied 10+ days in a row.', test: s => s.streak >= 10, label: s => `${s.streak}-day streak` },
    { id: 'weekend', name: 'Weekend Warrior', rule: '20% or more of applications on weekends.', test: s => s.total > 20 && s.weekend / s.total >= 0.2 },
    { id: 'owl', name: 'Night Owl', rule: '30% sent after 10 pm.', test: s => s.nightShare != null && s.nightShare >= 0.3 },
    { id: 'bigtech', name: 'Big Tech or Bust', rule: 'Half your applications went to big tech.', test: s => s.bigTechShare >= 0.5 }
  ];

  function finish(s) {
    const main = MAIN_TAGS.find(t => t.test(s));
    s.tag = { id: main.id, name: main.name, line: main.line(s) };
    s.badges = BADGES.filter(b => b.test(s)).slice(0, 3).map(b => ({ id: b.id, name: b.label ? b.label(s) : b.name }));
    s.interviewEvery = s.interviews > 0 ? Math.round(s.total / s.interviews) : null;
    return s;
  }

  function fmt(n) { return n == null ? '' : Number(n).toLocaleString('en-US'); }
  function pct(x) { return (Math.round(x * 1000) / 10).toString().replace(/\.0$/, '') + '%'; }

  const api = { analyze, fromQuick, withOutcomes, detectColumns, detectSource, parseDate, cleanCompany, lane, MAIN_TAGS, BADGES, fmt, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WrappedEngine = api;
})(typeof window !== 'undefined' ? window : this);
