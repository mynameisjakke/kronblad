# Lönespecifikation

Internt verktyg för att skapa svenska lönespecifikationer och skriva ut dem till PDF. Körs lokalt.
Ingen inloggning, ingen databas, ingen hosting.

```bash
pnpm install
pnpm seed          # kopierar data.example/ → data/
pnpm dev
```

Öppna <http://localhost:5173>. Välj en anställd och en period, fyll i lönerader, se
förhandsvisningen räkna om medan du skriver, och tryck **Generera lönespecifikation** → ⌘P →
**Spara som PDF**.

| Sida | |
|---|---|
| `/` | Anställda och deras perioder. Här skapar du nya anställda. |
| `/anstallda/ny` | Ny anställd — lön, skattetabell, semesterregel, ingående saldon. |
| `/lonespec/{anställd}/{period}` | Panelen: fyll i till vänster, förhandsvisning till höger. |
| `/foretag` | Företagsuppgifter, logotyp, accentfärg. |
| `/lonearter` | Löneartsplanen och flaggorna som styr skattelogiken. |

> **Kryssa ur "Rubriker och sidfötter"** i utskriftsdialogen första gången. Webbläsaren lägger
> annars på datum och URL överst på sidan, och det går inte att stänga av från CSS. Chrome minns
> valet. Chrome är den webbläsare vi stöder — Firefox härleder filnamnet ur URL:en i stället för ur
> `document.title` i vissa versioner.

## ⚠️ `data/` får aldrig lämna maskinen

`data/` innehåller personnummer och lönedata och är gitignorerad. En lönespecifikation med en rad
för sjuklön eller fackavgift innehåller dessutom uppgifter om hälsa och facktillhörighet —
**känsliga personuppgifter enligt GDPR artikel 9**.

IMY och Srf är samstämmiga om att lönespecifikationer inte bör mejlas, och att den anställda inte
kan samtycka till otillräcklig säkerhet. Skickar du dem vidare: gör det inte som mejlbilaga.

## Vad som gäller rättsligt

Det finns **ingen lag som säger vad en lönespecifikation ska innehålla**. Det enda tvingande är att
tala om hur mycket skatt som dragits — skatteförfarandelagen 10 kap. 19 §. Allt annat är sedvänja
eller kollektivavtal.

Vi följer **Srf LUT 2** (Srf konsulternas lönegrupp), som är branschstandard:
<https://tidningenkonsulten.se/app/uploads/sites/3/2019/09/srf-lut-2.pdf>

Två medvetna avsteg från Srf:

| Srf säger | Vi gör | Varför |
|---|---|---|
| Sätt inte personnummer på specifikationen | Vi visar det | Anställda förväntar sig det |
| Semestersaldon hör hemma i en portal, inte på specifikationen | Vi visar dem | Ingen portal finns |

## Arkitektur

**Motorn är ett rent bibliotek.** `src/lib/domain/**` importerar ingenting från `$app`, `$env`,
`node:fs` eller Svelte. Därför kan exakt samma funktion köra på servern vid sparning och i
webbläsaren för direktförhandsvisning — ingen dubblerad logik, ingen väntan på nätverket.

**Alla pengar är heltal öre.** `42350_00` = 42 350,00 kr. Öresavrundning till hel krona sker exakt
en gång, på slutligt belopp att utbetala (lag 1970:1029, halvt uppåt — inte banker's rounding).

**Ingenting som varierar med lag, kollektivavtal eller år är en konstant.** 0,43 %, 12 %, 25 kr/mil,
31,42 % — allt ligger i `data/parametrar/{år}.json`. Kollektivavtalspåslag (0,8 % / 13 %) är bara
andra värden i den filen.

**Hela skattelogiken är deklarativ.** En löneart bär flaggor (`kontantunderlag`, `formansunderlag`,
`reducerarFormansvarde`, `engangsskatt`, …). Motorn läser flaggor och innehåller inte ett enda
`if (kod === 4321)`. Bilförmån, bruttolöneavdrag och milersättning är flaggkombinationer, inte kod.

**En lönespecifikation äger sina egna siffror.** Ingenting är låst — allt går alltid att redigera.
Men varje specifikation sparar sin egen ögonblicksbild av parametrar, företag, anställd och
resultat. Att ändra en parameter eller fixa en motorbugg skriver därför aldrig i efterhand om en
specifikation som redan skickats. Den ändras bara när någon ändrar den.

Ett undantag: **utseendet hämtas alltid från nuvarande företag.** Ögonblicksbilderna finns för att
skydda siffror, och en logotyp är inte en siffra — laddar man upp en ska den hamna på
specifikationerna, inte bara på framtida. Organisationsnummer och namn kommer däremot ur
ögonblicksbilden: de är fakta om vem som betalade ut lönen just då.

**Ackumulatorerna härleds ur strömmen, aldrig ur föregående utgående värde.** Det kedjar fel.
Följden är att en rättad marsspecifikation gör april rätt av sig själv.

```
src/lib/
  domain/          ← rent. Ingen fs, ingen Svelte, ingen SvelteKit.
    money.ts         öre, öresavrundning
    berakna.ts       pipelinen — allt annat är ett steg den komponerar
    skatt/           parser (fast kolumnbredd) + uppslag
    format.ts        42 350,00 — egen, inte Intl (ICU byter avgränsare mellan versioner)
    vy.ts            renderings-DTO
  schema/          ← Zod. Delas mellan klient och server.
  server/          ← enda stället med fs. Atomiska skrivningar.
  components/lonespec/
    Lonespecifikation.svelte   ← enda renderaren. Editor och utskrift delar den.
data.example/      ← committad exempeldata (påhittad)
data/              ← gitignorerad. Riktiga personuppgifter.
```

Utskriftsvyn är en **egen route-grupp `(utskrift)/` utan app-ram** — inte
`@media print { .nav { display: none } }`. Att gömma en `position: fixed`-sidebar med utskrifts-CSS
är hur man hamnar i att felsöka varför det läcker fyra millimeter marginal på sida två.

## Skattetabellen

Skatteverkets officiella tabell ligger committad i `src/lib/data/skattetabeller/`. Se README:n där
för format, sha256 och de två formatfrågor som fick avgöras mot filen själv.

Kort: **grundavdrag och jobbskatteavdrag ligger redan i tabellen** — räkna aldrig fram dem separat,
det dubbelräknar. Filen har **fast kolumnbredd** och får inte delas på whitespace; höginkomstrader
löper ihop utan avgränsare.

Turordning för skatten: **jämkning → tabelluppslag → 30 % schablon**. Jämkning *ersätter* tabellen,
den justerar den inte.

En egenhet värd att känna till: tabellen är **inte monoton** vid 80 000/80 001 kr. Tabell 33
kolumn 1 ger 26 595 kr i skatt vid 80 000 kr men 26 400,33 kr vid 80 001 kr. Det är Skatteverkets
eget beteende, inte en bugg hos oss — procentsatsen är avrundad till hel procent.

## Kommandon

```bash
pnpm dev       # utvecklingsserver
pnpm test      # motorn (node) + komponenter (chromium)
pnpm check     # typkontroll
pnpm seed      # data.example/ → data/ (rör inte befintlig data/)
```

## Förmånsmekaniken

Den brukar bli fel, så den är värd att förstå. Ett förmånsvärde:

1. **läggs till** skatteunderlaget,
2. skatten räknas på det **höjda** underlaget,
3. och **samma värde dras av igen** före utbetalning.

Den anställda beskattas för förmånen men får inga pengar. Nettoeffekten på utbetalningen är exakt
noll — bara skatten rör sig. Att bara dra av förmånen utan att först lägga till den låter den
anställda betala förmånsvärdet kontant, och det är den vanligaste buggen i förmånshantering.
Invarianten är låst med ett property-test över 200 genererade fall.

Specifikationen visar därför både **Underlag skatt** och **Underlag utbetalning**, som Visma gör —
det är det som gör mekaniken begriplig för mottagaren.

**Nettolöneavdrag ≠ bruttolöneavdrag.** Ett nettolöneavdrag minskar förmånsvärdet krona för krona.
Ett bruttolöneavdrag sänker bruttolönen men rör inte förmånsvärdet. Att blanda ihop dem ger fel
skatt.

## Status

**Klart.** Skatteuppslag mot Skatteverkets tabell, jämkning, engångsskatt, öresavrundning,
förmåner med netto- och bruttolöneavdrag, schablonuppdelning av mil och traktamente,
karensavdragstrion, semester med sparade dagar och femårsgräns, ackumulatorer över månader,
panelen med direktförhandsvisning, anställda, företag med logotyp, löneartsredigeraren, och
utskrift till PDF. 177 tester.

**Inte byggt.** Flera företag (ett i taget). Procentregeln räknas men matas inte in via panelen.
Förskottssemester och semesterersättning vid slutlön finns som lönearter men utan egen logik.
Ingen AGI-export. Arbetsgivaravgifternas åldersreducering (ungdomar 2026: 20,81 %, pensionärer
10,21 %) är inte implementerad — avgiften räknas alltid på 31,42 %, och den är ändå bara en
informationsruta.
