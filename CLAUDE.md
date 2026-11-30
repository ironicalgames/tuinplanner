# Tuinplanner

Een persoonlijke tuinplanner-app voor de vrouw van de ontwikkelaar. Ze maakt elk jaar een tuinplan:
welke planten komen waar in de tuin. Nu doet ze dat in een soort Paint met vormen. Deze app moet
dat mooier, leuker en handiger maken.

## Gebruikers en toestellen

- **Gebruikster:** werkt op een **MacBook** en een **iPad**, en gebruikt beide in Safari.
- **Ontwikkelaar:** werkt op **Windows**. Alles moet dus te bouwen en te testen zijn zonder Mac.
- De gebruikster is niet technisch. Alles moet zonder uitleg te begrijpen zijn, en er mag nooit werk verloren gaan.

## Kernbeslissing: web-app (PWA)

We bouwen een **web-app** die in Safari draait en op de iPad (en Mac) aan het beginscherm/Dock
wordt toegevoegd als **Progressive Web App**.

Waarom niet native (Swift)?
- Bouwen vraagt een Mac + Xcode; de ontwikkelaar heeft Windows.
- Installeren op iPad vraagt een betaald Apple Developer-account (anders verloopt de app na 7 dagen).

Gevolgen:
- Moet volledig werken in **Safari op iPadOS en macOS** (dat is de doelbrowser, niet Chrome).
- Testen op Windows kan in Chrome/Edge, maar Safari-specifieke zaken moeten op een echt toestel getest worden.
- Moet **offline** werken (in de tuin is er niet altijd wifi): service worker + cache van alle bestanden.

## Techniek

- **Gewoon HTML + CSS + JavaScript (ES modules)**, geen build-stap, geen framework tenzij echt nodig.
  Reden: eenvoudig te onderhouden, geen tooling die over een jaar stuk is.
- Tekenen met **SVG** (scherp op elk zoomniveau, makkelijk te selecteren/slepen, goed te exporteren).
- Interactie via **Pointer Events** (één code-pad voor muis, vinger en Apple Pencil).
- Hosting: **GitHub Pages** (gratis, HTTPS — HTTPS is verplicht voor service workers).
- PWA-bestanden: `manifest.webmanifest`, `service-worker.js`, `apple-touch-icon` (180×180),
  `<meta name="apple-mobile-web-app-capable">` en passende statusbalk-instellingen.
- Externe bibliotheken alleen als ze lokaal in het project staan (offline!), niet via een CDN.

## ⚠️ Bewaren en synchroniseren tussen Mac en iPad (hoogste prioriteit)

Dit is het grootste risico van het project. Haar tuinplan kwijtraken = project mislukt.

### Bekende valkuilen
1. **Safari kan lokale opslag wissen.** Websites in Safari die 7 dagen niet gebruikt zijn, kunnen
   hun `localStorage`/IndexedDB verliezen (Intelligent Tracking Prevention). Een app die op het
   beginscherm staat is hier beter tegen beschermd, maar we vertrouwen er **nooit** op als enige kopie.
2. **Mac en iPad delen geen opslag.** Wat in Safari op de iPad staat, bestaat niet op de Mac.
3. **iOS Safari ondersteunt geen `showSaveFilePicker`** (File System Access API). Bestanden opslaan
   moet via een download-link of via het deelmenu (Web Share API met bestanden).
4. Opslag in de webapp op het beginscherm is gescheiden van die in gewone Safari.

### Strategie (in lagen)
1. **Werkkopie in IndexedDB** — automatisch opslaan bij elke wijziging (met kleine vertraging/debounce).
   Vraag `navigator.storage.persist()` aan om wissen te ontmoedigen.
2. **Planbestand (`.tuinplan.json`) als echte bron van waarheid** — de gebruikster bewaart dit in
   **iCloud Drive**, zodat het op Mac en iPad beschikbaar is.
   - Knop **"Bewaar plan"**: op iPad via het deelmenu (`navigator.share({ files })`) → "Bewaar in
     Bestanden" → iCloud Drive; op Mac via download. Altijd een terugval naar een gewone download.
   - Knop **"Open plan"**: via `<input type="file">`, werkt op beide toestellen met iCloud Drive.
   - Bestandsnaam met datum, bv. `Tuin-2027_2027-03-14.tuinplan.json`.
3. **Herinneringen** — toon duidelijk (maar niet irritant) wanneer er wijzigingen zijn die nog niet
   als bestand bewaard zijn, bv. "Laatst bewaard in iCloud: 3 dagen geleden".
4. **Geen stille overschrijving** — bij openen van een bestand dat ouder is dan de werkkopie: vragen
   welke versie ze wil houden.
5. **Later eventueel:** automatische synchronisatie via een kleine online opslag. Pas overwegen als
   het bestandssysteem in de praktijk te omslachtig blijkt. Vraagt dan een account, privacy-afweging
   en onderhoud.

### Bestandsformaat
- JSON met een **`schemaVersion`**-veld. Bij elke wijziging van het formaat een migratiefunctie
  schrijven, zodat plannen van vorige jaren altijd blijven openen.
- Bevat: tuin-afmetingen, vormen/bedden, geplaatste planten, de eigen plantenbibliotheek, notities,
  jaar, en `savedAt`-tijdstempel.
- Foto's (later) als verkleinde afbeeldingen, om bestanden klein te houden.

## iPad en aanraking

- Alles moet werken met **vingers**: geen hover, geen rechtermuisknop, geen dubbelklik als enige manier.
- Knoppen en handvatten minstens **44×44 pt**.
- Pannen met twee vingers / één vinger op lege ruimte, **knijpen om te zoomen** in het tekenvlak.
- Safari's eigen zoom en tekstselectie uitschakelen in het tekenvlak (`touch-action`, `user-select`).
- Apple Pencil is een bonus, geen vereiste.
- Ook liggend én staand bruikbaar; op de Mac werkt muis/trackpad gewoon.

## Functies

### Versie 1 (klein beginnen, goed afwerken)
- Tuin op schaal (afmetingen in meters; intern in **centimeters**)
- Bedden/borders/paden tekenen (rechthoek, cirkel, vrije vorm), verplaatsen, aanpassen, verwijderen
- Eigen plantenlijst: naam, kleur, volwassen breedte (spreiding)
- Planten in de tuin slepen; tonen als cirkel met de volwassen spreiding
- Ongedaan maken / opnieuw
- Automatisch opslaan + bewaren/openen als bestand (zie hierboven)

### Later
- Per jaar een plan, "kopieer vorig jaar" als vertrekpunt
- Bloeikalender: wat bloeit wanneer, in welke kleur
- Wisselteelt voor de moestuin (wat stond hier vorig jaar?)
- Zon- en schaduwzones
- Notities en foto's per plant
- Afdrukken / exporteren als mooie afbeelding (PNG/PDF)

## Afspraken

- **Gebruikersinterface in het Nederlands.** Code (variabelen, functies) in het Engels; commentaar mag Nederlands.
- Uitstraling: warm, natuurlijk, rustig — het moet plezierig aanvoelen, geen technisch tekenprogramma.
- Klein beginnen; elke stap moet bruikbaar zijn voor ze verdergaat.
- De oude methode van de gebruikster blijft bestaan tot de app zich bewezen heeft.
- Bij elke wijziging aan opslag of bestandsformaat: expliciet nadenken over bestaande plannen (migratie, geen dataverlies).
- ⚠️ **Bij elke wijziging aan app-bestanden (HTML/CSS/JS/iconen): `CACHE_VERSION` in `service-worker.js`
  verhogen** (bv. `tuinplanner-v5` → `tuinplanner-v6`), in dezelfde commit. Anders blijft de geïnstalleerde
  app op iPad en Mac de oude versie uit de cache tonen. Nieuwe bestanden ook toevoegen aan de `FILES`-lijst.

## Testen

- Snel lokaal: een eenvoudige lokale webserver (bv. `npx serve` of `python -m http.server`) en openen in Chrome/Edge.
- Safari-gedrag (opslag, deelmenu, aanraking, PWA): testen op een **echte iPad en Mac** via de
  gehoste versie op GitHub Pages.
- Testscenario's voor opslag: app sluiten en heropenen; bewaren op iPad → openen op Mac; ouder bestand
  openen dan de werkkopie; offline gebruik.

## Open vragen

- Wordt het een verrassing of mag ze meedenken?
- Siertuin, moestuin of beide? Ongeveer hoe groot is de tuin?
- Gebruikt ze vooral de iPad of de MacBook?
- Is er een voorbeeld (screenshot) van haar huidige plan?
