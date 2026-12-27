/* The Estimate Book engine, FIRST VERSION (Episode 60). One honest bug lives in totals():
   Money is integer cents, so nothing drifts. Labor is whole minutes. Dates are real calendar
   dates kept as "YYYY-MM-DD". A value the engine can't read is refused by name, never guessed. */
(function (root) {
  "use strict";
  const pad = (n) => String(n).padStart(2, "0");

  // A date is real only if it survives a round trip: 2026-02-30 would roll into March, so it is refused.
  function parseDate(s) {
    if (typeof s !== "string") return null;
    const k = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
    if (!k) return null;
    const y = +k[1], m = +k[2], d = +k[3];
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return y + "-" + pad(m) + "-" + pad(d);
  }
  const dayNum = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const daysBetween = (a, b) => dayNum(b) - dayNum(a);
  const weekday = (iso) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(dayNum(iso) * 86400000).getUTCDay()];

  // "287.40" / "$1,200" / "94" -> integer cents. Letters, a third decimal, or a negative
  // price are refused out loud, never rounded into something polite.
  function parseMoney(v) {
    if (typeof v === "number") v = String(v);
    if (typeof v !== "string") return null;
    const k = /^\$?\s*(\d{1,7}(?:,\d{3})*)(?:\.(\d{1,2}))?$/.exec(v.trim());
    if (!k) return null;
    const whole = Number(k[1].replace(/,/g, ""));
    const frac = k[2] === undefined ? 0 : Number((k[2] + "0").slice(0, 2));
    return whole * 100 + frac;
  }
  const money = (c) => {
    const neg = c < 0 ? "-" : ""; c = Math.abs(c);
    return neg + "$" + Math.trunc(c / 100).toLocaleString("en-US") + "." + pad(c % 100);
  };

  // Labor time -> whole minutes. "2:30" is two hours thirty. "2.5" or "2.5h" is decimal hours,
  // kept only when it lands on a whole minute. "90m" is minutes. "1h 15" works too.
  // parseFloat would read "2:30" as 2 and swallow the half hour; this refuses instead.
  function parseHours(v) {
    if (typeof v === "number") v = String(v);
    if (typeof v !== "string") return null;
    const s = v.trim().toLowerCase();
    let k;
    if ((k = /^(\d{1,2}):([0-5]\d)$/.exec(s))) return +k[1] * 60 + +k[2];
    if ((k = /^(\d{1,4})\s*m(in(ute)?s?)?$/.exec(s))) { const m = +k[1]; return m >= 1 && m <= 6000 ? m : null; }
    if ((k = /^(\d{1,2})\s*h(ours?|rs?)?(?:\s+(\d{1,2})(?:\s*m(in(ute)?s?)?)?)?$/.exec(s))) {
      const m = +k[1] * 60 + (k[3] ? +k[3] : 0); return m >= 1 && m <= 6000 ? m : null;
    }
    if ((k = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(s))) {
      const mins = +k[1] * 60 + (k[2] ? (Number("0." + k[2]) * 60) : 0);
      if (Math.abs(mins - Math.round(mins)) > 1e-9) return null; // 2.33 h is no whole minute: refused
      const m = Math.round(mins); return m >= 1 && m <= 6000 ? m : null;
    }
    return null;
  }
  const minutesText = (m) => (m % 60 === 0 ? (m / 60) + " hr" : Math.trunc(m / 60) + ":" + pad(m % 60));

  // Half-up rounding on a positive rational a/b, in integer space.
  const halfUp = (num, den) => Math.trunc((num + Math.trunc(den / 2)) / den);

  // One line of an estimate. part: qty in hundredths x unit cents. labor: minutes x an hourly
  // rate in cents. fee: a flat amount. Each line rounds half up, once, to a whole cent.
  function lineCents(line, rateCents) {
    if (line.kind === "part") return halfUp(line.qty * line.unitCents, 100);
    if (line.kind === "labor") return halfUp(line.minutes * (line.rateCents || rateCents), 60);
    if (line.kind === "fee") return line.amountCents;
    return null;
  }

  // Totals for one estimate. Tax is figured ONCE, on the taxable subtotal, half up - the way a
  // register does it - never per line. taxRate is hundredths of a percent (7% = 700).
  function totals(est, cfg) {
    let parts = 0, labor = 0, fees = 0;
    for (const L of est.lines) {
      const c = lineCents(L, cfg.rateCents);
      if (L.kind === "part") parts += c; else if (L.kind === "labor") labor += c; else fees += c;
    }
    // v0: tax figured line by line and rounded on each line, then added up.
    let taxable = 0, tax = 0;
    for (const L of est.lines) {
      const c = lineCents(L, cfg.rateCents);
      const taxed = L.kind === "labor" ? cfg.taxLabor : cfg.taxParts;
      if (taxed) { taxable += c; tax += halfUp(c * cfg.taxRate, 10000); }
    }
    return { parts, labor, fees, taxable, tax, total: parts + labor + fees + tax };
  }

  // What state is this estimate's money in? Only money that was SENT and not yet answered waits.
  function state(est) {
    if (est.declinedOn) return "declined";
    if (est.approvedOn) return "approved";
    if (est.sentOn) return "waiting";
    return "draft";
  }

  // The board: every estimate judged once, the waiting pile oldest first with its age in days,
  // and the three totals the counter needs. asOf = the newest date anywhere in the data.
  function board(data, cfg, nudgeDays) {
    let asOf = null;
    for (const e of data.estimates) for (const d of [e.createdOn, e.sentOn, e.approvedOn, e.declinedOn])
      if (d && (!asOf || d > asOf)) asOf = d;
    const rows = data.estimates.map((e) => {
      const t = totals(e, cfg), st = state(e);
      return { e, t, st, days: st === "waiting" ? daysBetween(e.sentOn, asOf) : null };
    });
    const waiting = rows.filter((r) => r.st === "waiting").sort((a, b) => b.days - a.days || (a.e.id < b.e.id ? -1 : 1));
    const sum = (rs) => rs.reduce((s, r) => s + r.t.total, 0);
    const approvedWeek = rows.filter((r) => r.st === "approved" && daysBetween(r.e.approvedOn, asOf) < 7);
    const declined30 = rows.filter((r) => r.st === "declined" && daysBetween(r.e.declinedOn, asOf) < 30);
    const quiet = waiting.filter((r) => r.days >= nudgeDays);
    return {
      asOf, rows, waiting, quiet,
      waitingCents: sum(waiting), waitingCount: waiting.length,
      oldestDays: waiting.length ? waiting[0].days : 0,
      approvedWeekCents: sum(approvedWeek), approvedWeekCount: approvedWeek.length,
      declined30Cents: sum(declined30), declined30Count: declined30.length,
      quietCents: sum(quiet), quietCount: quiet.length,
      draftCount: rows.filter((r) => r.st === "draft").length,
    };
  }

  // The one-line math a customer can check: parts + labor (+ fees) + tax = total.
  function mathLine(est, cfg) {
    const t = totals(est, cfg);
    const bits = [money(t.parts) + " parts", money(t.labor) + " labor"];
    if (t.fees) bits.push(money(t.fees) + " fees");
    bits.push(money(t.tax) + " tax" + (cfg.taxParts && !cfg.taxLabor ? " (parts only)" : ""));
    return bits.join(" + ") + " = " + money(t.total);
  }

  const api = { parseDate, parseMoney, parseHours, money, minutesText, weekday, daysBetween, lineCents, totals, state, board, mathLine, halfUp };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== "undefined" ? self : this);
