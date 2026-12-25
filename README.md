# Brachflächen-Finder

Karte zum Aufspüren verwilderter Grundstücke in Österreich: Luftbild (aktuell und früher), Kataster, INVEKOS, Agraratlas, Hochwasser. In Wien zusätzlich Öffis, E-Laden, Carsharing, Leihrad, Taxi, Rad, Parken, Baustellen, Planungen, Flächenwidmung, Bauverfahren, Kraftwerke und Industrieflächen. Für ganz Österreich Lärmkarten und Breitband.

Seite öffnen: https://johnsweat.github.io/brachflaechen-finder/

Am Handy: Seite über den Link öffnen und im Browsermenü „Zum Startbildschirm hinzufügen“ wählen. Eine heruntergeladene Datei ist eine alte Kopie; dort fehlen Grundstücksdaten und Kopieren.

Alle Daten ohne Gewähr. Quellen: basemap.at, BEV, Agrarmarkt Austria, BMLUK (Agraratlas), Umweltbundesamt, Esri World Imagery Wayback, OpenStreetMap (Ortssuche und Adressen über Nominatim; Bahnhöfe, Haltestellen und Wald über OpenFreeMap / OpenMapTiles), Stadt Wien – data.wien.gv.at (Öffi-Netz, Mobilität, Rad, Parken, Planungen, Widmung, Realnutzung, Energieanlagen, Luftbilder), WienMobil Rad über den GBFS-Feed von nextbike (CC0), Lärmkarten über inspire.gv.at, Breitbandatlas (breitbandatlas.gv.at), Bodenkarte eBOD (BFW), Waldentwicklungsplan und Hinweiskarte Schutzwald (inspire.gv.at), Grundwasser-Messstellen (eHYD), Klima von [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0, daraus Mittelwerte berechnet), Gemeinde- und Bezirksangaben aus Wikidata (CC0), Wander- und Radwege von Waymarked Trails.

Schrift: Barlow von The Barlow Project Authors, SIL Open Font License 1.1 (siehe `fonts/OFL.txt`).

## Aufbau und Tests

`index.html` enthält Oberfläche und Kartenlogik. Reine Rechenfunktionen (Bundesland und Bezirk aus der Gemeindekennziffer, Wiener Bezirk aus der Postleitzahl, Geometrie, Schutz gegen Excel-Formeln, Link-Prüfung, WEP-Stufen, Prüfung der Kandidaten-Filter, Speicher für Merkliste und Inserate, Klima-Mittelwerte, Stand der Baustellen, Zusammensetzen zerschnittener Kachel-Flächen, Adressen der Kartendienste) liegen in `lib.js`. Die Tests laufen ohne Abhängigkeiten mit Node 22:

```
node --test test/*.test.js
```

Auf GitHub laufen sie bei jedem Push auf `main` und bei jedem Pull Request.
