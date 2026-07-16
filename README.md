# Kronblad

**Swedish payslips — *lönespecifikationer* — that are actually correct.**

Fill in the month, watch it calculate, print a PDF. Runs locally. No login, no database,
no hosting. Your payroll data never leaves the machine.

Tax comes from Skatteverket's official tables — not an approximation.

```bash
pnpm install
pnpm seed      # data.example/ → data/
pnpm dev
```

Open <http://localhost:5173>, pick an employee and a period, fill in the rows, then
**Generera lönespecifikation** → ⌘P → *Save as PDF*.

> Untick **"Headers and footers"** in the print dialog the first time. Browsers stamp the
> date and URL on the page otherwise, and CSS cannot suppress it. Chrome remembers.

---

## Why this exists

Sweden has no law saying what a payslip must contain. The only statutory requirement is
telling the employee how much tax was withheld — *skatteförfarandelagen* 10 kap. 19 §.
Everything else is convention or collective agreement.

So this follows **[Srf LUT 2](https://tidningenkonsulten.se/app/uploads/sites/3/2019/09/srf-lut-2.pdf)**,
the Swedish payroll consultants' de facto standard, and says so where it deviates.

## What it does

- **Real tax lookup** against Skatteverket's published tables for 2024, 2025 and 2026 —
  including jämkning and engångsskatt
- **Förmåner** with net- and gross deductions, and the tax mechanics done right
- **Karensavdrag** in the post-2019 three-row model
- **Semester** with saved days, per-vintage 5-year expiry, sammalöne- and procentregeln
- **Year-to-date accumulators** across months, reconcilable against Skatteverket's Mina sidor
- **Branded PDF** via the browser's own print pipeline — logo, accent colour, A4

## Four ideas hold it together

**The engine is a pure library.** `src/lib/domain/**` imports nothing from `$app`, `$env`,
`node:fs` or Svelte. That's why the *same function* runs server-side on save and in your
browser for the live preview — no duplicated logic, no round-trip between keystrokes.

**All money is integer öre.** `42350_00` is 42 350,00 kr. Never floats. Öresavrundning to
whole kronor happens exactly once, on the final payable — round-half-up per
[lag (1970:1029)](https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/lag-19701029-om-avrundning-av-vissa-oresbelopp_sfs-1970-1029/),
not banker's rounding.

**Nothing that varies by law, collective agreement or year is a constant.** 0,43 %, 12 %,
25 kr/mil, 31,42 % all live in `data/parametrar/{year}.json`. A kollektivavtal that lifts
semestertillägg to 0,8 % is a different value in a file, not a code change.

**Tax logic is declarative.** A löneart carries flags — `kontantunderlag`,
`formansunderlag`, `reducerarFormansvarde`, `engangsskatt`, `schablon`. The engine reads
flags and contains not one `if (kod === 4321)`. Bilförmån, bruttolöneavdrag and
milersättning are data, not code.

## The förmån mechanic

This is the one implementations get wrong. A benefit value:

1. is **added** to the taxable base,
2. tax is computed on the **raised** base,
3. and the **same value is deducted again** before payout.

The employee is taxed on it but receives no money. **Net cash effect is exactly zero** —
only tax moves. Deducting the benefit without first adding it makes the employee pay for
it in cash. That invariant is pinned by a property test over 200 generated cases:

```ts
expect(med.nettoOre).toBe(utan.nettoOre - skatteokning);
```

The payslip therefore shows both **Underlag skatt** and **Underlag utbetalning**, the way
Visma does — that split is what makes the mechanic legible to whoever receives it.

**Nettolöneavdrag ≠ bruttolöneavdrag.** The first reduces the benefit value krona for
krona. The second lowers gross pay and leaves the benefit untouched. Conflating them
produces the wrong tax.

## The tax tables

Skatteverket's files sit committed under `src/lib/data/skattetabeller/`, one per year,
with sha256 recorded and asserted in a test. Every payslip is stamped with the hash it was
computed from.

Two things the format spec doesn't tell you, settled against the file itself:

- **Percent values are whole percent.** The range across the file is 26–61. Had 5,50 %
  been encoded as `550`, values would be in the hundreds.
- **The percent applies to the whole base**, not just the part above 80 000 kr. Proven by
  continuity: 30 % of 80 001 = 24 000 against the previous row's 23 992 — an 8 kr step.
  The excess-only reading would drop tax from 23 992 to nearly zero.

Parsing is cross-validated row by row against Skatteverket's XLSX edition of the same
table: **7 966 of 7 966 rows identical**.

**Grundavdrag and jobbskatteavdrag are already baked into the tables.** Computing them
separately double-counts. Precedence is jämkning → table lookup → 30 % fallback; jämkning
*replaces* the table rather than adjusting it.

The file is **fixed-width and must not be split on whitespace** — high-income rows run
together with no separator:

```
30B29  79801  80000239922365920554211862774627746
                   └────┴────┴────┴────┴────┴──── columns 1–6, 5 chars each
```

**A curiosity worth knowing:** the table is *not monotonic* at 80 000/80 001 kr. Table 33
column 1 withholds 26 595 kr at 80 000 kr but 26 400,33 kr at 80 001 kr — one krona more
in salary, 194,67 kr less in tax. That's Skatteverket's own behaviour, from rounding the
rate to a whole percent. A test documents it rather than hiding it.

## Layout

```
src/lib/
  domain/       ← pure. no fs, no Svelte, no SvelteKit.
    money.ts      öre, öresavrundning
    berakna.ts    the pipeline — every other module is a stage it composes
    skatt/        fixed-width parser + lookup
    semester.ts   semesterår clock, vintages, both rules
    expandera.ts  macros: karensavdrag trio, schablon split, semestertillägg
  schema/       ← Zod. shared client and server.
  server/       ← the only place touching fs. atomic writes.
  components/lonespec/
    Lonespecifikation.svelte   ← the one renderer. editor preview and print share it.
data.example/   ← committed demo data (fictional)
data/           ← gitignored. real personal data.
```

The print view is its **own route group without app chrome**, not
`@media print { .nav { display: none } }`. Hiding a `position: fixed` sidebar with print
CSS is how you end up debugging a 4 mm gutter on page 2.

## Payslips own their numbers

Nothing is locked; every payslip stays editable. But each one stores a snapshot of the
parameters, company, employee and result it was computed from. Changing a parameter or
fixing an engine bug never retroactively rewrites a payslip you already sent — it changes
only when *you* change it.

One exception: **appearance always comes from the current company.** Snapshots protect
numbers, and a logo isn't a number — upload one and it belongs on the payslips, not just
future ones. Org.nr and name still come from the snapshot; those are facts about who paid.

**Accumulators are folded from the stream, never from the previous payslip's closing
value.** Chaining propagates errors. The upshot: correcting March makes April right by
itself.

## ⚠️ `data/` must never leave the machine

It holds personnummer, salaries and bank details. A payslip carrying sjuklön or fackavgift
also carries health and union data — **sensitive personal data under GDPR Article 9**.

`.gitignore` blocks it several ways over. `data.example/` is committed and contains only
fabricated data and Sweden's canonical test personnummer, `19121212-1212`.

[IMY](https://www.imy.se/verksamhet/dataskydd/vi-guidar-dig/lonespecifikationer-i-e-post/)
and Srf agree that payslips should not be emailed, and that an employee **cannot consent
to inadequate security**. If you distribute these, don't do it as a mail attachment.

## Deviations from Srf, on purpose

| Srf says | This does | Why |
|---|---|---|
| Don't put personnummer on the payslip | Shows it | Employees expect it. Make it optional if you disagree — Srf is right. |
| Semester balances belong in a portal, they go stale | Shows them | There is no portal. |

## Commands

```bash
pnpm dev       # dev server
pnpm test      # 189 tests — engine in node, components in chromium
pnpm check     # typecheck
pnpm seed      # data.example/ → data/ (never touches an existing data/)
```

## Not built

One company at a time. Procentregeln is computed but not enterable from the panel.
Förskottssemester and final-settlement semesterersättning exist as lönearter without their
own logic. No AGI export. Arbetsgivaravgifter are fixed at 31,42 % — the 2026 age
reductions (youth 20,81 %, pensioners 10,21 %) aren't implemented, though it's only an
optional info box that's off by default.

## Stack

SvelteKit 2 · Svelte 5 (runes) · Tailwind 4 · shadcn-svelte · Zod · Vitest · TypeScript

## Licence

MIT
