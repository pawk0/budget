//@OnlyCurrentDoc
/**
 * SKRYPT: Generowanie podsumowania transakcji sprzedaży z parami Zakup-Sprzedaż
 *
 * GŁÓWNE ZASADY DZIAŁANIA:
 * 1. Pobiera transakcje zakupu, sprzedaży, splitów i dywidend z arkusza "Transakcje"
 * 2. Grupuje transakcje według klucza: Konto##Ticker##Klasa##Waluta
 * 3. Koryguje ilości i ceny zakupów na podstawie splitów (SPLIT ADJUSTMENT)
 * 4. Dla każdej sprzedaży dopasowuje zakupy metodą FIFO (pierwsze kupione, pierwsze sprzedane),
 *    a sprzedaż ze wskazanym zakupem (kolumna O w Transakcje) - tylko do tego zakupu, w całości
 * 5. Dywidendy są obliczane dla każdej pary z uwzględnieniem już przetworzonych sprzedaży
 * 6. Prowizje są proporcjonalnie rozdzielane: prowizja sprzedaży z korektą w ostatniej parze tej sprzedaży,
 *    prowizja zakupu z korektą w parze, która zamyka ten zakup
 * 7. Prowizje są ZAWSZE w PLN i dodawane/odejmowane po przeliczeniu ceny przez kurs FX
 * 8. Oblicza koszt zakupu, przychód ze sprzedaży, zysk, dywidendy i rentowność dla każdej pary;
 *    koszt i przychód zaokrąglone do groszy, a zysk i rentowność liczone z tych kwot (zysk = przychód - koszt)
 * 9. Wszystkie wartości liczbowe (O-T) są wyliczane przez skrypt, nie przez formuły
 * 10. Kolumny Q i S zawierają zysk/stratę z dywidendą oraz rentowność z dywidendą
 *
 * SPLIT ADJUSTMENT:
 * - Forward split (10:1): 100 akcji @ 50 PLN → 1000 akcji @ 5 PLN
 * - Reverse split (1:3): 300 akcji @ 2 PLN → 100 akcji @ 6 PLN
 * - Sprzedaż przeliczana przez splity po jej dacie, żeby dopasowanie liczyło się w tych samych
 *   jednostkach co zakupy; cena zakupu, cena sprzedaży i liczba w parze - w jednostkach z dnia sprzedaży
 *
 * DYWIDENDY:
 * - Przypadek 1: Dywidenda między datą zakupu a datą sprzedaży (włącznie)
 * - Przypadek 2: Dywidenda PO sprzedaży (opóźniona wypłata) - tylko dla ostatniej pary z zakupu
 *   i tylko jeśli nie było kolejnego zakupu między sprzedażą a dywidendą
 * - Stan posiadania uwzględnia już przetworzone sprzedaże (FIFO)
 * - Jeśli dywidenda i sprzedaż są tego samego dnia, dywidenda należy się
 * - Dywidendy zaokrąglane do 4 miejsc po przecinku
 *
 * KONFIGURACJA:
 * - includeWaluty: false = wyklucza transakcje na klasie "Waluty", true = uwzględnia wszystko
 */

function generateSprzedazPodsumowanie() {
  // === KONFIGURACJA ===
  var includeWaluty = false;

  // === INICJALIZACJA ARKUSZY ===
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheetSource = spreadsheet.getSheetByName(shTransakcje);
  var sheetTarget = spreadsheet.getSheetByName(shSellSummary);

  // === POBRANIE I FILTROWANIE DANYCH ===
  // A:M z wierszem i wskazaniem zakupu (kolumna O) jako właściwościami - przetrwają filtrowanie i sortowanie
  var dataRange = odczytajTransakcje(sheetSource);
  dataRange.forEach((row, idx) => { row.wierszArkusza = idx + 2; });

  var dataFiltered = dataRange.filter(row => {
    if(!row[0] || !["Zakup","Sprzedaż","Split","Dywidenda / Odsetki"].includes(row[6])) return false;
    if(!includeWaluty && row[5] === "Waluty") return false;
    return true;
  });

  dataFiltered.sort((a,b) => new Date(a[1]) - new Date(b[1]));
  var wskazaniaZakupow = wskazaniaZakupowDlaWierszy(dataFiltered, spreadsheet.getSpreadsheetTimeZone());

  // === GRUPOWANIE TRANSAKCJI ===
  let tickers = new Map();
  dataFiltered.forEach((row, idx) => {
    let key;

    if (row[6] === "Dywidenda / Odsetki") {
      let fullKey = `${row[0]}##${row[2]}##${row[5]}##${row[3]}`;
      let baseKey = `${row[0]}##${row[2]}##${row[5]}##`;

      let matchedKey = null;

      if (tickers.has(fullKey)) {
        matchedKey = fullKey;
      } else {
        matchedKey = Array.from(tickers.entries())
          .find(([k, txs]) =>
            k.startsWith(baseKey) &&
            txs.some(t => t.type === "Zakup" || t.type === "Sprzedaż")
          )?.[0];
      }

      key = matchedKey || fullKey;
    } else {
      key = `${row[0]}##${row[2]}##${row[5]}##${row[3]}`;
    }

    if(!tickers.has(key)) tickers.set(key, []);

    let splitRatio = 1;
    if(row[6] === "Split" && row[7]) {
      let splitParts = row[7].toString().split(':');
      if(splitParts.length === 2) {
        let numerator = parseFloat(splitParts[0]);
        let denominator = parseFloat(splitParts[1]);
        if(numerator > 0 && denominator > 0) {
          splitRatio = numerator / denominator;
        }
      }
    }

    tickers.get(key).push({
      date: new Date(row[1]),
      type: row[6],
      qty: row[6] === "Split" ? splitRatio : (parseFloat(row[7]?.toString().replace(',','.')) || 0),
      price: parseFloat(row[8]?.toString().replace(',','.')) || 0,
      fee: parseFloat(row[9]?.toString().replace(',','.')) || 0,
      fx: parseFloat(row[10]?.toString().replace(',','.')) || 0,
      totalPLN: Number(row[12]) || 0,
      name: row[4] || '',
      kluczZakupu: wskazaniaZakupow ? wskazaniaZakupow.klucze[idx] : null,
      wskazanie: wskazaniaZakupow ? wskazaniaZakupow.wskazania[idx] : null
    });
  });



  // === TWORZENIE PAR Z DYWIDENDAMI ===
  let pairs = [];
  // Błąd danych wskazanego zakupu przerywa obliczenia; zakładka wynikowa zostaje bez zmian
  let bladDanych = null;

  tickers.forEach((txs, key) => {
    if(bladDanych) return;
    let buys = txs.filter(t => t.type === "Zakup");
    let sells = txs.filter(t => t.type === "Sprzedaż");
    let splits = txs.filter(t => t.type === "Split");
    let dividends = txs.filter(t => t.type === "Dywidenda / Odsetki");

    // === KOREKTA SPLITÓW ===
    buys.forEach(buy => {
      let cumulativeSplitRatio = 1;
      splits.forEach(split => {
        if(split.date > buy.date) {
          cumulativeSplitRatio *= split.qty;
        }
      });

      if(cumulativeSplitRatio !== 1) {
        buy.qty = buy.qty * cumulativeSplitRatio;
        buy.price = buy.price / cumulativeSplitRatio;
      }
    });

    // Sprzedaż przeliczana do tych samych jednostek co zakupy (po wszystkich splitach).
    // Split w dniu sprzedaży traktowany jak wcześniejszy - jak w FIFO.js.
    sells.forEach(sell => {
      let splitMultiplier = 1;
      splits.forEach(split => {
        if(split.date > sell.date) {
          splitMultiplier *= split.qty;
        }
      });
      sell.splitMultiplier = splitMultiplier;
      sell.originalPrice = sell.price;
      if(splitMultiplier !== 1) {
        sell.qty = sell.qty * splitMultiplier;
        sell.price = sell.price / splitMultiplier;
      }
    });

    buys.sort((a,b) => a.date - b.date);

    // Zapamiętaj oryginalne ilości i inicjalizuj qtySold oraz nierozdzieloną prowizję zakupu
    buys.forEach(buy => {
      buy.originalQty = buy.qty;
      buy.qtySold = 0;
      buy.remainingFee = buy.fee;
    });

    // === FIFO Z DYWIDENDAMI ===
    sells.forEach(sell => {
      if(bladDanych) return;
      // Sprzedaż wskazanego zakupu: jedna para z tym zakupem, całość albo część jego pozostałego stanu
      let kandydaci = buys;
      if(sell.wskazanie) {
        bladDanych = sprawdzWskazanyZakup(sell, buys, key);
        if(bladDanych) return;
        let wskazany = buys.find(b => b.kluczZakupu === sell.wskazanie.klucz && Number(b.qty.toFixed(8)) > 0);
        // Równość z dokładnością 8 miejsc zamyka zakup bez resztki z zaokrągleń
        if(Number(sell.qty.toFixed(8)) === Number(wskazany.qty.toFixed(8))) sell.qty = wskazany.qty;
        kandydaci = [wskazany];
      }

      let remainingQty = sell.qty;
      let sellUnitFee = sell.fee / sell.qty;
      let remainingSellFee = sell.fee;

      // Zliczanie wierszy dla korekty prowizji
      let tempQty = remainingQty;
      let matchCount = 0;
      for(let i = 0; tempQty > 0 && i < kandydaci.length; i++) {
        if(kandydaci[i].qty > 0) {
          matchCount++;
          tempQty -= Math.min(tempQty, kandydaci[i].qty);
        }
      }

      let currentMatch = 0;
      for(let i = 0; remainingQty > 0 && i < kandydaci.length; i++) {
        let buy = kandydaci[i];
        if(buy.qty > 0) {
          let matchQty = Math.min(remainingQty, buy.qty);
          let buyUnitFee = buy.fee / buy.originalQty;
          currentMatch++;

          // Para zamykająca zakup dostaje resztę jego prowizji - suma H z par równa się prowizji zakupu
          let zamykaZakup = Number((buy.qty - matchQty).toFixed(8)) === 0;
          let buyFee = zamykaZakup
            ? Math.round(buy.remainingFee * 100) / 100
            : Math.round((buyUnitFee * matchQty) * 100) / 100;
          buy.remainingFee -= buyFee;

          // Ostatnia para sprzedaży dostaje resztę jej prowizji - suma L z par równa się prowizji sprzedaży
          let sellFee;
          if(currentMatch === matchCount) {
            sellFee = Math.round(remainingSellFee * 100) / 100;
          } else {
            sellFee = Math.round((sellUnitFee * matchQty) * 100) / 100;
            remainingSellFee -= sellFee;
          }

          // === OBLICZANIE DYWIDEND DLA PARY ===
          let pairDividends = 0;

          // Czy to ostatnia para z tego zakupu? (cały zakup będzie sprzedany)
          let isLastPairFromBuy = (buy.qty - matchQty) === 0;

          dividends.forEach(dividend => {
            let includeDividend = false;

            // === PRZYPADEK 1: Dywidenda między zakupem a sprzedażą (włącznie) ===
            if(dividend.date > buy.date && dividend.date <= sell.date) {
              includeDividend = true;
            }

            // === PRZYPADEK 2: Dywidenda PO sprzedaży (opóźniona wypłata) ===
            // Tylko dla ostatniej pary z tego zakupu
            // i tylko jeśli nie było kolejnego zakupu tego tickera między sprzedażą a dywidendą
            if(isLastPairFromBuy && dividend.date > sell.date) {
              // Sprawdź czy jest jakiś zakup między sprzedażą a dywidendą
              let hasBuyBetween = buys.some(b =>
                b.date > sell.date && b.date <= dividend.date
              );

              if(!hasBuyBetween) {
                includeDividend = true;
              }
            }

            // === OBLICZ DYWIDENDĘ DLA PARY ===
            if(includeDividend) {
              // Oblicz globalny stan posiadania na dzień dywidendy
              let globalHoldings = 0;
              buys.forEach(b => {
                if(b.date <= dividend.date) {
                  globalHoldings += b.originalQty;
                }
              });

              // Odejmij sprzedaże PRZED dniem dywidendy
              sells.forEach(s => {
                if(s.date < dividend.date) {
                  globalHoldings -= s.qty;
                }
              });

              // Dywidenda PO sprzedaży (Przypadek 2): stan w dniu dywidendy był już 0,
              // ale dywidenda należała się na podstawie stanu przed sprzedażą
              if(dividend.date > sell.date) {
                // Przywróć stan sprzed tej sprzedaży
                globalHoldings += sell.qty;
              }

              // Dywidenda per akcja
              if(globalHoldings > 0) {
                let divPerShare = dividend.totalPLN / globalHoldings;

                // Ile akcji Z TEGO ZAKUPU było w posiadaniu?
                let buyHoldingsOnDivDate = buy.originalQty - buy.qtySold;

                // Proporcja akcji dla tej pary
                let proportionOfBuyHoldings = matchQty / buyHoldingsOnDivDate;
                let divForBuyOnThisDate = divPerShare * buyHoldingsOnDivDate;

                pairDividends += divForBuyOnThisDate * proportionOfBuyHoldings;
              }
            }
          });

          // Zaokrąglenie do 4 miejsc po przecinku
          pairDividends = Math.round(pairDividends * 10000) / 10000;

          // === TWORZENIE WIERSZA ===
          let [konto,ticker,klasa,waluta] = key.split("##");

          // Koszt i przychód zaokrąglone do groszy od razu, a zysk liczony z zaokrąglonych kwot - Q = P - O
          let buyPricePLN = buy.price * buy.fx;
          let sellPricePLN = sell.price * sell.fx;
          let buyTotal = Math.round((matchQty * buyPricePLN + buyFee) * 100) / 100;
          let sellTotal = Math.round((matchQty * sellPricePLN - sellFee) * 100) / 100;
          let profit = Math.round((sellTotal - buyTotal) * 100) / 100;
          let profitWithDiv = Math.round((profit + pairDividends) * 100) / 100;
          let profitability = buyTotal > 0 ? Math.round((profit / buyTotal) * 10000) / 10000 : 0;
          let profitabilityWithDiv = buyTotal > 0 ? Math.round((profitWithDiv / buyTotal) * 10000) / 10000 : 0;
          let daysHeld = Math.floor((sell.date - buy.date) / (1000 * 60 * 60 * 24));

          // G, K, N pokazywane w jednostkach z dnia sprzedaży; koszt, przychód i dywidendy bez zmian.
          let displayBuyPrice = buy.price;
          let displayQty = matchQty;
          if(sell.splitMultiplier !== 1) {
            displayBuyPrice = Math.round(buy.price * sell.splitMultiplier * 1e8) / 1e8;
            displayQty = Math.round(matchQty / sell.splitMultiplier * 1e8) / 1e8;
          }

          pairs.push([
            ticker,                              // A
            buy.name || ticker,                  // B
            klasa,                               // C
            konto,                               // D
            waluta,                              // E
            buy.date.toLocaleDateString('pl-PL'), // F
            displayBuyPrice,                     // G
            buyFee,                              // H
            buy.fx,                              // I
            sell.date.toLocaleDateString('pl-PL'), // J
            sell.originalPrice,                  // K
            sellFee,                             // L
            sell.fx,                             // M
            displayQty,                          // N
            buyTotal,                            // O - Koszt zakupu
            sellTotal,                           // P - Przychód sprzedaży
            profit,                              // Q - Zysk/Strata PLN
            profitability,                       // R - Rentowność
            daysHeld,                            // S - Dni do sprzedaży
            pairDividends,                       // T - Dywidendy
            profitWithDiv,                       // U - Zysk/Strata PLN + dywidenda
            profitabilityWithDiv                 // V - Rentowność z dywidendą
          ]);


          // Aktualizuj stan zakupu
          buy.qty -= matchQty;
          buy.qtySold += matchQty;
          remainingQty -= matchQty;
        }
      }
    });
  });

  // === BŁĄD DANYCH ===
  // Z menu: okno z komunikatem. Bez interfejsu wyjątek idzie dalej.
  if(bladDanych) {
    Logger.log("BŁĄD danych transakcji - podsumowanie sprzedaży nie zostało wygenerowane: " + bladDanych);
    let ui = null;
    try { ui = SpreadsheetApp.getUi(); } catch (bladUi) { ui = null; }
    if (!ui) throw bladDanych;
    ui.alert("Podsumowanie sprzedaży - błąd w transakcjach",
      bladDanych + "\n\nPopraw tę transakcję w zakładce " + shTransakcje + " i uruchom „Wygeneruj podsumowanie sprzedaży” ponownie. "
      + "Zakładka " + shSellSummary + " nie została zmieniona.",
      ui.ButtonSet.OK);
    return;
  }

  // === USUNIĘCIE FILTRÓW ===
  var filter = sheetTarget.getFilter();
  if(filter) {
    filter.remove();
    Logger.log("Usunięto aktywne filtry");
  }

  sheetTarget.getRange("A2:V").clearContent();

  // === ZAPISYWANIE WYNIKÓW ===
  if(pairs.length > 0) {
    sheetTarget.getRange(2, 1, pairs.length, 22).setValues(pairs);
    Logger.log(`✓ ${pairs.length} par`);
  }
}

function sprawdzWskazanyZakup(sell, buys, key) {
  // Zwraca treść błędu wskazania sprzedaży albo null. Ilości w jednostkach po wszystkich splitach,
  // w komunikacie - w jednostkach z dnia sprzedaży.
  let wskazanie = sell.wskazanie;
  if(wskazanie.blad) return wskazanie.blad + "\n" + wskazanie.opis;
  let wskazany = buys.find(b => b.kluczZakupu === wskazanie.klucz && Number(b.qty.toFixed(8)) > 0);
  if(!wskazany) {
    let kod = buys.some(b => b.kluczZakupu === wskazanie.klucz) ? "sprzedany" : "brak";
    return komunikatWskazanegoZakupu(kod, key, wskazanie) + "\n" + wskazanie.opis;
  }
  let pozostalo = Number(wskazany.qty.toFixed(8));
  let sprzedano = Number(sell.qty.toFixed(8));
  if(sprzedano > pozostalo) {
    let m = sell.splitMultiplier || 1;
    return komunikatWskazanegoZakupu("liczba", key, wskazanie,
      Number((pozostalo / m).toFixed(8)), Number((sprzedano / m).toFixed(8))) + "\n" + wskazanie.opis;
  }
  return null;
}