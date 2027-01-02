(() => {
  // recurrence.ts
  var DAY_MS = 864e5;
  function calendarDayNumber(value) {
    return Math.floor(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / DAY_MS);
  }
  var pad = (n) => String(n).padStart(2, "0");
  function localDateISO(value = /* @__PURE__ */ new Date()) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  function normalizeDate(value) {
    if (!value) return void 0;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? void 0 : localDateISO(value);
    const raw = String(value).trim();
    if (!raw) return void 0;
    const exact = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (exact) {
      const y = Number(exact[1]), m = Number(exact[2]), d = Number(exact[3]);
      const parsed2 = new Date(y, m - 1, d, 12, 0, 0, 0);
      if (parsed2.getFullYear() === y && parsed2.getMonth() === m - 1 && parsed2.getDate() === d) return `${exact[1]}-${exact[2]}-${exact[3]}`;
      return void 0;
    }
    const ymd = /^(\d{4})[-/. ]+(\d{1,2})[-/. ]+(\d{1,2})$/.exec(raw), dmy = /^(\d{1,2})[-. ]+(\d{1,2})[-. ]+(\d{4})\.?$/.exec(raw);
    if (ymd || dmy) {
      const [y, m, d] = ymd ? [ymd[1], ymd[2], ymd[3]].map(Number) : [dmy[3], dmy[2], dmy[1]].map(Number);
      const typed = new Date(y, m - 1, d, 12, 0, 0, 0);
      return typed.getFullYear() === y && typed.getMonth() === m - 1 && typed.getDate() === d ? localDateISO(typed) : void 0;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? void 0 : localDateISO(parsed);
  }
  function parseLocalDate(value) {
    const iso = normalizeDate(value);
    if (!iso) return void 0;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  function normalizeRecurrence(value, recurring) {
    const p = String(value || "").toLowerCase().trim();
    if (p === "daily" || p === "weekly" || p === "monthly" || p === "yearly") return p;
    if (recurring) return "monthly";
    return "once";
  }
  function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }
  function monthlyOccurrence(anchor, year, monthIndex) {
    const day = Math.min(anchor.getDate(), daysInMonth(year, monthIndex));
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
  }
  function yearlyOccurrence(anchor, year) {
    const month = anchor.getMonth();
    const day = Math.min(anchor.getDate(), daysInMonth(year, month));
    return new Date(year, month, day, 12, 0, 0, 0);
  }
  function nextOccurrence(anchorDate, recurrence = "once", from = /* @__PURE__ */ new Date()) {
    const anchor = parseLocalDate(anchorDate);
    if (!anchor) return void 0;
    const fromDate = from instanceof Date ? parseLocalDate(localDateISO(from)) : parseLocalDate(from);
    if (!fromDate) return void 0;
    const r = normalizeRecurrence(recurrence);
    if (r === "once") return anchor.getTime() >= fromDate.getTime() ? localDateISO(anchor) : void 0;
    if (fromDate.getTime() <= anchor.getTime()) return localDateISO(anchor);
    if (r === "daily") return localDateISO(fromDate);
    if (r === "weekly") {
      const elapsed = calendarDayNumber(fromDate) - calendarDayNumber(anchor);
      const offset = (7 - elapsed % 7) % 7;
      const candidate2 = new Date(fromDate);
      candidate2.setDate(candidate2.getDate() + offset);
      return localDateISO(candidate2);
    }
    if (r === "monthly") {
      let candidate2 = monthlyOccurrence(anchor, fromDate.getFullYear(), fromDate.getMonth());
      if (candidate2.getTime() < fromDate.getTime()) candidate2 = monthlyOccurrence(anchor, fromDate.getMonth() === 11 ? fromDate.getFullYear() + 1 : fromDate.getFullYear(), (fromDate.getMonth() + 1) % 12);
      return localDateISO(candidate2);
    }
    let candidate = yearlyOccurrence(anchor, fromDate.getFullYear());
    if (candidate.getTime() < fromDate.getTime()) candidate = yearlyOccurrence(anchor, fromDate.getFullYear() + 1);
    return localDateISO(candidate);
  }
  function occurrencesInRange(anchorDate, recurrence, start, end) {
    const anchor = normalizeDate(anchorDate), a = normalizeDate(start), b = normalizeDate(end);
    if (!anchor || !a || !b || a > b) return [];
    const r = normalizeRecurrence(recurrence);
    if (r === "once") return anchor >= a && anchor <= b ? [anchor] : [];
    const result = [];
    let cursor = nextOccurrence(anchor, r, a);
    let guard = 0;
    while (cursor && cursor <= b && guard++ < 400) {
      result.push(cursor);
      const d = parseLocalDate(cursor);
      if (r === "daily") d.setDate(d.getDate() + 1);
      else if (r === "weekly") d.setDate(d.getDate() + 7);
      else if (r === "monthly") {
        const anchorObj = parseLocalDate(anchor);
        const nm = d.getMonth() === 11 ? 0 : d.getMonth() + 1;
        const ny = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
        d.setTime(monthlyOccurrence(anchorObj, ny, nm).getTime());
      } else {
        const anchorObj = parseLocalDate(anchor);
        d.setTime(yearlyOccurrence(anchorObj, d.getFullYear() + 1).getTime());
      }
      cursor = localDateISO(d);
    }
    return result;
  }
  function monthRange(value = /* @__PURE__ */ new Date()) {
    const d = value instanceof Date ? value : parseLocalDate(value) || /* @__PURE__ */ new Date();
    const y = d.getFullYear(), m = d.getMonth();
    return { start: `${y}-${pad(m + 1)}-01`, end: `${y}-${pad(m + 1)}-${pad(daysInMonth(y, m))}` };
  }
  function paidKey(item, day) {
    const r = normalizeRecurrence(item.periodicity);
    return r === "monthly" ? day.slice(0, 7) : r === "yearly" ? day.slice(0, 4) : day;
  }
  var isPaidOn = (item, day) => item.paidMarks?.[paidKey(item, day)] ?? item.isPaid !== false;
  var nothingPaid = (item) => item.isPaid === false && (normalizeRecurrence(item.periodicity) === "once" || !Object.values(item.paidMarks || {}).includes(true));
  function unpaidDays(item, today, count = 24) {
    if (normalizeRecurrence(item.periodicity) === "once" || item.isPaid !== false && !Object.values(item.paidMarks || {}).includes(false)) return [];
    const back = parseLocalDate(today);
    if (!back) return [];
    back.setFullYear(back.getFullYear() - 2);
    return occurrencesOfRule(item, localDateISO(back), today).filter((d) => !isPaidOn(item, d)).reverse().slice(0, count);
  }
  function occurrencesOfRule(item, start, end) {
    const recurrence = normalizeRecurrence(item.periodicity);
    const anchor = normalizeDate(item.dueDate || item.date);
    if (!anchor) return [];
    if (recurrence === "once") return occurrencesInRange(anchor, recurrence, start, end);
    const from = item.startDate && item.startDate > start ? item.startDate : start;
    const to = item.endDate && item.endDate < end ? item.endDate : end;
    return from > to ? [] : occurrencesInRange(anchor, recurrence, from, to);
  }

  // finance.ts
  var B = () => window.LifeDashNeoBridge;
  var num = (v) => v === "" || v === null || v === void 0 || !Number.isFinite(Number(v)) ? null : Number(v);
  var cur = (v, d = "EUR") => /^[A-Z]{3}$/.test(String(v || "").toUpperCase()) ? String(v).toUpperCase() : d;
  var invoiceTx = (t) => t?.sourceModule === "invoice" && /^tx-(inv|credit)-/.test(String(t?.id || ""));
  var notesTx = (t) => !invoiceTx(t) && (t?.sourceModule === "notes" || t?.sourceModule === "invoice" || Array.isArray(t?.tags) && t.tags.includes("notes-pro"));
  var KEY = "lifedash_web_neo_rates";
  var rates = null;
  var asked = 0;
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || "null");
    if (r?.rates && Date.now() - r.at < 5 * 864e5) {
      rates = r;
    }
  } catch {
  }
  function askRates() {
    if (Date.now() - asked < 6e5 || rates && Date.now() - rates.at < 432e5) return;
    asked = Date.now();
    fetch("https://open.er-api.com/v6/latest/EUR").then((r) => r.json()).then((d) => {
      if (!d?.rates?.EUR) return;
      rates = { at: Date.now(), rates: d.rates };
      try {
        localStorage.setItem(KEY, JSON.stringify(rates));
      } catch {
      }
      document.dispatchEvent(new CustomEvent("neo:rates"));
    }).catch(() => {
    });
  }
  var prefs = () => B().data("app_preferences")[0] || {};
  function base() {
    const p = prefs().financeBaseCurrency;
    if (/^[A-Z]{3}$/.test(String(p || "").toUpperCase())) return String(p).toUpperCase();
    const n = {};
    for (const t of B().data("finance_transactions")) {
      const c = cur(t.currency);
      n[c] = (n[c] || 0) + 1;
    }
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || "EUR";
  }
  function toBase(t, b) {
    const a = num(t.amount), c = cur(t.currency, b);
    if (a === null) return null;
    if (c === b) return a;
    askRates();
    const r = rates?.rates;
    if (r?.[c] && r?.[b]) return a / r[c] * r[b];
    return cur(t.baseCurrencyAtEntry, "") === b ? num(t.baseAmountAtEntry) : null;
  }
  function rows() {
    const b = base(), withNotes = prefs().financeNotesMode === "active";
    let notesLeftOut = 0, unconverted = 0;
    const list = [];
    for (const raw of B().data("finance_transactions")) {
      if (raw.type !== "income" && raw.type !== "expense") continue;
      if (!withNotes && notesTx(raw)) {
        notesLeftOut++;
        continue;
      }
      const anchor = normalizeDate(raw.dueDate || raw.date);
      if (!anchor || num(raw.amount) === null) continue;
      const amount = toBase(raw, b);
      if (amount === null) {
        unconverted++;
        continue;
      }
      list.push({ raw, type: raw.type, amount, currency: b, anchor, recurring: normalizeRecurrence(raw.periodicity) !== "once" });
    }
    return { list, base: b, notesLeftOut, unconverted };
  }
  var days = (r, a, z) => occurrencesOfRule(r.raw, a, z);
  var paid = (r, d) => r.recurring ? isPaidOn(r.raw, d) : r.raw.isPaid !== false;
  function sum(list, a, z) {
    const s = { income: 0, expense: 0, balance: 0, unpaid: 0 };
    if (z < a) return s;
    for (const r of list) {
      const none = nothingPaid(r.raw);
      for (const d of days(r, a, z)) {
        if (none || !paid(r, d)) {
          if (r.type === "expense") s.unpaid += r.amount;
        } else s[r.type] += r.amount;
      }
    }
    s.balance = s.income - s.expense;
    return s;
  }
  function occurrences(month) {
    const { start, end } = monthRange(month + "-15"), out = [];
    for (const r of rows().list) for (const d of days(r, start, end)) out.push({ row: r, date: d, paid: paid(r, d) && !nothingPaid(r.raw), repeat: r.recurring && d !== r.anchor });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  function summary() {
    const { list, base: b, notesLeftOut, unconverted } = rows(), today = localDateISO(), m = monthRange(), year = today.slice(0, 4);
    const moves = [];
    for (const r of list) if (!nothingPaid(r.raw)) {
      for (const d of days(r, "2000-01-01", today)) if (paid(r, d)) moves.push([d, r.type === "income" ? r.amount : -r.amount]);
    }
    const at = (d) => moves.reduce((s, x) => x[0] <= d ? s + x[1] : s, 0);
    const back = (n) => {
      const d = /* @__PURE__ */ new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - n);
      return localDateISO(d);
    };
    const first = moves.map((x) => x[0]).sort()[0] || "", now = at(today), old = first && first <= back(30) ? at(back(30)) : null, line = [];
    for (let i = 13; i >= 0; i--) line.push(at(back(i * 5)));
    let saved = 0;
    for (const g of B().data("finance_goals")) {
      const v = toBase({ amount: g.currentAmount, currency: g.currency }, b);
      saved += v || 0;
    }
    return {
      base: b,
      count: list.length,
      notesLeftOut,
      unconverted,
      month: sum(list, m.start, m.end),
      soFar: sum(list, m.start, today),
      year: sum(list, year + "-01-01", today),
      yearPlan: sum(list, year + "-01-01", year + "-12-31"),
      total: now,
      saved,
      first,
      line,
      change: old !== null && Math.abs(old) >= 1 ? (now - old) / Math.abs(old) * 100 : null,
      repeats: list.filter((r) => r.recurring).length
    };
  }
  function unpaid(until) {
    const out = [], today = localDateISO();
    for (const r of rows().list) {
      if (r.type !== "expense") continue;
      if (!r.recurring) {
        if (r.raw.isPaid === false && r.anchor <= until) out.push({ row: r, date: r.anchor });
      } else {
        const d = unpaidDays(r.raw, today, 1)[0];
        if (d) out.push({ row: r, date: d });
      }
    }
    return out;
  }
  window.LDPNeoFinance = Object.freeze({ summary, occurrences, unpaid, rows, base, periodicity: (t) => normalizeRecurrence(t?.periodicity) });
})();
