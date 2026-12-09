/*====================================================================================================================================*
  FIFO Script Credits: Keith Frislid - Think Stocks (https://www.youtube.com/watch?v=T47pgIS67_M&t=205s)
  ====================================================================================================================================
  Collaboration: rjscripts0001 with Planet Finance. Using Think Stocks FIFO Script with his permission to create our own Investment Portfolio Tracker and sharing it with our Planet Finance community.
  ====================================================================================================================================
  Instructions:
  - If building tracker from scratch, copy this script and paste it in Script editor (Tools -> Script editor -> Paste Script -> Save -> Run -> Close Tab).
  - If you downloaded the ready-to-use Planet Finance Investment Portfolio Tracker from collaboration websites or Patreon no need to copy/paste this code as the ready-to-use versions automatically include the script.
 *====================================================================================================================================*/

function generateTrade(stockQuant, stockPrice, action, totalPLN, waluta, kluczZakupu) {
  // Generuje obiekt reprezentujący transakcję
  return {
    shares: stockQuant,
    price: stockPrice,
    action: action,
    totalPLN: totalPLN,
    waluta: waluta,
    kluczZakupu: kluczZakupu || null
  };
}

/*
 * SPRZEDAŻ WSKAZANEGO ZAKUPU (bez FIFO)
 * Kolumna O „Wskazane zakupy" w Transakcje, wypełniana tylko na wierszu Sprzedaż: „RRRR-MM-DD | kwota",
 * czyli data zakupu i jego kwota z kolumny M. Pusta komórka = FIFO. Sprzedaż zabiera ze wskazanego
 * zakupu liczbę z kolumny H, najwyżej jego pozostały stan; reszta zakupu zostaje w kolejce FIFO.
 * Funkcje niżej są wspólne dla FIFO.js, Sell_Summary.js, Historia estymacja i formularza sprzedaży.
 */
const KOLUMNA_WSKAZANE_ZAKUPY = 15;

function odczytajTransakcje(arkuszTransakcji) {
  // Jeden odczyt Transakcje A2:O: kolumna O trafia do właściwości .wskazanie, wiersz jest skracany do A:M.
  // Arkusz bez kolumny O (starszy układ) - odczyt A2:M, wszystkie sprzedaże liczone FIFO.
  const maKolumneO = arkuszTransakcji.getMaxColumns() >= KOLUMNA_WSKAZANE_ZAKUPY;
  const dane = arkuszTransakcji.getRange(maKolumneO ? 'A2:O' : 'A2:M').getValues();
  if (maKolumneO) dane.forEach(row => { row.wskazanie = row[14]; row.length = 13; });
  return dane;
}

function parsujWskazanieZakupu(wartosc) {
  // Zwraca null (pusta komórka), { data, grosze, tekst } albo { blad }. Kwota tolerancyjna:
  // spacje, „zł", przecinek lub kropka dziesiętna.
  if (wartosc === '' || wartosc === null || wartosc === undefined) return null;
  const tekst = String(wartosc).trim();
  if (tekst === '') return null;
  const blad = { blad: 'Nie można odczytać wskazanego zakupu w kolumnie „Wskazane zakupy": „' + tekst + '". '
    + 'Wpisz jeden zakup w formacie RRRR-MM-DD | kwota, np. 2024-09-02 | 4160,00 '
    + '(data zakupu i kwota z kolumny M wiersza zakupu).' };
  if (wartosc instanceof Date) return blad;
  const czesci = tekst.split('|');
  if (czesci.length !== 2) return blad;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(czesci[0].trim());
  if (!m) return blad;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return blad;
  const kwotaTekst = czesci[1].replace(/[\s  ]/g, '').replace(/zł$/i, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(kwotaTekst)) return blad;
  return { data: m[1] + '-' + m[2] + '-' + m[3], grosze: Math.round(Number(kwotaTekst) * 100), tekst: tekst };
}

function _dataTransakcjiTekst(data, strefa) {
  // Data z kolumny B jako RRRR-MM-DD w strefie arkusza; godzina doklejona do daty nie przeszkadza.
  const d = (data instanceof Date) ? data : new Date(data);
  if (isNaN(d.getTime())) return null;
  return Utilities.formatDate(d, strefa, 'yyyy-MM-dd');
}

function kluczZakupu(data, kwotaPLN, strefa) {
  // Klucz zakupu: data + kwota z kolumny M w groszach. Nie zmienia się przy splicie, sortowaniu i migracji.
  const dataTekst = _dataTransakcjiTekst(data, strefa);
  if (dataTekst === null) return null;
  return dataTekst + '|' + Math.round(Number(kwotaPLN) * 100);
}

function _kwotaZGroszy(grosze) {
  return (grosze / 100).toFixed(2).replace('.', ',');
}

function wskazaniaZakupowDlaWierszy(wiersze, strefa) {
  // Dla listy wierszy Transakcje (z .wskazanie) zwraca tablice równoległe { klucze, wskazania }:
  // klucz każdego Zakupu oraz wskazanie każdej Sprzedaży. Bez żadnego wskazania zwraca null -
  // silniki liczą wtedy samo FIFO.
  const maWskazania = wiersze.some(r => r[6] === 'Sprzedaż' && parsujWskazanieZakupu(r.wskazanie) !== null);
  if (!maWskazania) return null;

  const klucze = wiersze.map(r => r[6] === 'Zakup' ? kluczZakupu(r[1], r[12], strefa) : null);
  const wskazania = wiersze.map(r => {
    if (r[6] !== 'Sprzedaż') return null;
    const w = parsujWskazanieZakupu(r.wskazanie);
    if (w === null) return null;
    const dataSprzedazy = _dataTransakcjiTekst(r[1], strefa);
    w.opis = 'Data: ' + (dataSprzedazy || String(r[1]))
      + (r.wierszArkusza ? ', wiersz ' + r.wierszArkusza + ' zakładki ' + shTransakcje : '');
    if (!w.blad) {
      w.klucz = w.data + '|' + w.grosze;
      if (dataSprzedazy !== null && w.data > dataSprzedazy) {
        w.blad = 'Wskazany zakup z dnia ' + w.data + ' jest późniejszy niż sprzedaż. '
          + 'Wskaż zakup z datą nie późniejszą niż data sprzedaży.';
      }
    }
    return w;
  });
  return { klucze: klucze, wskazania: wskazania };
}

function komunikatWskazanegoZakupu(kod, grupa, wskazanie, pozostalo, sprzedano) {
  // Treść błędu wskazanego zakupu - wspólna dla Portfolio, Sprzedaż Podsumowanie i Historia estymacja.
  const czesci = String(grupa).split('##');
  const pozycja = czesci[1] + ' (Konto: ' + czesci[0] + ')';
  const zakup = 'zakup z dnia ' + wskazanie.data + ' na kwotę ' + _kwotaZGroszy(wskazanie.grosze) + ' zł';
  if (kod === 'brak') {
    return 'Nie znaleziono wskazanego zakupu: ' + pozycja + ', ' + zakup + '. '
      + 'Sprawdź datę i kwotę z kolumny M wiersza zakupu.';
  }
  if (kod === 'sprzedany') {
    return 'Wskazany ' + zakup + ' (' + pozycja + ') jest już w całości sprzedany.';
  }
  return 'Sprzedaż obejmuje więcej jednostek, niż zostało ze wskazanego zakupu: ' + pozycja + ', ' + zakup
    + ' - pozostało ' + pozostalo + ' szt., a sprzedaż obejmuje ' + sprzedano + ' szt.';
}

function generateFifo(security, actions, quantity, price, totalCostPLN, currency, cena_nominalna, opisyTransakcji, wskazaniaZakupow) {
  // Generuje portfel na podstawie danych transakcyjnych. Regułą domyślną jest FIFO.
  // opisyTransakcji (opcjonalne) - dla każdej transakcji tekst z datą i numerem wiersza w Transakcje,
  // dopisywany do komunikatu błędu danych. Bez tego parametru komunikat nie wskazuje wiersza.
  // wskazaniaZakupow (opcjonalne) - wynik wskazaniaZakupowDlaWierszy() dla tych samych transakcji;
  // sprzedaż ze wskazaniem zamyka wskazany zakup zamiast najstarszego. Bez parametru - samo FIFO.
  const gdzieBlad = (i) => (opisyTransakcji && opisyTransakcji[i]) ? "\n" + opisyTransakcji[i] : "";
  // Zakupy, które pojawiły się w portfelu - odróżnia „już sprzedany" od „nie ma takiego zakupu"
  const zakupyWidziane = new Set();
  let portfolio = new Map();
  for(var i = 0; i<security.length; i++){
    let ticker = security[i].toString();
    let category = ticker.split("##")[2]
    let action = actions[i].toString();
    let stockQuant = Number(quantity[i]);
    let stockPrice = Number(price[i]);
    let nominalna = Number(cena_nominalna[i]);
    if(category == kl_KorpoPL || (category == kl_OblPL && nominalna > 1)){
      if (nominalna == 1) {nominalna = 100}
      stockPrice = 100*Number(totalCostPLN[i]) /  Number(quantity[i]) / Number(currency[i]) / nominalna
    } else{
      stockPrice = Number(totalCostPLN[i]) /  Number(quantity[i]) / Number(currency[i])
    }
    let totalPLN = Number(totalCostPLN[i]) / stockQuant;
    let waluta = Number(currency[i]);
    let klucz = (wskazaniaZakupow && action == "Zakup") ? wskazaniaZakupow.klucze[i] : null;
    let trade = generateTrade(stockQuant, stockPrice, action, totalPLN, waluta, klucz);
    if (klucz) zakupyWidziane.add(ticker + "##" + klucz);

    // Obsługa różnych rodzajów transakcji
    if(action == "Wpłata środków" || action == "Zakup" || action.toUpperCase() == "DRIP"){
      let activeTrades = portfolio.get(ticker);
      if(activeTrades == null){
        portfolio.set(ticker, [trade]);
      } else {
        activeTrades.push(trade);
      }
    }

    if(action.toUpperCase() == "SPLIT"){
      let activeTrades = portfolio.get(ticker);
      if (activeTrades == null || activeTrades.length === 0) {
        throw "Próbujesz wykonać split aktywa, którego nie posiadasz w portfelu - sprawdź dane transakcji: "
        + "\nKonto: " + ticker.split("##")[0]
        + "\nTicker: " + ticker.split("##")[1]
        + "\nKlasa aktywów: " + ticker.split("##")[2]
        + "\nWaluta: " + ticker.split("##")[3]
        + gdzieBlad(i);
      }
      let ratio = quantity[i].toString().split(":");
      activeTrades.forEach((trade) =>{
        trade.shares = trade.shares * ratio[0];
        trade.price = trade.price / ratio[0];
        trade.shares = trade.shares / ratio[1];
        trade.price = trade.price * ratio[1];
        trade.totalPLN = trade.totalPLN / ratio[0];
        trade.totalPLN = trade.totalPLN * ratio[1];
      });
    }

    if(action == "Sprzedaż"){
      let activeTrades = portfolio.get(ticker);
      let precision = 8;


      if (activeTrades == null || activeTrades.length === 0) {
        throw "Próbujesz sprzedać aktywo, którego nie posiadasz w portfelu - sprawdź dane transakcji: "
        + "\nKonto: " + ticker.split("##")[0]
        + "\nTicker: " + ticker.split("##")[1]
        + "\nKlasa aktywów: " + ticker.split("##")[2]
        + "\nWaluta: " + ticker.split("##")[3]
        + gdzieBlad(i);
      }

      // Sprzedaż wskazanego zakupu: zabiera z niego całą sprzedaną liczbę (najwyżej pozostały stan), pomija kolejkę FIFO
      let wskazanie = wskazaniaZakupow ? wskazaniaZakupow.wskazania[i] : null;
      if (wskazanie) {
        const gdzie = gdzieBlad(i) || "\n" + wskazanie.opis;
        if (wskazanie.blad) throw wskazanie.blad + gdzie;
        const idx = activeTrades.findIndex(t => t.kluczZakupu === wskazanie.klucz);
        if (idx < 0) {
          const kod = zakupyWidziane.has(ticker + "##" + wskazanie.klucz) ? "sprzedany" : "brak";
          throw komunikatWskazanegoZakupu(kod, ticker, wskazanie) + gdzie;
        }
        const pozostalo = Number(Number(activeTrades[idx].shares).toFixed(precision));
        const sprzedano = Number(Number(trade.shares).toFixed(precision));
        if (sprzedano > pozostalo) {
          throw komunikatWskazanegoZakupu("liczba", ticker, wskazanie, pozostalo, sprzedano) + gdzie;
        }
        // Częściowa sprzedaż pomniejsza pakiet - zostaje na swoim miejscu w kolejce FIFO
        if (sprzedano < pozostalo) {
          activeTrades[idx].shares = Number((pozostalo - sprzedano).toFixed(precision));
          continue;
        }
        activeTrades.splice(idx, 1);
        if (activeTrades.length == 0) portfolio.delete(ticker);
        continue;
      }


      let sharesToSell = Number(Number(trade.shares).toFixed(precision));
      while (sharesToSell > 0){
        sharesToSell = Number(Number(sharesToSell).toFixed(precision));

        if (activeTrades.length > 0){
          let itemToSell = activeTrades[0];
          itemToSell.shares = Number(Number(itemToSell.shares).toFixed(precision));

          if(itemToSell.shares == sharesToSell){
            sharesToSell = 0;
            activeTrades.splice(0,1);
          } else if(itemToSell.shares < sharesToSell){
            sharesToSell -= itemToSell.shares;
            activeTrades.splice(0,1);
          } else {
            itemToSell.shares -= sharesToSell;
            sharesToSell = 0;
          }

        } else {
          throw "Próbujesz sprzedać więcej jednostek, niż posiadasz w portfelu - popraw transakcję: "
            + ticker.split("##")[1] + " (Konto: " + ticker.split("##")[0] + ")"
            + gdzieBlad(i);
        }
      }

      if(activeTrades.length == 0){
        portfolio.delete(ticker);
      }
    }
  }
  return portfolio;
}

function przeliczPortfolio(){
  // Oblicza wartości portfela na podstawie transakcji FIFO
  const startTime = new Date();
  Logger.log("Start skryptu Przelicz Portfolio: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"))

  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheetSource = spreadsheet.getSheetByName(shTransakcje);
  var sheetTarget = spreadsheet.getSheetByName(shPortfolio);

  // BLOK 1: ODCZYT I WCZYTANIE DANYCH
  var dataRange = odczytajTransakcje(sheetSource);
  // Numer wiersza arkusza jako właściwość tablicy wiersza - przetrwa filtrowanie i sortowanie
  dataRange.forEach((row, idx) => { row.wierszArkusza = idx + 2; });
  dataRange = removeEmptyLines(dataRange);
  Logger.log(`Wczytano ${dataRange.length} wierszy z zakładki Transakcje`);

  // BLOK 2: FILTROWANIE + SORTowanie chronologiczne (FIFO: Split → Zakup → Sprzedaż)
  const validActions = ["Zakup", "DRIP", "Split", "Sprzedaż", "Wpłata środków"];
  const dataRangeFiltered = dataRange.filter(transakcja => validActions.includes(transakcja[6]));

  const priority = {
    "Split": 1,        // 1. Split modyfikuje istniejące
    "Zakup": 2,        // 2. Zakup dodaje nowe pozycje
    "Sprzedaż": 3,     // 3. Sprzedaż usuwa (musi być PO zakupie)
    "DRIP": 4,
    "Wpłata środków": 4
  };

  dataRangeFiltered.sort((a, b) => {
    let dateA = new Date(a[1]); // B = data (YYYY-MM-DD → 00:00:00)
    let dateB = new Date(b[1]);

    if (dateA < dateB) return -1;
    if (dateA > dateB) return 1;

    // Ten sam dzień: priorytet + tie-breaker ticker + oryginalny indeks
    let prioA = priority[a[6]] || 99;
    let prioB = priority[b[6]] || 99;

    if (prioA !== prioB) return prioA - prioB;

    // Tie-breaker: ticker (Zakup  przed Sprzedaż )
    let tickerA = (a[2] || '').toString();
    let tickerB = (b[2] || '').toString();
    if (tickerA !== tickerB) return tickerA.localeCompare(tickerB);

    // Stabilność: oryginalna kolejność w dataRange
    return dataRange.indexOf(a) - dataRange.indexOf(b);
  });
  Logger.log(`Dane gotowe: ${dataRangeFiltered.length} transakcji (${Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss")})`);

  // BLOK 3: PRZETWARZANIE FIFO
  let returnArry = [];
  if (dataRangeFiltered.length > 0) {
    var klucz = dataRangeFiltered.map(row => {
      const rawTicker = (row[2] || '').toString();
      const isCash = rawTicker === 'Gotówka';
      const isCurrency = rawTicker.startsWith('Waluty_');
      const ticker = (isCash || isCurrency)
        ? rawTicker
        : rawTicker.toUpperCase();

      return row[0] + '##' + ticker + '##' + row[5] + '##' + row[3];
    });

    var [ , , , , , , rodzajTransakcji, liczba, cena, , kursWaluty, nominalna, totalPLN] =
      transposeMatrix(dataRangeFiltered);

    const strefa = spreadsheet.getSpreadsheetTimeZone();
    const opisyTransakcji = dataRangeFiltered.map(row => {
      const data = (row[1] instanceof Date) ? Utilities.formatDate(row[1], strefa, "yyyy-MM-dd") : String(row[1]);
      return "Data: " + data + ", wiersz " + row.wierszArkusza + " zakładki " + shTransakcje;
    });
    const wskazaniaZakupow = wskazaniaZakupowDlaWierszy(dataRangeFiltered, strefa);

    // Błąd danych transakcji blokuje przeliczenie - Portfolio zostaje bez zmian.
    // Z menu: okno z komunikatem. Bez interfejsu (łańcuch dzienny) wyjątek idzie dalej.
    let portfolio;
    try {
      portfolio = generateFifo(klucz, rodzajTransakcji, liczba, cena, totalPLN, kursWaluty, nominalna, opisyTransakcji, wskazaniaZakupow);
    } catch (e) {
      Logger.log("BŁĄD danych transakcji - Portfolio nie zostało przeliczone: " + e);
      let ui = null;
      try { ui = SpreadsheetApp.getUi(); } catch (bladUi) { ui = null; }
      if (!ui) throw e;
      ui.alert("Przelicz portfolio - błąd w transakcjach",
        e + "\n\nPopraw tę transakcję w zakładce " + shTransakcje + " i uruchom „Przelicz portfolio” ponownie. "
        + "Zakładka " + shPortfolio + " nie została zmieniona.",
        ui.ButtonSet.OK);
      return;
    }

    // BLOK 4: AGREGACJA POZYCJI
    portfolio.forEach((value, key) => {
      let shares = 0, totalCost = 0, totalPLN = 0, totalWaluta = 0;
      value.forEach(trade => {
        shares += trade.shares;
        totalCost += trade.shares * trade.price;
        totalWaluta += trade.shares * trade.waluta;
        totalPLN += trade.shares * trade.totalPLN;
      });

      var splitMyText = key.split("##");
      var account = splitMyText[0];
      var ticker = splitMyText[1];
      var category = splitMyText[2];
      var currency = splitMyText[3].toUpperCase();

      let name, avgPrice, avgWaluta;
      if (ticker == "Gotówka") {
        name = "Gotówka";
        ticker = "";
        shares = "";
        avgPrice = "";
        avgWaluta = "";
        totalPLN = '';
      } else {
        avgPrice = totalCost / shares;
        avgWaluta = totalWaluta / shares;
        name = '=VLOOKUP(INDIRECT("B"&ROW());Transakcje!$C$2:$E;3;0)';
      }

      returnArry.push([account, ticker, name, category, currency, shares, avgPrice, totalPLN, avgWaluta]);
    });

  }

  // BLOK 5: ZAPIS + FORMATOWANIE
  // Czyszczenie także przy pustym wyniku - po sprzedaży wszystkiego nie może zostać poprzedni stan
  sheetTarget.getRange("A2:I").clearContent();
  if(returnArry.length > 0) {
    // Gdy pozycji jest więcej niż wierszy - dołożenie wierszy z formułami J:Q skopiowanymi z ostatniego wiersza
    const maxWierszy = sheetTarget.getMaxRows();
    const brakujaceWiersze = returnArry.length + 1 - maxWierszy;
    if (brakujaceWiersze > 0 && maxWierszy >= 2) {
      sheetTarget.insertRowsAfter(maxWierszy, brakujaceWiersze);
      sheetTarget.getRange(maxWierszy, 10, 1, 8)
        .copyTo(sheetTarget.getRange(maxWierszy + 1, 10, brakujaceWiersze, 8));
    }
    sheetTarget.getRange(2, 1, returnArry.length, 9).setValues(returnArry);
  }
  Logger.log("Portfolio przygotowane i zapisane: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"))

  formatPorfolio();
  Logger.log("Formatowanie Portfolio zakończone: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"))


  const skipRunKursy = PropertiesService
    .getScriptProperties()
    .getProperty(SKIP_RUNKURSY_PROPERTY) === '1';

  if (!skipRunKursy) {
    PropertiesService.getScriptProperties().setProperty('br_status', '1');
    PropertiesService.getScriptProperties().setProperty('br_fail_count', '0');
    kurs(startTime);
  } else {
    Logger.log('[przeliczPortfolio] Pomijam runKursy(), bo przeliczPortfolio zostało uruchomione z masterDaily/dziennyPrzeliczPortfolio.');
  }

  Logger.log("Koniec skryptu Przelicz Portfolio: " + Utilities.formatDate(new Date(), 'CET', "yyyy-MM-dd HH:mm:ss"));

  //Tworzenie Triggera dla IssuesChecker
  scheduleIssueChecker();
}

function formatPorfolio() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(shPortfolio);

  var lastRow = sheet.getRange("A:A").getValues().filter(String).length;
  if (lastRow < 2) {
    return;
  }

  // Fetch data for columns A:N
  var dataRange = sheet.getRange(2, 1, lastRow - 1, 14).getValues(); // Columns A:N

  // Filter out rows based on column N and other conditions
  var filteredData = dataRange.filter(row => !(row[13] == 0 && row[13] !== "" && row[1] === "" && row[2] === "Gotówka"));

  // Sort data
  filteredData.sort((a, b) => {
    // Sort by column A (ascending), ignoring empty rows
    if (a[0] === "" && b[0] !== "") return 1;
    if (b[0] === "" && a[0] !== "") return -1;
    if (a[0] !== b[0]) return a[0] > b[0] ? 1 : -1;

    // Sort by column D (move "Gotówka" to the top, then ascending)
    if (a[3] === "Gotówka" && b[3] !== "Gotówka") return -1;
    if (b[3] === "Gotówka" && a[3] !== "Gotówka") return 1;
    if (a[3] !== b[3]) return a[3] > b[3] ? 1 : -1;

    // Sort by column N (descending)
    return b[13] - a[13];
  });

  // Clear content in columns A:I
  sheet.getRange(2, 1, lastRow - 1, 9).clearContent();

  // Write the cleaned and sorted data back to columns A:I
  if (filteredData.length > 0) {
    var outputData = filteredData.map(row => row.slice(0, 9)); // Extract only columns A:I
    sheet.getRange(2, 1, outputData.length, 9).setValues(outputData);
  }

  // Formatting for columns A:I
  var formattedRange = sheet.getRange(2, 1, filteredData.length, 9);
  formattedRange.setHorizontalAlignment('left')
    .setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setFontFamily('Arial');

  sheet.getRange(2, 5, filteredData.length, 1) // Column E (Currency)
    .setHorizontalAlignment('center');

  sheet.getRange(2, 6, filteredData.length, 4) // Columns F to I
    .setHorizontalAlignment('right');
}

// Pomocnicza funkcja do transponowania macierzy
function transposeMatrix(matrix) {
  return matrix[0].map((col, i) => matrix.map(row => row[i]));
}

// Pomocnicza funkcja do usuwania pustych wierszy z tablicy
function removeEmptyLines(dataRange) {
  var filteredData = dataRange.filter(row => row.some(cell => cell !== ''));
  return filteredData;
}
