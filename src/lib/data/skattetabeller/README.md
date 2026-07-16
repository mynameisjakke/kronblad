# Skattetabeller

Officiella skattetabeller från Skatteverket. Committade ordagrant, inklusive BOM. En fil per år —
vilken som används styrs av `skattetabellFil` i `data/parametrar/{år}.json`.

Alla tre har identiskt format: 49 tecken per rad, period `30`, tabell 29–42, typ `B`/`%`.

| År | Rader | sha256 | Nedladdad |
|---|---|---|---|
| 2024 | 7 587 | `eb2f8952500fd2d63452b233e40d0822b155f175ef2f49e5733a2d8e2238f428` | 2026-07-16 |
| 2025 | 7 934 | `fcf50442cdc54e092f403f3340289c5991c3d2d6d8264d46a6f4c4aecd226c1f` | 2026-07-16 |
| 2026 | 7 966 | `8c5abe81d774ce083fec81ceed430282e39208c8b5a7a961a4760e4875e850ce` | 2026-07-16 |

Källor (URL:erna innehåller CMS-id och tidsstämpel — de byts ut vid ompublicering):

- 2024 <https://skatteverket.se/download/18.7da1d2e118be03f8e4f2f4a/1702375831435/allmanna-tabeller-manad.txt>
- 2025 <https://skatteverket.se/download/18.262c54c219391f2e9632604/1733848831591/allmanna-tabeller-manad.txt>
- 2026 <https://skatteverket.se/download/18.1522bf3f19aea8075ba5af/1765287119989/allmanna-tabeller-manad.txt>

Index över Skatteverkets tekniska beskrivningar:
<https://skatteverket.se/privat/skatter/arbeteochinkomst/skattetabeller/tekniskbeskrivningforskattetabeller.4.319dc1451507f2f99e86ee.html>

> **Hämta aldrig filen i runtime.** URL:en innehåller ett CMS-id och en tidsstämpel och byts ut när
> Skatteverket publicerar om filen. Ladda ner manuellt, committa, och uppdatera sha256 här samt i
> `parser.test.ts`. sha256 stämplas in i varje lönespecifikation (`harkomst.skattetabellSha256`)
> så att en gammal specifikation alltid kan spåras till exakt den tabell som användes.

## Filformat

**Fast kolumnbredd — varje rad är exakt 49 tecken.** Fälten får INTE delas på whitespace: rader med
höga belopp löper ihop utan avgränsare, t.ex. `30B29  79801  80000239922365920554211862774627746`.

| Position (1-baserad) | Längd | Fält |
|---|---|---|
| 1–2 | 2 | Period. `30` = månad. |
| 3 | 1 | Typ. `B` = skatt i kronor, `%` = skatt i procent. |
| 4–5 | 2 | Tabellnummer, 29–42. |
| 6–12 | 7 | Intervall från och med (kr). |
| 13–19 | 7 | Intervall till och med (kr). Blank = öppet intervall (högsta skiktet). |
| 20–49 | 5 × 6 | Kolumn 1–6. |

Filen inleds med **UTF-8 BOM** (`EF BB BF`) — läs som `utf-8-sig` eller strippa `﻿`.

## Verifierat om `%`-sektionen

Två frågor som formatbeskrivningen inte besvarar, avgjorda mot den faktiska filen:

**1. Värdena är hela procent — ingen skalning.** Spannet över hela filen är 26–61. Hade 5,50 %
kodats som `550` skulle värdena legat i hundratal.

**2. Procentsatsen gäller HELA underlaget, inte bara delen över 80 000 kr.** Bevisat genom
kontinuitet vid gränsen: sista kronorraden för tabell 29 kolumn 1 ger 23 992 kr skatt vid 80 000 kr,
och första procentraden säger 30 %. 30 % av 80 001 = 24 000 kr — ett steg på 8 kr. Gällde procenten
bara överskjutande del skulle skatten falla från 23 992 kr till ~0 vid 80 001 kr, en klippa på
24 000 kr. Avvikelserna (±360 kr över olika tabeller) är precis vad avrundning till hel procent ger.

Typen växlar `B` → `%` vid 80 001 kr.
