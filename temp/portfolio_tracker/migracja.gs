// ============================================================
// ZMIENNE GLOBALNE (zakładamy że zdefiniowane gdzieś w projekcie)
// shTransakcje, shHistoria, shObligacje, shDashboard, shTechniczny, shMultiasset
// ============================================================

// Nagłówek kolumny R zakładki Historia - po nim rozpoznajemy plik źródłowy w wersji 2.1+
const MIGRACJA_NAGLOWEK_ZRODLO_DANYCH = 'Źródło danych';
// Od startu skryptu: po tym czasie nie zaczynamy kolejnej porcji Historia - ceny (zapas przed limitem 6 min)
const MIGRACJA_LIMIT_KOPII_CEN_MS = 5 * 60 * 1000;


// ── ORKIESTRATOR ─────────────────────────────────────────────
function copyDataFromPreviousVersion() {
  const startTime = new Date();
  const timeLimit = 1000 * 60 * 2.5;

  Logger.log("Start: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"));

  const checkmark = '\u2713';
  const cross     = '\u2717';
  const ui        = SpreadsheetApp.getUi();

  // 1. Pobierz plik źródłowy
  const sourceFile = pobierzPlikZrodlowy(ui);
  if (!sourceFile) return;

  const targetFile = SpreadsheetApp.getActiveSpreadsheet();
  const statusMessages = [];
  // Toast nie blokuje skryptu - jedyne okno to podsumowanie na końcu
  targetFile.toast('Migracja danych w toku. Podsumowanie pojawi się na końcu.', 'Migracja danych', -1);

  // Wykonuje krok migracji i zapisuje w logu jedną linię z czasem jego trwania
  const krok = (nazwa, fn) => {
    const t0 = new Date();
    const wynik = fn();
    Logger.log('[migracja] ' + nazwa + ': ' + ((new Date() - t0) / 1000).toFixed(1) + ' s');
    return wynik;
  };

  // 2. Migracja głównych zakładek
  statusMessages.push(krok(shTransakcje, () => migrujTransakcje(sourceFile, targetFile, checkmark, cross)));
  statusMessages.push(krok(shHistoria, () => migrujHistorie(sourceFile, targetFile, checkmark, cross)));
  statusMessages.push(krok(shObligacje, () => migrujObligacje(sourceFile, targetFile, checkmark, cross)));

  // 3. Migracja pozostałych zakładek
  statusMessages.push(krok(shDashboard, () => migrujDashboard(sourceFile, targetFile, checkmark, cross)));
  statusMessages.push(krok(shTechniczny, () => migrujTechniczny(sourceFile, targetFile, checkmark, cross)));
  statusMessages.push(krok(shMultiasset, () => migrujMultiasset(sourceFile, targetFile, checkmark, cross)));

  // 4. Utwórz triggery
  const triggerStatus = krok('triggery', () => createDailyTrigger());
  const triggerStatusMessage = Object.values(triggerStatus).every(s => s)
    ? 'Trzy reguły zostały utworzone: masterDaily, historiaBackup, inflacja ' + checkmark
    : 'Przynajmniej jedna reguła już istnieje. Nowe reguły nie zostały dodane ' + cross;

  // 5. Procesy końcowe
  krok('copyLastDaysOfPeriod', () => copyLastDaysOfPeriod());
  krok('inflacja', () => inflacja());

  const runningTime = new Date().getTime() - startTime.getTime();
  const przeliczono = runningTime <= timeLimit;
  if (przeliczono) {
    targetFile.toast('Dane przeniesione. Trwa przeliczanie portfolio…', 'Migracja danych', -1);
    krok('przeliczPortfolio', () => przeliczPortfolio());
  }

  // 6. Dane z wersji 2.1+ (tylko gdy plik źródłowy je ma): wybór benchmarków, potem Historia - ceny
  const zrodlo21 = czyZrodloWersji21(sourceFile);
  targetFile.toast('Kopiowanie benchmarków i notowań historycznych…', 'Migracja danych', -1);
  statusMessages.push(krok(shBencharki, () => migrujBenchmarki(sourceFile, targetFile, zrodlo21, checkmark, cross)));
  const wynikCen = krok(shHistoriaCeny, () => migrujHistorieCen(sourceFile, targetFile, startTime, checkmark, cross));
  statusMessages.push(wynikCen.status);

  Logger.log('Czas wykonania: ' + (new Date().getTime() - startTime.getTime()) + ' ms');

  // 7. Podsumowanie - jedyne okno migracji, po nim skrypt już nic nie wykonuje
  targetFile.toast('Migracja zakończona.', 'Migracja danych', 5);
  ui.alert('Status migracji', budujPodsumowanieMigracji(statusMessages, triggerStatusMessage,
    { przeliczono: przeliczono, zrodlo21: zrodlo21, cenyNiedokonczone: wynikCen.niedokonczone },
    checkmark, cross), ui.ButtonSet.OK);
}

// ── PODSUMOWANIE MIGRACJI ────────────────────────────────────
// Statusy zakładek i reguł, wynik przeliczenia portfolio oraz kolejne kroki z menu "📊 Inwestycje".
function budujPodsumowanieMigracji(statusMessages, triggerStatusMessage, stan, checkmark, cross) {
  const portfolio = stan.przeliczono
    ? 'Portfolio przeliczone ' + checkmark
    : 'Portfolio - nie przeliczono automatycznie (zabrakło czasu) ' + cross;

  const kroki = [];
  if (stan.cenyNiedokonczone) {
    kroki.push('🔀 Migruj dane z poprzedniej wersji arkusza - uruchom ponownie z tym samym plikiem, '
      + 'dokończy kopiowanie ' + shHistoriaCeny);
  }
  if (!stan.przeliczono) kroki.push('🔄 Przelicz portfolio - przeliczy pozycje i pobierze bieżące ceny');
  kroki.push('🕒 Uruchom estymowanie historii - odtworzy szczegółową historię portfela od pierwszej transakcji');
  kroki.push(stan.zrodlo21
    ? '📈 Wygeneruj benchmarki - wybór benchmarków został przeniesiony, przeliczenie uzupełni dane do dzisiaj'
    : '📈 Wygeneruj benchmarki - wybierz benchmarki do porównania');
  kroki.push('🧾 Wygeneruj podsumowanie sprzedaży');

  return statusMessages.join('\n') + '\n' + triggerStatusMessage + '\n' + portfolio
    + '\n\nCo zrobić teraz (menu „📊 Inwestycje"):\n'
    + kroki.map((k, i) => (i + 1) + '. ' + k).join('\n');
}


// ── POBRANIE PLIKU ŹRÓDŁOWEGO ────────────────────────────────
function pobierzPlikZrodlowy(ui) {
  const message = "Wprowadź ID lub adres URL pliku, z którego chcesz pobrać dane.\n\n" +
                  "W razie niepowodzenia (przekroczenie czasu), powtórz proces i zweryfikuj zmigrowane dane";
  const response  = ui.prompt(message);
  const userInput = response.getResponseText();
  const fileId    = extractFileIdFromUrl(userInput) || userInput;

  if (!fileId) {
    ui.alert('Niepoprawne ID lub URL pliku. Skrypt przerwany.');
    Logger.log('Niepoprawne ID źródłowego pliku. Skrypt przerwany.');
    return null;
  }

  try {
    return SpreadsheetApp.openById(fileId);
  } catch (e) {
    ui.alert('Nie można otworzyć pliku. Upewnij się, że podałeś poprawne ID lub URL pliku.');
    Logger.log('Błąd podczas otwierania pliku o ID: ' + fileId + '. Błąd: ' + e.toString());
    return null;
  }
}

// ── MIGRACJA: ARKUSZ TECHNICZNY ──────────────────────────────
function migrujTechniczny(sourceFile, targetFile, checkmark, cross) {
  const sheetName   = shTechniczny;
  const sourceSheet = sourceFile.getSheetByName(sheetName);
  const targetSheet = targetFile.getSheetByName(sheetName);

  if (!sourceSheet || !targetSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza. Pominięto.');
    return sheetName + ' - ' + cross;
  }

  // Wyznacz ostatni wiersz na podstawie kolumny K
  let lastRow = sourceSheet.getRange("K3:K").getValues()
                  .findIndex(row => row[0] === "") + 2;
  if (lastRow < 3) lastRow = sourceSheet.getLastRow();

  // Dołożenie wierszy, gdy siatka docelowa jest mniejsza niż migrowane zakresy A2:A31 i K3:M
  const wymaganeWiersze = Math.max(31, lastRow);
  if (targetSheet.getMaxRows() < wymaganeWiersze) {
    targetSheet.insertRowsAfter(targetSheet.getMaxRows(), wymaganeWiersze - targetSheet.getMaxRows());
  }

  // Migracja kolumny A (waluty) — stała liczba 30 wierszy, od wiersza 2 (bez nagłówka)
  const sourceWaluty = sourceSheet.getRange("A2:A31").getValues();
  targetSheet.getRange("A2:A31").setValues(sourceWaluty);
  Logger.log(sheetName + ' - Skopiowano kolumnę A (waluty), wiersze 2-31.');

  // Migracja zakresu K3:M (kursy i tickery) — z formułami
  const sourceRange = sourceSheet.getRange("K3:M" + lastRow);
  const values      = sourceRange.getValues();
  const formulas    = sourceRange.getFormulas();

  // Jeden zapis: formuła, gdy komórka ją ma, inaczej wartość (setValues zapisuje "=..." jako formułę)
  const scalone = values.map((row, i) => row.map((cell, j) => formulas[i][j] || cell));
  targetSheet.getRange(3, 11, scalone.length, scalone[0].length).setValues(scalone);
  Logger.log(sheetName + ' - Skopiowano K3:M' + lastRow + '.');

  return `${sheetName} - Zmigrowano waluty (A) oraz kursy/tickery (K:M) ${checkmark}`;
}

// ── MIGRACJA: TRANSAKCJE ─────────────────────────────────────
function migrujTransakcje(sourceFile, targetFile, checkmark, cross) {
  const sheetName   = shTransakcje;
  const sourceSheet = sourceFile.getSheetByName(sheetName);
  const targetSheet = targetFile.getSheetByName(sheetName);

  if (!sourceSheet || !targetSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza źródłowego lub docelowego.');
    return sheetName + ' - ' + cross;
  }

  const sourceValues = sourceSheet.getDataRange().getValues();
  if (sourceValues.length <= 1) {
    Logger.log(sheetName + ' - Arkusz pusty lub zawiera tylko nagłówki. Pominięto.');
    return sheetName + ' - Pominięto (brak danych)';
  }

  if (targetSheet.getRange("A3").getValue() !== "") {
    Logger.log(sheetName + ' - Arkusz docelowy zawiera już dane. Pominięto.');
    return sheetName + ' - Pominięto (dane już istnieją)';
  }

  sourceValues.shift(); // usuń nagłówek

  // Sprawdź wersję źródła na podstawie nagłówka kolumny N
  const isNowszyFormat = sourceSheet.getRange("N1").getValue() === "Komentarz";
  // Źródło z kolumną O „Wskazane zakupy" (sprzedaż bez FIFO) - kopiujemy też O, żeby wskazania nie zniknęły
  const maWskazaneZakupy = isNowszyFormat && sourceSheet.getMaxColumns() >= 15
    && targetSheet.getMaxColumns() >= 15
    && sourceSheet.getRange("O1").getValue() === "Wskazane zakupy";

  const filteredValues = sourceValues.map(row => {
    if (maWskazaneZakupy) {
      return row.slice(0, 15); // A–O (indeksy 0–14)
    } else if (isNowszyFormat) {
      return row.slice(0, 14); // A–N (indeksy 0–13) bez pomijania
    } else {
      // Mapowanie kolumn: A-M (0-12) bez zmian, N i O (13,14) pomijamy, P (15) → N (13)
      const newRow = row.slice(0, 13); // A–M (indeksy 0–12)
      newRow.push(row[15]);            // P (indeks 15) → nowa N (indeks 13)
      return newRow;
    }
  });

  // Zaokrąglenie kolumny M (indeks 12) — totalPLN
  for (let i = 0; i < filteredValues.length; i++) {
    if (typeof filteredValues[i][12] === 'number') {
      filteredValues[i][12] = Math.round(filteredValues[i][12] * 100) / 100;
    }
  }

  const numRows = filteredValues.length;
  const numCols = filteredValues[0].length; // = 14 (A–N) albo 15 (A–O)

  const targetLastRow = targetSheet.getMaxRows();
  // Zapis zaczyna się od wiersza 2, więc siatka potrzebuje numRows + 1 wierszy
  const rowsToAdd = Math.max(0, numRows + 1 - targetLastRow);
  if (rowsToAdd > 0) targetSheet.insertRowsAfter(targetLastRow, rowsToAdd);

  targetSheet.getRange(2, 1, numRows, numCols).clearContent();
  targetSheet.getRange(2, 1, numRows, numCols).setValues(filteredValues);

  // Usuń ostatni wiersz techniczny jeśli istnieje (=NOW() w kolumnie B)
  const lastRow = targetSheet.getLastRow();
  if (targetSheet.getRange(`B${lastRow}`).getFormula() === '=NOW()') {
    targetSheet.deleteRow(lastRow);
    Logger.log(sheetName + ' - Usunięto wiersz techniczny.');
  }

  Logger.log(sheetName + ' - Dane skopiowane pomyślnie.');
  return `${sheetName} - Liczba zmigrowanych wierszy: ${numRows} ${checkmark}`;
}

// ── MIGRACJA: HISTORIA ───────────────────────────────────────
function migrujHistorie(sourceFile, targetFile, checkmark, cross) {
  const sheetName   = shHistoria;
  const sourceSheet = sourceFile.getSheetByName(sheetName);
  const targetSheet = targetFile.getSheetByName(sheetName);

  if (!sourceSheet || !targetSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza źródłowego lub docelowego.');
    return sheetName + ' - ' + cross;
  }

  const sourceValues = sourceSheet.getDataRange().getValues();
  if (sourceValues.length <= 1) {
    Logger.log(sheetName + ' - Arkusz pusty lub zawiera tylko nagłówki. Pominięto.');
    return sheetName + ' - Pominięto (brak danych)';
  }

  if (targetSheet.getRange("A3").getValue() !== "") {
    Logger.log(sheetName + ' - Arkusz docelowy zawiera już dane. Pominięto.');
    return sheetName + ' - Pominięto (dane już istnieją)';
  }

  // Źródło z wersji 2.1+ ma w R nagłówek "Źródło danych"; starsze pliki tej kolumny nie mają
  const zrodloMaKolumneR = sourceValues[0].length >= COL_HISTORIA_ZRODLO_DANYCH
    && sourceValues[0][COL_HISTORIA_ZRODLO_DANYCH - 1] === MIGRACJA_NAGLOWEK_ZRODLO_DANYCH;
  sourceValues.shift(); // usuń nagłówek

  // Tylko do ostatniego wiersza z datą - puste wiersze pod danymi (np. formuły) nie są przenoszone
  let ostatniZData = sourceValues.length - 1;
  while (ostatniZData >= 0 && sourceValues[ostatniZData][0] === '') ostatniZData--;
  if (ostatniZData < 0) {
    Logger.log(sheetName + ' - Brak wierszy z datą w kolumnie A. Pominięto.');
    return sheetName + ' - Pominięto (brak danych)';
  }
  sourceValues.length = ostatniZData + 1;

  // Zawsze kolumny A:R; wiersz z datą bez źródła danych dostaje etykietę zapisu dziennego
  const idxR = COL_HISTORIA_ZRODLO_DANYCH - 1;
  const wiersze = sourceValues.map(row => {
    const nowy = row.slice(0, COL_HISTORIA_ZRODLO_DANYCH);
    while (nowy.length < COL_HISTORIA_ZRODLO_DANYCH) nowy.push('');
    if (!zrodloMaKolumneR) nowy[idxR] = '';
    if (nowy[0] !== '' && nowy[idxR] === '') nowy[idxR] = HISTORIA_ZRODLO_ZAPIS_DZIENNY;
    return nowy;
  });

  // Zaokrąglenie kolumn B:N do 2 miejsc po przecinku (O:Q - XIRR, zysk, drawdown - bez zmian)
  for (let i = 0; i < wiersze.length; i++) {
    for (let j = 1; j <= 13; j++) {
      if (typeof wiersze[i][j] === 'number') {
        wiersze[i][j] = Math.round(wiersze[i][j] * 100) / 100;
      }
    }
  }

  const numRows = wiersze.length;
  const numCols = COL_HISTORIA_ZRODLO_DANYCH;

  if (targetSheet.getMaxColumns() < numCols) {
    targetSheet.insertColumnsAfter(targetSheet.getMaxColumns(), numCols - targetSheet.getMaxColumns());
  }

  const targetLastRow = targetSheet.getMaxRows();
  // Zapis zaczyna się od wiersza 2, więc siatka potrzebuje numRows + 1 wierszy
  const rowsToAdd = Math.max(0, numRows + 1 - targetLastRow);
  if (rowsToAdd > 0) targetSheet.insertRowsAfter(targetLastRow, rowsToAdd);

  targetSheet.getRange(2, 1, numRows, numCols).clearContent();
  targetSheet.getRange(2, 1, numRows, numCols).setValues(wiersze);

  // Wstaw formuły O, P, Q jeśli puste
  const lastRow = targetSheet.getLastRow();
  if (targetSheet.getRange("O2").isBlank() ||
      targetSheet.getRange("P2").isBlank() ||
      targetSheet.getRange("Q2").isBlank()) {

    const formulaO = `=LET(
    currentRow; ROW();
    dataDo; INDEX($A:$A; currentRow);
    valueEnd; INDEX($M:$M; currentRow);
    cashFlows; FILTER(
      IF(Transakcje!$G$2:$G="Wpłata środków"; -Transakcje!$M$2:$M;
        IF(Transakcje!$G$2:$G="Wypłata środków"; Transakcje!$M$2:$M; 0)
      );
      (Transakcje!$B$2:$B<=dataDo)*(((Transakcje!$G$2:$G="Wpłata środków")+(Transakcje!$G$2:$G="Wypłata środków"))>0)
    );
    dates; FILTER(Transakcje!$B$2:$B; (Transakcje!$B$2:$B<=dataDo)*(((Transakcje!$G$2:$G="Wpłata środków")+(Transakcje!$G$2:$G="Wypłata środków"))>0));
    fullCash; {cashFlows; valueEnd};
    fullDates; {dates; dataDo};
    IFERROR(XIRR(fullCash; fullDates); "")
  )`;

    const formulaP = `=INDIRECT("M"&ROW())-INDIRECT("N"&ROW())`;
    const formulaQ = `=(INDIRECT("M"&ROW())/MAXIFS($M:$M;$A:$A;"<="&INDIRECT("A"&ROW())))-1`;

    targetSheet.getRange(`O2:O${lastRow}`).setFormula(formulaO);
    targetSheet.getRange(`P2:P${lastRow}`).setFormula(formulaP);
    targetSheet.getRange(`Q2:Q${lastRow}`).setFormula(formulaQ);
  }

  // Drawdown przeliczony metodą z DRAWDOWN_METODA - stary plik mógł liczyć go innym wzorem.
  przeliczDrawdownHistorii(targetSheet);

  // Siatka przycięta do danych - zapis dzienny dokłada kolejne wiersze sam (appendRow)
  _przytnijNadmiarArkusza(targetSheet, numRows + 1);

  Logger.log(sheetName + ' - Dane skopiowane pomyślnie.');
  return `${sheetName} - Liczba zmigrowanych wierszy: ${numRows} ${checkmark}`;
}

// ── MIGRACJA: OBLIGACJE ──────────────────────────────────────
function migrujObligacje(sourceFile, targetFile, checkmark, cross) {
  const sheetName   = shObligacje;
  const sourceSheet = sourceFile.getSheetByName(sheetName);
  const targetSheet = targetFile.getSheetByName(sheetName);

  if (!sourceSheet || !targetSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza źródłowego lub docelowego.');
    return sheetName + ' - ' + cross;
  }

  const sourceValues = sourceSheet.getDataRange().getValues();
  if (sourceValues.length <= 2) {
    Logger.log(sheetName + ' - Arkusz pusty lub zawiera tylko nagłówki. Pominięto.');
    return sheetName + ' - Pominięto (brak danych)';
  }

  if (targetSheet.getRange("A3").getValue() !== "") {
    Logger.log(sheetName + ' - Arkusz docelowy zawiera już dane. Pominięto.');
    return sheetName + ' - Pominięto (dane już istnieją)';
  }

  const lastDataRow = sourceValues.length; // łącznie z nagłówkami
  const numRows = lastDataRow - 2;         // bez 2 wierszy nagłówka

  // Pobierz wartości A-G (indeksy 0-6) od wiersza 3 (index 2)
  const valuesAG   = sourceSheet.getRange(3, 1, numRows, 7).getValues();
  const formulasAG = sourceSheet.getRange(3, 1, numRows, 7).getFormulas();

  // Pobierz ticker z kolumny AK (kolumna 37) ze źródła
  const valuesAK   = sourceSheet.getRange(3, 37, numRows, 1).getValues();

  // Połącz A-G z wartościami, ale kolumnę G zastąp formułą jeśli istnieje
  const mergedAG = valuesAG.map((row, i) => {
    return row.map((cell, j) => {
      return formulasAG[i][j] !== "" ? formulasAG[i][j] : cell;
    });
  });

  // Upewnij się że jest wystarczająco wierszy
  // Zapis zaczyna się od wiersza 3, więc siatka potrzebuje numRows + 2 wierszy
  const targetLastRow = targetSheet.getMaxRows();
  const rowsToAdd = Math.max(0, numRows + 2 - targetLastRow);
  if (rowsToAdd > 0) targetSheet.insertRowsAfter(targetLastRow, rowsToAdd);

  // Wklej A-G jednym zapisem (setValues zapisuje "=..." jako formułę)
  targetSheet.getRange(3, 1, numRows, 7).setValues(mergedAG);

  // Ustaw walidację checkbox dla kolumny F (kolumna 6)
  const checkboxRule = SpreadsheetApp.newDataValidation()
    .requireCheckbox()
    .setAllowInvalid(false)
    .build();
  targetSheet.getRange(3, 6, numRows, 1).setDataValidation(checkboxRule);

  // Wklej ticker (AK) — wymagany przez theGreatBeautifulBondsCleanupAct
  targetSheet.getRange(3, 37, numRows, 1).setValues(valuesAK);

  Logger.log(sheetName + ' - Kolumny A-G + AK skopiowane. Uruchamianie theGreatBeautifulBondsCleanupAct...');
  const tCleanup = new Date();
  theGreatBeautifulBondsCleanupAct();
  Logger.log('[migracja] ' + sheetName + ' - w tym theGreatBeautifulBondsCleanupAct: '
    + ((new Date() - tCleanup) / 1000).toFixed(1) + ' s');

  // Po cleanup usuń tymczasowy ticker AK jeśli cleanup go nadpisał własnymi formułami
  // (jeśli _dodajObligacjeCore samo wypełnia AK, nie trzeba tego robić)

  Logger.log(sheetName + ' - Odbudowa zakończona.');
  return `${sheetName} - Kolumny A-G przeniesione, formuły odbudowane ${checkmark}`;
}

// ── MIGRACJA: DASHBOARD ──────────────────────────────────────
function migrujDashboard(sourceFile, targetFile, checkmark, cross) {
  const sheetName     = shDashboard;
  const targetSheet   = targetFile.getSheetByName(sheetName);
  const sourceSheet   = sourceFile.getSheetByName(sheetName);

  if (!targetSheet || !sourceSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza. Pominięto.');
    return sheetName + ' - ' + cross;
  }

  if (targetSheet.getRange("E19").getValue() !== "Gotówka" ||
      targetSheet.getRange("E20").getValue() !== "Waluty"  ||
      targetSheet.getRange("E29").getValue() !== "Inne") {
    Logger.log(sheetName + ' - Struktura docelowego Dashboardu niezgodna. Pominięto.');
    return sheetName + ' - Pominięto (niezgodna struktura)';
  }

  // Kopiuj wagi portfela H19:H29
  targetSheet.getRange("H19:H29").setValues(
    sourceSheet.getRange("H19:H29").getValues()
  );
  Logger.log(sheetName + ' - Skopiowano H19:H29.');

  // Kopiuj pola wyboru kont O32:O46 (15 kont) komórka po komórce - wartość spoza PRAWDA/FAŁSZ
  // (np. starsza wersja z mniejszą tabelą kont) zostawia ustawienie z szablonu
  const zakresKont = "O32:O46";
  const zrodloKont = sourceSheet.getRange(zakresKont).getValues();
  const celKont    = targetSheet.getRange(zakresKont).getValues();
  let skopiowaneKonta = 0;
  const scaloneKonta = zrodloKont.map((row, i) => {
    if (row[0] === true || row[0] === false) {
      skopiowaneKonta++;
      return [row[0]];
    }
    return celKont[i];
  });
  targetSheet.getRange(zakresKont).setValues(scaloneKonta);
  Logger.log(sheetName + ' - Skopiowano pola wyboru kont ' + zakresKont + ': '
    + skopiowaneKonta + ' z ' + zrodloKont.length + '.');

  return `${sheetName} - Zmigrowano wagi portfela oraz konfiguracje kont ${checkmark}`;
}

// ── MIGRACJA: MULTI-ASSET ────────────────────────────────────
function migrujMultiasset(sourceFile, targetFile, checkmark, cross) {
  const sheetName   = shMultiasset;
  const sourceSheet = sourceFile.getSheetByName(sheetName);
  const targetSheet = targetFile.getSheetByName(sheetName);

  if (!sourceSheet || !targetSheet) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza. Pominięto.');
    return sheetName + ' - ' + cross;
  }

  let lastRow = sourceSheet.getRange("A1:A").getValues()
                  .findIndex(row => row[0] === "");
  if (lastRow < 3) lastRow = sourceSheet.getLastRow();

  const sourceRange = sourceSheet.getRange("A2:M" + lastRow);
  const values      = sourceRange.getValues();
  const formulas    = sourceRange.getFormulas();

  // Jeden zapis: formuła, gdy komórka ją ma, inaczej wartość (setValues zapisuje "=..." jako formułę)
  const scalone = values.map((row, i) => row.map((cell, j) => formulas[i][j] || cell));
  targetSheet.getRange(2, 1, scalone.length, scalone[0].length).setValues(scalone);

  Logger.log(sheetName + ' - Dane skopiowane pomyślnie.');
  return `${sheetName} - Zmigrowano konfiguracje funduszy Multi-asset ${checkmark}`;
}

// ── WERSJA PLIKU ŹRÓDŁOWEGO ──────────────────────────────────
// Plik w wersji 2.1+ ma w Historia!R1 nagłówek "Źródło danych".
function czyZrodloWersji21(sourceFile) {
  const sh = sourceFile.getSheetByName(shHistoria);
  if (!sh || sh.getMaxColumns() < COL_HISTORIA_ZRODLO_DANYCH) return false;
  return sh.getRange(1, COL_HISTORIA_ZRODLO_DANYCH).getValue() === MIGRACJA_NAGLOWEK_ZRODLO_DANYCH;
}

// ── MIGRACJA: BENCHMARKI ─────────────────────────────────────
// Tylko kopia danych (bez przeliczania): cała zakładka "Benchmarki Obliczenia" - jej nagłówki niosą
// wybór i walutę własnych tickerów dla okienka wyboru - oraz tabela B8:F14, H3 i B15 zakładki Benchmarki.
function migrujBenchmarki(sourceFile, targetFile, zrodlo21, checkmark, cross) {
  const sheetName = shBencharki;
  if (!zrodlo21) {
    Logger.log(sheetName + ' - Plik źródłowy sprzed wersji 2.1. Pominięto.');
    return sheetName + ' - Pominięto, brak w pliku źródłowym (starsza wersja)';
  }

  const srcTabela = sourceFile.getSheetByName(shBencharki);
  const srcObl    = sourceFile.getSheetByName(shBencharkiObliczenia);
  const tgtTabela = targetFile.getSheetByName(shBencharki);
  const tgtObl    = targetFile.getSheetByName(shBencharkiObliczenia);
  if (!srcTabela || !srcObl || !tgtTabela || !tgtObl) {
    Logger.log(sheetName + ' - Nie znaleziono arkusza źródłowego lub docelowego.');
    return sheetName + ' - ' + cross;
  }
  if (srcObl.getLastRow() < 2) {
    Logger.log(sheetName + ' - Brak wygenerowanych benchmarków w pliku źródłowym. Pominięto.');
    return sheetName + ' - Pominięto (brak danych)';
  }

  const dane = srcObl.getRange(1, 1, srcObl.getLastRow(), srcObl.getLastColumn()).getValues();
  const wiersze = dane.length;
  const kolumny = dane[0].length;

  // Brakujące wiersze wstawiamy przed ostatnim wierszem siatki, czyli wewnątrz zakresów wykresów
  tgtObl.getRange(1, 1, tgtObl.getMaxRows(), tgtObl.getMaxColumns()).clearContent();
  if (tgtObl.getMaxColumns() < kolumny) {
    tgtObl.insertColumnsAfter(tgtObl.getMaxColumns(), kolumny - tgtObl.getMaxColumns());
  }
  const maxWierszy = tgtObl.getMaxRows();
  if (maxWierszy < wiersze) {
    if (maxWierszy > 1) tgtObl.insertRowsBefore(maxWierszy, wiersze - maxWierszy);
    else tgtObl.insertRowsAfter(maxWierszy, wiersze - maxWierszy);
  }
  tgtObl.getRange(1, 1, wiersze, kolumny).setValues(dane);
  _przytnijNadmiarArkusza(tgtObl, wiersze);

  // Tabela z checkboxami, data aktualizacji i komunikat o krótszej historii; czerwone nazwy z gwiazdką
  const srcZakres = srcTabela.getRange('B8:F14');
  const tgtZakres = tgtTabela.getRange('B8:F14');
  tgtZakres.setValues(srcZakres.getValues());
  tgtTabela.getRange('B8:B14').setFontColors(srcTabela.getRange('B8:B14').getFontColors());
  tgtTabela.getRange('H3').setValue(srcTabela.getRange('H3').getValue());
  tgtTabela.getRange('B15').setValue(srcTabela.getRange('B15').getValue());

  Logger.log(sheetName + ' - Skopiowano ' + shBencharkiObliczenia + ' (' + wiersze + ' wierszy) oraz tabelę B8:F14.');
  return `${sheetName} - Przeniesiono wybór benchmarków i ostatnie wyniki ${checkmark}`;
}

// ── MIGRACJA: HISTORIA - CENY ────────────────────────────────
// Kopia całej zakładki A:F (ręczne ceny i zebrane notowania) porcjami przez Sheets API, z kontrolą
// czasu. Ponowne uruchomienie dokańcza kopię od pierwszego brakującego wiersza.
// Zwraca { status, niedokonczone }.
function migrujHistorieCen(sourceFile, targetFile, startTime, checkmark, cross) {
  const sheetName = shHistoriaCeny;
  const srcSheet = sourceFile.getSheetByName(sheetName);
  if (!srcSheet) {
    Logger.log(sheetName + ' - Brak zakładki w pliku źródłowym. Pominięto.');
    return { status: sheetName + ' - Pominięto, brak w pliku źródłowym (starsza wersja)', niedokonczone: false };
  }
  const srcWierszy = srcSheet.getLastRow() - 1;
  if (srcWierszy < 1) {
    Logger.log(sheetName + ' - Zakładka źródłowa pusta. Pominięto.');
    return { status: sheetName + ' - Pominięto (brak danych)', niedokonczone: false };
  }

  const tgtSheet = _arkuszHistoriaCeny();
  const tgtWierszy = Math.max(0, tgtSheet.getLastRow() - 1);

  // Dokańczanie jest bezpieczne tylko, gdy docelowa zakładka to początek tej samej kopii
  if (tgtWierszy > 0 && !_historiaCenZgodnyPoczatek(sourceFile, srcSheet, tgtSheet, tgtWierszy, srcWierszy)) {
    Logger.log(sheetName + ' - Docelowa zakładka zawiera inne dane niż plik źródłowy. Pominięto.');
    return { status: sheetName + ' - Pominięto (docelowa zakładka zawiera już inne dane) ' + cross, niedokonczone: false };
  }
  if (tgtWierszy >= srcWierszy) {
    Logger.log(sheetName + ' - Wszystkie wiersze były już skopiowane.');
    return { status: `${sheetName} - Liczba zmigrowanych wierszy: ${srcWierszy} ${checkmark}`, niedokonczone: false };
  }

  if (tgtSheet.getMaxColumns() < 6) tgtSheet.insertColumnsAfter(tgtSheet.getMaxColumns(), 6 - tgtSheet.getMaxColumns());
  const nazwaA1 = "'" + String(sheetName).replace(/'/g, "''") + "'";
  const idZrodla = sourceFile.getId();
  const idCelu = targetFile.getId();

  let skopiowano = tgtWierszy;
  let ostatniaPorcjaMs = 0;
  while (skopiowano < srcWierszy) {
    // Kolejna porcja tylko, gdy zmieści się przed limitem (z zapasem na czas poprzedniej porcji)
    if (new Date() - startTime + 2 * ostatniaPorcjaMs > MIGRACJA_LIMIT_KOPII_CEN_MS) break;
    const t0 = new Date();
    const od = skopiowano + 2; // wiersz arkusza
    const ile = Math.min(HISTORIA_ZAPIS_CHUNK, srcWierszy - skopiowano);
    const doWiersza = od + ile - 1;

    const odczyt = Sheets.Spreadsheets.Values.get(idZrodla, nazwaA1 + '!A' + od + ':F' + doWiersza,
      { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
    const porcja = _wierszeHistoriiCenZOdczytu(odczyt.values || [], ile);

    // Sheets API nie rozszerza siatki samo
    if (tgtSheet.getMaxRows() < doWiersza) {
      tgtSheet.insertRowsAfter(tgtSheet.getMaxRows(), doWiersza - tgtSheet.getMaxRows());
      SpreadsheetApp.flush();
    }
    // RAW: tekst zostaje tekstem (data YYYY-MM-DD, wpis zaczynający się od "="), liczby liczbami
    Sheets.Spreadsheets.Values.update({ values: porcja }, idCelu, nazwaA1 + '!A' + od,
      { valueInputOption: 'RAW' });

    skopiowano += ile;
    ostatniaPorcjaMs = new Date() - t0;
  }

  const niedokonczone = skopiowano < srcWierszy;
  if (!niedokonczone) {
    if (FORMATOWANIE_JAKOSCI_W_SKRYPCIE) _ustawFormatowanieJakosci(tgtSheet, 6, srcWierszy + 1);
    _przytnijNadmiarArkusza(tgtSheet, srcWierszy + 1, 6);
  }
  Logger.log(sheetName + ' - Skopiowano wiersze ' + (tgtWierszy + 1) + '-' + skopiowano + ' z ' + srcWierszy
    + (niedokonczone ? ' - przerwano przed limitem czasu.' : '.'));
  return {
    status: niedokonczone
      ? `${sheetName} - Skopiowano ${skopiowano} z ${srcWierszy} wierszy, kopia niedokończona ${cross}`
      : `${sheetName} - Liczba zmigrowanych wierszy: ${srcWierszy} ${checkmark}`,
    niedokonczone: niedokonczone
  };
}

// Pierwszy i ostatni skopiowany wiersz (Ticker, Data) muszą zgadzać się ze źródłem na tych samych pozycjach.
function _historiaCenZgodnyPoczatek(sourceFile, srcSheet, tgtSheet, tgtWierszy, srcWierszy) {
  if (tgtWierszy > srcWierszy) return false;
  const klucz = (sh, wiersz) => {
    const v = sh.getRange(wiersz, 1, 1, 2).getValues()[0];
    return String(v[0]).trim() + '|' + _dataDoISO(v[1]);
  };
  return klucz(srcSheet, 2) === klucz(tgtSheet, 2)
    && klucz(srcSheet, tgtWierszy + 1) === klucz(tgtSheet, tgtWierszy + 1);
}

// Odczyt Sheets API pomija puste komórki na końcu wiersza i puste wiersze na końcu zakresu -
// uzupełniamy do 6 kolumn i oczekiwanej liczby wierszy. Data zapisana jako liczba wraca jako tekst YYYY-MM-DD.
function _wierszeHistoriiCenZOdczytu(wartosci, ile) {
  const wynik = [];
  for (let i = 0; i < ile; i++) {
    const w = (wartosci[i] || []).slice(0, 6);
    while (w.length < 6) w.push('');
    if (typeof w[1] === 'number') {
      const d = new Date(Math.round((w[1] - 25569) * 86400000)); // numer seryjny arkusza -> UTC
      w[1] = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    }
    wynik.push(w);
  }
  return wynik;
}


// ── HELPER: wyodrębnij ID z URL ──────────────────────────────
function extractFileIdFromUrl(url) {
  const match = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)\//.exec(url);
  return match ? match[1] : null;
}


// ── HELPER: utwórz triggery ─────────────────────────────────
function createDailyTrigger() {
  const functionsToCheck = ['masterDaily', 'historiaBackup', 'inflacja'];
  const triggers = ScriptApp.getProjectTriggers();
  const status   = { masterDaily: false, historiaBackup: false, inflacja: false };

  const anyExists = functionsToCheck.some(fn =>
    triggers.some(t => t.getHandlerFunction() === fn)
  );

  if (anyExists) {
    Logger.log('Przynajmniej jedna reguła już istnieje. Nie tworzę nowych reguł.');
    return status;
  }

  const startHour = 17;
  const endHour   = 21;
  const randomHour = Math.floor(Math.random() * (endHour - startHour + 1)) + startHour;

  ScriptApp.newTrigger('masterDaily').timeBased().everyDays(1).atHour(randomHour).create();
  status.masterDaily = true;

  ScriptApp.newTrigger('historiaBackup').timeBased().everyDays(1).atHour(randomHour + 2).create();
  status.historiaBackup = true;

  const days = [
    ScriptApp.WeekDay.SUNDAY, ScriptApp.WeekDay.MONDAY, ScriptApp.WeekDay.TUESDAY,
    ScriptApp.WeekDay.WEDNESDAY, ScriptApp.WeekDay.THURSDAY,
    ScriptApp.WeekDay.FRIDAY, ScriptApp.WeekDay.SATURDAY
  ];
  const randomDay  = days[Math.floor(Math.random() * days.length)];
  const randomHourInflacja = Math.floor(Math.random() * 24);

  ScriptApp.newTrigger('inflacja').timeBased().everyWeeks(1)
    .onWeekDay(randomDay).atHour(randomHourInflacja).create();
  status.inflacja = true;

  Logger.log(status);
  return status;
}