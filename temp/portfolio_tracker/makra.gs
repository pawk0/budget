//@OnlyCurrentDoc
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  var menu = ui.createMenu("📊 Inwestycje");

  menu.addItem("➕ Dodaj transakcję", "loadForm")
      .addSeparator()
      .addItem("🏦 Dodaj obligacje detaliczne do portfela", "loadFormObligacje")
      .addItem("💰 Sprzedaj obligacje detaliczne", "loadFormObligacjeSell")
      .addItem("🛠️ Zweryfikuj i zaktualizuj zakładkę Obligacje", "theGreatBeautifulBondsCleanupAct")
      .addSeparator()
      .addItem("🔄 Przelicz portfolio", "przeliczPortfolio")
      .addSeparator()
      .addItem("⚙️ Konfiguruj Multi-asset", "loadFormMultiasset")
      .addItem("🔀 Migruj dane z poprzedniej wersji arkusza", "copyDataFromPreviousVersion")
      .addSeparator()
      .addItem("📈 Wygeneruj benchmarki", "updateBenchmarks")
      .addItem("🧾 Wygeneruj podsumowanie sprzedaży", "generateSprzedazPodsumowanie")
      .addSeparator()
      .addItem("🕒 Uruchom estymowanie historii", "pokazHistoriaEstymacjaModal")
      .addItem("🕒 Historia estymacja - ostatnie podsumowanie", "pokazOstatniePodsumowanieHistoriaEstymacja")
      .addItem("🕒 Uzupełnij zakładkę Historia", "pokazHistoriaZbiorczaModal");
  menu.addToUi();
}

/***********************
 * KONFIGURACJA
 ***********************/
const HANDLERS = {
  PORTFOLIO: 'dziennyPrzeliczPortfolio',
  KURSY: 'dziennyPobierzNotowania',
  DAILY_COPY: 'dziennyZapiszHistorie',
  CENY: 'dziennyZapiszCeny',
  ESTYMACJA: 'dziennyEstymacjaDnia',
  VERSION: 'dziennySprawdzWersje',
};

const SKIP_RUNKURSY_PROPERTY = 'SKIP_RUNKURSY_ONCE';

const DZIENNY_STAN_PROPERTY = 'DZIENNY_LANCUCH';   // stan łańcucha dziennego (JSON)
const DZIENNY_ODSTEP_MIN = 1;                       // etap planuje następny po tylu minutach
const DZIENNY_BEZPIECZNIK_MIN = 6.5;                // ponowienie etapu zabitego na limicie 6 min
const DZIENNY_MAX_PROB = 2;                         // ile razy etap może zginąć na limicie
const DZIENNY_MAX_ODROCZEN = 3;                     // ile razy etap czeka na przebieg z panelu Historia

const HISTORIA_ZRODLO_ZAPIS_DZIENNY = 'Zapis dzienny z Dashboardu'; // kolumna R zakładki Historia

// Etapy łańcucha dziennego w kolejności wykonania. Etap z `wymagaPortfolio` zapisuje historię, więc
// jest pomijany, gdy przeliczenie Portfolio się nie udało - nie zapisujemy historii ze starego Portfolio.
// `uruchom` dostaje datę łańcucha (yyyy-MM-dd), a nie bieżącą - etap po północy pisze pod właściwy dzień;
// może zwrócić wynik inny niż 'ok'. Etap z `czekaNaPanel` odracza start, gdy pracuje panel Historia.
const DZIENNY_ETAPY = [
  { handler: HANDLERS.PORTFOLIO, wymagaPortfolio: false, uruchom: function() {
      // Notowania pobiera osobny etap, więc przeliczPortfolio() ich nie pobiera.
      const props = PropertiesService.getScriptProperties();
      props.setProperty(SKIP_RUNKURSY_PROPERTY, '1');
      try {
        przeliczPortfolio();
      } finally {
        props.deleteProperty(SKIP_RUNKURSY_PROPERTY);
      }
    } },
  { handler: HANDLERS.KURSY, wymagaPortfolio: false, uruchom: function() {
      runKursy();
    } },
  { handler: HANDLERS.DAILY_COPY, wymagaPortfolio: true, uruchom: function(dzien) {
      copyDailyValue(dzien);
      copyLastDaysOfPeriod();
    } },
  // Ceny dnia nie zależą od przeliczenia Portfolio - nieaktualne notowania odsiewa znacznik czasu.
  { handler: HANDLERS.CENY, wymagaPortfolio: false, czekaNaPanel: true, uruchom: function(dzien) {
      historiaZapiszCenyDnia(dzien);
    } },
  { handler: HANDLERS.ESTYMACJA, wymagaPortfolio: true, czekaNaPanel: true, uruchom: function(dzien) {
      return historiaEstymacjaDnia(dzien);
    } },
  { handler: HANDLERS.VERSION, wymagaPortfolio: false, uruchom: function() {
      versionCheck();
      transactionsSort();
    } },
];

/***********************
 * GŁÓWNY HARMONOGRAM
 ***********************/
// Start łańcucha dziennego: zapisuje stan w ScriptProperties i planuje pierwszy etap.
// Każdy etap po zakończeniu planuje następny, a historiaBackup() wznawia łańcuch, który stanął.
function masterDaily() {
  deleteManagedTriggers_();

  const stan = {
    dzien: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
    etap: 0,
    proba: 0,
    wyniki: {},
    wznowiony: false
  };
  _dziennyZapiszStan_(stan);
  Logger.log('[łańcuch dzienny ' + stan.dzien + '] start, etapy: '
    + DZIENNY_ETAPY.map(function(e) { return e.handler; }).join(' -> ') + '.');
  _dziennyZaplanujEtap_(stan);
}

/***********************
 * ETAPY ŁAŃCUCHA DZIENNEGO
 ***********************/
function dziennyPrzeliczPortfolio() {
  _dziennyUruchomEtap_(HANDLERS.PORTFOLIO);
}

function dziennyPobierzNotowania() {
  _dziennyUruchomEtap_(HANDLERS.KURSY);
}

function dziennyZapiszHistorie() {
  _dziennyUruchomEtap_(HANDLERS.DAILY_COPY);
}

function dziennyZapiszCeny() {
  _dziennyUruchomEtap_(HANDLERS.CENY);
}

function dziennyEstymacjaDnia() {
  _dziennyUruchomEtap_(HANDLERS.ESTYMACJA);
}

function dziennySprawdzWersje() {
  _dziennyUruchomEtap_(HANDLERS.VERSION);
}

// Wykonuje etap, na który czeka łańcuch. Na starcie zbroi bezpiecznik czasu (trigger na ten sam
// handler), który ponawia etap zabity na limicie 6 min. Błąd etapu trafia do logu, bez maila
// o nieudanym triggerze.
function _dziennyUruchomEtap_(handler) {
  // Kasuje trigger, który odpalił etap, i bezpiecznik poprzedniej próby.
  deleteOwnTrigger_(handler);

  const stan = _dziennyWczytajStan_();
  const etap = (stan && stan.etap < DZIENNY_ETAPY.length) ? DZIENNY_ETAPY[stan.etap] : null;
  if (!etap || etap.handler !== handler) {
    Logger.log('[łańcuch dzienny] ' + handler + ': łańcuch nie czeka na ten etap - kończę bez zmian.');
    return;
  }

  const opis = _dziennyOpisEtapu_(stan);

  // Przebieg z panelu Historia i tak liczy dziś - etap czeka na jego koniec, a potem odpuszcza.
  if (etap.czekaNaPanel) {
    let kolizja = '';
    try {
      kolizja = historiaDziennaKolizja();
    } catch (e) {
      Logger.log(opis + ': nie udało się sprawdzić, czy pracuje panel Historia (' + e + ') - uruchamiam etap.');
    }
    if (kolizja) {
      stan.odroczenia = (stan.odroczenia || 0) + 1;
      if (stan.odroczenia > DZIENNY_MAX_ODROCZEN) {
        Logger.log(opis + ': panel Historia nadal pracuje po ' + DZIENNY_MAX_ODROCZEN
          + ' odroczeniach - odpuszczam etap. ' + kolizja);
        _dziennyZakonczEtap_(stan, 'kolizja');
        return;
      }
      _dziennyZapiszStan_(stan);
      scheduleOneTimeTrigger_(handler, addMinutes_(new Date(), DZIENNY_ODSTEP_MIN));
      Logger.log(opis + ': odroczony (' + stan.odroczenia + '/' + DZIENNY_MAX_ODROCZEN + '). ' + kolizja);
      return;
    }
  }

  stan.proba = (stan.proba || 0) + 1;
  if (stan.proba > DZIENNY_MAX_PROB) {
    Logger.log(opis + ': ' + DZIENNY_MAX_PROB + ' próby zakończone przez limit czasu - uznaję etap za nieudany.');
    _dziennyZakonczEtap_(stan, 'blad');
    return;
  }
  _dziennyZapiszStan_(stan);
  scheduleOneTimeTrigger_(handler, addMinutes_(new Date(), DZIENNY_BEZPIECZNIK_MIN));

  const start = Date.now();
  let wynik = 'ok';
  try {
    const zwrocony = etap.uruchom(stan.dzien);
    if (typeof zwrocony === 'string' && zwrocony) wynik = zwrocony;
  } catch (e) {
    wynik = 'blad';
    Logger.log(opis + ': BŁĄD - ' + ((e && e.stack) || e));
  }

  deleteOwnTrigger_(handler);
  Logger.log(opis + ' (próba ' + stan.proba + '): '
    + (wynik === 'ok' ? 'zakończony' : (wynik === 'blad' ? 'zakończony błędem' : 'zakończony z wynikiem ' + wynik))
    + ' w ' + Math.round((Date.now() - start) / 1000) + ' s.');
  _dziennyZakonczEtap_(stan, wynik);
}

// Zapisuje wynik etapu i planuje kolejny. Po wznowieniu przez historiaBackup() etapy zakończone
// wcześniej sukcesem nie są powtarzane.
function _dziennyZakonczEtap_(stan, wynik) {
  stan.wyniki[DZIENNY_ETAPY[stan.etap].handler] = wynik;
  stan.proba = 0;
  stan.odroczenia = 0;

  let nastepny = stan.etap + 1;
  while (nastepny < DZIENNY_ETAPY.length) {
    const kolejny = DZIENNY_ETAPY[nastepny];
    if (stan.wznowiony && stan.wyniki[kolejny.handler] === 'ok') {
      nastepny++;
      continue;
    }
    if (kolejny.wymagaPortfolio && stan.wyniki[HANDLERS.PORTFOLIO] !== 'ok') {
      stan.wyniki[kolejny.handler] = 'pominiety';
      Logger.log('[łańcuch dzienny ' + stan.dzien + '] ' + kolejny.handler
        + ': pominięty, bo przeliczenie Portfolio się nie udało.');
      nastepny++;
      continue;
    }
    break;
  }

  stan.etap = nastepny;
  _dziennyZapiszStan_(stan);

  if (nastepny >= DZIENNY_ETAPY.length) {
    Logger.log('[łańcuch dzienny ' + stan.dzien + '] koniec: ' + _dziennyOpisWynikow_(stan) + '.');
    return;
  }
  _dziennyZaplanujEtap_(stan);
}

function _dziennyZaplanujEtap_(stan) {
  const handler = DZIENNY_ETAPY[stan.etap].handler;
  const kiedy = addMinutes_(new Date(), DZIENNY_ODSTEP_MIN);
  scheduleOneTimeTrigger_(handler, kiedy);
  Logger.log(_dziennyOpisEtapu_(stan) + ': zaplanowany na ok. ' + formatDateTime_(kiedy) + '.');
}

function _dziennyOpisEtapu_(stan) {
  return '[łańcuch dzienny ' + stan.dzien + '] etap ' + (stan.etap + 1) + '/' + DZIENNY_ETAPY.length
    + ' ' + DZIENNY_ETAPY[stan.etap].handler;
}

function _dziennyOpisWynikow_(stan) {
  return DZIENNY_ETAPY.map(function(e) {
    return e.handler + ' = ' + (stan.wyniki[e.handler] || 'nie uruchomiony');
  }).join(', ');
}

function _dziennyWczytajStan_() {
  const zapis = PropertiesService.getScriptProperties().getProperty(DZIENNY_STAN_PROPERTY);
  if (!zapis) return null;
  try { return JSON.parse(zapis); } catch (e) { return null; }
}

function _dziennyZapiszStan_(stan) {
  PropertiesService.getScriptProperties().setProperty(DZIENNY_STAN_PROPERTY, JSON.stringify(stan));
}

// Czy ostatni wiersz zakładki Historia ma podaną datę (yyyy-MM-dd). Data w komórce to północ
// w strefie arkusza, więc porównujemy w tej strefie - tak samo jak copyDailyValue().
function _dziennyCzyHistoriaMaDzien_(dzien) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(shHistoria);
  const ostatniWiersz = sh.getLastRow();
  if (ostatniWiersz < 2) return false;
  let data = sh.getRange(ostatniWiersz, 1).getValue();
  if (data instanceof Date) data = Utilities.formatDate(data, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(data).trim() === dzien;
}

// Czy istnieje trigger któregoś etapu (zaplanowany następny etap albo bezpiecznik trwającego).
function _dziennyCzyMaTrigger_() {
  const handlery = Object.values(HANDLERS);
  return ScriptApp.getProjectTriggers().some(function(t) {
    return t.getEventType() === ScriptApp.EventType.CLOCK
      && handlery.indexOf(t.getHandlerFunction()) !== -1;
  });
}



/***********************
 * INNE FUNKCJE
 ***********************/
// Zapisuje dzień do zakładki Historia z wartości Dashboardu. `dataDnia` (yyyy-MM-dd) przekazuje
// łańcuch dzienny; bez niej brana jest dzisiejsza data. Istniejący wiersz tego dnia jest nadpisywany.
function copyDailyValue(dataDnia) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sh1 = spreadsheet.getSheetByName(shDashboard);
  var sh2 = spreadsheet.getSheetByName(shHistoria);
  var arkuszPortfolio = spreadsheet.getSheetByName(shPortfolio);
  var timeZone = Session.getScriptTimeZone();

  // ===== KONFIGURACJA NAMED RANGES - EDYTUJ NAZWY TUTAJ =====
  var namedRanges = {
    gotowka: "Dashboard_Gotowka",
    akcjePL: "Dashboard_AkcjePL",
    akcjeZagr: "Dashboard_AkcjeZagr",
    obligacjePL: "Dashboard_ObligacjePL",
    obligacjeZagr: "Dashboard_ObligacjeZagr",
    obligacjeKorpPL: "Dashboard_ObligacjeKorpPL",
    obligacjeKorpZagr: "Dashboard_ObligacjeKorpZagr",
    metale: "Dashboard_MetaleSurowce",
    krypto: "Dashboard_Krypto",
    inne: "Dashboard_Inne",
    waluty: "Dashboard_Waluty",
    total: "Dashboard_Total",
    wplatyNetto: "Dashboard_WplatyNetto"
  };

  // Data dnia w formacie rok-miesiąc-dzień
  var data = dataDnia || Utilities.formatDate(new Date(), timeZone, "yyyy-MM-dd");

  // ===== WALIDACJA KURSÓW WALUT I WYCEN PRZED POBRANIEM DANYCH =====
  validateCurrencyAndPortfolio(arkuszPortfolio);

  // Pobierz wartości z Named Ranges (z zabezpieczeniem)
  var gotowka = getSafeValue(spreadsheet, namedRanges.gotowka);
  var akcjePL = getSafeValue(spreadsheet, namedRanges.akcjePL);
  var akcjeZagr = getSafeValue(spreadsheet, namedRanges.akcjeZagr);
  var obligacjePL = getSafeValue(spreadsheet, namedRanges.obligacjePL);
  var obligacjeZagr = getSafeValue(spreadsheet, namedRanges.obligacjeZagr);
  var obligacjeKorpPL = getSafeValue(spreadsheet, namedRanges.obligacjeKorpPL);
  var obligacjeKorpZagr = getSafeValue(spreadsheet, namedRanges.obligacjeKorpZagr);
  var metale = getSafeValue(spreadsheet, namedRanges.metale);
  var krypto = getSafeValue(spreadsheet, namedRanges.krypto);
  var inne = getSafeValue(spreadsheet, namedRanges.inne);
  var waluty = getSafeValue(spreadsheet, namedRanges.waluty);
  var total = getSafeValue(spreadsheet, namedRanges.total);
  var wplatyNetto = getSafeValue(spreadsheet, namedRanges.wplatyNetto);

  // Walidacja wartości numerycznych
  var valuesToValidate = {
    "Gotówka": gotowka,
    "Akcje PL": akcjePL,
    "Akcje zagr.": akcjeZagr,
    "Obligacje PL": obligacjePL,
    "Obligacje zagr.": obligacjeZagr,
    "Obligacje korp. PL": obligacjeKorpPL,
    "Obligacje korp. zagr.": obligacjeKorpZagr,
    "Metale": metale,
    "Kryptowaluty": krypto,
    "Inne": inne,
    "Waluty": waluty,
    "Total Portfolio": total,
    "Wpłaty Netto": wplatyNetto
  };

  validateNumericValues(valuesToValidate);

  // Formuły dla XIRR, Zysk/Strata oraz Drawdown
  var formulaXIRR = `=LET(
    currentRow; ROW();
    dataDo; INDEX($A:$A; currentRow);
    valueEnd; INDEX($M:$M; currentRow);
    cashFlows; FILTER(
      IF(Transakcje!\$G\$2:\$G="Wpłata środków"; -Transakcje!\$M\$2:\$M;
        IF(Transakcje!\$G\$2:\$G="Wypłata środków"; Transakcje!\$M\$2:\$M; 0)
      );
      (Transakcje!\$B\$2:\$B<=dataDo)*(((Transakcje!\$G\$2:\$G="Wpłata środków")+(Transakcje!\$G\$2:\$G="Wypłata środków"))>0)
    );
    dates; FILTER(Transakcje!\$B\$2:\$B; (Transakcje!\$B\$2:\$B<=dataDo)*(((Transakcje!\$G\$2:\$G="Wpłata środków")+(Transakcje!\$G\$2:\$G="Wypłata środków"))>0));
    fullCash; {cashFlows; valueEnd};
    fullDates; {dates; dataDo};
    IFERROR(XIRR(fullCash; fullDates); "")
  )`;
  var formulaZyskStrata = '=INDIRECT("M"&row())-INDIRECT("N"&row())';
  var formulaDrawdown = '=(INDIRECT("M"&row())/ MAXIFS($M:$M;$A:$A;"<="&INDIRECT("A"&row())))-1';

  var wiersz = [
    data,
    gotowka,
    akcjePL,
    akcjeZagr,
    obligacjePL,
    obligacjeZagr,
    obligacjeKorpPL,
    obligacjeKorpZagr,
    metale,
    krypto,
    inne,
    waluty,
    total,
    wplatyNetto,
    formulaXIRR,
    formulaZyskStrata,
    formulaDrawdown,
    HISTORIA_ZRODLO_ZAPIS_DZIENNY
  ];

  // Dzień jest zawsze ostatnim wierszem zakładki - jeśli już jest, nadpisujemy go zamiast dopisywać drugi.
  // Data w komórce to północ w strefie arkusza, więc porównujemy w tej strefie.
  var ostatniWiersz = sh2.getLastRow();
  var ostatniaData = (ostatniWiersz >= 2) ? sh2.getRange(ostatniWiersz, 1).getValue() : '';
  if (ostatniaData instanceof Date) {
    ostatniaData = Utilities.formatDate(ostatniaData, spreadsheet.getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  if (String(ostatniaData).trim() === data) {
    sh2.getRange(ostatniWiersz, 1, 1, wiersz.length).setValues([wiersz]);
    Logger.log("Historia: nadpisano istniejący wiersz z datą " + data + ".");
  } else {
    sh2.appendRow(wiersz);
  }

  // Zamrożenie formuł O:Q do wartości, od wiersza 3 do ostatniego - odczyt nie może wyjść poza siatkę
  var wierszeDoZamrozenia = sh2.getLastRow() - 2;
  if (wierszeDoZamrozenia > 0) {
    var dataRange = sh2.getRange(3, 15, wierszeDoZamrozenia, 3).getValues();
    sh2.getRange(3, 15, dataRange.length, 3).setValues(dataRange);
  }

  // Drawdown całej historii metodą z DRAWDOWN_METODA (nadpisuje zamrożony wynik formuły)
  przeliczDrawdownHistorii(sh2);

  // Zapisz datę i godzinę ukończenia operacji do dziennika zdarzeń
  Logger.log("Historia zakończona: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"));
}

// Przelicza kolumnę Q (Drawdown portfela) całej zakładki Historia metodą z DRAWDOWN_METODA
// i zapisuje ją jako wartości. Zawsze liczy od pierwszego dnia - indeks stopy zwrotu nie jest
// nigdzie przechowywany. Wiersze bez poprawnej daty dostają pustą komórkę.
function przeliczDrawdownHistorii(sh) {
  sh = sh || SpreadsheetApp.getActiveSpreadsheet().getSheetByName(shHistoria);
  var ostatni = sh.getLastRow();
  if (ostatni < 2) return;
  var start = Date.now();

  var dane = sh.getRange(2, 1, ostatni - 1, 14).getValues(); // A:N
  var dni = [];
  dane.forEach(function(w, i) {
    var t = (w[0] instanceof Date) ? w[0].getTime() : new Date(w[0]).getTime();
    if (w[0] !== '' && !isNaN(t)) dni.push({ i: i, t: t, m: Number(w[12]) || 0, n: Number(w[13]) || 0 });
  });
  dni.sort(function(a, b) { return a.t - b.t || a.i - b.i; });

  var dd = obliczDrawdown(
    dni.map(function(d) { return d.m; }),
    dni.map(function(d) { return d.n; }),
    DRAWDOWN_METODA);
  var kolumnaQ = dane.map(function() { return ['']; });
  dni.forEach(function(d, k) { kolumnaQ[d.i][0] = dd[k]; });
  sh.getRange(2, 17, kolumnaQ.length, 1).setValues(kolumnaQ);

  Logger.log('Drawdown (' + DRAWDOWN_METODA + ') przeliczony dla ' + dni.length + ' dni w '
    + (Date.now() - start) + ' ms.');
}

// Drawdown dla kolejnych dni (rosnąco po dacie) z wartości konta i skumulowanych wpłat netto.
// 'TWR': indeks I(t) = I(t-1) × M(t) / (M(t-1) + ΔN(t)), przepływ liczony na początku dnia;
// dzień bez wyceny (M ≤ 0) nie zmienia indeksu, a bazą kolejnego dnia jest ostatni dzień z wyceną
// plus wpłaty netto od tamtego dnia. Niedodatnia baza (np. pierwsza wpłata) też nie zmienia indeksu.
// 'WARTOSC_KONTA': M(t) / MAX(M do dnia t) - 1, jak formuła z MAXIFS.
// Wynik to ułamek (-0,2 = -20%), zaokrąglony do 6 miejsc.
function obliczDrawdown(wartosci, wplatyNetto, metoda) {
  var wynik = [];
  var indeks = 1, szczyt = -Infinity, ostatniZWycena = -1;
  for (var k = 0; k < wartosci.length; k++) {
    var poziom;
    if (metoda === 'WARTOSC_KONTA') {
      poziom = wartosci[k];
    } else {
      if (wartosci[k] > 0) {
        if (ostatniZWycena >= 0) {
          var baza = wartosci[ostatniZWycena] + (wplatyNetto[k] - wplatyNetto[ostatniZWycena]);
          if (baza > 0) indeks = indeks * wartosci[k] / baza;
        }
        ostatniZWycena = k;
      }
      poziom = indeks;
    }
    szczyt = Math.max(szczyt, poziom);
    var d = (szczyt > 0) ? poziom / szczyt - 1 : 0;
    wynik.push(Math.round(d * 1e6) / 1e6 || 0);
  }
  return wynik;
}

function transactionsSort() {

  // Pobierz arkusz aktywny w danym momencie
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  // Pobierz arkusz o nazwie shTransakcje (zmienna niezdefiniowana w tej funkcji)
  var sheet = spreadsheet.getSheetByName(shTransakcje);

  // Zapamiętaj istniejące kryteria filtrów
  var lastColumn = sheet.getLastColumn();
  var savedFilterCriteria = {};
  var existingFilter = sheet.getFilter();
  // Włączony filtr wraca po sortowaniu także wtedy, gdy nie miał ustawionych kryteriów
  var filtrBylWlaczony = existingFilter != null;

  if (existingFilter != null) {
    for (var col = 1; col <= lastColumn; col++) {
      var criteria = existingFilter.getColumnFilterCriteria(col);
      if (criteria != null) {
        savedFilterCriteria[col] = criteria;
      }
    }
    existingFilter.remove();
  }

  // Pobierz numer ostatniej kolumny, utwórz zakres i dodaj filtr
  var range = sheet.getRange(1, 1, sheet.getLastRow(), lastColumn);
  range.createFilter();

  // Posortuj dane w filtrze według rodzaju transakcji: Zakup przed Sprzedażą - konieczne dla transakcji w tym samym dniu
  sheet.getFilter().sort(7, false); // Sortowanie według rodzaju transakcji: Zakup przed Sprzedażą - konieczne dla transakcji w tym samym dniu
  sheet.getFilter().sort(2, true); // Sortowanie według daty
  sheet.getFilter().remove();

  // Usuwanie spacji z tickerów - wiersze od 2 do ostatniego, odczyt nie może wyjść poza siatkę
  var wierszeTickerow = sheet.getLastRow() - 1;
  if (wierszeTickerow > 0) {
    var tickerRange = sheet.getRange(2, 3, wierszeTickerow, 1);
    var tickerValues = tickerRange.getValues();
    var cleanedTickers = tickerValues.map(function(row) {
      return [row[0].toString().replace(' ', '')];
    });

    // Ustawienie zaktualizowanych wartości tickerów na arkuszu
    tickerRange.setValues(cleanedTickers);
  }

  // Przywrócenie filtrów użytkownika
  if (filtrBylWlaczony) {
    range.createFilter();
    var restoredFilter = sheet.getFilter();

    for (col in savedFilterCriteria) {
      restoredFilter.setColumnFilterCriteria(Number(col), savedFilterCriteria[col]);
    }
  }
  Logger.log(
  'Transakcje posortowane: data ↑, typ transakcji ↓, tickery oczyszczone ze spacji, filtry użytkownika %s.',
  !filtrBylWlaczony ? 'nie były włączone' :
    (Object.keys(savedFilterCriteria).length > 0 ? 'przywrócone z kryteriami' : 'przywrócone bez kryteriów')
);
}

function versionCheck() {
  // Pobierz aktywny arkusz i arkusz o nazwie shDashboard
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(shDashboard);
  // Pobierz aktualną wersję z komórki L1 arkusza shDashboard
  const currentVersion = sh.getRange(1, 12).getValue().split('\n')[0];

  // Wersja beta (np. „Beta", „BETA") - strona podaje wersję produkcyjną, więc porównanie pomijamy
  if (/beta/i.test(currentVersion)) {
    Logger.log("Wersja beta (" + currentVersion + ") - sprawdzanie nowej wersji pominięte.");
    return;
  }

  var lastVersion = "";
  try {
    // Sprawdź dostępność strony internetowej
    var url = "https://inwestomat.eu/wlasny-arkusz-do-monitorowania-inwestycji/";
    var siteResponse = UrlFetchApp.fetch(url, {'muteHttpExceptions': true});
    if (siteResponse.getResponseCode() != 200) {
      lastVersion = "";
    } else {
      // Pobierz zawartość strony internetowej
      var websiteContent = siteResponse.getContentText();
      var priceHtmlSpanTagId = 'Obecna wersja pliku:';

      // Sprawdź, czy zawartość strony zawiera informacje o wersji pliku
      if (websiteContent.indexOf(priceHtmlSpanTagId) == -1) {
        lastVersion = "";
      } else {
        // Pobierz najnowszą wersję z HTML strony
        var priceHtmlSpanTagIdLocation = websiteContent.indexOf(priceHtmlSpanTagId) + 18;
        var priceTextStartLocation = websiteContent.indexOf(":", priceHtmlSpanTagIdLocation);
        var priceTextEndLocation = websiteContent.indexOf("</span>", priceHtmlSpanTagIdLocation);
        lastVersion = websiteContent.substring(priceTextStartLocation + 1, priceTextEndLocation).replace('<span dir="auto">', '').trim();
      }
    }
  } catch (err) {
    Logger.log("Inwestomat padł... ")
    lastVersion = "";
  }

  // Wzorzec dla poprawnego formatu wersji
  var pattern = /^(\d{1,2}\.\d{1,2}(\.\d{1,2})?) z dnia (\d{2}\.\d{2}\.\d{4})\.$/;
  var isMatch = pattern.test(lastVersion);

  // Sprawdź, czy pobrana wersja pasuje do wzorca
  if (!isMatch) {
    Logger.log("Ciąg nie pasuje do oczekiwanego wzorca.");
    lastVersion = '';
  }

  // Przygotuj wersję do porównania
  var lastVersionToCompare = "Wersja " + lastVersion;
  Logger.log(lastVersionToCompare)
  Logger.log(currentVersion)

  // Porównaj aktualną wersję z pobraną
  if (currentVersion == lastVersionToCompare || lastVersionToCompare == "Wersja ")   {
    Logger.log("Brak nowej wersji");
    // Aktualizuj komórkę z wersją w arkuszu shDashboard, jeśli brak nowej wersji
    sh.getRange(1, 12).setValue(currentVersion).setFontColor('#000000').setFontSize(12);
  } else {
    Logger.log("Nowa wersja dostępna");
    // Utwórz komunikat o dostępnej nowej wersji
    var text = (
      currentVersion  +
      '\nDostępna nowa wersja: ' + lastVersion
    );

    // Aktualizuj komórkę z wersją w arkuszu shDashboard, jeśli dostępna nowa wersja
    sh.getRange(1, 12).setValue(text).setFontColor('#cc0000').setFontSize(10);
  }
}

function kopiaZapasowa() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetName = ss.getName();

  // Pobierz aktualną datę i godzinę do użycia w nazwie pliku kopii zapasowej
  var now = new Date();
  var timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd'_'HH-mm-ss");

  // Zdefiniuj nazwę pliku kopii zapasowej
  var backupFileName = sheetName + '_' + timestamp;

  // Utwórz kopię arkusza
  ss.copy(backupFileName);
}

function copyLastDaysOfPeriod(periodLength) {
  // Bez parametru okres bierzemy z HISTORIA_PODSUMOWANIE_AGREGACJA (zmienne.js)
  if (periodLength === undefined && typeof HISTORIA_PODSUMOWANIE_AGREGACJA !== 'undefined') {
    periodLength = HISTORIA_PODSUMOWANIE_AGREGACJA;
  }
  // Sprawdź poprawność wartości periodLength
  if (![1, 3, 6, 12].includes(periodLength)) {
    periodLength = 1; // Ustawia domyślną wartość na 1, jeśli periodLength jest nieprawidłowy
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var historySheet = ss.getSheetByName(shHistoria);
  var summarySheet = ss.getSheetByName(shHistoriaPodsumowanie);

  // Pobierz numer ostatniego wiersza z danymi w arkuszu Historia
  var lastRow = historySheet.getLastRow();

  // Pobierz wszystkie dane z arkusza Historia
  var data = historySheet.getRange("A2:Q" + lastRow).getValues();

  // Zainicjuj tablicę do przechowywania przefiltrowanych danych
  var filteredData = [];

  // Pętla filtrująca ostatnie dni każdego okresu
  var currentDate = new Date();
  var currentPeriod = -1;
  var periodFunction;

  if (periodLength >= 12) {
    periodFunction = function(date) {
      return date.getFullYear();
    };
  } else {
    periodFunction = function(date) {
      return Math.floor(date.getMonth() / periodLength);
    };
  }

  for (var i = data.length - 1; i >= 0; i--) {
    var rowDate = new Date(data[i][0]);
    var period = periodFunction(rowDate);

    if (period !== currentPeriod) {
      currentPeriod = period;
      if (periodLength >= 12) {
        currentDate = new Date(rowDate.getFullYear() + 1, 0, 0); // Pobierz ostatni dzień aktualnego roku
      } else {
        currentDate = new Date(rowDate.getFullYear(), period * periodLength + periodLength, 0);
      }
      filteredData.unshift(data[i]); // Dodaj ostatni dzień bieżącego okresu do przefiltrowanych danych
    }

    if (rowDate.getTime() === currentDate.getTime()) {
      if (periodLength >= 12) {
        currentDate.setFullYear(rowDate.getFullYear() - 1); // Przejdź do ostatniego dnia poprzedniego roku
      } else {
        currentDate.setDate(0); // Przejdź do ostatniego dnia poprzedniego okresu
      }
    }
  }

  // Zera klas aktywów (B:L) zapisujemy jako puste komórki - wykres „Udział aktywów w czasie"
  // pomija wtedy klasy, których nie było w portfelu. Kolumny M:Q bez zmian (zero to tam wartość).
  filteredData.forEach(function(wiersz) {
    for (var k = 1; k <= 11; k++) {
      if (wiersz[k] === 0) wiersz[k] = '';
    }
  });

  // Wyczyść istniejące dane w arkuszu podsumowania, oprócz nagłówków, do końca siatki
  var maxWierszy = summarySheet.getMaxRows();
  if (maxWierszy > 1) {
    summarySheet.getRange(2, 1, maxWierszy - 1, 17).clear();
  }

  // Brakujące wiersze wstawiamy przed ostatnim wierszem siatki, czyli wewnątrz zakresu wykresu,
  // żeby zakres wykresu rósł razem z danymi.
  var potrzebneWiersze = Math.max(filteredData.length + 1, 2);
  if (maxWierszy < potrzebneWiersze) {
    if (maxWierszy > 1) {
      summarySheet.insertRowsBefore(maxWierszy, potrzebneWiersze - maxWierszy);
    } else {
      summarySheet.insertRowsAfter(maxWierszy, potrzebneWiersze - maxWierszy);
    }
  }

  // Wklej przefiltrowane dane do arkusza podsumowania
  if (filteredData.length > 0) {
    summarySheet.getRange(2, 1, filteredData.length, filteredData[0].length).setValues(filteredData);
  }

  // Przytnij siatkę do danych - zakres wykresu kurczy się razem z nią.
  if (maxWierszy > potrzebneWiersze) {
    try {
      summarySheet.deleteRows(potrzebneWiersze + 1, maxWierszy - potrzebneWiersze);
    } catch (e) {
      Logger.log('Przycinanie wierszy ' + shHistoriaPodsumowanie + ' nieudane: ' + e);
    }
  }
  Logger.log("Historia - podsumowanie ukończone: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"))
}

function scheduleIssueChecker() {
  // Usuń istniejące triggery dla issueChecker, żeby nie duplikować
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "issueChecker")
    .forEach(t => ScriptApp.deleteTrigger(t));

  // Dodaj trigger, który uruchomi się za ~1 sekundę
  ScriptApp.newTrigger("issueChecker")
    .timeBased()
    .after(1000)
    .create();

  SpreadsheetApp.getActiveSpreadsheet().toast(
    "Sprawdzanie błędów uruchomi się automatycznie w ciągu minuty.",
    "⏳ Issue Checker",
    10 // liczba sekund wyświetlania, -1 = zostaje aż do zamknięcia
  );
  Logger.log("Trigger dla Issue Checker dodany")
}

function issueChecker() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "issueChecker")
    .forEach(t => ScriptApp.deleteTrigger(t));

  var errorStatus = 0;
  var errorMessage = "";
  Logger.log("=== START issueChecker ===");

  // Sprawdź błędy w konfiguracji multiasset
  Logger.log("Sprawdzam konfigurację multiasset...");
  var multiassetErrorArray = getMultiassetsTickers();
  var multiassetError = multiassetErrorArray.length;
  if (multiassetError > 0) {
    errorStatus = 1;
    errorMessage += "Znaleziono fundusze multiasset, które nie zostały skonfigurowane: " + multiassetErrorArray;
    errorMessage += "\n";
  }
  if (multiassetError === 0) Logger.log("OK: nie znaleziono błędów multiasset.");

  // Sprawdź błędy w wielu walutach
  Logger.log("Sprawdzam spójność walut tickerów...");
  var currencyErrorArray = checkMultipleCurrencies();
  var currencyError = currencyErrorArray.length;
  if (currencyError > 0) {
    errorStatus = 2;
    if (errorMessage) {
      errorMessage += "\n"; // Dodaj znak nowej linii, jeśli errorMessage nie jest puste
    }
    errorMessage += "Znaleziono tickery z więcej niż jedną przypisaną walutą: " + currencyErrorArray;
  }
  if (currencyError === 0) Logger.log("OK: nie znaleziono błędów walut.");

  // Sprawdź formuły w Portfolio
  Logger.log("Sprawdzam formuły w zakładce Portfolio...");
  var portfolioFormulaErrorArray = checkPortfolioFormulas();
  var portfolioFormulaError = portfolioFormulaErrorArray.length;
  if (portfolioFormulaError > 0) {
    errorStatus = 3;
    if (errorMessage) errorMessage += "\n";
    errorMessage += portfolioFormulaErrorArray[0];
  }
  if (portfolioFormulaError === 0) Logger.log("OK: nie znaleziono braków formuł w Portfolio.");

  // Sprawdź oprocentowanie obligacji
  Logger.log("Sprawdzam oprocentowanie obligacji...");
  var oprErrorArray;
  try {
    oprErrorArray = porownajOprocentowanie();
  } catch (e) {
    Logger.log("BŁĄD: porownajOprocentowanie() zakończyło się wyjątkiem: " + e.message);
  }
  // Brak wyniku porównania (np. niedostępny plik MF) nie przerywa zapisu pozostałych kontroli.
  if (!oprErrorArray) {
    errorStatus = 4;
    if (errorMessage) errorMessage += "\n";
    errorMessage += "Nie udało się sprawdzić oprocentowania obligacji (np. plik Ministerstwa Finansów jest niedostępny).\n" +
                    "Szczegóły: Rozszerzenia → Apps Script → Uruchomienia → issueChecker";
  } else if (oprErrorArray.length > 0) {
    errorStatus = 4;
    if (errorMessage) errorMessage += "\n";
    errorMessage += "Oprocentowanie obligacji wymaga weryfikacji: " + oprErrorArray.join(', ') + ".\n" +
                    "Szczegóły błędu: Rozszerzenia → Apps Script → Uruchomienia → issueChecker" + ".\n" +
                    "Popraw dane ręcznie lub użyj Inwestycje -> Zweryfikuj i zaktualizuj zakładkę Obligacje";
  }

  // Wyświetl status błędu i komunikat
  Logger.log("Status błędu: " + errorStatus);
  Logger.log("Komunikat błędu: " + errorMessage);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(shDashboard);
  var rangeError = sheet.getRange('B4');

  if (errorStatus > 0) {
    // Zastosuj formatowanie dla błędu
    rangeError.setFontWeight("bold");
    rangeError.setBackground("#FFDDDD"); // Jasnoczerwone tło
    rangeError.setHorizontalAlignment("center"); // Wyśrodkuj tekst

    // Dodaj notatkę do komórki
    rangeError.setValue("Znaleziono błędy!");
    rangeError.setNote(errorMessage);
  } else {
    // Wyczyść zawartość komórki, formatowanie i notatkę, jeśli nie ma błędu
    rangeError.clearContent();
    rangeError.setBackground("#FFFFFF");
    rangeError.clearNote();
  }
  Logger.log("=== KONIEC issueChecker ===");
}

function checkMultipleCurrencies() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var portfolioSheet = ss.getSheetByName(shPortfolio);

  // Pobierz zakres danych z kolumny B (tickers) i kolumny E (currencies)
  var tickerRange = portfolioSheet.getRange('B2:B' + portfolioSheet.getLastRow());
  var currencyRange = portfolioSheet.getRange('E2:E' + portfolioSheet.getLastRow());

  // Pobierz wartości z kolumny B (tickers) i kolumny E (currencies)
  var tickers = tickerRange.getValues().flat();
  var currencies = currencyRange.getValues().flat();

  // Utwórz obiekt do przechowywania tickerów i przypisanych im walut
  var tickerCurrencies = {};

  // Przejdź przez dane i wypełnij obiekt tickerCurrencies
  for (var i = 0; i < tickers.length; i++) {
    var ticker = tickers[i];
    var currency = currencies[i];

    if (ticker && currency) {
      if (!tickerCurrencies[ticker]) {
        tickerCurrencies[ticker] = new Set();
      }
      tickerCurrencies[ticker].add(currency);
    }
  }

  // Sprawdź, czy którykolwiek ticker ma więcej niż jedną przypisaną walutę
  var tickersWithMultipleCurrencies = [];
  for (ticker in tickerCurrencies) {
    if (tickerCurrencies[ticker].size > 1) {
      tickersWithMultipleCurrencies.push(ticker);
    }
  }

  // Zwróć wynik
  return tickersWithMultipleCurrencies;
}

function checkPortfolioFormulas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(shPortfolio);
  var lastRow = sheet.getLastRow();
  var errorRows = [];

  // Kolumny J-Q to indeksy 10-17
  var formulaStartCol = 10;
  var formulaEndCol = 17;
  var numCols = formulaEndCol - formulaStartCol + 1;

  // Pobierz wszystkie formuły w kolumnach J-Q jednym wywołaniem
  var formulas = sheet.getRange(2, formulaStartCol, lastRow - 1, numCols).getFormulas();

  for (var i = 0; i < formulas.length; i++) {
    var rowHasGap = formulas[i].some(cell => cell === "");
    if (rowHasGap) {
      errorRows.push(i + 2); // +2 bo zaczynamy od wiersza 2
    }
  }

  if (errorRows.length === 0) return [];

  if (errorRows.length > 5) {
    return ["Brakujące formuły w kolumnach J-Q zakładki Portfolio: problem dotyczy " + errorRows.length + " wierszy — sprawdź arkusz"];
  } else {
    return ["Brakujące formuły w kolumnach J-Q zakładki Portfolio, wiersze: " + errorRows.join(", ")];
  }
}

// Zapasowy trigger łańcucha dziennego (startuje tego samego dnia co masterDaily, później).
// Brak łańcucha na dziś - uruchamia masterDaily(); łańcuch, który stanął - wznawia go od tego etapu;
// łańcuch zakończony z błędem albo bez wiersza dnia w Historia - ponawia od pierwszego nieudanego
// etapu, bez powtarzania udanych.
function historiaBackup() {
  const dzis = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const stan = _dziennyWczytajStan_();

  if (!stan || stan.dzien !== dzis) {
    Logger.log('[historiaBackup] Łańcuch dzienny nie wystartował dziś - uruchamiam masterDaily.');
    masterDaily();
    return;
  }

  if (stan.etap < DZIENNY_ETAPY.length) {
    if (_dziennyCzyMaTrigger_()) {
      Logger.log('[historiaBackup] Łańcuch dzienny jest w toku (' + _dziennyOpisEtapu_(stan) + ') - nic nie robię.');
      return;
    }
    Logger.log('[historiaBackup] Łańcuch dzienny stanął (' + _dziennyOpisEtapu_(stan) + ') - wznawiam od tego etapu.');
  } else {
    // Wynik w stanie nie wystarcza - wiersz dnia mógł zniknąć z zakładki po zakończeniu łańcucha.
    if (stan.wyniki[HANDLERS.DAILY_COPY] === 'ok' && !_dziennyCzyHistoriaMaDzien_(stan.dzien)) {
      stan.wyniki[HANDLERS.DAILY_COPY] = 'brak-wiersza';
      Logger.log('[historiaBackup] W zakładce ' + shHistoria + ' brakuje wiersza z datą ' + stan.dzien + '.');
    }
    const nieudany = DZIENNY_ETAPY.findIndex(function(e) { return stan.wyniki[e.handler] !== 'ok'; });
    if (nieudany === -1) {
      Logger.log('[historiaBackup] Łańcuch dzienny zakończony, wszystkie etapy udane.');
      return;
    }
    stan.etap = nieudany;
    Logger.log('[historiaBackup] Łańcuch dzienny zakończony z błędem (' + _dziennyOpisWynikow_(stan)
      + ') - ponawiam od etapu ' + DZIENNY_ETAPY[nieudany].handler + '.');
  }

  stan.wznowiony = true;
  stan.proba = 0;
  stan.odroczenia = 0;
  _dziennyZapiszStan_(stan);
  _dziennyZaplanujEtap_(stan);
}

/***********************
 * FUNKCJE POMOCNICZE
 ***********************/
function scheduleOneTimeTrigger_(handlerName, runAt) {
  ScriptApp.newTrigger(handlerName)
    .timeBased()
    .at(runAt)
    .create();
}

// Kasuje WSZYSTKIE triggery zegarowe danego handlera, nie tylko pierwszy. W Historii estymacja jedna
// nazwa handlera pełni dwie role (ogniwo łańcucha i „dead man's switch"), więc ocalały duplikat
// oznaczałby dwa równoległe przebiegi zapisujące ten sam arkusz. Żaden wołający nie polega na
// skasowaniu dokładnie jednego triggera.
// Kasowanie nie zmienia tablicy-migawki z getProjectTriggers(), więc pętla jest bezpieczna.
function deleteOwnTrigger_(handlerName) {
  const triggers = ScriptApp.getProjectTriggers();
  let skasowane = 0;

  for (let i = 0; i < triggers.length; i++) {
    const trigger = triggers[i];

    if (
      trigger.getHandlerFunction() === handlerName &&
      trigger.getEventType() === ScriptApp.EventType.CLOCK
    ) {
      ScriptApp.deleteTrigger(trigger);
      skasowane++;
    }
  }

  // Duplikat nie powinien powstać — jeśli powstał, linia w logu to sygnalizuje, zamiast cicho
  // go posprzątać.
  if (skasowane > 1) {
    Logger.log('UWAGA: handler ' + handlerName + ' miał ' + skasowane
      + ' triggery zegarowe naraz - skasowano wszystkie. To nie powinno się zdarzyć; '
      + 'sprawdź, co je utworzyło.');
  }
}

function deleteManagedTriggers_() {
  const managedHandlers = Object.values(HANDLERS);
  const triggers = ScriptApp.getProjectTriggers();

  for (let i = 0; i < triggers.length; i++) {
    const trigger = triggers[i];

    if (
      trigger.getEventType() === ScriptApp.EventType.CLOCK &&
      managedHandlers.indexOf(trigger.getHandlerFunction()) !== -1
    ) {
      ScriptApp.deleteTrigger(trigger);
    }
  }
}

function addMinutes_(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function formatDateTime_(date) {
  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    'yyyy-MM-dd HH:mm:ss'
  );
}

// ===== FUNKCJA POMOCNICZA - POBIERANIE NAMED RANGE =====
function getSafeValue(spreadsheet, rangeName) {
  try {
    var range = spreadsheet.getRangeByName(rangeName);
    if (range === null) {
      Logger.log("OSTRZEŻENIE: Named range '" + rangeName + "' nie istnieje. Użyto wartości 0.");
      return 0;
    }
    return range.getValue();
  } catch (e) {
    Logger.log("BŁĄD przy pobieraniu '" + rangeName + "': " + e + ". Użyto wartości 0.");
    return 0;
  }
}

// ===== FUNKCJA WALIDUJĄCA WARTOŚCI NUMERYCZNE =====
function validateNumericValues(valuesToValidate) {
  var errors = [];

  for (var fieldName in valuesToValidate) {
    var value = valuesToValidate[fieldName];
    if (typeof value !== 'number' || isNaN(value)) {
      errors.push(fieldName + " = '" + value + "' (typ: " + typeof value + ")");
    }
  }

  if (errors.length > 0) {
    var errorMessage = "BŁĄD WALIDACJI: Następujące pola nie są liczbami:\n" + errors.join("\n");
    Logger.log(errorMessage);
    throw new Error(errorMessage);
  }
}

// ===== FUNKCJA WALIDUJĄCA KURSY WALUT I WYCENY PORTFELA =====
function validateCurrencyAndPortfolio(arkuszPortfolio) {
  // Bez przekazanego arkusza funkcja sama pobiera zakładkę Portfolio.
  if (!arkuszPortfolio) {
    arkuszPortfolio = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(shPortfolio);
  }

  var maxRow = arkuszPortfolio.getLastRow();

  // Pobierz kolumny B (ticker), J (kursy walut) i N (wartość total) - jednym wywołaniem
  var tickerRange = arkuszPortfolio.getRange(2, 2, maxRow - 1, 1); // Kolumna B
  var dataRange = arkuszPortfolio.getRange(2, 10, maxRow - 1, 5); // Kolumny J do N (10-14)

  var tickers = tickerRange.getValues();
  var data = dataRange.getValues();

  var errors = [];

  for (var i = 0; i < data.length; i++) {
    var rowNum = i + 2; // Numer wiersza w arkuszu (zaczyna się od 2)
    var ticker = tickers[i][0]; // Kolumna B

    // Pomiń wiersz jeśli ticker jest pusty
    if (ticker === '' || ticker === null || ticker === undefined) {
      continue;
    }

    var kursWaluty = data[i][0]; // Kolumna J (indeks 0)
    var wartoscTotal = data[i][4]; // Kolumna N (indeks 4)

    // Sprawdź kolumnę J - kursy walut (czy są błędy)
    // Pomiń jeśli kurs jest pusty (może być dla aktywów w PLN)
    if (kursWaluty !== '' && kursWaluty !== null && kursWaluty !== undefined) {
      if (typeof kursWaluty === 'string' && kursWaluty.indexOf('#') === 0) {
        errors.push("Wiersz " + rowNum + " (Ticker: " + ticker + ", kolumna J): Błąd kursu waluty = '" + kursWaluty + "'");
      }
    }

    // Sprawdź kolumnę N - wartość total
    // Sprawdź czy wartość total to błąd
    if (typeof wartoscTotal === 'string' && wartoscTotal.indexOf('#') === 0) {
      errors.push("Wiersz " + rowNum + " (Ticker: " + ticker + ", kolumna N): Błąd wartości total = '" + wartoscTotal + "'");
    }

    // Sprawdź czy wartość total to zero (potencjalny problem z wyceną)
    if (typeof wartoscTotal === 'number' && wartoscTotal === 0) {
      errors.push("Wiersz " + rowNum + " (Ticker: " + ticker + ", kolumna N): Wartość total = 0 (możliwy problem z wyceną)");
    }
  }

  if (errors.length > 0) {
    var errorMessage = "BŁĄD WALIDACJI PORTFOLIO: Problem z kursami walut lub wyceną:\n" + errors.join("\n") +
                       "\n\nHistoria NIE została zapisana. Sprawdź kursy walut i spróbuj ponownie.";
    Logger.log(errorMessage);
    throw new Error(errorMessage);
  }

  Logger.log("Walidacja Portfolio: OK - brak błędów kursów walut i wycen.");
}
