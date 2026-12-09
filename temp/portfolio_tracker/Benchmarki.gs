//@OnlyCurrentDoc
/**
 * ================================================================================
 * SYSTEM BENCHMARKÓW PORTFELA INWESTYCYJNEGO
 * ================================================================================
 *
 * OPIS:
 * System automatycznie pobiera notowania benchmarków i kursy walut do zakładki
 * "Historia - ceny" (wspólnej z Historia estymacja) i oblicza
 * hipotetyczną wartość portfela, gdyby środki były zainwestowane w różne
 * indeksy zamiast w rzeczywiste aktywa. Pozwala porównać wyniki własnego
 * portfela z passive investing w indeksy giełdowe i inflację (CPI).
 *
 * ================================================================================
 * KONFIGURACJA BENCHMARKÓW:
 * ================================================================================
 *
 * ZESTAW DOMYŚLNY:
 * 1. CPI (inflacja) - obliczana zawsze, z zakładki "Inflacja"
 * 2. LON:ACWI (GBP) – ETF na globalny indeks akcji MSCI ACWI.
 * 3. LON:CSPX (USD) – iShares Core S&P 500 UCITS ETF USD (Acc)
 * 4. AMS:V80A (EUR) – Vanguard LifeStrategy 80% Equity UCITS ETF (Acc)
 * 5. EDO (PLN) – obligacje skarbowe detaliczne 10-letnie, wyceniane z danych MF
 * 6. 60% LON:ACWI + 40% EDO – benchmark portfelowy
 * Zestaw wybiera użytkownik w okienku (menu / przycisk "Wygeneruj benchmarki"); wybór zapisuje się
 * w tabeli zakładki Benchmarki (B10:B14). Powyższa lista to zestaw domyślny (BENCHMARK_CONFIG).
 *
 * BENCHMARK PORTFELOWY (typ: "PORTFEL"): dwa inne wybrane benchmarki w stałej proporcji, z codziennym
 * rebalansingiem. Nazwa w tabeli, np. "60% LON:ACWI + 40% EDO", jest też zapisem składników i wag.
 *
 * BENCHMARK EDO (wpis z typ: "EDO"):
 * - każda wpłata kupuje ułamkową liczbę obligacji po 100 zł z serii miesiąca wpłaty,
 * - wypłata sprzedaje pakiety według FIFO po bieżącej wartości,
 * - w dniu wykupu (po 10 latach) cała wartość pakietu przechodzi w serię z miesiąca wykupu,
 * - bez podatku i opłaty za przedterminowy wykup; wycena silnikiem z ObligacjeWycena.js,
 * - notowania EDO nie są zapisywane w "Historia - ceny".
 *
 * UWAGA: Benchmarki w USD, EUR lub GBP są automatycznie przeliczane do PLN
 * przy użyciu kursu NBP z danego dnia.
 *
 * ŹRÓDŁA NOTOWAŃ:
 * - tickery WSE: (indeksy GPW) - stockwatch.pl, zapasowo BiznesRadar, na końcu Yahoo,
 * - pozostałe tickery - Yahoo,
 * - kursy walut - NBP (pobierzKursyNBP() z Historia_estymacja.js).
 * Wpis użytkownika w "Historia - ceny" ma pierwszeństwo i nie jest nadpisywany.
 *
 * ================================================================================
 * MECHANIZM DZIAŁANIA I ZAŁOŻENIA:
 * ================================================================================
 *
 * GŁÓWNE ZAŁOŻENIA:
 * - Wszystkie wpłaty/wypłaty inwestowane natychmiast (brak kosztów transakcyjnych)
 * - Reinwestycja dywidend (dla indeksów Total Return)
 * - Inflacja miesięczna rozłożona równomiernie na dni miesiąca
 * - Maksymalnie 5 benchmarków jednocześnie (limit układu zakładki Benchmarki)
 *
 * ================================================================================
 */


// Stałe konfiguracyjne
const MAX_BENCHMARKS = 5;
const PRICE_CHANGE_THRESHOLD = 0.5; // 50% zmiana = anomalia
const GOOGLE_FINANCE_DELAY_MS = 5000;
const DATE_BUFFER_DAYS = 7;
// Etykieta źródła notowań indeksów GPW ze stockwatch.pl w "Historia - ceny".
const BENCHMARKI_ZRODLO_STOCKWATCH = 'Stockwatch';
// Limit czasu na zapasowe stronicowanie BiznesRadar w jednym uruchomieniu.
const BENCHMARKI_LIMIT_POBIERANIA_MS = 4 * 60 * 1000;
// Pierwszy dzień sprzedaży EDO (seria EDO1014); wcześniejsze wpłaty czekają jako gotówka.
const BENCHMARKI_EDO_START = '2004-10-01';


/**
 * KONFIGURACJA BENCHMARKÓW - zestaw domyślny
 * Używany, gdy w tabeli zakładki Benchmarki (B10:B14) nie ma jeszcze wybranych benchmarków,
 * oraz po kliknięciu "Przywróć domyślne" w okienku wyboru.
 * typ: "EDO" - obligacje EDO; typ: "PORTFEL" - benchmark portfelowy z dwóch innych benchmarków.
 */
const BENCHMARK_CONFIG = [
  { ticker: "LON:ACWI",     waluta: "GBP" },   // MSCI ACWI
  { ticker: "LON:CSPX",     waluta: "USD" },   // SP500
  { ticker: "AMS:V80A",     waluta: "EUR" },   // Vanguard V80A
  { ticker: "EDO",          waluta: "PLN", typ: "EDO" },   // obligacje detaliczne EDO (wycena z danych MF)
  { ticker: "60% LON:ACWI + 40% EDO", waluta: "PLN", typ: "PORTFEL",
    skladniki: [{ ticker: "LON:ACWI", waga: 60 }, { ticker: "EDO", waga: 40 }] }
];

// Katalog gotowych benchmarków w okienku wyboru (źródła sprawdzone: Yahoo, stockwatch.pl).
const BENCHMARKI_KATALOG = [
  { ticker: "LON:ACWI",     waluta: "GBP", opis: "MSCI ACWI - akcje całego świata" },
  { ticker: "LON:CSPX",     waluta: "USD", opis: "S&P 500 - akcje USA" },
  { ticker: "LON:IWDA",     waluta: "USD", opis: "MSCI World - akcje krajów rozwiniętych" },
  { ticker: "LON:EIMI",     waluta: "USD", opis: "MSCI EM IMI - akcje rynków wschodzących" },
  { ticker: "AMS:V80A",     waluta: "EUR", opis: "Vanguard LifeStrategy 80% akcji (od 2021)" },
  { ticker: "AMS:V60A",     waluta: "EUR", opis: "Vanguard LifeStrategy 60% akcji (od 2021)" },
  { ticker: "AMS:V40A",     waluta: "EUR", opis: "Vanguard LifeStrategy 40% akcji (od 2021)" },
  { ticker: "WSE:WIG",      waluta: "PLN", opis: "WIG - szeroki rynek GPW" },
  { ticker: "WSE:WIG20TR",  waluta: "PLN", opis: "WIG20TR - duże spółki GPW z dywidendami" },
  { ticker: "WSE:MWIG40TR", waluta: "PLN", opis: "mWIG40TR - średnie spółki GPW z dywidendami" },
  { ticker: "WSE:SWIG80TR", waluta: "PLN", opis: "sWIG80TR - małe spółki GPW z dywidendami" },
  { ticker: "EDO",          waluta: "PLN", typ: "EDO", opis: "Obligacje skarbowe EDO (10-letnie, inflacyjne)" }
];

// Waluty do wyboru dla własnego tickera (kursy NBP, tabela A).
const BENCHMARKI_WALUTY = ["PLN", "USD", "EUR", "GBP", "CHF", "JPY", "CAD", "AUD", "SEK", "NOK", "DKK", "CZK", "HUF"];


// FUNKCJA GŁÓWNA - menu "Wygeneruj benchmarki" i przycisk na zakładce Benchmarki.
// Otwiera okienko wyboru benchmarków; przeliczenie uruchamia okienko (uruchomBenchmarkiZPanelu).
function updateBenchmarks() {
  // Oba procesy zapisują "Historia - ceny", więc benchmarki czekają na koniec przeliczenia historii.
  const blokada = _benchmarkiBlokadaHistoriiEstymacji();
  if (blokada) {
    Logger.log(`Benchmarki: nie uruchomiono - ${blokada}`);
    SpreadsheetApp.getUi().alert(blokada);
    return;
  }

  const szablon = HtmlService.createTemplateFromFile('Benchmarki_modal_FE');
  SpreadsheetApp.getUi().showModalDialog(
    szablon.evaluate().setWidth(620).setHeight(600),
    'Benchmarki - wybór'
  );
}


// Dane startowe okienka: bieżący wybór (z tabeli zakładki albo domyślny), zestaw domyślny, katalog, waluty.
function pobierzDaneOknaBenchmarkow() {
  const zArkusza = _benchmarkiKonfiguracjaZArkusza();
  return {
    wybor: zArkusza.length > 0 ? zArkusza : BENCHMARK_CONFIG,
    domyslne: BENCHMARK_CONFIG,
    katalog: BENCHMARKI_KATALOG,
    waluty: BENCHMARKI_WALUTY,
    maxBenchmarkow: MAX_BENCHMARKS
  };
}


// Wejście okienka: blokada, walidacja wyboru i pełne przeliczenie. Wybór zapisuje się w tabeli
// zakładki razem z wynikami, więc po błędzie zostaje poprzedni zestaw.
function uruchomBenchmarkiZPanelu(wybor) {
  const blokada = _benchmarkiBlokadaHistoriiEstymacji();
  if (blokada) {
    Logger.log(`Benchmarki: nie uruchomiono - ${blokada}`);
    return { status: 'blokada', komunikat: blokada };
  }

  let konfiguracja;
  try {
    konfiguracja = _benchmarkiKonfiguracjaZWyboru(wybor);
  } catch (e) {
    return { status: 'blad', komunikat: e.message };
  }

  try {
    _przeliczBenchmarki(konfiguracja);
  } catch (e) {
    return {
      status: 'blad',
      komunikat: `Błąd aktualizacji benchmarków: ${e.message} Wybór benchmarków nie został zapisany - `
        + `po ponownym otwarciu okienko pokaże poprzedni zestaw.`
    };
  }
  return { status: 'ok', komunikat: 'Benchmarki przeliczone. Wyniki są w tabeli i na wykresie zakładki Benchmarki.' };
}


// Pełne przeliczenie dla podanej konfiguracji: pobranie notowań, symulacja, tabela i wykres.
function _przeliczBenchmarki(konfiguracja) {
  Logger.log("=== START: Aktualizacja benchmarków ===");
  Logger.log(`Benchmarki: ${konfiguracja.map(c => c.ticker).join(' | ')}`);

  try {
    validateBenchmarkConfig(konfiguracja);

    Logger.log(`Krok 1: Pobieranie notowań i kursów do '${shHistoriaCeny}'...`);
    refreshBenchmarkData(konfiguracja);

    Logger.log("Krok 2: Przetwarzanie danych benchmarków...");
    fillBenchmarkData(konfiguracja);

    Logger.log("Krok 3: Aktualizacja zakładki Benchmarki...");
    updateBenchmarkDashboardValues();

    Logger.log("=== KONIEC: Benchmarki zaktualizowane ===");
  } catch (error) {
    Logger.log(`BŁĄD: ${error.message}`);
    throw error;
  }
}


// Bieżący wybór odczytany z tabeli zakładki Benchmarki (B10:B14) - nazwy benchmarków w kolejności slotów.
// Waluta własnego tickera pochodzi z nagłówka bloku szczegółowego "Benchmarki Obliczenia"
// ("TICKER Wartość (WAL)"). Pusta tabela = pusta lista (okienko pokaże zestaw domyślny).
function _benchmarkiKonfiguracjaZArkusza() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shTabela = ss.getSheetByName(shBencharki);
  if (!shTabela) return [];

  const nazwy = shTabela
    .getRange(BENCH_UI_CONFIG.tableStartRow + 3, BENCH_UI_CONFIG.tableStartCol, MAX_BENCHMARKS, 1)
    .getValues()
    .map(r => String(r[0] || '').trim().replace(/\*+$/, '').trim())
    .filter(n => n !== '');
  if (nazwy.length === 0) return [];

  const walutyZNaglowkow = {};
  const shObl = ss.getSheetByName(shBencharkiObliczenia);
  if (shObl && shObl.getLastColumn() > 0) {
    shObl.getRange(1, 1, 1, shObl.getLastColumn()).getValues()[0].forEach(n => {
      const m = String(n || '').match(/^(.+) Wartość \(([A-Z]{3})\)$/);
      if (m) walutyZNaglowkow[m[1].trim().toUpperCase()] = m[2];
    });
  }

  return nazwy.map(nazwa => {
    const portfel = _benchmarkiParsujPortfel(nazwa);
    if (portfel) return portfel;
    const ticker = nazwa.toUpperCase();
    const zKatalogu = BENCHMARKI_KATALOG.find(k => k.ticker === ticker);
    if (zKatalogu) {
      return zKatalogu.typ ? { ticker: ticker, waluta: zKatalogu.waluta, typ: zKatalogu.typ }
                           : { ticker: ticker, waluta: zKatalogu.waluta };
    }
    return { ticker: ticker, waluta: walutyZNaglowkow[ticker] || '' };
  });
}


// Nazwa benchmarku portfelowego "60% LON:ACWI + 40% EDO" -> konfiguracja; null dla innych nazw.
function _benchmarkiParsujPortfel(nazwa) {
  const m = String(nazwa).match(/^(\d{1,3})% (.+?) \+ (\d{1,3})% (.+)$/);
  if (!m) return null;
  return {
    ticker: _benchmarkiNazwaPortfela(m[2], Number(m[1]), m[4]),
    waluta: 'PLN',
    typ: 'PORTFEL',
    skladniki: [
      { ticker: m[2].trim().toUpperCase(), waga: Number(m[1]) },
      { ticker: m[4].trim().toUpperCase(), waga: Number(m[3]) }
    ]
  };
}


// Nazwa benchmarku portfelowego - jednocześnie etykieta w tabeli i zapis składników z wagami.
function _benchmarkiNazwaPortfela(ticker1, waga1, ticker2) {
  return `${waga1}% ${String(ticker1).trim().toUpperCase()} + ${100 - waga1}% ${String(ticker2).trim().toUpperCase()}`;
}


// Wybór z okienka -> konfiguracja przeliczenia. Puste sloty są pomijane (kolejne przesuwają się w górę).
// Rzuca błąd z komunikatem dla użytkownika, gdy wybór jest niepoprawny.
function _benchmarkiKonfiguracjaZWyboru(wybor) {
  const sloty = (wybor || []).filter(s => s && s.typ);
  if (sloty.length === 0) throw new Error('Wybierz co najmniej jeden benchmark.');
  if (sloty.length > MAX_BENCHMARKS) throw new Error(`Można wybrać najwyżej ${MAX_BENCHMARKS} benchmarków.`);

  const konfiguracja = [];
  const tickery = {};
  const portfele = [];

  sloty.forEach((s, i) => {
    const nr = i + 1;
    if (s.typ === 'PORTFEL') {
      portfele.push(s);
      konfiguracja.push(null);
      return;
    }
    const ticker = String(s.ticker || '').trim().toUpperCase();
    if (!ticker) throw new Error(`Benchmark ${nr}: wpisz ticker.`);
    if (/[%+*]/.test(ticker)) throw new Error(`Benchmark ${nr}: ticker „${ticker}" zawiera niedozwolony znak (%, + albo *).`);
    if (tickery[ticker]) throw new Error(`Benchmark „${ticker}" wybrano dwa razy.`);
    tickery[ticker] = true;

    const zKatalogu = BENCHMARKI_KATALOG.find(k => k.ticker === ticker);
    if (s.typ === 'KATALOG') {
      if (!zKatalogu) throw new Error(`Benchmark ${nr}: „${ticker}" nie występuje w katalogu.`);
      konfiguracja.push(zKatalogu.typ ? { ticker: ticker, waluta: zKatalogu.waluta, typ: zKatalogu.typ }
                                      : { ticker: ticker, waluta: zKatalogu.waluta });
      return;
    }
    if (ticker === 'EDO') throw new Error(`Benchmark ${nr}: obligacje EDO wybierz z listy gotowych benchmarków.`);
    const waluta = String(s.waluta || '').trim().toUpperCase();
    if (BENCHMARKI_WALUTY.indexOf(waluta) === -1) throw new Error(`Benchmark ${nr} („${ticker}"): wybierz walutę notowań.`);
    konfiguracja.push({ ticker: ticker, waluta: waluta });
  });

  if (portfele.length > 1) throw new Error('Benchmark portfelowy może być tylko jeden.');

  // Benchmark portfelowy: dwa różne składniki spośród pozostałych wybranych benchmarków.
  sloty.forEach((s, i) => {
    if (s.typ !== 'PORTFEL') return;
    const t1 = String(s.skladnik1 || '').trim().toUpperCase();
    const t2 = String(s.skladnik2 || '').trim().toUpperCase();
    const waga1 = Math.round(Number(s.waga1));
    if (!t1 || !t2) throw new Error('Benchmark portfelowy: wybierz oba składniki.');
    if (t1 === t2) throw new Error('Benchmark portfelowy: składniki muszą być różne.');
    if (!tickery[t1] || !tickery[t2]) throw new Error('Benchmark portfelowy: składniki muszą być wybrane jako osobne benchmarki.');
    if (!(waga1 > 0 && waga1 < 100)) throw new Error('Benchmark portfelowy: oba składniki muszą mieć udział większy od 0%.');
    konfiguracja[i] = {
      ticker: _benchmarkiNazwaPortfela(t1, waga1, t2),
      waluta: 'PLN',
      typ: 'PORTFEL',
      skladniki: [{ ticker: t1, waga: waga1 }, { ticker: t2, waga: 100 - waga1 }]
    };
  });

  return konfiguracja;
}


// Funkcja walidująca cenę (wykrywanie anomalii)
function validatePrice(ticker, date, currentPrice, previousPrice) {
  if (!previousPrice || !currentPrice) {
    return currentPrice;
  }

  currentPrice = parseFloat(currentPrice);
  previousPrice = parseFloat(previousPrice);

  if (isNaN(currentPrice) || isNaN(previousPrice)) {
    Logger.log(`BŁĄD: Nieprawidłowa cena dla ${ticker} ${date}`);
    return previousPrice;
  }

  let correctedPrice = currentPrice;
  const changePercent = Math.abs((currentPrice - previousPrice) / previousPrice);

  if (changePercent > PRICE_CHANGE_THRESHOLD) {
    Logger.log(`ANOMALIA wykryta: ${ticker} ${date}, zmiana ${(changePercent*100).toFixed(1)}%`);
    Logger.log(`  Cena poprzednia: ${previousPrice}, aktualna: ${currentPrice}`);

    if (currentPrice > previousPrice * 50) {
      correctedPrice = currentPrice / 100;
      Logger.log(`  Korekcja: ÷100, nowa cena: ${correctedPrice}`);
    } else if (currentPrice < previousPrice / 50) {
      correctedPrice = currentPrice * 100;
      Logger.log(`  Korekcja: ×100, nowa cena: ${correctedPrice}`);
    } else {
      correctedPrice = previousPrice;
      Logger.log(`  Korekcja: użyj poprzedniej wartości: ${correctedPrice}`);
    }
  }

  return correctedPrice;
}


// Pobiera notowania benchmarków i kursy NBP do "Historia - ceny" dla zakresu od pierwszej wpłaty
// (minus DATE_BUFFER_DAYS) do dziś. Yahoo i stockwatch zwracają cały zakres jednym zapytaniem, więc
// pobieramy go w całości przy każdym uruchomieniu; zapis różnicowy zmienia tylko inne wartości.
// Wpisów użytkownika nie nadpisujemy.
function refreshBenchmarkData(konfiguracja) {
  const lista = konfiguracja || BENCHMARK_CONFIG;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetTransakcje = ss.getSheetByName(shTransakcje);

  if (!sheetTransakcje) {
    throw new Error(`Brak wymaganej zakładki: '${shTransakcje}'`);
  }

  // Pierwsza wpłata
  const dataTransakcje = sheetTransakcje.getDataRange().getValues();
  const firstDepositDate = _benchmarkiPierwszaWplata(dataTransakcje);

  if (!firstDepositDate) {
    throw new Error(`Nie znaleziono żadnej transakcji 'Wpłata środków' w zakładce '${shTransakcje}'`);
  }

  const startDate = new Date(firstDepositDate);
  startDate.setDate(startDate.getDate() - DATE_BUFFER_DAYS);
  const startStr = _isoZDaty(startDate);
  const endStr = _isoZDaty(new Date());
  Logger.log(`Zakres notowań benchmarków: ${startStr} → ${endStr}`);

  // Unikalne waluty
  const walutySet = new Set();
  lista.forEach(config => config.waluta !== "PLN" && walutySet.add(config.waluta));
  const walutyArray = Array.from(walutySet).sort();

  // Kursy NBP - pobierzKursyNBP() sam sprawdza pokrycie w "Historia - ceny" i zapisuje brakujące dni.
  if (walutyArray.length > 0) {
    const zakresy = {};
    walutyArray.forEach(waluta => zakresy[waluta] = [{ start: startStr, end: endStr }]);
    pobierzKursyNBP(zakresy, null, null, true);
  }

  // Ta sama mapa, którą przed chwilą uzupełnił kolektor NBP (wspólna w obrębie wykonania).
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  const startMs = Date.now();
  let zapytania = 0;

  const activeTickers = lista.slice(0, MAX_BENCHMARKS);
  activeTickers.forEach(config => {
    // Benchmarki z typem (EDO) są wyceniane w symulacji, bez notowań.
    if (config.typ) return;
    zapytania += _benchmarkiPobierzNotowania(config, startStr, endStr, mapa, startMs);
  });

  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
  }

  Logger.log(`GOTOWE: ${walutyArray.length} walut + ${activeTickers.length} benchmarków (zapytań o notowania: ${zapytania})`);
}


// Najwcześniejsza "Wpłata środków" w Transakcjach, niezależnie od kolejności wierszy; null, gdy brak.
function _benchmarkiPierwszaWplata(dataTransakcje) {
  let najwczesniejsza = null;
  for (let i = 1; i < dataTransakcje.length; i++) {
    if (dataTransakcje[i][COL_TRANSAKCJE.RODZAJ] !== "Wpłata środków") continue;
    const data = new Date(dataTransakcje[i][COL_TRANSAKCJE.DATA]);
    if (isNaN(data.getTime())) continue;
    if (!najwczesniejsza || data < najwczesniejsza) najwczesniejsza = data;
  }
  return najwczesniejsza;
}


// Komunikat, gdy trwa przeliczenie z panelu Historia estymacja albo jego dokańczanie w tle;
// '' gdy nic nie blokuje. Oba znaczniki, bo między ogniwami łańcucha znacznik panelu bywa skasowany.
function _benchmarkiBlokadaHistoriiEstymacji() {
  if (_wczytajKontynuacje() || _czyPrzeliczenieHistoriiWToku()) {
    return `Trwa przeliczanie historii (Historia estymacja). Benchmarki zapisują dane do tej samej `
      + `zakładki „${shHistoriaCeny}", więc nie mogą działać w tym samym czasie.\n\n`
      + `Uruchom benchmarki ponownie, gdy przeliczanie historii się zakończy.`;
  }
  return '';
}


// Pobiera notowania jednego benchmarku do mapy "Historia - ceny". Tickery WSE: (indeksy GPW):
// stockwatch.pl → BiznesRadar → Yahoo; pozostałe: Yahoo. Zwraca liczbę wysłanych zapytań.
function _benchmarkiPobierzNotowania(config, startStr, endStr, mapa, startMs) {
  const ticker = String(config.ticker).trim().toUpperCase();
  const waluta = String(config.waluta).trim().toUpperCase();
  const dwukropek = ticker.indexOf(':');
  const gielda = dwukropek !== -1 ? ticker.slice(0, dwukropek) : '';
  const symbol = dwukropek !== -1 ? ticker.slice(dwukropek + 1) : ticker;
  let zapytania = 0;
  let wynik;

  if (gielda === 'WSE') {
    const sw = _pobierzHistorieStockwatchCatalyst(symbol);
    zapytania++;
    wynik = _benchmarkiWpiszNotowania(mapa, ticker, waluta, sw.notowania || {}, startStr, endStr,
      BENCHMARKI_ZRODLO_STOCKWATCH);
    if (wynik.wZakresie > 0) {
      _benchmarkiLogNotowan(ticker, 'stockwatch.pl', wynik);
      return zapytania;
    }

    const br = _benchmarkiPobierzBiznesRadar(ticker, symbol, startStr, mapa, startMs);
    zapytania += br.zapytania;
    wynik = _benchmarkiWpiszNotowania(mapa, ticker, waluta, br.notowania, startStr, endStr, 'BiznesRadar');
    if (wynik.wZakresie > 0) {
      _benchmarkiLogNotowan(ticker, 'BiznesRadar', wynik);
      return zapytania;
    }
  }

  const dane = pobierzHistorieYahooZakres(ticker, startStr, endStr, buildYahooSymbol(ticker));
  zapytania++;
  const notowania = {};
  Object.keys(dane).forEach(d => notowania[d] = _zaokraglNotowanieYahoo(dane[d], false));
  wynik = _benchmarkiWpiszNotowania(mapa, ticker, waluta, notowania, startStr, endStr, 'Yahoo');
  _benchmarkiLogNotowan(ticker, 'Yahoo', wynik);
  return zapytania;
}


// Wpisuje notowania z zakresu dat do mapy "Historia - ceny". Nie rusza wpisów użytkownika ani
// wpisów w innej walucie (należą do tickera z portfela zapisanego w innej walucie).
function _benchmarkiWpiszNotowania(mapa, ticker, waluta, notowania, startStr, endStr, zrodlo) {
  const wynik = { wZakresie: 0, nowe: 0, innaWaluta: 0, od: '', do: '' };
  Object.keys(notowania).forEach(d => {
    if (d < startStr || d > endStr) return;
    const kurs = Number(notowania[d]);
    if (!isFinite(kurs) || kurs <= 0) return;
    wynik.wZakresie++;
    if (!wynik.od || d < wynik.od) wynik.od = d;
    if (!wynik.do || d > wynik.do) wynik.do = d;

    const k = ticker + '|' + d;
    const stary = mapa[k];
    if (_czyWpisUzytkownika(stary)) return;
    if (stary && stary.waluta !== waluta) { wynik.innaWaluta++; return; }
    if (!stary) wynik.nowe++;
    mapa[k] = { kurs: kurs, waluta: waluta, zrodlo: zrodlo, jakosc: JAKOSC_WYSOKA };
  });
  return wynik;
}


function _benchmarkiLogNotowan(ticker, zrodlo, wynik) {
  if (wynik.wZakresie === 0) {
    Logger.log(`UWAGA: ${ticker} - brak notowań z żadnego źródła w potrzebnym zakresie.`);
    return;
  }
  Logger.log(`${ticker}: ${zrodlo} - ${wynik.wZakresie} notowań (${wynik.od} → ${wynik.do}), nowych ${wynik.nowe}`
    + (wynik.innaWaluta > 0 ? `, pominięto ${wynik.innaWaluta} istniejących wpisów w innej walucie` : '') + '.');
}


// Zapasowe źródło indeksów GPW: stronicowane notowania BiznesRadar. Pobiera tylko ogon - od
// najnowszego notowania tickera w cache'u; bez notowań w cache'u od początku zakresu.
function _benchmarkiPobierzBiznesRadar(ticker, symbol, startStr, mapa, startMs) {
  const props = PropertiesService.getScriptProperties();
  const notowania = {};
  if (props.getProperty('br_status') === '0') {
    Logger.log(`${ticker}: BiznesRadar oznaczony jako niedostępny - pomijam.`);
    return { notowania: notowania, zapytania: 0 };
  }

  // Mapę zmieniły wcześniejsze benchmarki, więc indeks pokrycia trzeba przebudować.
  _odswiezIndeksCache(mapa);
  const najnowsza = _najnowszaWCacheDlaTickera(mapa, ticker);
  const dolna = (najnowsza && najnowsza > startStr) ? najnowsza : startStr;
  const symbolBR = _benchmarkiSymbolBiznesRadar(symbol);

  let strona = 1, maxStrona = AKCJE_MAX_STRON, zapytania = 0;
  while (strona <= maxStrona && strona <= AKCJE_MAX_STRON) {
    if (Date.now() - startMs > BENCHMARKI_LIMIT_POBIERANIA_MS) {
      Logger.log(`${ticker}: BiznesRadar - przerwano na stronie ${strona} (limit czasu).`);
      break;
    }
    const url = 'https://www.biznesradar.pl/notowania-historyczne/'
      + encodeURIComponent(symbolBR) + (strona > 1 ? ',' + strona : '');
    const wynik = _pobierzStroneCatalyst(url, symbolBR);
    zapytania++;
    if (wynik.notFound) break;
    if (!wynik.ok) { _tfiZlicznBlad(props); break; }
    if (wynik.maxStrona) maxStrona = wynik.maxStrona;

    let najstarszaNaStronie = '';
    wynik.rows.forEach(w => {
      najstarszaNaStronie = w.data;   // wiersze malejąco - ostatni jest najstarszy
      if (notowania[w.data] === undefined) notowania[w.data] = w.kursProc;
    });
    if (wynik.rows.length === 0 || (najstarszaNaStronie && najstarszaNaStronie <= dolna)) break;
    strona++;
  }
  return { notowania: notowania, zapytania: zapytania };
}


// BiznesRadar rozróżnia wielkość liter: indeksy sWIG80 i mWIG40 (także wersje TR) zaczynają się małą literą.
function _benchmarkiSymbolBiznesRadar(symbol) {
  const s = String(symbol);
  return /^[SM]WIG/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}


function fillBenchmarkData(konfiguracja) {
  const lista = konfiguracja || BENCHMARK_CONFIG;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetTransakcje = ss.getSheetByName(shTransakcje);
  const sheetInflacja = ss.getSheetByName(shInflacja);
  const sheetBenchmark = ss.getSheetByName(shBencharkiObliczenia);
  const sheetHistoria = ss.getSheetByName(shHistoria);

  if (!sheetTransakcje || !sheetInflacja || !sheetBenchmark || !sheetHistoria) {
    throw new Error(
      `Brak wymaganych zakładek: ${shTransakcje}, ${shInflacja}, ${shBencharkiObliczenia}, ${shHistoria}`
    );
  }

  // 1. Pierwsza wpłata
  const dataTransakcje = sheetTransakcje.getDataRange().getValues();
  const firstDepositDate = _benchmarkiPierwszaWplata(dataTransakcje);

  if (!firstDepositDate) {
    throw new Error(`Nie znaleziono 'Wpłata środków' w zakładce '${shTransakcje}'`);
  }

  // 2. Mapa transakcji
  const transakcjeMap = {};

  for (let i = 1; i < dataTransakcje.length; i++) {
    const dataTransakcji = dataTransakcje[i][COL_TRANSAKCJE.DATA];
    const rodzajTransakcji = dataTransakcje[i][COL_TRANSAKCJE.RODZAJ];

    if (rodzajTransakcji === "Wpłata środków" || rodzajTransakcji === "Wypłata środków") {
      const kwota = parseFloat(dataTransakcje[i][COL_TRANSAKCJE.KWOTA]) || 0;
      if (kwota === 0) {
        Logger.log(`UWAGA: Zerowa kwota w wierszu ${i + 1}, pominięto`);
        continue;
      }
      const dataKey = Utilities.formatDate(new Date(dataTransakcji), Session.getScriptTimeZone(), "yyyy-MM-dd");
      if (!transakcjeMap[dataKey]) transakcjeMap[dataKey] = 0;
      if (rodzajTransakcji === "Wpłata środków") {
        transakcjeMap[dataKey] += kwota;
      } else {
        transakcjeMap[dataKey] -= kwota;
      }
    }
  }

  // 3. Mapa inflacji
  const dataInflacja = sheetInflacja.getDataRange().getValues();
  const inflacjaMap = {};

  for (let i = 1; i < dataInflacja.length; i++) {
    const sposobPrezentacji = dataInflacja[i][COL_INFLACJA.SPOSOB_PREZENTACJI];
    const rok = dataInflacja[i][COL_INFLACJA.ROK];
    const miesiac = dataInflacja[i][COL_INFLACJA.MIESIAC];
    const wartosc = parseFloat(dataInflacja[i][COL_INFLACJA.WARTOSC]);

    if (sposobPrezentacji === "Poprzedni miesiąc = 100" && !isNaN(wartosc)) {
      const key = `${rok}-${String(miesiac).padStart(2, '0')}`;
      inflacjaMap[key] = wartosc;
    }
  }
  Logger.log(`Inflacja: załadowano ${Object.keys(inflacjaMap).length} miesięcy`);

  // 4. Mapa wartości portfela z Historia
  const dataHistoria = sheetHistoria.getDataRange().getValues();
  const historiaMap = {};

  for (let i = 1; i < dataHistoria.length; i++) {
    if (dataHistoria[i][COL_HISTORIA.DATA]) {
      const date = new Date(dataHistoria[i][COL_HISTORIA.DATA]);
      const dateKey = Utilities.formatDate(date, Session.getScriptTimeZone(), "yyyy-MM-dd");
      const wartoscPortfela = parseFloat(dataHistoria[i][COL_HISTORIA.WARTOSC_PORTFELA]);
      if (!isNaN(wartoscPortfela)) {
        historiaMap[dateKey] = wartoscPortfela;
      }
    }
  }
  Logger.log(`Historia: załadowano ${Object.keys(historiaMap).length} wartości portfela`);

  // 5. Notowania benchmarków i kursy NBP z "Historia - ceny" (zapisane przez refreshBenchmarkData())
  const startDate = new Date(firstDepositDate);
  startDate.setDate(startDate.getDate() - DATE_BUFFER_DAYS);
  const startStr = _isoZDaty(startDate);
  const mapaCen = _wczytajMapeHistoriaCeny(_arkuszHistoriaCeny());

  const walutySet = new Set();
  lista.forEach(config => config.waluta !== "PLN" && walutySet.add(config.waluta));
  const walutyArray = Array.from(walutySet).sort();

  const kursyMap = {};
  walutyArray.forEach(waluta => kursyMap[waluta] = {});

  const activeTickers = lista.slice(0, MAX_BENCHMARKS);
  const benchmarkMaps = activeTickers.map(() => ({}));
  const innaWaluta = activeTickers.map(() => 0);
  const indeksTickera = {};
  activeTickers.forEach((config, index) => indeksTickera[String(config.ticker).trim().toUpperCase()] = index);

  // Jeden przebieg po całej mapie; klucz ma postać 'TICKER|RRRR-MM-DD', waluty są pod swoim kodem.
  Object.keys(mapaCen).forEach(klucz => {
    const sep = klucz.lastIndexOf('|');
    const dateKey = klucz.slice(sep + 1);
    if (dateKey < startStr) return;
    const ticker = klucz.slice(0, sep);
    const wpis = mapaCen[klucz];
    const kurs = Number(wpis.kurs);
    if (!isFinite(kurs) || kurs <= 0) return;

    if (kursyMap[ticker]) {
      kursyMap[ticker][dateKey] = kurs;
      return;
    }
    const index = indeksTickera[ticker];
    if (index === undefined) return;
    // Notowanie w innej walucie niż benchmark dałoby błędną wartość w PLN.
    if (wpis.waluta !== String(activeTickers[index].waluta).trim().toUpperCase()) {
      innaWaluta[index]++;
      return;
    }
    benchmarkMaps[index][dateKey] = kurs;
  });

  walutyArray.forEach(waluta => {
    if (Object.keys(kursyMap[waluta]).length === 0) {
      throw new Error(`Brak kursów NBP dla waluty ${waluta} w zakładce '${shHistoriaCeny}' - sprawdź połączenie z NBP i uruchom benchmarki ponownie`);
    }
  });

  activeTickers.forEach((config, index) => {
    if (innaWaluta[index] > 0) {
      Logger.log(`UWAGA: ${config.ticker} - pominięto ${innaWaluta[index]} notowań z '${shHistoriaCeny}' w walucie innej niż ${config.waluta}`);
    }
  });

  // Benchmark bez żadnego notowania (zwykle literówka w tickerze) przerywa przebieg przed zapisem wyników.
  const bezNotowan = activeTickers.filter((config, index) =>
    !config.typ && Object.keys(benchmarkMaps[index]).length === 0).map(config => config.ticker);
  if (bezNotowan.length > 0) {
    throw new Error(`Brak notowań dla: ${bezNotowan.join(', ')}. Sprawdź ticker (zapis jak w zakładce `
      + `Transakcje, np. LON:CSPX) albo spróbuj ponownie później.`);
  }

  const findFirstAvailableDate = (map) => {
    const dates = Object.keys(map).sort();
    return dates.length > 0 ? dates[0] : null;
  };

  const firstBenchmarkDates = activeTickers.map((config, i) =>
    config.typ === 'EDO' ? BENCHMARKI_EDO_START : findFirstAvailableDate(benchmarkMaps[i]));

  // Benchmark portfelowy startuje razem z najpóźniejszym składnikiem (gwiazdka, gdy któryś ma krótszą historię).
  const stanyPortfela = activeTickers.map(config =>
    config.typ === 'PORTFEL' ? _benchmarkiNowyStanPortfela(config, activeTickers) : null);
  stanyPortfela.forEach((stan, i) => {
    if (!stan) return;
    const daty = stan.skladniki.map(sk => firstBenchmarkDates[sk.index]);
    firstBenchmarkDates[i] = daty.every(d => d) ? daty.sort()[daty.length - 1] : null;
  });
  Logger.log(`Pierwsze daty benchmarków:`);
  activeTickers.forEach((config, i) => {
    Logger.log(`  ${config.ticker}: ${firstBenchmarkDates[i] || 'BRAK DANYCH'}`);
  });

  const firstDepositKey = Utilities.formatDate(firstDepositDate, Session.getScriptTimeZone(), "yyyy-MM-dd");

  const shortHistoryFlags = activeTickers.map((_, i) => {
  const firstBench = firstBenchmarkDates[i];
    // true jeśli benchmark startuje później niż pierwsza wpłata
    return firstBench && firstBench > firstDepositKey;
  });

  const findLastValue = (map) => {
    const dates = Object.keys(map).sort();
    for (let i = dates.length - 1; i >= 0; i--) {
      if (dates[i] <= firstDepositKey) return map[dates[i]];
    }
    return null;
  };

  const lastKursyStart = {};
  walutyArray.forEach(w => lastKursyStart[w] = findLastValue(kursyMap[w]));
  const lastBenchmarkPrices = activeTickers.map((_, i) => findLastValue(benchmarkMaps[i]));

  // 8. Symulacja dzień po dniu
  const today = new Date();
  today.setDate(today.getDate() - 1);
  const benchmarkData = [];

  let currentDate = new Date(firstDepositDate);

  let wartoscCPI = 0;
  let skumulowanaKwota = 0;

  const liczbaJednostek = activeTickers.map(() => 0);
  const gotowka = activeTickers.map(() => 0);
  const lastKursy = {...lastKursyStart};
  const lastPrices = [...lastBenchmarkPrices];

  // Benchmarki EDO: plik MF pobierany raz na przebieg; błąd przerywa przeliczenie przed zapisem wyników.
  const daneMF = activeTickers.some(config => config.typ === 'EDO') ? _benchmarkiPobierzDaneMF() : null;
  const stanyEDO = activeTickers.map(config => config.typ === 'EDO' ? _benchmarkiNowyStanEDO(daneMF) : null);

  while (currentDate <= today) {
    const rok = currentDate.getFullYear();
    const miesiac = currentDate.getMonth() + 1;
    const key = `${rok}-${String(miesiac).padStart(2, '0')}`;
    const dataKey = Utilities.formatDate(currentDate, Session.getScriptTimeZone(), "yyyy-MM-dd");


    const inflacjaMiesieczna = inflacjaMap[key] || "";
    let inflacjaDzienna = "";

    if (inflacjaMiesieczna !== "") {
      const daysInMonth = new Date(rok, miesiac, 0).getDate();
      const stopaMiesieczna = (inflacjaMiesieczna / 100) - 1;
      const stopaDzienna = Math.pow(1 + stopaMiesieczna, 1 / daysInMonth) - 1;
      inflacjaDzienna = 1 + stopaDzienna;
      wartoscCPI = wartoscCPI * inflacjaDzienna;
    }

    const kwotaTransakcji = transakcjeMap[dataKey] || 0;
    if (kwotaTransakcji !== 0) skumulowanaKwota += kwotaTransakcji;

    wartoscCPI += kwotaTransakcji;
    wartoscCPI = Math.round(wartoscCPI * 10000) / 10000;

    const wartoscPortfelaHistoria = historiaMap[dataKey] || "";

    const benchmarkValues = [];
    for (let index = 0; index < MAX_BENCHMARKS; index++) {
      if (stanyPortfela[index]) {
        benchmarkValues.push("");
        continue;
      }
      if (stanyEDO[index]) {
        benchmarkValues.push(_benchmarkiDzienEDO(stanyEDO[index], dataKey, kwotaTransakcji).wartosc);
        continue;
      }
      if (index < activeTickers.length) {
        const config = activeTickers[index];

        let cenaWalucie = benchmarkMaps[index][dataKey];
        if (cenaWalucie) lastPrices[index] = cenaWalucie;
        else cenaWalucie = lastPrices[index] || "";

        let kurs = 1;
        if (config.waluta !== "PLN") {
          kurs = kursyMap[config.waluta]?.[dataKey];
          if (kurs) lastKursy[config.waluta] = kurs;
          else kurs = lastKursy[config.waluta] || "";
        }

        let cenaPLN = "";
        let jednostki = "";
        let wartosc = "";

        const benchAvailable = firstBenchmarkDates[index] && dataKey >= firstBenchmarkDates[index];

        if (benchAvailable && cenaWalucie !== "" && (config.waluta === "PLN" || kurs !== "")) {
          cenaPLN = config.waluta === "PLN" ? cenaWalucie : cenaWalucie * kurs;

          if (dataKey === firstBenchmarkDates[index] && gotowka[index] > 0) {
            liczbaJednostek[index] = gotowka[index] / cenaPLN;
            gotowka[index] = 0;
            Logger.log(`${config.ticker} start: ${dataKey}, inwestuję gotówkę ${liczbaJednostek[index].toFixed(2)} jednostek`);
          }

          if (kwotaTransakcji !== 0) {
            liczbaJednostek[index] += kwotaTransakcji / cenaPLN;
          }

          jednostki = Math.round(liczbaJednostek[index] * 1000000) / 1000000;
          wartosc = Math.round(jednostki * cenaPLN * 10000) / 10000;
        } else {
          if (kwotaTransakcji !== 0) {
            gotowka[index] += kwotaTransakcji;
          }
          wartosc = gotowka[index];
        }

        benchmarkValues.push(wartosc);
      } else {
        benchmarkValues.push("");
      }
    }

    // Benchmark portfelowy po pozostałych slotach - korzysta z ich wartości z tego dnia.
    stanyPortfela.forEach((stan, index) => {
      if (stan) benchmarkValues[index] = _benchmarkiDzienPortfela(stan, benchmarkValues, kwotaTransakcji).wartosc;
    });

    const benchmarkDetails = [];
    for (let index = 0; index < MAX_BENCHMARKS; index++) {
      // EDO: średnia wartość jednej obligacji (100 zł nominału), kurs 1, łączna liczba obligacji.
      // Portfelowy: wartość jednostki indeksu (start 100), kurs 1, ta sama wartość, liczba jednostek.
      if (stanyPortfela[index]) {
        const portfel = stanyPortfela[index].ostatni;
        benchmarkDetails.push(portfel.nav, 1, portfel.nav, portfel.jednostki, "");
        continue;
      }
      if (stanyEDO[index]) {
        const edo = stanyEDO[index].ostatni;
        benchmarkDetails.push(edo.sredniaJednostki, 1, edo.sredniaJednostki, edo.jednostki, "");
        continue;
      }
      if (index < activeTickers.length) {
        const config = activeTickers[index];

        let cenaWalucie = lastPrices[index] || "";
        let kurs = config.waluta === "PLN" ? 1 : (lastKursy[config.waluta] || "");
        let cenaPLN = "";
        let jednostki = Math.round(liczbaJednostek[index] * 1000000) / 1000000;

        if (cenaWalucie !== "" && kurs !== "") {
          cenaPLN = config.waluta === "PLN" ? cenaWalucie : cenaWalucie * kurs;
        }

        benchmarkDetails.push(cenaWalucie, kurs, cenaPLN, jednostki, "");
      } else {
        benchmarkDetails.push("", "", "", "", "");
      }
    }

    benchmarkData.push([
      dataKey,
      skumulowanaKwota,
      wartoscPortfelaHistoria,
      wartoscCPI,
      ...benchmarkValues,
      "",
      inflacjaMiesieczna,
      inflacjaDzienna,
      inflacjaMiesieczna !== "" ? (inflacjaMiesieczna / 100) - 1 : "",
      inflacjaDzienna !== "" ? inflacjaDzienna - 1 : "",
      "",
      ...benchmarkDetails
    ]);

    currentDate.setDate(currentDate.getDate() + 1);
  }

  activeTickers.forEach((config, index) => {
    if (stanyEDO[index]) _benchmarkiLogEDO(config, stanyEDO[index]);
    if (stanyPortfela[index]) _benchmarkiLogPortfela(config, stanyPortfela[index]);
  });

  // 9. Nagłówki
  const headers = [
    "Data",
    "Zainwestowana kwota",
    "Wartość Portfela",
    "CPI",
  ];

  for (let i = 0; i < MAX_BENCHMARKS; i++) {
    if (i < activeTickers.length) {
      const config = activeTickers[i];
      const name = shortHistoryFlags[i] ? config.ticker + '*' : config.ticker;
      headers.push(name);
    } else {
      headers.push("");
    }
  }

  headers.push(
    "",
    "Inflacja miesięczna",
    "Inflacja dzienna",
    "Inflacja miesięczna %",
    "Inflacja dzienna %",
    ""
  );

  for (let i = 0; i < MAX_BENCHMARKS; i++) {
    if (i < activeTickers.length) {
      const config = activeTickers[i];
      headers.push(
        `${config.ticker} Wartość (${config.waluta})`,
        `${config.ticker} Kurs walutowy`,
        `${config.ticker} Cena PLN`,
        `${config.ticker} Jednostki`,
        ""
      );
    } else {
      headers.push("", "", "", "", "");
    }
  }

  // 10. Zapis do zakładki z obliczeniami
  if (sheetBenchmark.getLastRow() > 1) {
    sheetBenchmark
      .getRange(2, 1, sheetBenchmark.getLastRow() - 1, sheetBenchmark.getLastColumn())
      .clearContent();
  }

  // Brakujące wiersze wstawiamy przed ostatnim wierszem siatki, czyli wewnątrz zakresów wykresów,
  // żeby zakresy rosły razem z danymi.
  const potrzebneWiersze = Math.max(benchmarkData.length + 1, 2);
  const maxWierszy = sheetBenchmark.getMaxRows();
  if (maxWierszy < potrzebneWiersze) {
    if (maxWierszy > 1) {
      sheetBenchmark.insertRowsBefore(maxWierszy, potrzebneWiersze - maxWierszy);
    } else {
      sheetBenchmark.insertRowsAfter(maxWierszy, potrzebneWiersze - maxWierszy);
    }
  }

  sheetBenchmark.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (benchmarkData.length > 0) {
    sheetBenchmark
      .getRange(2, 1, benchmarkData.length, benchmarkData[0].length)
      .setValues(benchmarkData);
  }

  // Nadmiarowe wiersze siatki poniżej danych usuwamy (limit komórek pliku); kolumn nie ruszamy.
  _przytnijNadmiarArkusza(sheetBenchmark, potrzebneWiersze);

  Logger.log(`✓ Dodano ${benchmarkData.length} wierszy z ${activeTickers.length}/${MAX_BENCHMARKS} benchmarkami`);
}


/**
 * ================================================================================
 * BENCHMARK EDO - symulacja dzień po dniu
 * ================================================================================
 * Stan trzyma pakiety obligacji w kolejności zakupu (FIFO). Pakiet = ticker EDO-DDMMRR (jak w
 * zakładce Obligacje), liczba obligacji (ułamkowa) i lata odsetkowe z oprocentowaniem serii z pliku MF.
 * Wartość obligacji liczona jest tą samą formułą co wyliczWartoscObligacjiCore() (ObligacjeWycena.js),
 * ale lata odsetkowe pakietu wyznaczane są raz, a nie przy każdej wycenie - benchmark ma pakiet
 * z każdej wpłaty, więc wycen jest wielokrotnie więcej niż w Historia estymacja.
 * Zmiana formuły w silniku wymaga tej samej zmiany w _benchmarkiKupEDO() i _benchmarkiCenaEDO().
 */

// Plik MF z oprocentowaniem serii. Błąd przerywa przeliczenie, zanim cokolwiek zostanie zapisane.
function _benchmarkiPobierzDaneMF() {
  const t0 = Date.now();
  try {
    const dane = pobierzISparsujPlikMF();
    Logger.log(`EDO: plik MF pobrany w ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
    return dane;
  } catch (e) {
    throw new Error(`Nie udało się pobrać pliku MF z oprocentowaniem obligacji (${e.message}). `
      + `Benchmarki nie zostały przeliczone - zostają poprzednie wyniki. Spróbuj ponownie później.`);
  }
}


function _benchmarkiNowyStanEDO(daneMF) {
  return {
    daneMF: daneMF,
    serie: {},              // seria MF -> oprocentowanie lat
    pakiety: [],            // { ticker, dataWykupuKey, sztuki, dane: { lata } }
    gotowka: 0,             // wpłaty sprzed pierwszej serii EDO
    niedobor: 0,            // część wypłat ponad wartość benchmarku
    wplat: 0,
    rolowan: 0,
    uzupelnioneStopy: {},   // serie, w których rozpoczęty rok dostał stopę z roku poprzedniego
    czasMs: 0,
    ostatni: { wartosc: '', jednostki: '', sredniaJednostki: '' }
  };
}


// Dopisuje pakiet obligacji kupiony w dniu dataKey ('RRRR-MM-DD') za kwotę w zł.
function _benchmarkiKupEDO(stan, dataKey, kwota) {
  const czesci = dataKey.split('-');
  const rokWykupu = String((Number(czesci[0]) + 10) % 100).padStart(2, '0');
  const ticker = 'EDO-' + czesci[2] + czesci[1] + rokWykupu;
  const seria = 'EDO' + czesci[1] + rokWykupu;

  if (!stan.serie[seria]) {
    let dane;
    try {
      dane = wyciagnijWszystkieOkresyZDanych(stan.daneMF, seria, 10);
    } catch (e) {
      throw new Error(`Brak serii ${seria} w pliku MF (${e.message}). `
        + `Benchmarki nie zostały przeliczone - zostają poprzednie wyniki.`);
    }
    if (dane.lata[0] === null) {
      throw new Error(`Seria ${seria} w pliku MF nie ma oprocentowania pierwszego roku. `
        + `Benchmarki nie zostały przeliczone - zostają poprzednie wyniki.`);
    }
    stan.serie[seria] = dane.lata;
  }

  // Rozpoczęty rok odsetkowy bez stopy w pliku MF dostaje stopę z roku poprzedniego (silnik liczyłby 0%).
  const lata = stan.serie[seria].slice();
  // Data zakupu odtworzona z tickera, jak w silniku (wpłata z 29.02 liczy się od 1.03).
  const dataZakupu = _dataZakupuZTickera(ticker, 'EDO');
  const dzis = new Date();
  for (let k = 1; k < lata.length; k++) {
    if (lata[k] === null && lata[k - 1] !== null && _addYearsSafe(dataZakupu, k) <= dzis) {
      lata[k] = lata[k - 1];
      stan.uzupelnioneStopy[seria] = true;
    }
  }

  // Lata odsetkowe liczone raz na pakiet, tak jak w _wyliczWartoscIndeksowana(): początek i koniec roku
  // z _addYearsSafe(), baza roku = wartość końca roku poprzedniego (kapitalizacja), rok 1 od 100 zł.
  const okresy = [];
  let baza = 100;
  for (let k = 0; k < lata.length; k++) {
    const stopa = Number(lata[k] || 0);
    const start = _benchmarkiNumerDniaEDO(_addYearsSafe(dataZakupu, k));
    const koniec = _benchmarkiNumerDniaEDO(_addYearsSafe(dataZakupu, k + 1));
    okresy.push({ start: start, koniec: koniec, dni: koniec - start, baza: baza, stopa: stopa });
    baza = baza * (1 + stopa);
  }

  stan.pakiety.push({
    ticker: ticker,
    dataWykupuKey: _isoZDaty(_dataKoncaZTickera(ticker)),
    sztuki: kwota / 100,
    okresy: okresy,
    rok: 0
  });
}


// Numer dnia (UTC) daty albo tekstu 'RRRR-MM-DD' - ta sama rachuba dni co _datedifDays().
function _benchmarkiNumerDniaEDO(data) {
  const d = (typeof data === 'string') ? _parseDateInput(data) : data;
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}


// Wartość jednej obligacji pakietu w danym dniu, zaokrąglona do grosza - ta sama formuła co
// wyliczWartoscObligacjiCore() (liniowo w roku odsetkowym, po wykupie wartość końcowa).
function _benchmarkiCenaEDO(pakiet, dataKey) {
  const dzien = _benchmarkiNumerDniaEDO(dataKey);
  const okresy = pakiet.okresy;
  let i = (dzien >= okresy[pakiet.rok].start) ? pakiet.rok : 0;
  while (i < okresy.length - 1 && dzien >= okresy[i].koniec) i++;
  pakiet.rok = i;

  const o = okresy[i];
  const dni = Math.min(Math.max(dzien - o.start, 0), o.dni);
  const udzial = Math.min(dni / o.dni, 1);
  return _round2(o.baza * (1 + udzial * o.stopa));
}


// Jeden dzień symulacji: rolowanie wykupionych pakietów, wpłata lub wypłata dnia, wycena.
function _benchmarkiDzienEDO(stan, dataKey, kwota) {
  const t0 = Date.now();

  if (dataKey < BENCHMARKI_EDO_START) {
    stan.gotowka += kwota;
    stan.ostatni = { wartosc: stan.gotowka, jednostki: 0, sredniaJednostki: '' };
    return stan.ostatni;
  }

  // W dniu wykupu cała wartość pakietu przechodzi w serię z miesiąca wykupu.
  const wykupione = stan.pakiety.filter(p => p.dataWykupuKey <= dataKey);
  if (wykupione.length > 0) {
    stan.pakiety = stan.pakiety.filter(p => p.dataWykupuKey > dataKey);
    wykupione.forEach(p => {
      _benchmarkiKupEDO(stan, dataKey, p.sztuki * _benchmarkiCenaEDO(p, p.dataWykupuKey));
      stan.rolowan++;
    });
  }

  // Gotówka sprzed pierwszej serii EDO trafia do obligacji razem z przepływem dnia.
  const przeplyw = kwota + stan.gotowka;
  stan.gotowka = 0;

  if (przeplyw > 0) {
    _benchmarkiKupEDO(stan, dataKey, przeplyw);
    stan.wplat++;
  } else if (przeplyw < 0) {
    // Wypłata: sprzedaż od najstarszego pakietu po bieżącej wartości, bez opłaty i podatku.
    let doSprzedazy = -przeplyw;
    while (doSprzedazy > 0 && stan.pakiety.length > 0) {
      const p = stan.pakiety[0];
      const cena = _benchmarkiCenaEDO(p, dataKey);
      const wartoscPakietu = p.sztuki * cena;
      if (wartoscPakietu <= doSprzedazy) {
        doSprzedazy -= wartoscPakietu;
        stan.pakiety.shift();
      } else {
        p.sztuki -= doSprzedazy / cena;
        doSprzedazy = 0;
      }
    }
    if (doSprzedazy > 0.005) stan.niedobor += doSprzedazy;
  }

  let wartosc = 0;
  let sztuki = 0;
  stan.pakiety.forEach(p => {
    wartosc += p.sztuki * _benchmarkiCenaEDO(p, dataKey);
    sztuki += p.sztuki;
  });

  wartosc = Math.round(wartosc * 10000) / 10000;
  stan.ostatni = {
    wartosc: wartosc,
    jednostki: Math.round(sztuki * 1000000) / 1000000,
    sredniaJednostki: sztuki > 0 ? Math.round(wartosc / sztuki * 10000) / 10000 : ''
  };
  stan.czasMs += Date.now() - t0;
  return stan.ostatni;
}


function _benchmarkiLogEDO(config, stan) {
  Logger.log(`${config.ticker}: pakietów z wpłat ${stan.wplat}, rolowań po 10 latach ${stan.rolowan}, `
    + `pakietów na koniec ${stan.pakiety.length}, czas wyceny ${(stan.czasMs / 1000).toFixed(1)} s.`);
  const serie = Object.keys(stan.uzupelnioneStopy);
  if (serie.length > 0) {
    Logger.log(`${config.ticker}: brak stopy w pliku MF dla rozpoczętego roku odsetkowego - użyto stopy `
      + `z roku poprzedniego dla serii: ${serie.join(', ')}.`);
  }
  if (stan.niedobor > 0) {
    Logger.log(`UWAGA: ${config.ticker} - wypłaty przekroczyły wartość benchmarku łącznie o `
      + `${stan.niedobor.toFixed(2)} zł; nadwyżkę pominięto.`);
  }
}


/**
 * ================================================================================
 * BENCHMARK PORTFELOWY - dwa inne benchmarki w stałej proporcji, rebalansing codzienny
 * ================================================================================
 * Każdego dnia: P_dziś = P_wczoraj × Σ wagaᵢ·rᵢ + przepływ_dziś, gdzie rᵢ = (Vᵢ_dziś − przepływ_dziś)
 * / Vᵢ_wczoraj to dzienna stopa składnika bez wpływu wpłat i wypłat (dla ETF-u = cena_dziś / cena_wczoraj
 * w PLN, dla EDO = przyrost wartości pakietów). Składnik bez wartości z poprzedniego dnia (przed pierwszą
 * wpłatą albo przed pierwszym notowaniem, gdy wpłaty czekają jako gotówka) ma stopę 1.
 * Nie potrzebuje żadnych danych poza wartościami składników z tego samego przebiegu.
 */

function _benchmarkiNowyStanPortfela(config, activeTickers) {
  const skladniki = config.skladniki.map(s => {
    const index = activeTickers.findIndex(c =>
      c.typ !== 'PORTFEL' && String(c.ticker).trim().toUpperCase() === s.ticker);
    if (index === -1) {
      throw new Error(`Benchmark portfelowy „${config.ticker}": składnik ${s.ticker} nie jest wybrany `
        + `jako osobny benchmark.`);
    }
    return { index: index, waga: s.waga / 100, poprzednia: null };
  });
  return {
    skladniki: skladniki,
    wartosc: 0,
    nav: 100,          // wartość jednostki indeksu, start 100
    niedobor: 0,       // część wypłat ponad wartość benchmarku
    ostatni: { wartosc: '', nav: '', jednostki: '' }
  };
}


function _benchmarkiDzienPortfela(stan, wartosciDnia, przeplyw) {
  let wzrost = 0;
  stan.skladniki.forEach(s => {
    const surowa = wartosciDnia[s.index];
    const dzis = (surowa === '' || surowa === null) ? NaN : Number(surowa);
    // Składnik wyzerowany wypłatą (albo ujemny) nie daje wiarygodnej stopy - przyjmujemy 1.
    let r = 1;
    if (s.poprzednia > 0 && isFinite(dzis) && dzis > 0) r = (dzis - przeplyw) / s.poprzednia;
    s.poprzednia = isFinite(dzis) ? dzis : null;
    wzrost += s.waga * r;
  });

  stan.nav = stan.nav * wzrost;
  let wartosc = stan.wartosc * wzrost + przeplyw;
  if (wartosc < 0) {
    stan.niedobor += -wartosc;
    wartosc = 0;
  }
  stan.wartosc = wartosc;

  stan.ostatni = {
    wartosc: Math.round(wartosc * 10000) / 10000,
    nav: Math.round(stan.nav * 10000) / 10000,
    jednostki: stan.nav > 0 ? Math.round(wartosc / stan.nav * 1000000) / 1000000 : ''
  };
  return stan.ostatni;
}


function _benchmarkiLogPortfela(config, stan) {
  Logger.log(`${config.ticker}: wartość jednostki na koniec ${stan.ostatni.nav} (start 100).`);
  if (stan.niedobor > 0) {
    Logger.log(`UWAGA: ${config.ticker} - wypłaty przekroczyły wartość benchmarku łącznie o `
      + `${stan.niedobor.toFixed(2)} zł; nadwyżkę pominięto.`);
  }
}


// Indeksy kolumn w arkuszach
const COL_TRANSAKCJE = {
  DATA: 1,
  RODZAJ: 6,
  KWOTA: 12
};

const COL_INFLACJA = {
  SPOSOB_PREZENTACJI: 2,
  ROK: 3,
  MIESIAC: 4,
  WARTOSC: 5
};

const COL_HISTORIA = {
  DATA: 0,
  WARTOSC_PORTFELA: 12
};


// Walidacja konfiguracji przy starcie
function validateBenchmarkConfig(konfiguracja) {
  const lista = konfiguracja || BENCHMARK_CONFIG;
  if (lista.length === 0) {
    throw new Error("Lista benchmarków jest pusta - wybierz przynajmniej jeden benchmark");
  }

  lista.forEach((config, index) => {
    if (!config.ticker || typeof config.ticker !== 'string') {
      throw new Error(`Benchmark ${index + 1}: brak lub nieprawidłowy ticker`);
    }
    if (!config.waluta || typeof config.waluta !== 'string') {
      throw new Error(`Benchmark ${index + 1} (${config.ticker}): brak lub nieprawidłowa waluta`);
    }
  });

  if (lista.length > MAX_BENCHMARKS) {
    Logger.log(`UWAGA: Zdefiniowano ${lista.length} benchmarków, użyte zostanie tylko ${MAX_BENCHMARKS} pierwszych`);
  }
}

/**
 * ================================================================================
 * UPDATE GŁÓWNEJ STORNY BENCHMARKI
 * ================================================================================
*/
function updateBenchmarkDashboardValues() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const sheetDashboard = ss.getSheetByName(shBencharki);
  const sheetCalc = ss.getSheetByName(shBencharkiObliczenia);

  if (!sheetDashboard || !sheetCalc) {
    throw new Error(`Brak wymaganych zakładek: '${shBencharki}' lub '${shBencharkiObliczenia}'`);
  }

  const lastRow = sheetCalc.getLastRow();
  const lastCol = sheetCalc.getLastColumn();

  if (lastRow < 2) {
    throw new Error(`Zakładka '${shBencharkiObliczenia}' nie zawiera danych do aktualizacji dashboardu benchmarków`);
  }

  const data = sheetCalc.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = data[0];
  const lastDataRow = data[lastRow - 1];

  // Układ kolumn w "Benchmarki Obliczenia"
  const COL_DATA = 0;        // A
  const COL_PORTFEL = 2;     // C
  const COL_CPI = 3;         // D
  const COL_FIRST_BENCH = 4; // E

  const portfolioValue = lastDataRow[COL_PORTFEL] || '';
  const cpiValue = lastDataRow[COL_CPI] || '';
  const lastUpdate = lastDataRow[COL_DATA] || '';

  const rows = [];

  // 1. Portfel
  rows.push([
    'Portfel',
    portfolioValue,
    '',
    '',
    ''
  ]);

  // 2. CPI
  let cpiDiffAmount = '';
  let cpiDiffPct = '';
  if (portfolioValue !== '' && cpiValue !== '' && Number(cpiValue) !== 0) {
    cpiDiffAmount = portfolioValue - cpiValue;
    cpiDiffPct = (portfolioValue - cpiValue) / cpiValue;
  }

  rows.push([
    'CPI',
    cpiValue,
    cpiDiffAmount,
    cpiDiffPct,
    ''
  ]);

  // 3. Benchmarki 1..5
  for (let i = 0; i < MAX_BENCHMARKS; i++) {
    const colIndex = COL_FIRST_BENCH + i;
    const benchName = headers[colIndex] || '';
    const benchValue = lastDataRow[colIndex] || '';

    let diffAmount = '';
    let diffPct = '';

    if (benchName !== '' && portfolioValue !== '' && benchValue !== '' && Number(benchValue) !== 0) {
      diffAmount = portfolioValue - benchValue;
      diffPct = (portfolioValue - benchValue) / benchValue;
    }

    rows.push([
      benchName,
      benchValue,
      diffAmount,
      diffPct,
      ''
    ]);
  }

  // Wpis do tabeli B8:F14 (7 wierszy danych)
  const targetRange = sheetDashboard.getRange('B8:F14');
  const existingValues = targetRange.getValues();

  // Zachowaj checkboxy z kolumny F
  const output = rows.map((row, idx) => {
    return [
      row[0],                    // Nazwa
      row[1],                    // Wartość obecna
      row[2],                    // Różnica kwotowa
      row[3],                    // Różnica % vs portfel
      existingValues[idx][4]     // istniejący checkbox
    ];
  });

  targetRange.setValues(output);

  // reset koloru nazw
  sheetDashboard.getRange('B8:B14').setFontColor(null);

  // oznacz nazwy z gwiazdką na czerwono
  for (let i = 0; i < MAX_BENCHMARKS; i++) {
    const rowIndex = 8 + 2 + i; // B10..B14 (Benchmarki 1..5)
    const name = output[2 + i][0]; // 0 = kolumna nazwy (B), rząd: 0=Portfel,1=CPI,2..=Bench
    if (typeof name === 'string' && name.endsWith('*')) {
      sheetDashboard.getRange(rowIndex, 2).setFontColor('red');
    }
  }


  sheetDashboard.getRange('H3').setValue(lastUpdate);

  refreshBenchmarkHelperRangeFixed();

  SpreadsheetApp.flush();
  // Sprawdź, czy którykolwiek benchmark ma krótszą historię (nagłówek z '*')
  let hasShortHistory = false;
  for (let i = 0; i < MAX_BENCHMARKS; i++) {
    const colIndex = COL_FIRST_BENCH + i;
    const name = headers[colIndex];
    if (typeof name === 'string' && name.endsWith('*')) {
      hasShortHistory = true;
      break;
    }
  }

  // Ustaw/wyczyść komunikat w B15
  const infoCell = sheetDashboard.getRange('B15');
  if (hasShortHistory) {
    infoCell.setValue('* Brak wystarczającej historii dla tego benchmarku.');
  } else {
    infoCell.clearContent();
  }
}

/******************************************************
 * BLOK B – DLA UŻYTKOWNIKÓW
 * onEdit(e) + odświeżanie helper range w "Benchmarki Obliczenia"
 * Wersja ze stałym zakresem 8 kolumn:
 * Data + Portfel + CPI + Benchmark1..5
 ******************************************************/

const BENCH_UI_CONFIG = {
  headerRows: 6,
  tableStartRow: 7,  // tabela startuje w wierszu 7
  tableStartCol: 2,  // tabela startuje w kolumnie B (A = margines)
  // Helper range w zakładce obliczeniowej – start od kolumny AO (41)
  helperHeaderRowCalc: 1,
  helperStartColCalc: 41
};

function onEdit(e) {
  const cfg = BENCH_UI_CONFIG;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== shBencharki) return;

  const row = e.range.getRow();
  const col = e.range.getColumn();

  const tableRowStart = cfg.tableStartRow + 1;
  const tableColCheckbox = cfg.tableStartCol + 4; // kolumna "Pokaż na wykresie"

  if (row < tableRowStart || col !== tableColCheckbox) return;

  refreshBenchmarkHelperRangeFixed();
}


function refreshBenchmarkHelperRangeFixed() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = BENCH_UI_CONFIG;

  const sheetDashboard = ss.getSheetByName(shBencharki);
  const sheetCalc = ss.getSheetByName(shBencharkiObliczenia);
  if (!sheetDashboard || !sheetCalc) return;

  const lastRowCalc = sheetCalc.getLastRow();
  const lastColCalc = sheetCalc.getLastColumn();
  if (lastRowCalc < 2) return;

  const calcValues = sheetCalc.getRange(1, 1, lastRowCalc, lastColCalc).getValues();
  const headerRow = calcValues[0];

  const colIndexDate = 0;           // A
  const colIndexPortfolio = 2;      // C
  const colIndexCPI = 3;            // D
  const colIndexFirstBenchmark = 4; // E
  const maxBenchmarks = 5;

  // Start wykresu – pierwsza niezerowa wartość portfela
  let startRowIndex = 1;
  for (let i = 1; i < calcValues.length; i++) {
    const val = calcValues[i][colIndexPortfolio];
    if (val && Number(val) !== 0) {
      startRowIndex = i;
      break;
    }
  }

  // Benchmarki z nagłówków
  const benchmarks = [];
  for (let j = 0; j < maxBenchmarks; j++) {
    const colIndex = colIndexFirstBenchmark + j;
    let name = '';
    if (colIndex < headerRow.length) {
      name = headerRow[colIndex] || '';
    }
    benchmarks.push({
      name: name || ('Benchmark ' + (j + 1)),
      colIndex
    });
  }

  // Checkboxy z tabeli na zakładce Benchmarki
  // Wiersze:
  // 1 = Portfel
  // 2 = CPI
  // 3..7 = Benchmarki 1..5
  const tableStartRow = cfg.tableStartRow;
  const tableStartCol = cfg.tableStartCol;
  const rowsCount = 2 + maxBenchmarks;

  const checkboxRange = sheetDashboard.getRange(
    tableStartRow + 1,
    tableStartCol + 4,
    rowsCount,
    1
  );
  const checkboxValues = checkboxRange.getValues().map(r => !!r[0]);

  const showPortfolio = checkboxValues[0];
  const showCPI = checkboxValues[1];
  const showBenchmarks = [];
  for (let i = 0; i < maxBenchmarks; i++) {
    showBenchmarks.push(checkboxValues[2 + i] || false);
  }

  // Stały helper range: AO:AV (8 kolumn)
  const helperStartCol = cfg.helperStartColCalc; // AO = 41
  const helperHeaderRow = cfg.helperHeaderRowCalc; // 1

  const fixedHeaders = [
    'Data',
    'Portfel',
    'CPI',
    benchmarks[0].name,
    benchmarks[1].name,
    benchmarks[2].name,
    benchmarks[3].name,
    benchmarks[4].name
  ];

  // Nagłówki helpera
  sheetCalc.getRange(helperHeaderRow, helperStartCol, 1, fixedHeaders.length)
    .clearContent()
    .setValues([fixedHeaders])
    .setFontWeight('bold');

  // Dane helpera
  const sourceRows = calcValues.slice(startRowIndex);
  const helperData = sourceRows.map(row => {
    return [
      row[colIndexDate],                                    // Data zawsze
      showPortfolio ? row[colIndexPortfolio] : '',         // Portfel
      showCPI ? row[colIndexCPI] : '',                     // CPI
      showBenchmarks[0] ? row[benchmarks[0].colIndex] : '',
      showBenchmarks[1] ? row[benchmarks[1].colIndex] : '',
      showBenchmarks[2] ? row[benchmarks[2].colIndex] : '',
      showBenchmarks[3] ? row[benchmarks[3].colIndex] : '',
      showBenchmarks[4] ? row[benchmarks[4].colIndex] : ''
    ];
  });

  // Czyścimy cały stały obszar helpera poniżej nagłówka - do końca siatki, która jest przycinana do danych
  const maxRowsToClear = sheetCalc.getMaxRows() - helperHeaderRow;
  if (maxRowsToClear > 0) {
    sheetCalc.getRange(helperHeaderRow + 1, helperStartCol, maxRowsToClear, fixedHeaders.length).clearContent();
  }

  // Wpisujemy nowe dane
  if (helperData.length > 0) {
    sheetCalc.getRange(helperHeaderRow + 1, helperStartCol, helperData.length, fixedHeaders.length)
      .setValues(helperData);

    // Format daty
    sheetCalc.getRange(helperHeaderRow + 1, helperStartCol, helperData.length, 1)
      .setNumberFormat('yyyy-MM-dd');
  }

  SpreadsheetApp.flush();
}