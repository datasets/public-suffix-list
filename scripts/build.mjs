// Source: https://publicsuffix.org/list/public_suffix_list.dat (the address its maintainers ask everyone to use, at most once a day)
// First retrieved: 2026-12-26
// Terms: "This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0." (top of the file; https://mozilla.org/MPL/2.0/)
//
//   node scripts/build.mjs            fetch the list, save it in archive/, write data/, datapackage.json and README.md
//   node scripts/build.mjs --offline  the same from the copy already in archive/
//
// The source's comments hold names and email addresses of the people who sent each entry in.
// They are taken out before anything is saved: archive/ keeps every entry word for word, the
// licence notice, the section markers and the heading that says whose entries follow.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { domainToASCII } from "node:url";

const URL_LIST = "https://publicsuffix.org/list/public_suffix_list.dat";
const RAW = "archive/public_suffix_list.dat";
const HISTORY = "archive/history.csv";
const fail = (msg) => { throw new Error(msg); };
process.chdir(new URL("..", import.meta.url).pathname);

// ---------- 1. fetch, and strip the personal details ----------

// Every heading published has been read by a person and is in scripts/operators-reviewed.json.
// A new one passes by itself only if it carries a company form; any other is saved as
// "(name withheld)", in case it is somebody's name, until a person has looked at it:
//   an organisation or project: add its heading to "operators";
//   a person: add the first entry under it to "withheld", and never the name.
const COMPANY = /(?:^|[\s,.])(inc|llc|ltd|limited|gmbh|corp|corporation|company|plc|pte|pty|ag|bv|b\.v|s\.r\.o|sas|srl|university|foundation|e\.v)\.?(?:$|[\s,)])/i;
const REVIEWED = JSON.parse(readFileSync("scripts/operators-reviewed.json", "utf8"));
const known = new Set(REVIEWED.operators), knownWithheld = new Set(REVIEWED.withheld);
const review = [];
const headingName = (line) => line.replace(/^\/\/\s*/, "").split(/\s*:\s+/)[0].trim();

function strip(text) {
  const out = [], unread = [];
  let section = null, newBlock = true;
  const lines = text.split(/\r?\n/);
  const firstMarker = lines.findIndex((l) => l.includes("===BEGIN ICANN DOMAINS==="));
  if (firstMarker < 0) fail("no '===BEGIN ICANN DOMAINS===' line: not the list, or its layout changed");
  lines.forEach((line, i) => {
    if (i < firstMarker) { if (!line.includes("@")) out.push(line); return; }
    if (/^\/\/ ===/.test(line)) { section = /BEGIN PRIVATE/.test(line) ? "private" : /BEGIN ICANN/.test(line) ? "icann" : null; out.push(line, ""); newBlock = true; return; }
    if (!line.trim()) { if (out.at(-1) !== "") out.push(""); newBlock = true; return; }
    if (!line.startsWith("//")) { out.push(line); newBlock = false; return; }
    if (section === "icann" && /^\/\/ xn--.*: *[A-Z]{2}$/.test(line)) out.push(line);
    if (section === "private" && newBlock && !line.startsWith("// (Note:")) {
      const name = headingName(line);
      let end = i; while (lines[end]?.trim()) end++;
      const first = lines.slice(i, end).find((l) => !l.startsWith("//"))?.split(/\s/)[0] ?? "";
      if (line.includes("@") || knownWithheld.has(first) || !(known.has(name) || COMPANY.test(name) || /^(AWS|Amazon) /.test(name))) {
        out.push("// (name withheld)");
        if (!knownWithheld.has(first)) unread.push(first);
      }
      else out.push(`// ${name}${line.match(/\s*:\s+(https?:\/\/[^\s@]+)/)?.[0] ?? ""}`); // the name and web address only, never other remarks
    }
    newBlock = false;
  });
  // One to three a week is normal. They wait, withheld, until there are enough to be worth somebody's time (about once a month or two).
  if (unread.length) console.log(`${unread.length} new headings withheld until read`);
  if (unread.length >= 15) review.push(`new operator headings to read and add to scripts/operators-reviewed.json, by the first entry under each: ${unread.join(", ")}`);
  const body = out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  if (body.includes("@")) fail("an email address would have been saved");
  return "// Changed by DataHub: comments that name people, and most other comments, are left out. Every entry is unchanged.\n" + body;
}

const withoutVersion = (t) => t.replace(/^\/\/ (VERSION|COMMIT):.*$/gm, "");

if (!process.argv.includes("--offline")) {
  const res = await fetch(URL_LIST, { headers: { "user-agent": "DataHub (datahub.io)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) fail(`${URL_LIST}: HTTP ${res.status}`);
  const text = await res.text();
  console.log(`fetched ${URL_LIST}: ${text.length} characters`);
  if (!text.includes("===END PRIVATE DOMAINS===")) fail("the list is cut short: no '===END PRIVATE DOMAINS===' line");
  const next = strip(text);
  // A new version that changes only comments is not a change in the data.
  if (existsSync(RAW) && withoutVersion(readFileSync(RAW, "utf8")) === withoutVersion(next)) console.log("no entry changed since the copy in archive/");
  else writeFileSync(RAW, next);
}

// ---------- 2. read the entries ----------

const raw = readFileSync(RAW, "utf8");
for (const m of ["===BEGIN ICANN DOMAINS===", "===END ICANN DOMAINS===", "===BEGIN PRIVATE DOMAINS===", "===END PRIVATE DOMAINS==="]) if (raw.split(m).length !== 2) fail(`expected one '${m}' line: the list is cut short or its layout changed`);
const listDate = raw.match(/^\/\/ VERSION: (\d{4}-\d{2}-\d{2})_/m)?.[1] ?? fail("no VERSION line with a date");
const commit = raw.match(/^\/\/ COMMIT: ([0-9a-f]{40})/m)?.[1] ?? fail("no COMMIT line");
const COUNTRIES = JSON.parse(readFileSync("scripts/countries.json", "utf8"));

const rows = [], seen = new Set(), idnCountry = {};
let section = null, operator = "", newBlock = true, amazon = false, code = null;
raw.split("\n").forEach((line, i) => {
  if (/^\/\/ ===/.test(line)) { section = /BEGIN ICANN/.test(line) ? "icann" : /BEGIN PRIVATE/.test(line) ? "private" : null; newBlock = true; return; }
  if (!line.trim()) { newBlock = true; code = null; return; }
  if (line.startsWith("//")) {
    if (section === "icann") code = line.match(/: *([A-Z]{2})$/)?.[1].toLowerCase() ?? null;
    if (section === "private" && newBlock) {
      operator = line === "// (name withheld)" ? "" : headingName(line);
      if (operator === "Amazon") amazon = true;           // the source brackets Amazon's many services between
      if (operator === "concludes Amazon") amazon = false; // "Amazon" and "concludes Amazon"
    }
    newBlock = false;
    return;
  }
  if (!section) fail(`line ${i + 1}: an entry outside both sections`);
  newBlock = false;
  const suffix = line.split(/\s/)[0];
  const m = suffix.match(/^(\*\.|!)?([^\s*!.]+(?:\.[^\s*!.]+)*)$/u) ?? fail(`line ${i + 1}: '${suffix}' is not an entry this script can read`);
  const ascii = domainToASCII(m[2]) || fail(`line ${i + 1}: '${suffix}' has no ASCII form`);
  if (seen.has(suffix)) fail(`line ${i + 1}: '${suffix}' appears twice`);
  seen.add(suffix);
  const tld = m[2].split(".").at(-1);
  if (section === "icann" && code && tld === m[2]) idnCountry[tld] = code;
  rows.push({ suffix, suffix_ascii: (m[1] ?? "") + ascii, rule_type: m[1] === "*." ? "wildcard" : m[1] === "!" ? "exception" : "normal", section, top_level_domain: tld, levels: suffix.replace("!", "").split(".").length, operator: section === "private" ? (amazon ? "Amazon" : operator) : "" });
});
for (const r of rows) {
  const cc = /^[a-z]{2}$/.test(r.top_level_domain) ? r.top_level_domain : idnCountry[r.top_level_domain];
  r.country = !cc ? "" : COUNTRIES[cc] ?? fail(`no country name for .${cc}: add it to scripts/countries.json`);
}
for (const s of ["com", "co.uk", "github.io", "*.ck", "!www.ck"]) if (!seen.has(s)) fail(`'${s}' is missing from the list`);

const registry = rows.filter((r) => r.section === "icann"), priv = rows.filter((r) => r.section === "private");
if (registry.length < 5000 || priv.length < 2500) fail(`only ${registry.length} registry and ${priv.length} private entries: far fewer than there have been`);

// ---------- 3. one count per year: the last list of each year, the newest list for this year ----------

const HEAD = "year,list_date,registry_suffixes,private_suffixes,all_suffixes,commit";
const [head, ...hist] = readFileSync(HISTORY, "utf8").trim().split("\n");
if (head !== HEAD) fail(`${HISTORY}: unexpected header`);
const year = Number(listDate.slice(0, 4));
const past = hist.map((l) => l.split(",")).filter((h) => Number(h[0]) < year);
if (hist.some((l) => Number(l.split(",")[0]) > year)) fail(`the list is dated ${listDate}, before the last year already counted`);
const last = past.at(-1);
for (const [name, now, before] of [["registry", registry.length, +last[2]], ["private", priv.length, +last[3]]]) if (now < before * 0.6 || now > before * 2) fail(`${name} entries went from ${before} at the end of ${last[0]} to ${now}: look before publishing`);
const history = [...past, [String(year), listDate, String(registry.length), String(priv.length), String(rows.length), commit]];
writeFileSync(HISTORY, [HEAD, ...history.map((h) => h.join(","))].join("\n") + "\n");

// ---------- 4. write data/ ----------

const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (path, cols, list) => writeFileSync(path, [cols.join(","), ...list.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n");
const ranked = (list, key, extra = () => ({})) => {
  const n = new Map();
  for (const r of list) if (r[key]) n.set(r[key], (n.get(r[key]) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, count], i) => ({ rank: i + 1, [key]: k, suffixes: count, ...extra(k) }));
};
const countries = ranked(registry, "country", (c) => ({ top_level_domains: [...new Set(registry.filter((r) => r.country === c).map((r) => r.top_level_domain))].join("|") }));
const operators = ranked(priv, "operator");

csv("data/suffixes.csv", ["suffix", "suffix_ascii", "rule_type", "section", "top_level_domain", "country", "levels", "operator"], rows);
csv("data/suffixes-by-year.csv", ["year", "list_date", "registry_suffixes", "private_suffixes", "all_suffixes"], history.map(([y, d, r, p, a]) => ({ year: y, list_date: d, registry_suffixes: r, private_suffixes: p, all_suffixes: a })));
csv("data/suffixes-by-country.csv", ["rank", "country", "suffixes", "top_level_domains"], countries);
csv("data/suffixes-by-operator.csv", ["rank", "operator", "suffixes"], operators);
csv("data/top-countries.csv", ["country", "suffixes"], countries.slice(0, 10));
csv("data/top-operators.csv", ["operator", "suffixes"], operators.slice(0, 10).map((o) => ({ ...o, operator: o.operator.replace(/,? (Inc\.|Corporation)$/, "") })));

// ---------- 5. write the sentences and labels that quote the newest figures ----------

const n = (x) => x.toLocaleString("en-US");
const hundred = (x) => n(Math.round(x / 100) * 100);
const ten = (x) => n(Math.round(x / 10) * 10);
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const times = (x) => `${NUM[Math.round(x)] ?? Math.round(x)} times`;
const share = (x) => { for (const [v, w] of [[1 / 5, "a fifth"], [1 / 4, "a quarter"], [1 / 3, "a third"], [2 / 5, "two-fifths"], [1 / 2, "half"]]) if (Math.abs(x - v) < 0.02) return `about ${w}`; return `about ${Math.round(x * 100)}%`; };
const y2012 = history.find((h) => h[0] === "2012");
const jp = registry.filter((r) => r.top_level_domain === "jp"), jpTowns = jp.filter((r) => r.levels === 3);
const amz = operators.find((o) => o.operator === "Amazon") ?? fail("no Amazon entries");
const nonAmz = priv.length - amz.suffixes;
const F = {
  MONTH: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(listDate)), YEAR: year,
  ALL: hundred(rows.length), PRIV: hundred(priv.length), REG: hundred(registry.length),
  PRIV_X: times(priv.length / y2012[3]), REG_PCT: Math.round((registry.length / y2012[2] - 1) * 100), PRIV_SHARE: share(priv.length / rows.length),
  OPERATORS: ten(operators.length), SINGLE: share(operators.filter((o) => o.suffixes === 1).length / operators.length),
  C1: countries[0].country, C1_N: hundred(countries[0].suffixes), C1_SHARE: share(countries[0].suffixes / registry.length),
  C2: countries[1].country, C2_N: ten(countries[1].suffixes), C3: countries[2].country, C3_N: ten(countries[2].suffixes),
  JP_TOWNS: hundred(jpTowns.length),
  O1_N: ten(amz.suffixes), O1_SHARE: share(amz.suffixes / priv.length), O2: operators[1].operator, O2_N: ten(operators[1].suffixes),
  NON_AMZ: hundred(nonAmz), NON_AMZ_X: times(nonAmz / y2012[3]),
  TLDS: hundred(new Set(registry.map((r) => r.top_level_domain)).size),
  WILD: rows.filter((r) => r.rule_type === "wildcard").length, EXC: rows.filter((r) => r.rule_type === "exception").length,
  PRIV_EXACT: n(priv.length), REG_EXACT: n(registry.length), REG_Y: registry.length - 500, PRIV_Y: priv.length + 600,
  C_MAX: Math.ceil(countries[0].suffixes * 1.2 / 100) * 100, O_MAX: Math.ceil(operators[0].suffixes * 1.2 / 100) * 100,
};
const fill = (t) => t.replace(/"\{\{#(\w+)\}\}"|\{\{(\w+)\}\}/g, (_, num, k) => { const key = num ?? k; if (!(key in F)) fail(`no value for {{${key}}}`); return String(F[key]); });
const pkg = JSON.parse(fill(readFileSync("scripts/datapackage.template.json", "utf8")));
writeFileSync("datapackage.json", JSON.stringify(pkg, null, 2) + "\n");
writeFileSync("README.md", fill(readFileSync("scripts/README.template.md", "utf8")));

// Numbers keep themselves right (after rewording for one of these, change its test too). The wording around them needs a person only if one of these stops being true.
if (countries[0].country !== "Japan" || countries[1].country !== "Norway" || countries[2].country !== "Italy") review.push("Japan, Norway and Italy are no longer the top three countries");
if (operators[0].operator !== "Amazon") review.push("Amazon no longer has the most private entries");
if (jpTowns.length < 1500) review.push("Japan's town names have started to be removed from the list");
if (priv.length < Number(last[3])) review.push("private entries fell over the year");
if (operators.filter((o) => o.suffixes === 1).length <= operators.length / 2) review.push("most operators no longer have a single entry");
if (review.length) { console.log("TO REVIEW: " + review.join("; ")); if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `REVIEW=${review.join("; ")}\n`); }
console.log(`${rows.length} entries (${registry.length} registry, ${priv.length} private), list of ${listDate}; ${operators.length} operators, ${countries.length} countries`);
console.log(JSON.stringify(F));
