// The Estimate Book: checks that go hunting for ways to be wrong. Run: node test.js [engine file]
const E = require(process.argv[2] ? require("path").resolve(process.argv[2]) : "./engine.js");
const S = require("./sample.json");
const T = []; const t = (name, fn) => T.push([name, fn]);
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("got " + JSON.stringify(a) + ", want " + JSON.stringify(b)); };
const cfg = S.cfg;
const est = (id) => S.estimates.find((e) => e.id === id);

t("money parses to whole cents: 287.40 is 28740", () => eq(E.parseMoney("287.40"), 28740));
t("a dollar sign and commas are fine: $1,895.00", () => eq(E.parseMoney("$1,895.00"), 189500));
t("a third decimal is refused, not rounded (1.005)", () => eq(E.parseMoney("1.005"), null));
t("words are not money", () => eq(E.parseMoney("about 90"), null));
t("a negative price is refused", () => eq(E.parseMoney("-40"), null));
t("2:30 is two hours thirty - 150 minutes", () => eq(E.parseHours("2:30"), 150));
t("2.5 decimal hours is the same 150 minutes", () => eq(E.parseHours("2.5"), 150));
t("90m is 90 minutes", () => eq(E.parseHours("90m"), 90));
t("1h 15 is 75 minutes", () => eq(E.parseHours("1h 15"), 75));
t("2:70 is no clock time: refused", () => eq(E.parseHours("2:70"), null));
t("2.33 hours lands between minutes: refused, never rounded", () => eq(E.parseHours("2.33"), null));
t("words are not hours", () => eq(E.parseHours("two"), null));
t("minutes print like a clock: 150 is 2:30", () => eq(E.minutesText(150), "2:30"));
t("February 30th is refused", () => eq(E.parseDate("2026-02-30"), null));
t("a labor line rounds half up once: 50 min at $110/hr is $91.67", () =>
  eq(E.lineCents({ kind: "labor", minutes: 50 }, 11000), 9167));
t("a fractional part qty works in cents: 1.8 of $19.50 is $35.10", () =>
  eq(E.lineCents({ kind: "part", qty: 180, unitCents: 1950 }, 11000), 3510));
t("tax is figured once on the subtotal: three $1.50 items at 7% owe $0.32, not $0.33", () =>
  eq(E.totals({ lines: [{ kind: "part", qty: 100, unitCents: 150 }, { kind: "part", qty: 100, unitCents: 150 }, { kind: "part", qty: 100, unitCents: 150 }] }, cfg).tax, 32));
t("labor is not taxed under the shop's rule", () =>
  eq(E.totals({ lines: [{ kind: "labor", minutes: 60 }] }, cfg).tax, 0));
t("flip the rule and labor is taxed: $110 at 7% is $7.70", () =>
  eq(E.totals({ lines: [{ kind: "labor", minutes: 60 }] }, { ...cfg, taxLabor: true }).tax, 770));
t("the brake estimate shows its math: 287.40 + 275.00 + 20.12 = 582.52", () =>
  eq(E.mathLine(est("E-1003"), cfg), "$287.40 parts + $275.00 labor + $20.12 tax (parts only) = $582.52"));
t("a zero-minute labor line cannot exist (parse refuses 0)", () => eq(E.parseHours("0"), null));
t("an estimate paid attention to its fees: Theo's patch has a $12.00 shop fee", () =>
  eq(E.totals(est("E-1008"), cfg).fees, 1200));
t("only sent-and-unanswered money waits: 4 estimates, $2,698.17", () => {
  const b = E.board(S, cfg, 7); eq([b.waitingCount, b.waitingCents], [4, 269817]);
});
t("the oldest estimate has waited 9 days (sent May 6, asOf May 15)", () => {
  const b = E.board(S, cfg, 7); eq([b.asOf, b.oldestDays, b.waiting[0].e.id], ["2026-05-15", 9, "E-1003"]);
});
t("a declined estimate leaves the board: the $2,987.90 rebuild is not waiting", () => {
  const b = E.board(S, cfg, 7);
  eq([b.declined30Cents, b.waiting.some((r) => r.e.id === "E-1002")], [298790, false]);
});
t("a draft never waits: Priya's 60k quote stays off the pile", () => {
  const b = E.board(S, cfg, 7); eq([b.draftCount, b.waiting.some((r) => r.e.id === "E-1009")], [1, false]);
});
t("quiet past 7 days: 2 estimates, $1,597.00", () => {
  const b = E.board(S, cfg, 7); eq([b.quietCount, b.quietCents], [2, 159700]);
});
t("the nudge dial moves: at 3 days the quiet pile grows to 3", () =>
  eq(E.board(S, cfg, 3).quietCount, 3));
t("approved this week: 2 estimates, $419.39", () => {
  const b = E.board(S, cfg, 7); eq([b.approvedWeekCount, b.approvedWeekCents], [2, 41939]);
});
t("asOf comes from the data, not the clock: Friday, May 15", () =>
  eq(E.weekday(E.board(S, cfg, 7).asOf), "Friday"));

let pass = 0, fail = 0;
for (const [name, fn] of T) {
  try { fn(); pass++; console.log("ok   " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " - " + e.message); }
}
console.log(pass + "/" + (pass + fail) + " passed");
process.exit(fail ? 1 : 0);
