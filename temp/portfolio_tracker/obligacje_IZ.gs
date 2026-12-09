function pobierzWspolczynikiIndeksacji() {
  const url = 'https://www.gov.pl/web/finanse/wspolczynniki-indeksacji2';

  try {
    const response = UrlFetchApp.fetch(url);
    const html = response.getContentText();

    const dane = [];
    let tickery = [];

    // Znajdź wszystkie wiersze tabeli <tr>
    const trMatches = html.match(/<tr[^>]*>.*?<\/tr>/gs);

    if (!trMatches) {
      Logger.log('Nie znaleziono wierszy tabeli');
      return [];
    }

    // Znajdź nagłówki z tickerami (IZ0831, IZ0836, itp.)
    trMatches.forEach((tr) => {
      const thMatches = tr.match(/<th[^>]*>(.*?)<\/th>/gs);
      if (thMatches) {
        thMatches.forEach(th => {
          const text = th.replace(/<[^>]*>/g, '').trim();
          if (text.match(/^IZ\d{4}$/)) {
            if (!tickery.includes(text)) {
              tickery.push(text);
            }
          }
        });
      }
    });

    // Przetwarzaj wiersze z danymi
    trMatches.forEach((tr) => {
      const tdMatches = tr.match(/<td[^>]*>(.*?)<\/td>/gs);

      if (tdMatches && tdMatches.length >= 3) {
        // Wyciągnij tekst z komórek
        const cells = tdMatches.map(td => {
          return td.replace(/<[^>]*>/g, '').replace(/&oacute;/g, 'ó').trim();
        });

        // Funkcja do przetwarzania bloku danych (data + tickery)
        const przetworzBlok = (startIndex) => {
          if (startIndex >= cells.length || !cells[startIndex].match(/^\d{2}\.\d{2}\.\d{4}$/)) {
            return null;
          }

          const rekord = { data: cells[startIndex] };
          let cellIndex = startIndex + 1;

          // Dla każdego tickera pobierz współczynnik i odsetki
          tickery.forEach(ticker => {
            if (cellIndex < cells.length) {
              const wspolczynnik = parseFloat(cells[cellIndex].replace(',', '.')) || null;
              rekord[ticker + '_nominalna'] = wspolczynnik ? Math.round(wspolczynnik * 1000 * 100) / 100 : null;
              cellIndex++;
            }
            if (cellIndex < cells.length) {
              rekord[ticker + '_odsetki'] = parseFloat(cells[cellIndex].replace(',', '.')) || null;
              cellIndex++;
            }
          });

          return rekord;
        };

        // Przetwórz pierwszy blok (zaczyna od komórki 0)
        const rekord1 = przetworzBlok(0);
        if (rekord1) {
          dane.push(rekord1);
        }

        // Przetwórz drugi blok (jeśli istnieje)
        const expectedSecondStart = 1 + (tickery.length * 2);
        const rekord2 = przetworzBlok(expectedSecondStart);
        if (rekord2) {
          dane.push(rekord2);
        }
      }
    });

    return dane;

  } catch (error) {
    Logger.log('Błąd: ' + error.toString());
    throw error;
  }
}

function pobierzNominalnaObecna(ticker) {
  try {
    const dane = pobierzWspolczynikiIndeksacji();

    if (dane.length === 0) {
      Logger.log('Brak danych');
      return null;
    }

    // Pobierz dzisiejszą datę w formacie DD.MM.YYYY
    const dzisiaj = new Date();
    const dzisiejszaData = String(dzisiaj.getDate()).padStart(2, '0') + '.' +
                          String(dzisiaj.getMonth() + 1).padStart(2, '0') + '.' +
                          dzisiaj.getFullYear();

    // Znajdź rekord dla dzisiejszej daty
    const rekordDzisiaj = dane.find(rekord => rekord.data === dzisiejszaData);

    let wynik;

    if (rekordDzisiaj) {
      const nominalnaField = ticker + '_nominalna';
      wynik = rekordDzisiaj[nominalnaField] || null;
      Logger.log('Nominalna dla ' + ticker + ' na ' + dzisiejszaData + ': ' + wynik);
    } else {
      // Jeśli nie ma danych na dzisiaj, znajdź najnowsze dostępne
      const najnowszyRekord = dane[dane.length - 1];
      const nominalnaField = ticker + '_nominalna';
      wynik = najnowszyRekord[nominalnaField] || null;
      Logger.log('Nominalna dla ' + ticker + ' (najnowsze z ' + najnowszyRekord.data + '): ' + wynik);
    }

    return wynik;

  } catch (error) {
    Logger.log('Błąd: ' + error.toString());
    return null;
  }
}


// ============================================================
// IZ — WYCENA DZIENNA: WSPÓŁCZYNNIK INDEKSACJI I NAROSŁE ODSETKI
// ============================================================
// Wzory z listów emisyjnych serii IZ (wskaźnik miesięczny, współczynnik indeksacji) oraz
// z załącznika nr 4 do rozporządzenia o obligacjach hurtowych (narosłe odsetki).
// Kwota rozliczeniowa jednej obligacji = cena czysta × współczynnik indeksacji + narosłe odsetki.

const IZ_NOMINAL = 1000;

// Parametry serii: WB = bazowy wskaźnik referencyjny z listu emisyjnego, "pierwszyOkres" = pierwszy
// dzień pierwszego okresu odsetkowego (okresy roczne, 25 sierpnia). Serie spoza tej listy próbuje
// odczytać parametrySeriiIZ() z pliku MF.
const IZ_SERIE = {
  'IZ0831': { wb: 199.53428, oprocentowanie: 0.0175, pierwszyOkres: '2024-08-25', wykup: '2031-08-25' },
  'IZ0836': { wb: 194.28509, oprocentowanie: 0.0200, pierwszyOkres: '2023-08-25', wykup: '2036-08-25' }
};

// Wskaźniki miesięczne Wn opublikowane przez MF. Raz policzonego wskaźnika MF nie zmienia (nawet
// po korekcie GUS), więc te wartości są stałe na zawsze i służą za punkty kontrolne łańcucha.
// Kolejność źródeł: ta tabela → plik MF ("Dane CPI") → wskaźniki m/m z zakładki "Inflacja" tylko
// dla miesięcy, których MF jeszcze nie opublikował. Punkty kontrolne zatrzymują przenoszenie się
// zaokrągleń na piątym miejscu łańcuchem przez kolejne miesiące.
const IZ_WSKAZNIKI_MF = {
  '2023-04': 194.28509, '2023-05': 194.28509, '2023-06': 194.28509,
  '2023-07': 193.89652, '2023-08': 193.89652, '2023-09': 193.12093,
  '2023-10': 193.70029, '2023-11': 195.05619, '2023-12': 195.25125,
  '2024-01': 196.03225, '2024-02': 196.62035, '2024-03': 197.01359,
  '2024-04': 199.18074, '2024-05': 199.37992, '2024-06': 199.57930,
  '2024-07': 202.37341, '2024-08': 202.57579, '2024-09': 202.77836,
  '2024-10': 203.38670, '2024-11': 204.40363, '2024-12': 204.40363,
  '2025-01': 206.44767, '2025-02': 207.06701, '2025-03': 207.48114,
  '2025-04': 208.31107, '2025-05': 207.89445, '2025-06': 208.10234,
  '2025-07': 208.72665, '2025-08': 208.72665, '2025-09': 208.72665,
  '2025-10': 208.93537, '2025-11': 209.14431, '2025-12': 209.14431,
  '2026-01': 210.39918, '2026-02': 211.03037, '2026-03': 213.35171,
  '2026-04': 214.63182, '2026-05': 213.98792, '2026-06': 212.91798,
  '2026-07': 214.62133, '2026-08': 215.26519
};

// Zakładka "Inflacja" (CSV GUS) — te same indeksy kolumn, co COL_INFLACJA w Benchmarki.js.
const IZ_KOL_INFLACJA = { SPOSOB: 2, ROK: 3, MIESIAC: 4, WARTOSC: 5 };
const IZ_INFLACJA_SPOSOB = 'Poprzedni miesiąc = 100';

// Plik MF z archiwum wskaźników ("Dane CPI") i parametrami wszystkich serii ("Indeksowane") —
// używany tylko wtedy, gdy zakładka "Inflacja" nie wystarcza albo trafi się nieznana seria.
const IZ_URL_KALKULATOR_MF = 'https://www.gov.pl/web/finanse/kalkulatory2';

// Cache na czas jednego uruchomienia skryptu.
var _izWskaznikiCache = null;
var _izParametryMFCache = null;
var _izPlikMFCache = null;
var _izProbaPlikuMF = false;
var _izWskaznikiPlikMF = null;   // 'YYYY-MM' -> Wn z pliku MF, po udanym pobraniu

function _izZaokr(liczba, miejsca) {
  const m = Math.pow(10, miejsca);
  return Math.round(liczba * m) / m;
}

// Przyjmuje Date albo 'YYYY-MM-DD' (format dat w "Historia - estymacja"); zwraca datę lokalną bez godziny.
function _izData(wejscie) {
  if (wejscie instanceof Date) return new Date(wejscie.getFullYear(), wejscie.getMonth(), wejscie.getDate());
  const m = (wejscie || '').toString().trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function _izKluczMiesiaca(data) {
  return data.getFullYear() + '-' + ('0' + (data.getMonth() + 1)).slice(-2);
}

function _izPrzesunMiesiac(klucz, delta) {
  const rok = Number(klucz.substring(0, 4));
  const mies = Number(klucz.substring(5, 7));
  return _izKluczMiesiaca(new Date(rok, mies - 1 + delta, 1));
}

function _izDniMiedzy(od, doDnia) {
  return Math.round((doDnia.getTime() - od.getTime()) / 86400000);
}

function _izISO(data) {
  return data.getFullYear() + '-' + ('0' + (data.getMonth() + 1)).slice(-2) + '-' + ('0' + data.getDate()).slice(-2);
}

// Mapa 'YYYY-MM' -> wskaźnik miesięczny Wn: tabela MF z kodu plus miesiące dołożone z zakładki
// "Inflacja". Bez zapytań sieciowych; plik MF dokłada się dopiero przez _izUzupelnijZPlikuMF().
function _izWskaznikiMiesieczne() {
  if (_izWskaznikiCache) return _izWskaznikiCache;

  const zArkusza = _izWskaznikiZArkusza();
  if (!zArkusza) {
    Logger.log('Obligacje IZ: zakładka "' + shInflacja + '" niedostępna lub nieczytelna — '
      + 'używam samej tabeli wskaźników z kodu.');
  }
  _izWskaznikiCache = zArkusza || _izLancuchWskaznikow({});
  return _izWskaznikiCache;
}

// Doczytanie pliku MF, gdy potrzebny miesiąc wychodzi poza tabelę w kodzie. Plik MF jest źródłem
// rozstrzygającym, a zakładka "Inflacja" dokłada już tylko miesiące nowsze niż plik.
// Jedna próba na uruchomienie; łańcuch przebudowujemy od najnowszego miesiąca MF.
function _izUzupelnijZPlikuMF() {
  if (_izProbaPlikuMF) return false;
  _izProbaPlikuMF = true;

  const zMF = _izWskaznikiZPlikuMF();
  if (!zMF) return false;

  _izWskaznikiPlikMF = zMF;
  _izWskaznikiCache = null;
  Logger.log('Obligacje IZ: wskaźniki miesięczne wczytane z pliku MF (do '
    + Object.keys(zMF).sort().pop() + ').');
  return true;
}

// Najnowszy miesiąc tabeli wskaźników zapisanej w kodzie.
function _izNajnowszyMiesiacWKodzie() {
  return Object.keys(IZ_WSKAZNIKI_MF).sort().pop();
}

function _izWskaznikiZArkusza() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(shInflacja);
  if (!sh) return null;

  const dane = sh.getDataRange().getValues();
  const mm = {};   // 'YYYY-MM' -> mnożnik m/m (np. 1,008)

  for (let i = 1; i < dane.length; i++) {
    if ((dane[i][IZ_KOL_INFLACJA.SPOSOB] || '').toString().trim() !== IZ_INFLACJA_SPOSOB) continue;
    const rok = parseInt(dane[i][IZ_KOL_INFLACJA.ROK], 10);
    const mies = parseInt(dane[i][IZ_KOL_INFLACJA.MIESIAC], 10);
    const surowa = dane[i][IZ_KOL_INFLACJA.WARTOSC];
    if (surowa === '' || surowa === null || surowa === undefined) continue;
    // Wartość bywa tekstem z przecinkiem dziesiętnym — parseFloat sam uciąłby część ułamkową.
    const wartosc = parseFloat(surowa.toString().replace(',', '.'));
    if (!rok || !mies || isNaN(wartosc) || wartosc <= 0) continue;
    mm[rok + '-' + ('0' + mies).slice(-2)] = wartosc / 100;
  }

  return Object.keys(mm).length ? _izLancuchWskaznikow(mm) : null;
}

// Wskaźniki miesięczne: tabela MF z kodu i plik MF jako podstawa, wskaźniki m/m z arkusza tylko
// poza ich zakresem.
function _izLancuchWskaznikow(mm) {
  const wn = {};
  Object.keys(IZ_WSKAZNIKI_MF).forEach(function(k) { wn[k] = IZ_WSKAZNIKI_MF[k]; });
  if (_izWskaznikiPlikMF) {
    Object.keys(_izWskaznikiPlikMF).forEach(function(k) { wn[k] = _izWskaznikiPlikMF[k]; });
  }
  const zMF = Object.keys(wn).sort();

  const najstarszy = zMF[0];
  const najnowszy = zMF[zMF.length - 1];

  // W przód — miesiące opublikowane przez GUS już po wydaniu tej wersji kodu.
  let biezaca = wn[najnowszy];
  let klucz = najnowszy;
  for (let i = 0; i < 600; i++) {
    const nast = _izPrzesunMiesiac(klucz, 1);
    if (mm[nast] === undefined) break;
    biezaca = biezaca * mm[nast];
    wn[nast] = _izZaokr(biezaca, 5);
    klucz = nast;
  }

  // Wstecz — tylko dla serii starszych niż tabela. Odtwarzane dzieleniem, więc mogą różnić się
  // od MF na piątym miejscu; IZ0831 i IZ0836 nie sięgają tak daleko.
  biezaca = wn[najstarszy];
  klucz = najstarszy;
  for (let i = 0; i < 600; i++) {
    if (!mm[klucz]) break;
    const poprz = _izPrzesunMiesiac(klucz, -1);
    biezaca = biezaca / mm[klucz];
    wn[poprz] = _izZaokr(biezaca, 5);
    klucz = poprz;
  }

  _izSprawdzZgodnoscZMF(mm);
  return wn;
}

// Kontrola danych z zakładki "Inflacja": przechodzimy tabelą MF, mnożąc jej wartości wskaźnikami
// m/m z arkusza. Rozjazd większy niż zaokrąglenie oznacza nieaktualne, niekompletne albo źle
// sparsowane dane GUS — a to samo źródło zasila miesiące, których w tabeli MF jeszcze nie ma.
function _izSprawdzZgodnoscZMF(mm) {
  const klucze = Object.keys(IZ_WSKAZNIKI_MF).sort();
  const brakujace = [];
  const rozjazdy = [];

  for (let i = 1; i < klucze.length; i++) {
    // Styczeń GUS rewiduje w marcu (nowe wagi koszyka), a MF zostaje przy wstępnym odczycie.
    if (klucze[i].slice(5) === '01') continue;
    const mnoznik = mm[klucze[i]];
    if (mnoznik === undefined) { brakujace.push(klucze[i]); continue; }
    if (Math.abs(IZ_WSKAZNIKI_MF[klucze[i - 1]] * mnoznik - IZ_WSKAZNIKI_MF[klucze[i]]) > 0.0001) {
      rozjazdy.push(klucze[i]);
    }
  }

  if (brakujace.length > 0 || rozjazdy.length > 0) {
    Logger.log('Obligacje IZ: dane z zakładki "' + shInflacja + '" odbiegają od danych MF —'
      + (brakujace.length > 0 ? ' brak miesięcy: ' + brakujace.join(', ') + ';' : '')
      + (rozjazdy.length > 0 ? ' inne wartości: ' + rozjazdy.join(', ') + ';' : '')
      + ' miesiące spoza tabeli MF mogą być policzone błędnie.');
  }
}

// Kalkulator MF jako arkusze w tablicach; jedna próba na uruchomienie, także gdy się nie uda.
function _izPlikMF() {
  if (_izPlikMFCache !== null) return _izPlikMFCache;
  _izPlikMFCache = false;

  try {
    const strona = UrlFetchApp.fetch(IZ_URL_KALKULATOR_MF, { muteHttpExceptions: true }).getContentText();
    const link = strona.match(/href="(\/attachment\/[a-f0-9\-]+)"/);
    if (!link) {
      Logger.log('Obligacje IZ: nie znalazłem linku do kalkulatora MF.');
      return _izPlikMFCache;
    }

    const odp = UrlFetchApp.fetch('https://www.gov.pl' + link[1], { muteHttpExceptions: true });
    if (odp.getResponseCode() !== 200) {
      Logger.log('Obligacje IZ: kalkulator MF — HTTP ' + odp.getResponseCode() + '.');
      return _izPlikMFCache;
    }

    eval(UrlFetchApp.fetch('https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js').getContentText());
    const uint8 = new Uint8Array(odp.getContent().map(function(b) { return b & 0xFF; }));
    const workbook = XLSX.read(uint8, { type: 'array' });

    const dane = {};
    workbook.SheetNames.forEach(function(name) {
      dane[name] = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: '' });
    });
    _izPlikMFCache = dane;

  } catch (error) {
    Logger.log('Obligacje IZ: błąd pobierania kalkulatora MF: ' + error);
  }

  return _izPlikMFCache;
}

// Daty w pliku MF przychodzą jako numer seryjny Excela albo jako Date.
function _izDataZKomorkiXLS(wartosc) {
  if (wartosc instanceof Date) return new Date(wartosc.getFullYear(), wartosc.getMonth(), wartosc.getDate());
  const n = Number(wartosc);
  if (!n || isNaN(n)) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function _izWskaznikiZPlikuMF() {
  const dane = _izPlikMF();
  if (!dane || !dane['Dane CPI']) return null;

  const wn = {};
  dane['Dane CPI'].forEach(function(r) {
    const data = _izDataZKomorkiXLS(r[0]);
    const wartosc = Number(r[3]);
    if (!data || !wartosc || isNaN(wartosc)) return;
    wn[_izKluczMiesiaca(data)] = wartosc;
  });

  return Object.keys(wn).length ? wn : null;
}

function _izParametrySeriiZPlikuMF() {
  const dane = _izPlikMF();
  const wynik = {};
  if (!dane || !dane['Indeksowane']) return wynik;

  dane['Indeksowane'].forEach(function(r) {
    const seria = (r[1] || '').toString().trim().toUpperCase();
    if (!/^IZ\d{4}$/.test(seria)) return;
    const wykup = _izDataZKomorkiXLS(r[2]);
    const pierwszyOkres = _izDataZKomorkiXLS(r[3]);
    const wb = Number(r[4]);
    const oprocentowanie = Number(r[5]);
    if (!wykup || !pierwszyOkres || !wb || !oprocentowanie) return;
    wynik[seria] = {
      wb: wb,
      oprocentowanie: oprocentowanie,
      pierwszyOkres: _izISO(pierwszyOkres),
      wykup: _izISO(wykup)
    };
  });

  return wynik;
}

// Parametry serii: najpierw stałe w kodzie, dla nieznanej serii IZ jednorazowa próba z pliku MF.
function parametrySeriiIZ(ticker) {
  const t = (ticker || '').toString().trim().toUpperCase();
  if (!/^IZ\d{4}$/.test(t)) return null;
  if (IZ_SERIE[t]) return IZ_SERIE[t];
  if (_izParametryMFCache === null) _izParametryMFCache = _izParametrySeriiZPlikuMF();
  return _izParametryMFCache[t] || null;
}

// Czy seria jest już znana BEZ sięgania do sieci — do filtrów w gorącej ścieżce.
function czyZnanaSeriaIZ(ticker) {
  const t = (ticker || '').toString().trim().toUpperCase();
  if (IZ_SERIE[t]) return true;
  return !!(_izParametryMFCache && _izParametryMFCache[t]);
}

function czyTickerIZ(ticker, klasaAktywow) {
  return /^IZ\d{4}$/.test((ticker || '').toString().trim().toUpperCase()) && klasaAktywow === kl_OblPL;
}

// Współczynnik indeksacji SI(d,D,m): interpolacja liniowa między wskaźnikami sprzed trzech i dwóch
// miesięcy, podzielona przez bazowy wskaźnik serii. Zwraca null, gdy brakuje któregoś wskaźnika.
function wspolczynnikIndeksacjiIZ(ticker, dataWejscie) {
  const p = parametrySeriiIZ(ticker);
  const data = _izData(dataWejscie);
  if (!p || !data) return null;

  let wsk = _izWskaznikiMiesieczne();
  if (!wsk) return null;

  const klucz = _izKluczMiesiaca(data);
  let w3 = wsk[_izPrzesunMiesiac(klucz, -3)];
  let w2 = wsk[_izPrzesunMiesiac(klucz, -2)];

  // Miesiąc spoza tabeli w kodzie bierzemy z pliku MF, zanim zaufamy zakładce "Inflacja".
  const poTabeli = _izPrzesunMiesiac(klucz, -2) > _izNajnowszyMiesiacWKodzie();
  if ((w3 === undefined || w2 === undefined || poTabeli) && _izUzupelnijZPlikuMF()) {
    wsk = _izWskaznikiMiesieczne();
    w3 = wsk[_izPrzesunMiesiac(klucz, -3)];
    w2 = wsk[_izPrzesunMiesiac(klucz, -2)];
  }
  if (w3 === undefined || w2 === undefined) return null;

  const dniMiesiaca = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate();
  return _izZaokr((w3 + (data.getDate() - 1) / dniMiesiaca * (w2 - w3)) / p.wb, 5);
}

// Okres odsetkowy [początek, koniec) zawierający dany dzień; null przed pierwszym okresem
// i od dnia wykupu (wtedy kupon jest już wypłacony, a obligacja wykupiona).
function _izOkresOdsetkowy(p, data) {
  const start = _izData(p.pierwszyOkres);
  const wykup = _izData(p.wykup);
  if (!start || !wykup || data < start || data >= wykup) return null;

  let poczatek = start;
  for (let i = 0; i < 40; i++) {
    const koniec = new Date(poczatek.getFullYear() + 1, poczatek.getMonth(), poczatek.getDate());
    if (data < koniec) return { poczatek: poczatek, koniec: koniec };
    poczatek = koniec;
  }
  return null;
}

// Narosłe odsetki wg załącznika nr 4 (ACT/ACT, kupon roczny): N × SI(d) × r × a / D.
// Odsetki liczą się od współczynnika z TEGO dnia, nie z początku okresu — tak liczy je MF.
function narosleOdsetkiIZ(ticker, dataWejscie) {
  const p = parametrySeriiIZ(ticker);
  const data = _izData(dataWejscie);
  if (!p || !data) return null;

  const okres = _izOkresOdsetkowy(p, data);
  if (!okres) return 0;

  const si = wspolczynnikIndeksacjiIZ(ticker, data);
  if (si === null) return null;

  const a = _izDniMiedzy(okres.poczatek, data);
  const dniOkresu = _izDniMiedzy(okres.poczatek, okres.koniec);
  if (a <= 0 || dniOkresu <= 0) return 0;   // dzień wypłaty kuponu = pierwszy dzień nowego okresu

  return _izZaokr(IZ_NOMINAL * si * p.oprocentowanie * a / dniOkresu, 2);
}

// Wartość jednej obligacji na dany dzień. `cenaCzysta` to cena czysta w zł na 1000 zł nominału
// (kurs giełdowy w % × 10); brak ceny oznacza wycenę po zindeksowanym nominale (kurs 100%).
function wartoscIZNaDzien(ticker, dataWejscie, cenaCzysta) {
  const si = wspolczynnikIndeksacjiIZ(ticker, dataWejscie);
  if (si === null) return null;

  const odsetki = narosleOdsetkiIZ(ticker, dataWejscie);
  if (odsetki === null) return null;

  const czysta = Number(cenaCzysta);
  const baza = (cenaCzysta === null || cenaCzysta === undefined || isNaN(czysta) || czysta <= 0)
    ? IZ_NOMINAL
    : czysta;

  return _izZaokr(baza * si + odsetki, 2);
}

// Nominał jednej obligacji IZ na datę transakcji (1000 zł × współczynnik indeksacji) dla przycisku
// „Pobierz nominał" w formularzu zakupu. Zwraca { nominal, seria } albo { komunikat } z powodem,
// dla którego nominału nie da się policzyć - formularz pokazuje go użytkownikowi.
function pobierzNominalIZZFrontendu(ticker, dataTransakcji) {
  const seria = (ticker || '').toString().trim().toUpperCase();
  const data = _izData(dataTransakcji);
  if (!data) return { komunikat: 'Nieprawidłowa data transakcji.' };
  if (data > _izData(new Date())) return { komunikat: 'Data transakcji jest w przyszłości.' };

  const p = parametrySeriiIZ(seria);
  if (!p) return { komunikat: 'Nie znam parametrów serii ' + seria + '.' };

  if (data < _izData(p.pierwszyOkres) || data >= _izData(p.wykup)) {
    return { komunikat: 'Seria ' + seria + ' jest indeksowana od ' + p.pierwszyOkres + ' do ' + p.wykup + ' - data transakcji jest poza tym okresem.' };
  }

  const si = wspolczynnikIndeksacjiIZ(seria, data);
  if (si === null) return { komunikat: 'Brak danych o inflacji potrzebnych dla tej daty.' };

  return { nominal: _izZaokr(IZ_NOMINAL * si, 2), seria: seria };
}
