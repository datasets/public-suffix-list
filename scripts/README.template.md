A domain ending is the part of a web address that different people can each have their own name under: .com, .co.uk, but also github.io. Mozilla's Public Suffix List had about {{ALL}} of them in {{MONTH}}, and {{PRIV_SHARE}} were run not by a domain registry but by a company or project that lets people have names under its own domain. Browsers use the list to stop one site from setting cookies for all its neighbours: without it, a page on `one.github.io` could set a cookie that `two.github.io` would receive.

## What stands out

- **The list has {{PRIV_X}} as many company and project endings as in 2012.** There were 365 at the end of 2012 and {{PRIV_EXACT}} in {{MONTH}}. Endings run by registries were up about {{REG_PCT}}% over the same time, at {{REG_EXACT}}, nearly all of the rise being new top-level domains such as .london: the list covered 308 top-level domains in 2012 and about {{TLDS}} in {{MONTH}}.
- **Amazon has {{O1_SHARE}} of them.** It lists many cloud services once for each region, about {{O1_N}} entries in all. Without Amazon the others still grew to about {{NON_AMZ}}, about {{NON_AMZ_X}} the 2012 figure.
- **{{C1}} has {{C1_SHARE}} of the registry-run endings on the list.** About {{JP_TOWNS}} of its {{C1_N}} are places within a prefecture, such as `shibuya.tokyo.jp`. The list notes that Japan's registry confirmed in November 2024 that these take no new names; they will go once the last existing ones expire.
- **.museum nearly vanished in 2023.** The list dropped 546 endings such as `history.museum` that year, which is why the registry line on the chart falls.

## Data

| File | What is in it |
|---|---|
| `data/suffixes.csv` | Every entry on the list, one per row |
| `data/suffixes-by-year.csv` | Number of entries on the last list of each year since 2007 |
| `data/suffixes-by-country.csv` | Registry-run entries for each country or territory |
| `data/suffixes-by-operator.csv` | Private entries for each company or project |
| `data/top-countries.csv`, `data/top-operators.csv` | The first ten of each, for the charts |

Columns of `suffixes.csv`:

| Column | Meaning |
|---|---|
| `suffix` | The entry as the list writes it, in its own alphabet |
| `suffix_ascii` | The same in the ASCII form computers use (Punycode) |
| `rule_type` | `normal`; `wildcard` for entries such as `*.ck`, where every name directly under .ck is itself an ending ({{WILD}} of these); `exception` for entries such as `!www.ck`, which is an ordinary name in spite of the wildcard ({{EXC}}) |
| `section` | `icann`: run by a domain registry. `private`: run by a company, project or other group on a domain it owns |
| `top_level_domain` | The last part, such as `uk`. `na` is Namibia; some programs read it as a missing value |
| `country` | Country or territory of the top-level domain; empty for general ones such as .com. A company's ending gets the country of the domain, not of the company: github.io is under .io, the British Indian Ocean Territory |
| `levels` | Number of parts: 1 for `com`, 2 for `co.uk` |
| `operator` | For private entries, the heading the list puts them under |

The other files count these entries. In `suffixes-by-year.csv`, `list_date` is the date of the list counted, and `registry_suffixes` and `private_suffixes` are its two sections. An entry written twice on an old list counts once. From 2026 on, the last list of a year is the last one our weekly job saw.

To find the ending of a domain, take the longest entry that matches it; an exception beats a wildcard, and the ending is then the exception without its first part (`!www.ck` gives `ck`). If nothing matches, the ending is the last part. The [format page](https://github.com/publicsuffix/list/wiki/Format) has the full rules.

## Caveats

- **An ending on the list is not always open to the public.** Some are closed to new names, such as Japan's place names, or kept for one organisation, such as .bbc.
- **The private section is voluntary.** Operators ask to be added, so it leaves out many hosts, and its growth shows more of them asking as well as more of them existing.
- **Some entries changed sides.** 51 endings counted as registry-run at the end of 2012, such as co.ua and com.ru, were in the private section by December 2026. Counting them as private from the start, the private section grew about ninefold by then, not tenfold.
- **Entries are not companies.** One operator can have hundreds, and a wildcard counts as one.
- **Do not use a saved copy to decide whether a domain is valid.** The list's maintainers [warn against it](https://publicsuffix.org/learn/), because endings come and go. Software should fetch the list itself from [publicsuffix.org](https://publicsuffix.org/list/), at most once a day.
- **The two sections start in 2012.** Older lists did not separate them, so only the total is given for 2007 to 2011.
- **Operators are named as the list names them.** A company with two headings counts as two, except Amazon, whose many services the list itself groups. A heading that is or may be a person's name is left empty, and so is missing from the operator file; a new one waits there until someone has read it.
- **Country names are ours.** The list gives only codes. .su is the code of the former Soviet Union.

## Source and licence

[Public Suffix List](https://publicsuffix.org/list/), maintained by Mozilla and volunteers. Yearly counts are ours, from the older versions kept in its [GitHub repository](https://github.com/publicsuffix/list).

The list is under the [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/), and so are these files. You may use, change and share them, for profit too; if you share the files or a changed version of them, keep them under the same licence and say where to get them. We turned the list into tables, added the country and ASCII columns, and left out its comments, which name the people who sent entries in. The original is at [publicsuffix.org/list/public_suffix_list.dat](https://publicsuffix.org/list/public_suffix_list.dat).

For who runs each top-level domain, see [Top-Level Domain Names](https://datahub.io/core/top-level-domain-names).

## Upkeep

Updated weekly by a scheduled job. The list itself usually changes a few times a week.
