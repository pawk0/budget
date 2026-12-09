// ============================================================
// GENEROWANIE HISTORII — ESTYMACJA
// Odtwarza dzienny stan portfela z "Transakcje" i wycenia go cenami historycznymi (NBP, Yahoo,
// Analizy.pl, BiznesRadar, stockwatch.pl, FT Markets, dane MF obligacji), z interpolacją luk.
// Wynik: "Historia - estymacja"; notowania: "Historia - ceny"; agregat dzienny: "Historia".
// Uruchamiane z paneli (Historia_estymacja_UI_BE.js, Historia_zbiorcza_UI_BE.js) i łańcucha triggerów.
// ============================================================

// Miękki budżet przebiegu; różnica do twardego limitu to margines na trwające zapytanie i zapis.
const HISTORIA_LIMIT_MS = 5 * 60 * 1000; // 5 min — margines bezpieczeństwa do twardego limitu GAS (6 min)
const HISTORIA_TWARDY_LIMIT_MS = 6 * 60 * 1000; // twardy limit czasu wykonania Apps Script

// Podłoga rezerwy czasu na domknięcie wyceny i zapis wyniku; dla dużych arkuszy podnoszona dynamicznie.
const HISTORIA_REZERWA_ZAPIS_MS = 40 * 1000;

// Szacowany koszt zapisu wyniku na wiersz - podnosi rezerwę zapisu dla dużych arkuszy.
const HISTORIA_SZACOWANY_MS_NA_WIERSZ_ZAPISU = 0.3;
const HISTORIA_ZAPAS_STALY_ZAPISU_MS = 30 * 1000; // formatowanie + przycięcie siatki + margines
// Szacowany koszt pełnego przepisania „Historia - ceny" na wiersz.
const HISTORIA_SZACOWANY_MS_NA_WIERSZ_CEN = 0.6;
const HISTORIA_ZAPAS_STALY_ZAPISU_CEN_MS = 5 * 1000;
// Szacowany koszt zapisu różnicowego „Historia - ceny" na dopisywany wiersz.
const HISTORIA_MS_NA_NOWY_WIERSZ_CEN = 0.6;
// Podłoga rezerwy zapisu „Historia - ceny" - stały narzut API, formatowania i przycięcia siatki.
const HISTORIA_REZERWA_ZAPIS_CEN_MIN_MS = 10 * 1000;

// Rezerwa na domknięcie wyniku (od końca pętli dnia do zapisu wyniku): koszt na wiersz i podłoga.
const HISTORIA_SZACOWANY_MS_NA_WIERSZ_DOMKNIECIA = 0.2;
const HISTORIA_REZERWA_DOMKNIECIA_MIN_MS = 15 * 1000;
// Zapis różnicowy dokleja nowe notowania na końcu, więc zakładka stopniowo przestaje być
// posortowana po tickerze i dacie. Gdy udział wierszy poza kolejnością przekroczy ten próg,
// najbliższy zapis robi jedno pełne, posortowane przepisanie i arkusz sam się porządkuje.
const HISTORIA_CENY_PROG_UPORZADKOWANIA = 0.10;
// Zapis różnicowy: bloki zmian oddzielone co najwyżej tyloma wierszami idą jednym setValues.
const HISTORIA_CENY_SKLEJ_LUKA_WIERSZY = 200;

// Maksymalna liczba ogniw łańcucha dokańczania (ogniwa 2..N zużywają dzienny limit czasu triggerów).
const HISTORIA_MAX_OGNIW    = 10;
// Ile ogniw z HISTORIA_MAX_OGNIW zostaje dla ogniwa domykającego (pętla dnia + wycena + zapis wyniku).
const HISTORIA_OGNIW_NA_ZAPIS = 2;
// Miękki budżet ogniwa „tylko pobieranie" - bez zapisu wyniku, więc bez rezerwy na zapis i domknięcie.
const HISTORIA_LIMIT_POBIERANIE_MS = 5 * 60 * 1000;
const HISTORIA_TRIGGER_ZA_MS = 60 * 1000; // ~1 min (minimalna sensowna granulacja .at())
// Ile minut bez oznak życia uznajemy łańcuch dokańczania za martwy: każde ogniwo to najwyżej budżet
// przebiegu plus odstęp triggera, do tego zapas. Wspólne dla obu paneli (estymacja i zbiorcza).
const HISTORIA_KONTYNUACJA_ZAPAS_MIN = 8;
const HISTORIA_KONTYNUACJA_MAX_MIN = Math.ceil(
  HISTORIA_MAX_OGNIW * (HISTORIA_LIMIT_MS + HISTORIA_TRIGGER_ZA_MS) / 60000) + HISTORIA_KONTYNUACJA_ZAPAS_MIN;

// ── Rotacja kolektorów między ogniwami ──────────────────────────────────
// Faza A biegnie przed nałożeniem cen, faza B po nim (na wierszach bez ceny); rotacja działa
// wewnątrz fazy, a budżet pobierania jest dzielony między fazy.
const HISTORIA_UDZIAL_FAZY_A = 0.5;   // ile czasu pozostałego po NBP wolno zużyć fazie A
// NBP jest poza rotacją i podziałem: tani i potrzebny wszystkim wierszom walutowym.
const HISTORIA_KOLEJKA_FAZA_A = ['Yahoo', 'Analizy.pl'];
const HISTORIA_KOLEJKA_FAZA_B = ['akcje PL', 'Catalyst', 'FT Markets', 'fundusze .TFI'];
// Bezpiecznik liczby tur kolektorów w ogniwie pobierającym; pętla zwykle kończy się wcześniej.
const HISTORIA_MAX_TUR_KOLEKTOROW = 6;
// Przerwa w posiadaniu krótsza od tego progu nie jest warta osobnego zapytania do źródła.
// Wspólne dla obu torów wyznaczania zakresów: z kandydatów i z wierszy wyniku.
const KANDYDACI_MIN_PRZERWA_DNI = 30;
// O tyle dni cofamy początek przedziału, żeby forward-fill miał czym wycenić pierwszy dzień
// posiadania, gdy wypada w dzień bez notowań.
const KANDYDACI_PADDING_DNI = 10;

// "Dead man's switch" (patrz Historia_estymacja_UI_BE.js) — gdy ogniwo padnie awaryjnie, ten trigger je wznowi.
const HISTORIA_BEZPIECZNIK_ZA_MS = 6.5 * 60 * 1000; // 6,5 min — zapas nad limitem 6 min

// Twarde bezpieczniki pętli stron scraperów BiznesRadar akcje/.TFI/Catalyst.
const AKCJE_MAX_STRON     = 60;              // twardy bezpiecznik pętli stron
const TFI_MAX_STRON       = 60;              // twardy bezpiecznik pętli stron
const CATALYST_MAX_STRON        = 60;              // twardy bezpiecznik pętli stron
// Forward-fill dla Catalyst szerszy niż gdzie indziej — obligacje korporacyjne handlują się rzadko.
const CATALYST_FILL_BRACKET_DNI = 60; // gdy istnieje też późniejsze notowanie — do 60 dni wstecz
const CATALYST_FILL_MAX_DNI     = 14; // bez późniejszego notowania — tylko 14 dni wstecz

// "Jakość danych": Wysoka = cena/kurs z dokładnej daty, Przybliżona = realna cena nie z dokładnej daty
// (forward-fill / cena czysta Catalyst), Szacunkowa = interpolacja (szacowanie cen), Brak = brak ceny i interpolacji.
const JAKOSC_WYSOKA      = 'Wysoka';
const JAKOSC_PRZYBLIZONA = 'Przybliżona';
const JAKOSC_SZACUNKOWA  = 'Szacunkowa';
const JAKOSC_BRAK        = 'Brak';
// Ranga jakości (niżej=gorzej) dla zasady "najsłabsze ogniwo" przy konsolidacji jakości; Szacunkowa=0.5 mieści się między Przybliżoną a Brakiem.
const JAKOSC_RANGA       = {
  [JAKOSC_BRAK]: 0,
  [JAKOSC_SZACUNKOWA]: 0.5,
  [JAKOSC_PRZYBLIZONA]: 1,
  [JAKOSC_WYSOKA]: 2
};

// Kolumny robocze tablicy `wyniki` (od pętli dnia do agregacji obligacji, 14 kolumn) — inny układ niż finalny zapisywany arkusz;
// przycinane do COL_OUT_* przed scaleniem z resztą arkusza.
const COL_DATA = 0, COL_KONTO = 1, COL_TICKER = 2, COL_KLASA = 3, COL_WALUTA = 4,
      COL_LICZBA = 5, COL_SREDNIA_CENA_ZAKUPU = 6, COL_KOSZT_PLN = 7,
      COL_SREDNI_KURS_ZAKUP = 8, COL_KURS_Z_DNIA = 9, COL_CENA_Z_DNIA = 10,
      COL_WARTOSC_Z_DNIA = 11, COL_JAKOSC = 12, COL_ZRODLO = 13;
// Finalny, zapisywany układ arkusza (po przycięciu, 9 kolumn A:I) — Wartość z dnia PLN/Jakość/Źródło
// mają własne stałe COL_OUT_*, używane od scalenia z resztą arkusza wzwyż.
const COL_OUT_WARTOSC_Z_DNIA = 6, COL_OUT_JAKOSC = 7, COL_OUT_ZRODLO = 8;
// Nagłówek finalnego układu - wzorzec dla zapisu i dla każdego odczytu zapisanego
// arkusza; czytelnicy porównują cały nagłówek.
const HISTORIA_NAGLOWEK_FINALNY = [
  'Data', 'Konto', 'Ticker', 'Klasa aktywów', 'Waluta',
  'Liczba', 'Wartość z dnia PLN', 'Jakość danych', 'Źródło danych'
];

// Czy nagłówek odczytanego arkusza "Historia - estymacja" zgadza się z HISTORIA_NAGLOWEK_FINALNY
// co do wszystkich 9 kolumn. `nag` — pierwszy wiersz odczytu A1:I1.
function _czyNaglowekHistoriiOK(nag) {
  if (!nag) return false;
  return HISTORIA_NAGLOWEK_FINALNY.every(function(nazwa, i) {
    return (nag[i] || '').toString().trim() === nazwa;
  });
}

// Krótki opis rozjazdu nagłówka do logu — która kolumna i co w niej zastaliśmy.
function _opisRoznicyNaglowka(nag) {
  const roznice = [];
  HISTORIA_NAGLOWEK_FINALNY.forEach(function(nazwa, i) {
    const faktyczna = (nag && nag[i] != null) ? nag[i].toString().trim() : '';
    if (faktyczna !== nazwa) roznice.push('kol. ' + (i + 1) + ': oczekiwano „' + nazwa + '", jest „' + faktyczna + '"');
  });
  return roznice.join('; ');
}
// Kolumny tymczasowe, używane WYŁĄCZNIE podczas przetwarzania (pętla dnia i wycena), przed konsolidacją
// "najsłabsze ogniwo" do COL_JAKOSC/COL_ZRODLO.
const COL_TEMP_FX_JAKOSC = 12, COL_TEMP_FX_ZRODLO = 13,
      COL_TEMP_CENA_JAKOSC = 14, COL_TEMP_CENA_ZRODLO = 15;

// Ile dni wstecz forward-fillu traktujemy jako normalne (Wysoka) — dłuższa przerwa oznacza Przybliżona.
const FORWARD_FILL_PROG_WYSOKA = 5;

// ── Szacowanie cen (interpolacja) ─────────────────────────────
// Interpolacja liniowa między kotwicami (cena realna, transakcja, bieżąca cena z "Arkusz techniczny").
// Brak późniejszej kotwicy: true = przedłuż ostatnią cenę płasko (Szacunkowa), false = zostaw Brak.
const SZACOWANIE_PRZEDLUZ_OSTATNIA = true;
// Etykieta w kolumnie "Źródło danych" dla wiersza wycenionego interpolacją.
const SZACOWANIE_ZRODLO = 'Szacowanie';
// Ile dni od dataEnd pozycja musi mieć wiersz, żeby dołożyć kotwicę bieżącej ceny (chroni przed
// ciągnięciem dawno zamkniętej pozycji w stronę dzisiejszej ceny).
const SZACOWANIE_BIEZACA_TOLERANCJA_DNI = 7;

// ── Splity: korekta cen notowań względem liczby sztuk z FIFO ─────────
// Okno wokół daty transakcji Split, w którym szukamy skoku notowań (dni kalendarzowe w każdą stronę).
const HISTORIA_SPLIT_OKNO_DNI = 31;
// Najmniejsza proporcja splitu (przy scaleniu - jej odwrotność) rozpoznawana po skoku notowań.
const HISTORIA_SPLIT_MIN_PROPORCJA = 2;
// Źródła, które przeliczają historię notowań wstecz o split - wartość domyślna, gdy nie da się rozpoznać.
const HISTORIA_SPLIT_ZRODLA_PRZELICZAJACE = ['Yahoo', 'FT Markets'];

// Próg "już pokryty" dla inline'owych kolektorów BiznesRadar (akcje, Catalyst, .TFI) — 3 dni pokrywa jeden weekend.
const KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI = 3;

// Próg dziury WEWNĄTRZ już-pokrytego zakresu (sama świeżość wyżej nie wystarcza) — 10 dni z zapasem
// nad klastrem świątecznym, a wciąż wyłapuje realnie przerwane pobranie.
const KOLEKTOR_MAX_LUKA_DNI_ZAKRES = 10;

// ── Yahoo: rozpoznawanie par krypto ────────────────
// Waluty fiat mogące wystąpić w parze krypto (BTC/USD, BTC-USD, BTCUSD) — odwzorowanie z
// getKursKryptoYahoo(); dla pary spoza USD liczymy BASE-USD × kurs USD/FIAT.
const KRYPTO_WALUTY_FIAT = ['USD', 'EUR', 'PLN', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD'];

// Czy skrypt sam ustawia formatowanie warunkowe kolumn "Jakość" w obu zakładkach.
const FORMATOWANIE_JAKOSCI_W_SKRYPCIE = true;

// Zapis przez usługę Sheets API (szybszą niż setValues); false - zapis przez setValues.
const HISTORIA_ZAPIS_PRZEZ_API = true;

// Rozmiar porcji przy zapisie przez Sheets API — cała tablica w jednym żądaniu bywa odrzucana (limit rozmiaru JSON).
const HISTORIA_ZAPIS_CHUNK = 25000;

// generujHistorieEstymacja() wymaga obiektu "opcje" z panelu albo z łańcucha dokańczania:
//   { zakres: {typ:'pelny'|'czesciowy', dataOd, dataDo, konta}, pobierzOdNowa, szacowanieCen, wymusZapis, agregujObligacjeDetaliczne }

// Bramka jakości przed zapisem wyniku: gdy nowy wynik jest wyraźnie gorszy od arkusza, nic nie nadpisujemy.
const HISTORIA_GUARD_WLACZONY = true;
// Próg spadku średniej jakości (w pkt proc., ważonej JAKOSC_RANGA, liczonej na wierszach obecnych
// w obu wersjach), powyżej którego zapis jest wstrzymywany.
const HISTORIA_PROG_POGORSZENIA_PP = 2;
// Ile przykładowych tickerów/walut pokazujemy w raporcie panelu przy źródle, które nic nie zwróciło.
const HISTORIA_LIMIT_TICKEROW_RAPORT = 10;

// Dwupoziomowa bramka rozmiaru CAŁEGO pliku (limit Sheets: 10 mln komórek po siatce). Ostrzeżenie = info
// w panelu. Blokada = odmowa zapisu wyniku (status 'za-duzo'), arkusz nietknięty.
const HISTORIA_LIMIT_KOMOREK_OSTRZEZENIE = 6000000;
const HISTORIA_LIMIT_KOMOREK_BLOKADA     = 8000000;

// ── Historia zbiorcza ───────────────────────────────────────────────
// Odczyt "Historia - estymacja" porcjami; budżet czasu sprawdzany jest między porcjami.
const HISTORIA_ZBIORCZA_ODCZYT_CHUNK = 5000;
// Podłoga rezerwy czasu na fazę zapisu (setValues + flush + zamrożenie O:Q + przycięcie siatki).
const HISTORIA_ZBIORCZA_REZERWA_ZAPIS_MS = 90 * 1000;
// Szacowany koszt zapisu jednego dnia (wiersz z formułami XIRR/Zysk/Drawdown); rośnie z liczbą transakcji.
const HISTORIA_ZBIORCZA_SZACOWANY_MS_NA_DZIEN = 60;
// Maksymalna liczba ogniw łańcucha dokańczania dla tej funkcji (osobno od estymacji).
const HISTORIA_ZBIORCZA_MAX_OGNIW = 5;


// Miękki budżet TEGO przebiegu: HISTORIA_LIMIT_MS dla ogniwa pełnego, HISTORIA_LIMIT_POBIERANIE_MS
// dla ogniwa „tylko pobieranie". Ustawiany na starcie generujHistorieEstymacja().
let _limitPrzebieguMs = HISTORIA_LIMIT_MS;

// Rezerwa na zapis wyniku obowiązująca w tym przebiegu — podłoga HISTORIA_REZERWA_ZAPIS_MS, podnoszona dla
// dużych arkuszy, nadpisywana od nowa co przebieg.
let _rezerwaZapisuAktywnaMs = HISTORIA_REZERWA_ZAPIS_MS;
// Rezerwa wyliczona na starcie przebiegu (z arkusza sprzed zapisu) — punkt odniesienia dla logu,
// gdy pętla dnia podniesie ją na podstawie własnego wyniku.
let _rezerwaZapisuPoczatkowaMs = HISTORIA_REZERWA_ZAPIS_MS;
// Rezerwa na domknięcie wyniku w tym przebiegu - aktualizowana razem z rezerwą na zapis wyniku.
let _rezerwaDomknieciaAktywnaMs = HISTORIA_REZERWA_DOMKNIECIA_MIN_MS;

// Rezerwa na zapis „Historia - ceny" - niezerowa dopiero po pierwszym realnym zapytaniu kolektora.
let _rezerwaZapisCenAktywnaMs = 0;
// Rozmiar rezerwy policzony przy wczytaniu mapy — trzymany osobno, żeby włączenie rezerwy
// przy pierwszym pobraniu nie wymagało ponownego liczenia kluczy mapy.
let _rezerwaZapisCenPelnaMs = 0;
// Czy zapis „Historia - ceny" pójdzie pełnym przepisaniem (rezerwa z rozmiaru zakładki),
// czy różnicowo (rezerwa z liczby dopisywanych wierszy).
let _rezerwaZapisCenPelnePrzepisanie = false;
// Nowe klucze dołożone do wspólnej mapy od ostatniego zapisu - podstawa rezerwy różnicowej.
let _oczekujaceNoweWierszeCen = 0;
// Moment startu bieżącego przebiegu (ms). Ustawiany w generujHistorieEstymacja().
let _startPrzebieguMs = 0;

// Kolektor ucięty budżetem: flaga „niedokończone" dla przebiegu i licznik ucięć, po którym
// rotacja rozpoznaje, który kolektor nie zdążył.
function _oznaczUciecieKolektora(stan) {
  if (!stan) return;
  stan.niedokonczone = true;
  stan.uciec = (stan.uciec || 0) + 1;
}

// Wołane przy każdym realnym zapytaniu do źródła - włącza rezerwę na zapis „Historia - ceny".
function _oznaczPobranieCen() {
  _rezerwaZapisCenAktywnaMs = _rezerwaZapisCenPelnaMs;
  _liczbaZapytanCen++;
}
// Ile notowań doszło do „Historia - ceny" w tym przebiegu - sygnał postępu dla łańcucha dokańczania.
let _nowychWierszyCen = 0;
// ── Model układu fizycznego „Historia - ceny" ───────────────────────
// Klucz → { w: numer wiersza, v: treść wiersza }; pozwala zapisać tylko zmienione wiersze.
let _ukladHistoriaCeny = null;
let _ukladLiczbaKluczy = 0;
// Wiersze, których nie da się zmapować na klucz, oraz klucze występujące dwa razy. Jedno
// i drugie potrafi usunąć tylko pełne przepisanie, więc ich obecność je wymusza.
let _ukladObceWiersze = 0;
let _ukladDuplikaty = 0;
// Ile wierszy łamie porządek (ticker, data). Rośnie przez doklejanie nowych notowań na końcu.
let _ukladPozaPorzadkiem = 0;
// Ticker i data ostatniego fizycznego wiersza — do liczenia porządku przy doklejaniu w pamięci.
let _ukladOstatniWiersz = null;
// Zapytania do źródeł w tym przebiegu; zero = kolektory nie zdążyły zacząć (brak czasu, nie brak pracy).
let _liczbaZapytanCen = 0;

// Szacowany czas pełnego przepisania „Historia - ceny" - górne oszacowanie dla bramki bezpieczeństwa.
function _szacowanyCzasZapisuCenMs(liczbaWierszy) {
  return liczbaWierszy * HISTORIA_SZACOWANY_MS_NA_WIERSZ_CEN + HISTORIA_ZAPAS_STALY_ZAPISU_CEN_MS;
}

// Szacowany czas zapisu wyniku (zapis + formatowanie + przycięcie siatki). Celowo zawyżony, bo służy
// bramkom: lepiej odmówić zapisu, który by się zmieścił, niż zacząć taki, którego nie da się dokończyć.
function _szacowanyCzasZapisuMs(liczbaWierszy) {
  return liczbaWierszy * HISTORIA_SZACOWANY_MS_NA_WIERSZ_ZAPISU + HISTORIA_ZAPAS_STALY_ZAPISU_MS;
}

// Rezerwa czasu na domknięcie wyniku - każda faza domykająca przechodzi po całej tablicy `wyniki`.
function _rezerwaDomknieciaDlaWierszy(liczbaWierszy) {
  return Math.max(HISTORIA_REZERWA_DOMKNIECIA_MIN_MS,
    liczbaWierszy * HISTORIA_SZACOWANY_MS_NA_WIERSZ_DOMKNIECIA);
}

// Rezerwa czasu, jaką pętla dnia i kolektory muszą zostawić na zapis wyniku. To NIE jest czas zapisu:
// od szacowanego zapisu odejmujemy margines, który i tak dzieli budżet miękki (HISTORIA_LIMIT_MS)
// od twardego limitu Apps Script — dopiero nadwyżka ponad ten margines musi zostać odjęta od czasu
// pracy. Nigdy poniżej podłogi HISTORIA_REZERWA_ZAPIS_MS.
function _rezerwaZapisuDlaWierszy(liczbaWierszy) {
  return Math.max(
    HISTORIA_REZERWA_ZAPIS_MS,
    _szacowanyCzasZapisuMs(liczbaWierszy) - (HISTORIA_TWARDY_LIMIT_MS - HISTORIA_LIMIT_MS)
  );
}

// Sygnał „przekroczono budżet czasu" dla pętli dnia; kolektory mają własną bramkę.
function _budzetPrzekroczony(startTime) {
  return (new Date() - startTime)
    > (_limitPrzebieguMs - _rezerwaZapisuAktywnaMs - _rezerwaDomknieciaAktywnaMs);
}

// Rezerwa na zapis „Historia - ceny" w tej chwili przebiegu: 0 bez pobrań, stała przy pełnym
// przepisaniu, przy zapisie różnicowym rośnie z liczbą oczekujących nowych wierszy.
function _rezerwaZapisCenMs() {
  if (!_rezerwaZapisCenAktywnaMs) return 0;   // nic nie pobrano — nie ma czego zapisywać
  // Pełne przepisanie przepisuje całą zakładkę niezależnie od liczby nowych wierszy.
  if (_rezerwaZapisCenPelnePrzepisanie) return _rezerwaZapisCenAktywnaMs;
  return Math.max(HISTORIA_REZERWA_ZAPIS_CEN_MIN_MS,
    Math.round(_oczekujaceNoweWierszeCen * HISTORIA_MS_NA_NOWY_WIERSZ_CEN));
}

// Moment (ms epoch), w którym kończy się wspólny budżet kolektorów tego przebiegu.
function _terminBudzetuKolektorowMs(startTime) {
  return startTime.getTime() + (_limitPrzebieguMs - _rezerwaZapisuAktywnaMs
    - _rezerwaDomknieciaAktywnaMs - _rezerwaZapisCenMs());
}

// Czas ostatniego kroku każdego kolektora (grupa Yahoo, spółka, ticker FT) - pozwala nie zaczynać
// kroku, który nie zmieści się w budżecie.
const _ostatniKrokKolektoraMs = {};
const _krokOtwartyOd = {};
// Zapas na niedoszacowanie: kolejny krok bywa wolniejszy od poprzedniego.
const KOLEKTOR_ZAPAS_KROKU = 1.3;

// Wołane przy każdym realnym pobraniu. Zamyka pomiar poprzedniego kroku i otwiera nowy, więc
// wystarczy jedno wywołanie na kolektor — czas kroku znamy od drugiego pobrania wzwyż.
function _zacznijKrokKolektora(nazwa) {
  const teraz = Date.now();
  if (_krokOtwartyOd[nazwa]) _ostatniKrokKolektoraMs[nazwa] = teraz - _krokOtwartyOd[nazwa];
  _krokOtwartyOd[nazwa] = teraz;
}

// Czy zaczynać kolejny krok tego kolektora; bez zmierzonego kroku decyduje sam budżet.
function _brakCzasuNaKrok(startTime, nazwa) {
  if (_budzetPrzekroczonyKolektor(startTime)) return true;
  const krok = _ostatniKrokKolektoraMs[nazwa];
  if (!krok) return false;
  const termin = Math.min(_terminFazyMs || Number.MAX_SAFE_INTEGER,
    _terminBudzetuKolektorowMs(startTime));
  return (Date.now() + krok * KOLEKTOR_ZAPAS_KROKU) > termin;
}

// Bramka budżetu kolektorów: termin fazy z rotacji i wspólny budżet pomniejszony o rezerwy,
// w tym o rezerwę na zapis „Historia - ceny", który następuje już po tej bramce.
function _budzetPrzekroczonyKolektor(startTime) {
  // Termin przydzielony temu kolektorowi (rotacja): udział fazy i plaster pojedynczego kolektora.
  // Trzymamy go w zmiennej pliku, żeby obowiązywał WEWNĄTRZ kolektorów, bez zmiany ich sygnatur.
  if (_terminFazyMs && Date.now() > _terminFazyMs) return true;
  return Date.now() > _terminBudzetuKolektorowMs(startTime);
}

// ── Rotacja kolektorów: stan przebiegu i wspólna pętla fazy ───────────────
// Pozycja startowa przyniesiona przez stan łańcucha i pozycja przekazywana kolejnemu ogniwu
// (indeksy w HISTORIA_KOLEJKA_FAZA_A / _B; zera przy starcie z panelu).
let _kolejkaNastepna = { a: 0, b: 0 };
// Termin bieżącej fazy (ms epoch); 0 = faza bez własnego limitu.
let _terminFazyMs = 0;

// Ile tickerów wymagających ceny rynkowej ma notowania w „Historia - ceny" - jedyny postęp, jaki
// panel pokazuje dla ogniwa pobierającego. Pomija gotówkę, klasę Waluty, obligacje detaliczne
// i tickery własne, bo nie potrzebują notowań z zewnątrz.
// `zrodlo` - lista kandydatów (ogniwo pobierające) albo macierz wierszy do wyceny.
function _postepPobierania(zrodlo) {
  const mapa = _wczytajMapeHistoriaCeny(_arkuszHistoriaCeny());
  // Kolektory dopisywały do mapy po ostatnim odświeżeniu indeksu, a liczymy tu pokrycie — stary
  // indeks zaniżyłby wynik i pokazałby postęp mniejszy, niż jest naprawdę.
  _odswiezIndeksCache(mapa);
  const potrzebne = new Map();   // ticker -> przedziały posiadania (null, gdy źródłem jest macierz wierszy)
  const dodaj = function(ticker, klasa, przedzialy) {
    const t = String(ticker || '').trim().toUpperCase();
    const k = String(klasa || '').trim();
    if (!t || t === 'GOTÓWKA') return;
    if (k === kl_Waluty) return;
    if (typeof isBond === 'function' && isBond(t, k)) return;
    // Ticker własny nie wymaga notowań z zewnątrz, więc nie może zaniżać licznika pokrycia.
    if (_wlasneTickery().has(t)) return;
    potrzebne.set(t, przedzialy || null);
  };
  if (zrodlo && zrodlo.tickery) {
    Object.keys(zrodlo.tickery).forEach(function(t) {
      dodaj(t, zrodlo.tickery[t].klasa, zrodlo.tickery[t].przedzialy);
    });
  } else {
    (zrodlo || []).forEach(function(row) { dodaj(row[COL_TICKER], row[COL_KLASA], null); });
  }

// Pokrycie liczone po przedziałach posiadania, a nie po obecności pojedynczego wpisu.
  const bezZadnych = [];   // ani jednego notowania w „Historia - ceny"
  const niepelne   = [];   // notowania są, ale nie pokrywają całego okresu posiadania
  potrzebne.forEach(function(przedzialy, ticker) {
    if (!_wpisIndeksuCache(mapa, ticker)) { bezZadnych.push(ticker); return; }
    if (przedzialy && !_przedzialyPokryte(mapa, ticker, przedzialy)) niepelne.push(ticker);
  });
  const niepokryte = bezZadnych.concat(niepelne).sort();

  return {
    lacznie: potrzebne.size,
    zCena: potrzebne.size - niepokryte.length,
    // Tablica, nie wynik _ograniczListe() — panel i log wołają na tym .length oraz .join().
    brakujace: _ograniczListe(niepokryte, HISTORIA_LIMIT_TICKEROW_RAPORT).przyklady,
    niepokryteLacznie: niepokryte.length,
    bezZadnychLacznie: bezZadnych.length,
    niepelneLacznie: niepelne.length
  };
}

// Pozycja startowa rotacji z opcji łańcucha; wartości spoza zakresu sprowadzane do 0.
function _kolejkaZOpcji(opcje) {
  const k = (opcje && opcje.kolejka) || {};
  const norm = function(v, n) {
    const i = Math.floor(Number(v));
    return (Number.isFinite(i) && i >= 0 && i < n) ? i : 0;
  };
  return {
    a: norm(k.a, HISTORIA_KOLEJKA_FAZA_A.length),
    b: norm(k.b, HISTORIA_KOLEJKA_FAZA_B.length)
  };
}

// Kopia pozycji dla raportu — orkiestrator wkłada ją w opcje kolejnego ogniwa.
function _kolejkaDoRaportu() {
  return { a: _kolejkaNastepna.a, b: _kolejkaNastepna.b };
}

// Uruchamia kolektory jednej fazy w kolejności zrotowanej o `od`, z zawinięciem do początku fazy.
// `wywolaj(i)` odpala kolektor o indeksie i. Zwraca indeks, od którego ma zacząć kolejne ogniwo:
// pierwszy kolektor, który nie dokończył pracy (ucięty budżetem albo w ogóle nieuruchomiony),
// albo 0, gdy cała faza się domknęła i kolejne ogniwo może zacząć cykl od nowa.
// Ucięty kolektor rozpoznajemy po wzroście licznika `postep.uciec` w trakcie jego wywołania.
function _uruchomFazeKolektorow(nazwaFazy, nazwy, od, startTime, postep, wywolaj, terminFazyMs) {
  const n = nazwy.length;
  let pierwszyPominiety = -1;   // nie wystartował wcale — jemu należy się początek kolejki
  let pierwszyUciety = -1;      // wystartował i został ucięty — idzie na KONIEC kolejki
  const pominiete = [];
  for (let k = 0; k < n; k++) {
    const i = (od + k) % n;
    if (_budzetPrzekroczonyKolektor(startTime)) {
      // Kolektor bez czasu nie rusza wcale; praca zostaje niedokończona, więc łańcuch dostaje ogniwo.
      pominiete.push(nazwy[i]);
      if (pierwszyPominiety === -1) pierwszyPominiety = i;
      if (postep) postep.niedokonczone = true;
      continue;
    }
    // Plaster czasu: reszta fazy dzielona równo między kolektory, które jeszcze nie miały kolei;
    // kolektor kończący wcześniej oddaje resztę następnym.
    const koniecFazy = Math.min(
      terminFazyMs || Number.MAX_SAFE_INTEGER, _terminBudzetuKolektorowMs(startTime));
    _terminFazyMs = Date.now() + Math.max(0, koniecFazy - Date.now()) / (n - k);

    const uciecPrzed = postep ? (postep.uciec || 0) : 0;
    // Krok mierzymy tylko w obrębie jednego wywołania kolektora — inaczej pierwszy krok w kolejnej
    // turze liczyłby się od ostatniego kroku poprzedniej, razem z zapisem i pracą innych kolektorów.
    Object.keys(_krokOtwartyOd).forEach(function(nazwa) { delete _krokOtwartyOd[nazwa]; });
    wywolaj(i);
    if (postep && (postep.uciec || 0) > uciecPrzed && pierwszyUciety === -1) pierwszyUciety = i;
  }
  // Koniec fazy. W kolejnym ogniwie pierwszeństwo ma kolektor, który nie wystartował, a ucięty
  // idzie na koniec kolejki, żeby stale ucinany kolektor nie blokował pozostałych.
  _terminFazyMs = 0;
  const nastepny = (pierwszyPominiety !== -1) ? pierwszyPominiety
    : (pierwszyUciety !== -1) ? ((pierwszyUciety + 1) % n)
    : 0;
  const powod = (pierwszyPominiety !== -1) ? 'nie wystartował'
    : (pierwszyUciety !== -1) ? ('„' + nazwy[pierwszyUciety] + '" ucięty — idzie na koniec kolejki')
    : 'faza domknięta w całości';
  Logger.log('Rotacja kolektorów (' + nazwaFazy + '): start od „' + nazwy[od] + '"'
    + (pominiete.length ? '; bez czasu w tym przebiegu: ' + pominiete.join(', ') : '')
    + '; kolejne ogniwo zacznie od „' + nazwy[nastepny] + '" (' + powod + ').');
  return nastepny;
}


// Zwarty blok „PODSUMOWANIE" do logu — czytelny dla użytkownika i łatwy do wklejenia przy zgłoszeniu
// problemu. `d` — dane zebrane w generujHistorieEstymacja().
function _podsumowaniePrzebiegu(d, status) {
  const pct = function(n, s) { return (s > 0) ? Math.round(n / s * 100) + '%' : '0%'; };
  const skrot = function(lista, ile) {
    const a = lista.slice(0, ile);
    return a.join(', ') + (lista.length > ile ? ' (+' + (lista.length - ile) + ')' : '');
  };
  const j = d.jakosc, js = d.jakoscSuma;
  const L = [
    '',
    '════════ PODSUMOWANIE (status: ' + status + ') ════════',
    'Zakres:     ' + d.zakresOd + ' → ' + d.zakresDo + '   (' + d.dni + ' dni, ' + d.wierszy + ' wierszy)',
    'Tryb:       ' + d.zakresTyp + ' · ' + d.zrodlaTryb + ' · szacowanie: ' + d.szacowanie
      + (d.konta ? ' · konta: ' + d.konta : ''),
    'Jakość:     Wysoka ' + j.wys + ' (' + pct(j.wys, js) + ') · Przybliżona ' + j.prz + ' (' + pct(j.prz, js) + ')'
      + ' · Szacunkowa ' + j.sza + ' (' + pct(j.sza, js) + ') · Brak ' + j.brak,
    'Źródła:',
    '  NBP           ' + (d.nbpPominiety
      ? 'pominięty w tym przebiegu (brak budżetu przed kolektorami)'
      : d.nbpWalut + ' walut · ' + d.nbpNotowan + ' notowań' + (d.nbpPadlo ? '  — BRAK ODPOWIEDZI' : '')),
    '  Yahoo         ' + (d.yahooPominiety
      ? d.yahooGrup + ' grup  — pominięty w tym przebiegu (rotacja kolektorów)'
      : d.yahooGrup + ' grup · ' + (d.yahooGrup - d.yahooPuste.length) + ' OK / '
        + d.yahooPuste.length + ' pustych' + (d.yahooPuste.length ? ' → ' + skrot(d.yahooPuste, 6) : '')),
    '  Analizy.pl    ' + d.analizyTickerow + ' tickerów'
      + (d.analizyPominiety ? '  — pominięty w tym przebiegu (rotacja kolektorów)'
                            : (d.analizyPadlo ? '  — BRAK ODPOWIEDZI' : '')),
    '  Obligacje     ' + d.obligacjiSerii + ' serii detalicznych',
    '  BiznesRadar / FT / Historia-ceny — patrz linie wyżej w logu',
    (d.doSprawdzenia.liczbaLacznie > 0
      ? 'Do sprawdzenia: ' + d.doSprawdzenia.liczbaLacznie + '/' + d.tickerowLacznie
        + ' tickerów bez realnej ceny → ' + d.doSprawdzenia.przyklady.join(', ')
        + (d.doSprawdzenia.liczbaLacznie > d.doSprawdzenia.przyklady.length
            ? ' (+' + (d.doSprawdzenia.liczbaLacznie - d.doSprawdzenia.przyklady.length) + ')' : '')
      : 'Do sprawdzenia: brak — każdy ticker dostał realną cenę'),
    (d.odNowaDzisWczesniej > 0
      ? 'Od nowa:    ' + d.odNowaDzisWczesniej + ' tickerów pobrano już dziś ze źródeł — wzięte z „'
        + shHistoriaCeny + '" (pełne pobranie raz na dobę, jutro pobiorą się od nowa)'
      : null),
    'Zakończone: ' + (d.niedokonczone ? 'NIE — zaplanowane dokończenie w tle' : 'tak'),
    'Kolejka:    start ' + d.kolejkaOd + ' → kolejne ogniwo od ' + d.kolejkaNast,
    'BiznesRadar breaker: ' + (d.breaker ? 'ZADZIAŁAŁ — część źródeł pominięta' : 'nie'),
    '════════════════════════════════════════'
  ];
  return L.filter(function(linia) { return linia !== null; }).join('\n')
    + _blokTickerowBezCeny(d.tickeryBezRealnejCeny, d.klasyTickerow);
}

// Pełna lista tickerów bez realnej ceny, pogrupowana po klasie aktywów — panel pokazuje tylko
// przykłady, a tu użytkownik znajdzie komplet. `klasy` — mapa ticker → klasa (brak = „inne").
function _blokTickerowBezCeny(lista, klasy) {
  if (!lista || lista.length === 0) return '';
  const grupy = {};
  lista.forEach(function(t) {
    const klasa = (klasy && klasy[t]) || 'inne';
    (grupy[klasa] = grupy[klasa] || []).push(t);
  });
  const L = ['', '════════ TICKERY BEZ REALNEJ CENY (' + lista.length + ') ════════'];
  Object.keys(grupy).sort().forEach(function(klasa) {
    const t = grupy[klasa].sort();
    L.push(klasa + ' (' + t.length + '):');
    for (let i = 0; i < t.length; i += 8) L.push('  ' + t.slice(i, i + 8).join(', '));
  });
  L.push('════════════════════════════════════════');
  return L.join('\n');
}


// Główny przebieg estymacji: odtwarza dzienny stan portfela z „Transakcje", wycenia go cenami
// z „Historia - ceny" i źródeł zewnętrznych, zapisuje wynik do „Historia - estymacja".
// Zwraca raport dla panelu i łańcucha dokańczania (status, jakość, postęp, pozycja rotacji).
function generujHistorieEstymacja(opcje) {
  // Przebieg uruchamia wyłącznie panel albo łańcuch dokańczania — oba przekazują opcje.
  if (!opcje) {
    return { status: 'blad', komunikat: 'Estymowanie historii uruchom z menu (panel „Historia estymacja").' };
  }
  // Tryb zwykły (nie „od nowa"): kolektory pobierają tylko to, czego brakuje w „Historia - ceny".
  const trybZebrane = !opcje.pobierzOdNowa;
  const szacujCeny  = !!opcje.szacowanieCen;
  const wymusZapis  = !!opcje.wymusZapis;
  // Opcjonalna agregacja wierszy obligacji detalicznych (po konsolidacji jakości).
  const agregujObligacje = !!opcje.agregujObligacjeDetaliczne;
  // Tryb dzienny (łańcuch masterDaily): load częściowy jednego dnia, zapis tylko jego bloku.
  const trybDzienny = !!opcje.trybDzienny;
  // Ogniwo „tylko pobieranie" uzupełnia wyłącznie „Historia - ceny" i kończy się przed bramką
  // degradacji i zapisem wyniku; pozycja rotacji przychodzi z poprzedniego ogniwa (zera z panelu).
  let tylkoPobieranie = !!opcje.tylkoPobieranie;
  _limitPrzebieguMs = tylkoPobieranie ? HISTORIA_LIMIT_POBIERANIE_MS : HISTORIA_LIMIT_MS;
  const kolejkaStart = _kolejkaZOpcji(opcje);
  _kolejkaNastepna = { a: kolejkaStart.a, b: kolejkaStart.b };
  _terminFazyMs = 0;

  // Sygnały przebiegu dla orkiestratora: niedokonczone = zaplanuj kolejne ogniwo; cachePominiete /
  // cachePobrane = jednostki pobrania pominięte dzięki „Historia - ceny" i pobrane z sieci.
  const _postep = { niedokonczone: false, cachePominiete: 0, cachePobrane: 0 };
  // Pamięć prób pobrania - wspólna dla kolektorów, wieszana na obiekcie sygnałów przebiegu.
  _postep.proby = _wczytajProbyPobran();
  // „Od nowa" to jedno pełne pobranie na dobę, liczone od dnia startu łańcucha (patrz
  // _pobranoWDniuSesji). Ogniwo 1 wpisuje ten dzień do opcji, więc kolejne ogniwa go dziedziczą.
  if (!trybZebrane && !opcje.odNowaDzien) opcje.odNowaDzien = _formatDate(new Date());
  _postep.odNowaDzien = trybZebrane ? '' : (opcje.odNowaDzien || _formatDate(new Date()));

  // Wspólna mapa „Historia - ceny" przeżywa między wywołaniami w jednym wykonaniu - start od stanu arkusza.
  _uniewaznijCacheHistoriaCeny();
  // Liczniki przebiegu - zmienne pliku żyją między wywołaniami, więc zerowane na starcie.
  _nowychWierszyCen = 0;
  _liczbaZapytanCen = 0;

  // Przejście z ogniwa pobierającego w tym samym wykonaniu niesie start wykonania - budżet liczymy od niego.
  const startTime = opcje._startWykonaniaMs ? new Date(opcje._startWykonaniaMs) : new Date();
  // Znacznik startu widoczny poza tą funkcją — potrzebny tam, gdzie nie ma dostępu do startTime,
  // a trzeba ocenić, ile zostało do twardego limitu (np. ostrzeżenie przed zapisem cen).
  _startPrzebieguMs = startTime.getTime();

  // ── Podsumowanie czasu bloków przebiegu ────────────────────────────
  // _diagZnacznik() zbiera czas bloków, _diagPodsumuj() wypisuje tabelę do logu przed każdym wyjściem.
  const _diagCzasy = [];
  let _diagOstatni = startTime;
  _diagOdczytyHistoriaCeny = { ile: 0, ms: 0 };
  function _diagZnacznik(nazwa) {
    const teraz = new Date();
    _diagCzasy.push({ nazwa: nazwa, ms: teraz - _diagOstatni });
    _diagOstatni = teraz;
  }
  function _diagPodsumuj(gdzie) {
    const total = new Date() - startTime;
    const linie = ['', '════════ DIAGNOSTYKA CZASU (' + gdzie + ') ════════'];
    _diagCzasy.forEach(function(w) {
      const pct = total > 0 ? Math.round((w.ms / total) * 100) : 0;
      linie.push('  ' + (w.ms / 1000).toFixed(1).padStart(7) + ' s  '
        + String(pct).padStart(3) + '%   ' + w.nazwa);
    });
    linie.push('  ' + (total / 1000).toFixed(1).padStart(7) + ' s  100%   RAZEM');
    // Pozycja przekrojowa, nie kolejny blok: ten czas jest już policzony w blokach wyżej,
    // tylko rozsypany po tych, które akurat trafiły na unieważniony cache.
    linie.push('  ' + (_diagOdczytyHistoriaCeny.ms / 1000).toFixed(1).padStart(7)
      + ' s   ---   w tym odczyty „' + shHistoriaCeny + '" (liczba: '
      + _diagOdczytyHistoriaCeny.ile + ')');
    linie.push('═══════════════════════════════════════════════════════════');
    Logger.log(linie.join('\n'));
  }
  if (opcje._startWykonaniaMs) {
    _diagZnacznik('P0: pobieranie w tym samym wykonaniu (ogniwo „tylko pobieranie")');
  }
  // ── koniec bloku pomiaru czasu ─────────────────────────────────────

  const ss        = SpreadsheetApp.getActiveSpreadsheet();
  const shSource  = ss.getSheetByName(shTransakcje);
  const shTarget  = ss.getSheetByName(shHistoriaEstymacja);


  if (!shSource || !shTarget) {
    Logger.log('BŁĄD: Nie znaleziono zakładki ' + shTransakcje + ' lub ' + shHistoriaEstymacja + '.');
    return { status: 'blad', komunikat: 'Nie znaleziono zakładki „' + shTransakcje + '" lub „' + shHistoriaEstymacja + '".' };
  }

  // Bezpiecznik BiznesRadar — reset jak w runKursy() (daneGieldowe.js), czysty licznik awarii na ten przebieg.
  PropertiesService.getScriptProperties().setProperties({ br_status: '1', br_fail_count: '0' });

  // Niezgodności waluty zbierane są przez trzy przebiegi wyceny — czysta mapa na każdy przebieg.
  _niezgodnosciWaluty = {};

  // Rezerwa na zapis wyniku z rozmiaru arkusza sprzed przebiegu (nie mniej niż podłoga); pętla dnia
  // podnosi ją, gdy wynik okaże się większy.
  const _poprzedniaLiczbaWierszy = shTarget.getLastRow();
  _rezerwaZapisuAktywnaMs = _rezerwaZapisuDlaWierszy(_poprzedniaLiczbaWierszy);
  // Rezerwa domknięcia liczona tym samym torem.
  _rezerwaDomknieciaAktywnaMs = _rezerwaDomknieciaDlaWierszy(_poprzedniaLiczbaWierszy);
  if (tylkoPobieranie) {
    // Nie ma czego zapisywać ani domykać — cały budżet idzie na pobieranie.
    _rezerwaZapisuAktywnaMs = 0;
    _rezerwaDomknieciaAktywnaMs = 0;
    Logger.log('Ogniwo „tylko pobieranie": budżet ' + Math.round(HISTORIA_LIMIT_POBIERANIE_MS / 1000)
      + ' s na pobieranie notowań. '
      + 'Arkusz „' + shHistoriaEstymacja + '" NIE będzie zapisywany w tym przebiegu.');
  }
  _rezerwaZapisuPoczatkowaMs = _rezerwaZapisuAktywnaMs;
  if (_rezerwaZapisuAktywnaMs > HISTORIA_REZERWA_ZAPIS_MS) {
    Logger.log('Duży arkusz (' + _poprzedniaLiczbaWierszy + ' wierszy sprzed przebiegu) — rezerwa czasu na '
      + 'zapis wyniku podniesiona do ' + (_rezerwaZapisuAktywnaMs / 1000).toFixed(0) + ' s.');
  }


  // ── Wczytaj wszystkie transakcje raz ─────────────
  // A:M z wierszem i wskazaniem zakupu (kolumna O) jako właściwościami - do sprzedaży bez FIFO
  let dataRange = odczytajTransakcje(shSource);
  dataRange.forEach(function(row, idx) { row.wierszArkusza = idx + 2; });
  dataRange = removeEmptyLines(dataRange);
  Logger.log('Wczytano ' + dataRange.length + ' wierszy z zakładki Transakcje.');
  // Kolektor Catalyst bierze stąd nominały, zamiast czytać „Transakcje" w każdej turze.
  _postep.transakcje = dataRange;
  _diagZnacznik('A1: odczyt Transakcje');


  if (dataRange.length === 0) {
    Logger.log('Brak transakcji do przetworzenia.');
    return { status: 'pusty', komunikat: 'Brak transakcji do przetworzenia.' };
  }


  // ── Wyznacz zakres dat ────────────────────────────
  const validActions    = ['Zakup', 'DRIP', 'Split', 'Sprzedaż', 'Wpłata środków'];
  const validActionsAll = ['Zakup', 'DRIP', 'Split', 'Sprzedaż', 'Wpłata środków',
                           'Dywidenda / Odsetki', 'Koszty', 'Wypłata środków'];


  const transakcjeFiltered = dataRange.filter(r => validActions.includes(r[6]));
  const transakcjeAll      = dataRange.filter(r => validActionsAll.includes(r[6]));


  const daty = transakcjeFiltered
    .map(r => new Date(r[1]))
    .filter(d => !isNaN(d.getTime()));


  if (daty.length === 0) {
    Logger.log('Brak prawidłowych dat w transakcjach.');
    return { status: 'pusty', komunikat: 'Brak prawidłowych dat w transakcjach.' };
  }


  const dataStart = new Date(Math.min(...daty));
  dataStart.setHours(0, 0, 0, 0);
  const dataEnd = new Date(); // dziś
  dataEnd.setHours(0, 0, 0, 0);


  Logger.log('Zakres dat: ' + _formatDate(dataStart) + ' → ' + _formatDate(dataEnd));


  // ── Zawężenie okna dat dla load częściowego - zawęża tylko dni pętli, dane wejściowe FIFO
  // zostają pełne; dni spoza okna są nietknięte przy scalaniu z resztą arkusza. ──
  const zakresCzesciowy = !!(opcje.zakres && opcje.zakres.typ === 'czesciowy');
  let oknoOd = dataStart, oknoDo = dataEnd;
  if (zakresCzesciowy) {
    const zadaneOd = new Date(opcje.zakres.dataOd);
    const zadaneDo = new Date(opcje.zakres.dataDo);
    zadaneOd.setHours(0, 0, 0, 0);
    zadaneDo.setHours(0, 0, 0, 0);

    if (isNaN(zadaneOd.getTime()) || isNaN(zadaneDo.getTime())) {
      return { status: 'blad', komunikat: 'Nieprawidłowy zakres dat load częściowego.' };
    }

    oknoOd = (zadaneOd > dataStart) ? zadaneOd : dataStart;
    oknoDo = (zadaneDo < dataEnd)   ? zadaneDo : dataEnd;

    if (oknoOd > oknoDo) {
      Logger.log('Load częściowy: wybrany zakres dat poza historią transakcji — nic do przeliczenia.');
      return {
        status: 'pusty',
        komunikat: 'Wybrany zakres dat jest poza historią transakcji (przed pierwszą transakcją lub po dzisiejszej '
                 + 'dacie). Arkusz „' + shHistoriaEstymacja + '" nie został zmieniony.'
      };
    }
    Logger.log('Load częściowy — okno do przeliczenia: ' + _formatDate(oknoOd) + ' → ' + _formatDate(oknoDo));
  }

  // Filtr kont — dodatkowe zawężenie load częściowego do wskazanych kont (null = wszystkie); jak przy
  // oknie dat, filtruje tylko które policzone pozycje trafiają do wyniku, nie dane wejściowe FIFO.
  const kontaWybrane = (zakresCzesciowy && Array.isArray(opcje.zakres.konta) && opcje.zakres.konta.length > 0)
    ? new Set(opcje.zakres.konta.map(k => String(k).trim()))
    : null;
  if (kontaWybrane) {
    Logger.log('Load częściowy — filtr kont: ' + Array.from(kontaWybrane).join(', '));
  }

  // Lista tickerów i dni, dla których potrzebne są ceny — liczona wprost z transakcji, bez
  // odtwarzania stanu portfela. Kolektory biorą z niej swoich kandydatów.
  const _kandydaci = _kandydaciDoPobrania(transakcjeFiltered, dataEnd, kontaWybrane);
  Logger.log('Kandydaci do pobrania: ' + Object.keys(_kandydaci.tickery).length + ' tickerów, '
    + Object.keys(_kandydaci.waluty).length + ' walut.');

  // „Od nowa": ile tickerów pobrano już dziś PRZED startem łańcucha — liczone raz, w pierwszym
  // ogniwie, i niesione w opcjach do podsumowania ogniwa zapisującego.
  if (!trybZebrane && typeof opcje.odNowaDzisWczesniej !== 'number') {
    const mapaStartu = _wczytajMapeHistoriaCeny(_arkuszHistoriaCeny());
    opcje.odNowaDzisWczesniej = Object.keys(_kandydaci.tickery).filter(function(ticker) {
      const k = _kandydaci.tickery[ticker];
      const zrodla = _zrodlaDlaTickera(ticker, k.klasa);
      return zrodla.length > 0 && _tickerObsluzonyWDniuSesji(_postep, mapaStartu, ticker, k, zrodla);
    }).length;
    if (opcje.odNowaDzisWczesniej > 0) {
      Logger.log('Pobierz od nowa: ' + opcje.odNowaDzisWczesniej + ' tickerów ma już dzisiejsze pełne '
        + 'pobranie ze źródeł — weźmiemy je z „' + shHistoriaCeny + '" (pełne pobranie raz na dobę).');
    }
  }
  const odNowaDzisWczesniej = (!trybZebrane && opcje.odNowaDzisWczesniej) || 0;

  // Ogniwo pobierające, które nie ma czego pobrać, przechodzi od razu na pełną ścieżkę -
  // inaczej ciepły przebieg rozpadłby się na dwa wykonania.
  if (tylkoPobieranie && _nicDoPobrania(_kandydaci, _postep, trybZebrane)) {
    Logger.log('Wszystkie potrzebne notowania są już w „' + shHistoriaCeny
      + '" — ogniwo przechodzi od razu do przeliczenia i zapisu arkusza.');
    tylkoPobieranie = false;
    _limitPrzebieguMs = HISTORIA_LIMIT_MS;
    _rezerwaZapisuAktywnaMs = _rezerwaZapisuDlaWierszy(_poprzedniaLiczbaWierszy);
    _rezerwaDomknieciaAktywnaMs = _rezerwaDomknieciaDlaWierszy(_poprzedniaLiczbaWierszy);
    // Log odwołuje wcześniejszą zapowiedź ogniwa „tylko pobieranie".
    Logger.log('Uchylona zapowiedź ogniwa „tylko pobieranie": arkusz „' + shHistoriaEstymacja
      + '" JEDNAK zostanie zapisany, budżet przebiegu to ' + Math.round(HISTORIA_LIMIT_MS / 1000)
      + ' s, a pętla dnia nie ma osobnego limitu.');
  }

  // Load częściowy: pełny odczyt obecnego arkusza (wiersze spoza okna/kont do scalenia z resztą arkusza,
  // kotwice interpolacji); niepasujący układ przerywa przebieg, żeby nie wymazać reszty historii.
  const cenyPrzedOknem = zakresCzesciowy ? wczytajCacheHistoriaCeny().ceny : null;
  const arkuszSprzedOkna = zakresCzesciowy
    ? _odczytajPelnyArkuszHistorii(shTarget, oknoOd, oknoDo, kontaWybrane, cenyPrzedOknem)
    : null;
  if (zakresCzesciowy && !arkuszSprzedOkna.naglowekOK) {
    Logger.log('Load częściowy PRZERWANY: układ arkusza „' + shHistoriaEstymacja
      + '" nie pasuje — nie da się bezpiecznie zachować reszty arkusza.');
    return {
      status: 'blad',
      komunikat: 'Nie udało się rozpoznać obecnej zawartości arkusza „' + shHistoriaEstymacja + '" — '
               + 'load częściowy przerwany, żeby nie ryzykować utraty reszty historii. Arkusz nie został '
               + 'zmieniony. Wykonaj najpierw pełne przeliczenie.'
    };
  }

  // Tryb dzienny podmienia sam blok okna, o ile ten leży na końcu zakładki; inaczej zapis jak
  // przy zwykłym loadzie częściowym. Mały zapis nie potrzebuje rezerwy liczonej z rozmiaru arkusza.
  const zapisBlokuDnia = trybDzienny && zakresCzesciowy && arkuszSprzedOkna.oknoNaKoncu;
  if (zapisBlokuDnia) {
    _rezerwaZapisuAktywnaMs = _rezerwaZapisuDlaWierszy(0);
    _rezerwaDomknieciaAktywnaMs = _rezerwaDomknieciaDlaWierszy(0);
    _rezerwaZapisuPoczatkowaMs = _rezerwaZapisuAktywnaMs;
    Logger.log('Tryb dzienny: zapis samego bloku dnia - rezerwa czasu na zapis wyniku '
      + Math.round(_rezerwaZapisuAktywnaMs / 1000) + ' s.');
  } else if (trybDzienny) {
    Logger.log('Tryb dzienny: dni z okna nie leżą na końcu zakładki „' + shHistoriaEstymacja
      + '" - zapis całego arkusza, jak przy loadzie częściowym z panelu.');
  }


  _diagZnacznik('A2: zakres dat, filtr kont, odczyt arkusza do scalania');

  // ── Pętla dnia: iteruj po dniach i buduj tablicę historii ─────
  const NAGLOWEK = [
    'Data', 'Konto', 'Ticker', 'Klasa aktywów', 'Waluta',
    'Liczba', 'Średnia cena zakupu', 'Koszt PLN',
    'Średni kurs waluty (zakup)', 'Kurs waluty z dnia',
    'Cena z dnia', 'Wartość z dnia PLN',
    'Jakość danych', 'Źródło danych'
  ];
  // let (nie const): przy load częściowym scalenie z resztą arkusza podmienia tę referencję na tablicę połączoną ze starym arkuszem.
  let wyniki = [NAGLOWEK];


  const priority = { 'Split': 1, 'Zakup': 2, 'Sprzedaż': 3, 'DRIP': 4, 'Wpłata środków': 4 };


  const GOTOWKA_PLUS  = ['Wpłata środków', 'Sprzedaż', 'Dywidenda / Odsetki'];
  const GOTOWKA_MINUS = ['Zakup', 'Koszty', 'Wypłata środków'];


  // ── Jednorazowe posortowanie transakcji ────────
  // Kolejność: data → priorytet akcji → ticker → pozycja w arkuszu; „do dnia D" to prefiks tej listy.
  const pozycjaTransakcji = new Map();
  transakcjeFiltered.forEach(function(r, i) { pozycjaTransakcji.set(r, i); });

  // Transakcje z niepoprawną datą i tak nigdy nie trafiały do żadnego dnia — odsiewamy je tu raz.
  // Dzięki temu posortowana lista jest rosnąca po dacie, a „do dnia D" to zawsze jej prefiks.
  const transakcjePosortowane = transakcjeFiltered
    .filter(function(r) { return !isNaN(new Date(r[1]).getTime()); })
    .sort(function(a, b) {
      const dateA = new Date(a[1]), dateB = new Date(b[1]);
      if (dateA < dateB) return -1;
      if (dateA > dateB) return 1;
      const prioA = priority[a[6]] || 99, prioB = priority[b[6]] || 99;
      if (prioA !== prioB) return prioA - prioB;
      const tA = (a[2] || '').toString(), tB = (b[2] || '').toString();
      if (tA !== tB) return tA.localeCompare(tB);
      return pozycjaTransakcji.get(a) - pozycjaTransakcji.get(b);
    });
  const czasyTransakcji = transakcjePosortowane.map(function(r) { return new Date(r[1]).getTime(); });
  // Klucze zakupów i wskazania sprzedaży liczone raz; generateFifo na prefiksie dnia czyta te same indeksy.
  const wskazaniaZakupow = wskazaniaZakupowDlaWierszy(transakcjePosortowane, ss.getSpreadsheetTimeZone());
  // Wskaźnik przesuwa się w przód razem z pętlą dzienną — nigdy nie cofa się, bo dni idą rosnąco.
  let wskaznikTransakcji = 0;

  // Pętla iteruje po oknie do przeliczenia; wewnątrz nadal filtrujemy PEŁNĄ historię transakcji "do tego dnia".
  let dzien      = new Date(oknoOd);
  let licznikDni = 0;
  let petlaDniaUcieta = false;

  // Pozycje bez średniego kursu waluty zakupu (pusta kolumna kursu przy obcej walucie) - zbierane
  // per ticker i logowane jedną linią po pętli.
  const brakKursuZakupu = {}; // ticker -> { liczba, minData, maxData, waluta }


  // Ogniwo pobierające nie odtwarza stanu portfela - kolektory biorą kandydatów wprost z transakcji.
  while (!tylkoPobieranie && dzien <= oknoDo) {
    // ── Rezerwa zapisu rośnie razem z wynikiem ────────────
    // Szacunek sprzed pętli pochodzi z arkusza sprzed przebiegu; podnosimy, nigdy nie obniżamy.
    const rezerwaZWyniku = _rezerwaZapisuDlaWierszy(wyniki.length);
    if (rezerwaZWyniku > _rezerwaZapisuAktywnaMs) _rezerwaZapisuAktywnaMs = rezerwaZWyniku;
    const domkniecieZWyniku = _rezerwaDomknieciaDlaWierszy(wyniki.length);
    if (domkniecieZWyniku > _rezerwaDomknieciaAktywnaMs) _rezerwaDomknieciaAktywnaMs = domkniecieZWyniku;

    // ── Zabezpieczenie czasowe ────────────────────────────
    // Przerwanie pętli dnia ustawia sygnał niedokończenia — łańcuch triggerów dokończy resztę dni.
    if (_budzetPrzekroczony(startTime)) {
      Logger.log('UWAGA: Przekroczono budżet czasu (' + _limitPrzebieguMs / 1000 + 's '
        + '− zapas na zapis ' + Math.round(_rezerwaZapisuAktywnaMs / 1000) + 's '
        + '− zapas na domknięcie ' + Math.round(_rezerwaDomknieciaAktywnaMs / 1000) + 's). '
        + 'Zatrzymano na dniu ' + _formatDate(dzien) + ' po ' + (wyniki.length - 1) + ' wierszach. '
        + 'Całość zostanie przeliczona w kolejnym przebiegu.');
      _postep.niedokonczone = true;
      petlaDniaUcieta = true;
      break;
    }


    const dzienStr  = _formatDate(dzien);
    const dzienTime = dzien.getTime();


    // Transakcje ≤ ten dzień = prefiks listy posortowanej raz przed pętlą; wskaźnik tylko się przesuwa.
    while (wskaznikTransakcji < czasyTransakcji.length
           && czasyTransakcji[wskaznikTransakcji] <= dzienTime) {
      wskaznikTransakcji++;
    }
    const transDoDnia = transakcjePosortowane.slice(0, wskaznikTransakcji);


    if (transDoDnia.length > 0) {
      // ── Wylicz gotówkę per konto ──────────────────────
      const gotowkaPerKonto = {};
      transakcjeAll.forEach(r => {
        const d = new Date(r[1]);
        if (isNaN(d.getTime()) || d.getTime() > dzienTime) return;


        const konto       = (r[0] || '').toString().trim();
        const akcja       = (r[6] || '').toString().trim();
        const totalPLNval = Number(r[12]) || 0;


        if (!gotowkaPerKonto[konto]) gotowkaPerKonto[konto] = 0;


        if (GOTOWKA_PLUS.includes(akcja)) {
          gotowkaPerKonto[konto] += totalPLNval;
        } else if (GOTOWKA_MINUS.includes(akcja)) {
          gotowkaPerKonto[konto] -= totalPLNval;
        }
      });


      // Sortowanie odbyło się raz, przed pętlą — tu lista jest już w docelowej kolejności.

      // FIFO
      const klucz = transDoDnia.map(r => r[0] + '##' + r[2] + '##' + r[5] + '##' + r[3]);
      const [, , , , , , rodzajTransakcji, liczba, cena, , kursWaluty, nominalna, totalPLN] =
        transposeMatrix(transDoDnia);


      let portfolio;
      try {
        portfolio = generateFifo(klucz, rodzajTransakcji, liczba, cena, totalPLN, kursWaluty, nominalna, undefined, wskazaniaZakupow);
      } catch(e) {
        // Błąd FIFO to wada danych i dotyczy każdego kolejnego dnia - przerywamy bez zapisu,
        // zamiast po cichu wycinać historię od tej daty.
        const komunikat = 'Przeliczenie zatrzymane na dniu ' + dzienStr + ' - dane transakcji nie '
          + 'pozwalają odtworzyć portfela:\n\n' + e + '\n\n'
          + 'Popraw tę transakcję w zakładce ' + shTransakcje + ' i uruchom przeliczenie ponownie. '
          + 'Ten sam błąd zatrzymuje „Przelicz portfolio", więc poprawka jest potrzebna tak czy owak. '
          + 'Arkusz ' + shHistoriaEstymacja + ' nie został zmieniony.';
        Logger.log('BŁĄD FIFO dla dnia ' + dzienStr + ': ' + e);
        Logger.log('UWAGA: przerywam przebieg bez zapisu - patrz komunikat w oknie podsumowania.');
        _diagPodsumuj('błąd danych');
        return { status: 'blad-danych', powod: komunikat, dzienBledu: dzienStr,
                 czasSek: Math.round((new Date() - startTime) / 1000) };
      }


      // Agreguj pozycje → wiersze historii
      portfolio.forEach((value, key) => {
        let shares = 0, totalCost = 0, totalPLNsum = 0, totalWaluta = 0;
        value.forEach(trade => {
          shares      += trade.shares;
          totalCost   += trade.shares * trade.price;
          totalWaluta += trade.shares * trade.waluta;
          totalPLNsum += trade.shares * trade.totalPLN;
        });


        const parts     = key.split('##');
        const konto     = parts[0];
        const ticker    = parts[1];
        const kategoria = parts[2];
        const waluta    = parts[3].toUpperCase();

        // Filtr kont load częściowego — pomijamy pozycje z kont spoza wybranego
        // zbioru; kontaWybrane === null = brak zawężenia (pełny zakres).
        if (kontaWybrane && !kontaWybrane.has(konto)) return;


        let tickerFinal, sharesFinal, avgPrice, avgWaluta, kosztPLN;


        if (ticker === 'Gotówka') {
          const gotowka = Math.round((gotowkaPerKonto[konto] || 0) * 100) / 100;
          tickerFinal   = 'Gotówka';
          sharesFinal   = gotowka;
          avgPrice      = 1;
          avgWaluta     = 1;
          kosztPLN      = gotowka;
        } else {
          tickerFinal = ticker;
          sharesFinal = shares;
          avgPrice    = totalCost / shares;
          avgWaluta   = totalWaluta / shares;
          kosztPLN    = totalPLNsum;
        }


        // Pomiń pozycje z zerową liczbą
        if (sharesFinal === 0) return;


        // Kurs z dnia tymczasowo = avgWaluta (nadpisze go kurs NBP)
        const kursZDnia    = avgWaluta;
        // avgWaluta = 0 (pusta kolumna kursu przy obcej walucie) dałoby Infinity - cena 0, jakość Brak,
        // wiersz czeka na cenę rynkową ze źródeł cen.
        const cenaSurowa   = sharesFinal !== 0 ? kosztPLN / sharesFinal / avgWaluta : 0;
        const cenaLiczalna = Number.isFinite(cenaSurowa);
        const cenaZDnia    = cenaLiczalna ? cenaSurowa : 0;
        const wartoscZDnia = cenaLiczalna
          ? Math.round(sharesFinal * cenaZDnia * kursZDnia * 100) / 100
          : 0;
        if (!cenaLiczalna) {
          const wpis = brakKursuZakupu[tickerFinal]
            || (brakKursuZakupu[tickerFinal] = { liczba: 0, minData: dzienStr, maxData: dzienStr, waluta: waluta });
          wpis.liczba++;
          if (dzienStr < wpis.minData) wpis.minData = dzienStr;
          if (dzienStr > wpis.maxData) wpis.maxData = dzienStr;
        }

        // Wstępna jakość danych (konsolidowana później): Gotówka od razu Wysoka (saldo księgowe, nie wycena
        // rynkowa); dla reszty kurs PLN startuje Wysoka, cena startuje Brak i czeka na źródła cen.
        let fxJakosc, fxZrodlo, cenaJakosc, cenaZrodlo;
        if (tickerFinal === 'Gotówka') {
          fxJakosc   = JAKOSC_WYSOKA;   fxZrodlo   = '';
          cenaJakosc = JAKOSC_WYSOKA;   cenaZrodlo = 'Gotówka';
        } else {
          fxJakosc   = (waluta === 'PLN') ? JAKOSC_WYSOKA : JAKOSC_BRAK;
          fxZrodlo   = '';
          cenaJakosc = JAKOSC_BRAK;
          cenaZrodlo = '';
        }

        wyniki.push([
          dzienStr, konto, tickerFinal, kategoria, waluta,
          sharesFinal, avgPrice, kosztPLN, avgWaluta, kursZDnia, cenaZDnia,
          wartoscZDnia,
          fxJakosc, fxZrodlo, cenaJakosc, cenaZrodlo
        ]);
      });
    }


    _przejdzDoNastepnegoDnia(dzien);
    licznikDni++;
  }

  // Jedna linia zamiast logowania przy każdym podniesieniu — interesuje nas wartość końcowa.
  if (_rezerwaZapisuAktywnaMs > _rezerwaZapisuPoczatkowaMs) {
    Logger.log('Rezerwa czasu na zapis wyniku podniesiona w trakcie pętli dnia z '
      + Math.round(_rezerwaZapisuPoczatkowaMs / 1000) + ' s do '
      + Math.round(_rezerwaZapisuAktywnaMs / 1000) + ' s (' + (wyniki.length - 1) + ' wierszy wyniku).');
  }

  _diagZnacznik('B1: pętla dnia — rekonstrukcja stanu portfela');

  // Ucięta pętla dnia daje wynik tylko do dnia ucięcia. Takiego arkusza nie zapisujemy
  // i nie tracimy czasu na domknięcie — kolejne ogniwo przeliczy całość od nowa.
  if (petlaDniaUcieta && !tylkoPobieranie) {
    Logger.log('Pętla dnia ucięta budżetem czasu — arkusz „' + shHistoriaEstymacja
      + '" zostaje bez zmian, przeliczenie w kolejnym ogniwie.');
    _diagPodsumuj('status: liczenie-niedokonczone');
    return {
      status: 'liczenie-niedokonczone',
      niedokonczone: true,
      kolejka: _kolejkaDoRaportu(),
      nowychNotowan: _nowychWierszyCen,
      zapytanKolektorow: _liczbaZapytanCen,
      zakres: { od: _formatDate(oknoOd), do: _formatDate(oknoDo),
                typ: zakresCzesciowy ? 'czesciowy' : 'pelny' },
      opcje: { szacowanieCen: szacujCeny, pobierzOdNowa: !trybZebrane },
      rozmiarPliku: _rozmiarPlikuDoRaportu(),
      dni: licznikDni,
      czasSek: Math.round((new Date() - startTime) / 100) / 10
    };
  }

  // Jedna linia na ticker, nie na wiersz — patrz komentarz przy brakKursuZakupu.
  const tickeryBezKursuZakupu = Object.keys(brakKursuZakupu);
  if (tickeryBezKursuZakupu.length > 0) {
    Logger.log('UWAGA: ' + tickeryBezKursuZakupu.length + ' pozycji nie ma średniego kursu waluty '
      + 'zakupu (pusta kolumna kursu w ' + shTransakcje + ' przy transakcji w obcej walucie) - '
      + 'ceny tych pozycji nie da się policzyć z kosztu, więc zostaje 0 i czeka na cenę rynkową:');
    tickeryBezKursuZakupu.forEach(function(t) {
      const w = brakKursuZakupu[t];
      Logger.log('  - ' + t + ' (' + w.waluta + '): ' + w.liczba + ' dni, '
        + w.minData + ' do ' + w.maxData + '.');
    });
  }

  // ── Sortowanie wyników ───────────────────────────────────
  const naglowek = wyniki.shift();
  wyniki.sort((a, b) => {
    const dataComp = a[0].localeCompare(b[0], 'pl');
    if (dataComp !== 0) return dataComp;


    const kontoComp = a[1].localeCompare(b[1], 'pl');
    if (kontoComp !== 0) return kontoComp;


    return a[COL_KLASA].localeCompare(b[COL_KLASA], 'pl');
  });
  wyniki.unshift(naglowek);

  // Znacznik tuż po sortowaniu, osobno od odczytu arkusza dla bramki degradacji.
  _diagZnacznik('B2: sortowanie (4b)');

  // ── Odczyt obecnego arkusza dla bramki degradacji przed zapisem wyniku (pomijany w ogniwie pobierającym).
  let stanStary = !tylkoPobieranie
    ? _odczytajStanArkusza(shTarget)
    : { mapa: new Map(),
        licznik: { [JAKOSC_WYSOKA]: 0, [JAKOSC_PRZYBLIZONA]: 0, [JAKOSC_SZACUNKOWA]: 0, [JAKOSC_BRAK]: 0 },
        suma: 0, maxData: '', ukladOK: false };



  _diagZnacznik('B3: bramka degradacji — odczyt „' + shHistoriaEstymacja + '"');

  // ── Wyznacz zakresy walut i Tickerów z gotowych wyników ────
  const wierszeDoWyceny = wyniki.slice(1);

  // Ogniwo pobierające bierze zakresy z kandydatów, pozostałe z wierszy wyniku - load częściowy
  // potrzebuje zakresów zawężonych do okna dat.
  const zakresy = tylkoPobieranie
    ? _kandydaci.waluty
    : wyznaczZakresDatWalut(wierszeDoWyceny);
  const zakresyYahoo = tylkoPobieranie
    ? _grupyYahooZKandydatow(_kandydaci)
    : wyznaczZakresDatTickerowYahoo(wierszeDoWyceny);


  // ── Pobierz kursy tylko dla potrzebnych walut, tickerów i dat
  // NBP jest poza rotacją, ale nie poza bramką budżetu - samo sprawdzenie pokrycia kosztuje czas.
  let kursy = {};
  let nbpPominiety = false;
  if (_budzetPrzekroczonyKolektor(startTime)) {
    nbpPominiety = true;
    _postep.niedokonczone = true;
    Logger.log('NBP: budżet czasu wyczerpany przed kolektorami — pomijam pobranie kursów.');
  } else {
    kursy = pobierzKursyNBP(zakresy, startTime, _postep, trybZebrane);
  }
  _diagZnacznik('C1-NBP: pobranie kursów NBP');
  // Analizy.pl zwraca całą historię jednym zapytaniem; zakres dni per ticker służy tylko
  // do sprawdzenia pokrycia w „Historia - ceny".
  const zakresyAnalizy = tylkoPobieranie
    ? _zakresyAnalizyZKandydatow(_kandydaci)
    : _zbierzTickeryAnalizy(wierszeDoWyceny);

  // ── Faza A rotacji: Yahoo + Analizy.pl, z własnym udziałem budżetu pobierania ──
  // Udział liczony po NBP i po wczytaniu mapy (memoizowane), bo wtedy znana jest rezerwa jej zapisu.
  _wczytajMapeHistoriaCeny(_arkuszHistoriaCeny());
  const budzetPoNBP = _limitPrzebieguMs - _rezerwaZapisuAktywnaMs - _rezerwaZapisCenPelnaMs
    - (new Date() - startTime);
  const terminFazyA = (budzetPoNBP > 0)
    ? (Date.now() + Math.round(budzetPoNBP * HISTORIA_UDZIAL_FAZY_A)) : 0;
  if (terminFazyA) {
    Logger.log('Rotacja kolektorów: faza A dostaje '
      + Math.round(budzetPoNBP * HISTORIA_UDZIAL_FAZY_A / 1000) + ' s z '
      + Math.round(budzetPoNBP / 1000) + ' s budżetu pobierania pozostałego po NBP; '
      + 'reszta zostaje fazie B (kolektory scrapujące).');
  }

  let cacheYahoo = {};
  let analizyDane = { cache: {}, waluty: {} };
  // Które kolektory w ogóle nie ruszyły. Bez tego „pominięty z braku czasu" wyglądałby niżej
  // w zrodloPadlo i w podsumowaniu jak „źródło nie odpowiedziało", czyli jak awaria serwisu.
  const kolektorPominiety = { Yahoo: true, Analizy: true };
  _kolejkaNastepna.a = _uruchomFazeKolektorow('faza A', HISTORIA_KOLEJKA_FAZA_A, kolejkaStart.a,
    startTime, _postep, function(i) {
      if (i === 0) {
        kolektorPominiety.Yahoo = false;
        cacheYahoo = pobierzHistorieYahooDlaZakresow(zakresyYahoo.grupy, startTime, _postep, trybZebrane);
        _diagZnacznik('C2-Yahoo: pobranie historii notowań Yahoo');
      } else {
        kolektorPominiety.Analizy = false;
        analizyDane = pobierzHistorieAnalizyDlaTickerow(zakresyAnalizy, startTime, _postep, trybZebrane);
        _diagZnacznik('C3-Analizy: pobranie historii NAV z Analizy.pl');
      }
    }, terminFazyA);

  // Ślad „źródło odpytane, ale nic nie zwróciło" — do bramki jakości przed zapisem wyniku.
  const zrodloPadlo = {
    NBP:     !nbpPominiety && Object.keys(zakresy).length > 0 && _wszystkieMapyPuste(kursy),
    // Kolektor pominięty przez rotację nic nie zwrócił, bo o nic nie pytał — to nie jest awaria.
    Yahoo:   !kolektorPominiety.Yahoo
             && Object.keys(zakresyYahoo.grupy).length > 0 && _wszystkieMapyPuste(cacheYahoo),
    Analizy: !kolektorPominiety.Analizy
             && Object.keys(zakresyAnalizy).length > 0 && _wszystkieMapyPuste(analizyDane.cache)
  };
  // Konkretne waluty/tickery zapytań - panel pokazuje przykłady, żeby kilka błędnych tickerów
  // nie wyglądało jak awaria całego serwisu.
  const zrodlaSzczegoly = {
    NBP:     _ograniczListe(Object.keys(zakresy), HISTORIA_LIMIT_TICKEROW_RAPORT),
    Yahoo:   _ograniczListe(_zbierzTickeryZGrupYahoo(zakresyYahoo.grupy), HISTORIA_LIMIT_TICKEROW_RAPORT),
    Analizy: _ograniczListe(Object.keys(zakresyAnalizy), HISTORIA_LIMIT_TICKEROW_RAPORT)
  };

  // ── Jeden wspólny odczyt "Historia - ceny" dla kursów NBP, cen Yahoo i funduszy (jak dla wpisów ręcznych);
  // ogniwo pobierające nie ma wyników do wyceny, więc go pomija. ──
  const cacheCeny = tylkoPobieranie ? { ceny: {}, waluty: {} } : wczytajCacheHistoriaCeny();
  // Splity pozycji do korekty cen notowań; pusta mapa, gdy w transakcjach nie ma splitu.
  const splityPozycji = tylkoPobieranie ? new Map() : _splityPozycji(transakcjeFiltered, dataEnd);

  // ── Nadpisz kursy i wartości kursem NBP ─────────
  // Brak kursu NBP (waluta egzotyczna) zbieramy per waluta, nie per wiersz — inaczej log zalałyby setki linii.
  const brakKursuNBP = {}; // waluta -> { liczba, minData, maxData }
  for (let i = 1; i < wyniki.length; i++) {
    const row       = wyniki[i];
    const waluta    = row[COL_WALUTA];
    const ticker    = row[2];
    const dzienStr  = row[0];
    const avgWaluta = row[COL_SREDNI_KURS_ZAKUP];  // Średni kurs waluty (zakup)

    if (ticker === 'Gotówka' || waluta === 'PLN') continue;

    const wynikKurs   = _kursZForwardFill(cacheCeny.ceny, waluta, dzienStr, avgWaluta);
    const kursZDnia   = wynikKurs.kurs;
    const sharesFinal = row[COL_LICZBA];
    const kosztPLN    = row[COL_KOSZT_PLN];

    // To samo zabezpieczenie co w pętli dnia (avgWaluta = 0 → Infinity). Nie odnotowujemy tego
    // ponownie w brakKursuZakupu — chodzi o dokładnie te same wiersze, już tam policzone.
    const cenaSurowa   = sharesFinal !== 0 ? kosztPLN / sharesFinal / avgWaluta : 0;
    const cenaZDnia    = Number.isFinite(cenaSurowa) ? cenaSurowa : 0;
    const wartoscZDnia = Number.isFinite(cenaSurowa)
      ? Math.round(sharesFinal * cenaZDnia * kursZDnia * 100) / 100
      : 0;

    row[COL_KURS_Z_DNIA] = kursZDnia;
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;
    row[COL_TEMP_FX_JAKOSC] = wynikKurs.jakosc;
    row[COL_TEMP_FX_ZRODLO] = (wynikKurs.jakosc === JAKOSC_BRAK) ? '' : _zrodloZAdnotacja('NBP');

    if (wynikKurs.jakosc === JAKOSC_BRAK) {
      const w = brakKursuNBP[waluta] || (brakKursuNBP[waluta] = { liczba: 0, minData: dzienStr, maxData: dzienStr });
      w.liczba++;
      if (dzienStr < w.minData) w.minData = dzienStr;
      if (dzienStr > w.maxData) w.maxData = dzienStr;
    }
  }
  Object.keys(brakKursuNBP).sort().forEach(function(waluta) {
    const w = brakKursuNBP[waluta];
    Logger.log('Brak kursu NBP dla ' + waluta + ': ' + w.liczba + ' wierszy ('
      + w.minData + ' → ' + w.maxData + ') — użyto kursu zakupu jako przybliżenia.');
  });

  // ── Wiersze klasy "Waluty" — cena jednostkowa zawsze = 1, wartość PLN z kursu NBP;
  // Szacowanie cen je pomija (komponent ceny != Brak), jakość zależy tylko od dostępności kursu NBP. ──
  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    if ((row[COL_KLASA] || '').toString().trim() !== kl_Waluty) continue;

    const liczba       = Number(row[COL_LICZBA]) || 0;
    const kursZDnia    = Number(row[COL_KURS_Z_DNIA]) || 0;
    const wartoscZDnia = _round2(liczba * 1 * kursZDnia);

    row[COL_CENA_Z_DNIA] = 1;                          // Cena z dnia = 1 z definicji
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;            // Wartość z dnia PLN
    row[COL_TEMP_CENA_JAKOSC] = JAKOSC_WYSOKA;         // komponent ceny: nie estymacja
    row[COL_TEMP_CENA_ZRODLO] = '';                    // źródło ceny puste → w 4h zostaje sam NBP
  }
  _diagZnacznik('C4-nakł.NBP: nałożenie kursów NBP na wiersze');

  // ── Nadpisz ceny aktywów z Yahoo (kontrola waluty jak dla funduszy i „Historia - ceny");
  // pominięte w ogniwie pobierającym, bo nie ma wierszy do nadpisania. ──
  if (!tylkoPobieranie) {
    nadpiszCenyYahooWWynikach(wyniki, cacheCeny.ceny, cacheCeny.waluty,
      _korektaSplitow(splityPozycji, cacheCeny.ceny, false));

    // ── Nadpisz ceny funduszy z Analizy.pl (zbiory tickerów Yahoo/funduszy rozłączne, kolejność bez znaczenia) ──
    nadpiszCenyAnalizyWWynikach(wyniki, cacheCeny.ceny, cacheCeny.waluty);
  }
  _diagZnacznik('C5-nakł.ceny: nałożenie cen Yahoo + Analizy.pl');

  // ── Nadpisz wyceny obligacji detalicznych (wycena lokalna z danych MF);
  // ogniwo pobierające nie ma wierszy do wyceny. ──
  const tickeryObligacji = tylkoPobieranie ? [] : zbierzTickeryObligacjiZHistorii(wierszeDoWyceny);

  if (tickeryObligacji.length > 0) {
    const cacheObligacji = zbudujCacheObligacji(tickeryObligacji);

    for (let i = 1; i < wyniki.length; i++) {
      const row = wyniki[i];

      const dataWiersza = row[0];   // Data
      const ticker = (row[2] || '').toString().trim().toUpperCase();
      const waluta = (row[COL_WALUTA] || '').toString().trim().toUpperCase();
      const liczba = Number(row[COL_LICZBA]) || 0;

      if (!cacheObligacji[ticker]) continue;
      if (waluta !== 'PLN') continue;
      if (liczba <= 0) continue;

      const daneSerii = cacheObligacji[ticker];
      const wynikObl = wyliczWartoscObligacjiCore(
        ticker,
        liczba,
        dataWiersza,
        daneSerii
      );

      const cenaZDnia = wynikObl.cenaJednostkowa;
      const wartoscZDnia = wynikObl.wartoscKoncowa;

      row[COL_KURS_Z_DNIA] = 1;             // Kurs waluty z dnia
      row[COL_CENA_Z_DNIA] = cenaZDnia;     // Cena z dnia
      row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;  // Wartość z dnia PLN
      row[COL_TEMP_CENA_JAKOSC] = JAKOSC_WYSOKA; // Jakość danych (komponent ceny) — wycena z danych MF
      row[COL_TEMP_CENA_ZRODLO] = 'Obligacje';   // Źródło danych (komponent ceny)
    }
  }
  if (!tylkoPobieranie) {
    Logger.log('Obligacje detaliczne: wykryto ' + tickeryObligacji.length + ' unikalnych tickerów.');
  }
  _diagZnacznik('C6-obligacje: wycena obligacji detalicznych');

  // ── Faza B rotacji: kolektory scrapujące ──
  // Kolejność w tej pozycji potoku jest neutralna dla wyniku; rotacja chroni przed zagłodzeniem.
  _kolejkaNastepna.b = _uruchomFazeKolektorow('faza B', HISTORIA_KOLEJKA_FAZA_B, kolejkaStart.b,
    startTime, _postep, function(i) {
      if (i === 0) {
        // ── Akcje polskie / NewConnect z BiznesRadar — dla wierszy 'Brak' pobiera notowania OHLC
        // do "Historia - ceny" (Źródło='BiznesRadar'), skąd nałoży je nadpiszCenyZHistoriaCenyWWynikach(); pomija już pokryte tickery. ──
        pobierzCenyAkcjiPLzBiznesRadar(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
        _diagZnacznik('D1-akcjePL: scraping BiznesRadar — akcje PL / NewConnect');
      } else if (i === 1) {
        // ── Obligacje Catalyst — najpierw stockwatch.pl (cała historia jednym zapytaniem), przy
        // braku danych fallback na BiznesRadar; stockwatch ma własny licznik awarii. ──
        pobierzCenyObligacjiCatalystInline(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
        _diagZnacznik('D2-Catalyst: scraping stockwatch.pl / BiznesRadar — Catalyst');
      } else if (i === 2) {
        // ── Zagraniczne tickery bez Yahoo — FT Markets, gdy giełda jest w FT_KOD_GIELDY_MAP; jedno
        // zapytanie zwraca całą historię, własny licznik awarii (FT_MAX_AWARII). ──
        pobierzCenyZagranicznychZFT(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
        _diagZnacznik('D3-FT: scraping FT Markets — zagraniczne tickery bez Yahoo');
      } else {
        // ── Fundusze .TFI z BiznesRadar - scraper jak dla akcji polskich. ──
        pobierzCenyFunduszyTFIInline(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
        _diagZnacznik('D4-TFI: scraping BiznesRadar — fundusze .TFI');
      }
    });

  // ── Kolejne tury kolektorów w ogniwie pobierającym ───────────────────
  // Tylko ogniwo pobierające (nie zapisuje wyniku) wraca na początek kolejki, dopóki pozwala budżet.
  if (tylkoPobieranie && _postep.niedokonczone) {
    for (let tura = 2; tura <= HISTORIA_MAX_TUR_KOLEKTOROW; tura++) {
      if (_budzetPrzekroczonyKolektor(startTime)) break;
      // Zapytania wykonane przed turą — jeśli cała tura nie zapyta o nic, to znaczy, że wszystko,
      // co dało się w tym przebiegu pobrać, jest już pobrane albo świadomie pominięte.
      const zapytanPrzedTura = _liczbaZapytanCen;

      // Kolejne tury nie dzielą już budżetu między fazy — dzielimy to, co zostało, równo między
      // kolektory, które jeszcze nie miały swojej kolei w tej turze (robi to sama pętla fazy).
      _kolejkaNastepna.a = _uruchomFazeKolektorow('faza A, tura ' + tura, HISTORIA_KOLEJKA_FAZA_A,
        _kolejkaNastepna.a, startTime, _postep, function(i) {
          if (i === 0) {
            // Wyniki tury doklejamy do cache'u z tury pierwszej — podmiana zgubiłaby to,
            // co pobrała tura 1, gdyby ogniwo zdecydowało się domknąć arkusz w tym wykonaniu.
            const c = pobierzHistorieYahooDlaZakresow(zakresyYahoo.grupy, startTime, _postep, trybZebrane);
            Object.keys(c).forEach(function(t) { cacheYahoo[t] = c[t]; });
            _diagZnacznik('C2-Yahoo: pobranie historii notowań Yahoo (tura ' + tura + ')');
          } else {
            const a = pobierzHistorieAnalizyDlaTickerow(zakresyAnalizy, startTime, _postep, trybZebrane);
            Object.keys(a.cache).forEach(function(t) { analizyDane.cache[t] = a.cache[t]; });
            Object.keys(a.waluty).forEach(function(t) { analizyDane.waluty[t] = a.waluty[t]; });
            _diagZnacznik('C3-Analizy: pobranie historii NAV z Analizy.pl (tura ' + tura + ')');
          }
        });

      if (_budzetPrzekroczonyKolektor(startTime)) break;

      _kolejkaNastepna.b = _uruchomFazeKolektorow('faza B, tura ' + tura, HISTORIA_KOLEJKA_FAZA_B,
        _kolejkaNastepna.b, startTime, _postep, function(i) {
          if (i === 0) {
            pobierzCenyAkcjiPLzBiznesRadar(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
            _diagZnacznik('D1-akcjePL: scraping BiznesRadar (tura ' + tura + ')');
          } else if (i === 1) {
            pobierzCenyObligacjiCatalystInline(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
            _diagZnacznik('D2-Catalyst: scraping stockwatch.pl / BiznesRadar (tura ' + tura + ')');
          } else if (i === 2) {
            pobierzCenyZagranicznychZFT(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
            _diagZnacznik('D3-FT: scraping FT Markets (tura ' + tura + ')');
          } else {
            pobierzCenyFunduszyTFIInline(_kandydaci, startTime, dataEnd, _postep, trybZebrane);
            _diagZnacznik('D4-TFI: scraping BiznesRadar — fundusze .TFI (tura ' + tura + ')');
          }
        });

      if (_liczbaZapytanCen === zapytanPrzedTura) {
        Logger.log('Kolektory: tura ' + tura + ' nie wykonała żadnego zapytania — w tym przebiegu'
          + ' nie ma już czego pobrać, kończę tury.');
        break;
      }
    }
  }

  // ── Koniec ogniwa „tylko pobieranie" ──────────────────────────────────
  // Arkusz wynikowy zostaje nietknięty do ogniwa domykającego.
  if (tylkoPobieranie) {
    const postepPobrania = _postepPobierania(_kandydaci);
    _diagZnacznik('P: koniec ogniwa „tylko pobieranie" (bez wyceny i bez zapisu wyniku)');
    // Dwie osobne linie, bo to dwie niezależne miary: pokrycie danych i to, czy któryś kolektor
    // został ucięty budżetem.
    Logger.log('Ogniwo „tylko pobieranie": komplet notowań za cały okres posiadania ma '
      + postepPobrania.zCena + ' z ' + postepPobrania.lacznie + ' tickerów'
      + (postepPobrania.niepokryteLacznie
          ? ' — bez żadnego notowania: ' + postepPobrania.bezZadnychLacznie
            + ', z niepełnym pokryciem: ' + postepPobrania.niepelneLacznie
            + ' (m.in.: ' + postepPobrania.brakujace.join(', ') + ')'
          : '')
      + '.');
    Logger.log('Pobieranie ' + (_postep.niedokonczone
      ? 'NIEDOKOŃCZONE — któryś kolektor został ucięty budżetem, potrzebne kolejne ogniwo'
      : 'domknięte — czas na zapis arkusza') + '.');
    _diagPodsumuj('status: pobrano');
    // Pobieranie domknięte - przeliczenie i zapis w tym samym wykonaniu, z budżetem liczonym od jego
    // startu. Gdy czasu zabraknie, pętla dnia kończy się statusem `liczenie-niedokonczone` i łańcuch domyka.
    if (!_postep.niedokonczone) {
      Logger.log('Pobieranie domknięte - przechodzę do przeliczenia i zapisu w tym samym wykonaniu '
        + '(zostało ' + Math.round((HISTORIA_LIMIT_MS - (new Date() - startTime)) / 1000)
        + ' s budżetu).');
      return generujHistorieEstymacja(Object.assign({}, opcje, {
        tylkoPobieranie: false,
        kolejka: _kolejkaDoRaportu(),
        _startWykonaniaMs: startTime.getTime()
      }));
    }
    return {
      status: 'pobrano',
      niedokonczone: _postep.niedokonczone,
      kolejka: _kolejkaDoRaportu(),
      nowychNotowan: _nowychWierszyCen,
      zapytanKolektorow: _liczbaZapytanCen,
      // Jedyny postęp, jaki ogniwo pobierające ma do pokazania — arkusz wynikowy się nie zmienia.
      pobieranie: postepPobrania,
      zakres: { od: _formatDate(oknoOd), do: _formatDate(oknoDo),
                typ: zakresCzesciowy ? 'czesciowy' : 'pelny' },
      opcje: { szacowanieCen: szacujCeny, pobierzOdNowa: !trybZebrane, tylkoPobieranie: true },
      cache: { pominiete: _postep.cachePominiete, pobrane: _postep.cachePobrane },
      rozmiarPliku: _rozmiarPlikuDoRaportu(),
      // Licznik pętli dnia zostaje zerowy, bo pętla się nie wykonuje — do panelu idzie długość
      // rekonstruowanego zakresu, czyli to, co ta liczba znaczy dla użytkownika.
      dni: _numerDnia(_isoZDaty(oknoDo)) - _numerDnia(_isoZDaty(oknoOd)) + 1,
      czasSek: Math.round((new Date() - startTime) / 100) / 10
    };
  }

  // ── Nadpisz ceny z "Historia - ceny" (wpisy ręczne + automatyczne) — ostatnie źródło ceny,
  // więc korekta ręczna ma pierwszeństwo nad wartościami automatycznymi. ──
  const historiaCeny = wczytajCacheHistoriaCeny();
  // Rozpoznanie splitów od nowa: po kolektorach fazy B mapa ma też notowania BiznesRadar i FT.
  const korektaSplitow = _korektaSplitow(splityPozycji, historiaCeny.ceny, true);
  nadpiszCenyZHistoriaCenyWWynikach(wyniki, historiaCeny.ceny, historiaCeny.waluty, korektaSplitow);
  _diagZnacznik('E1-histCeny: wczytanie + nałożenie „Historia - ceny"');

  // ── Obligacje IZ nadal bez ceny — wycena po zindeksowanym nominale z danych MF,
  // zanim interpolacja zacznie zgadywać. ──
  wycenObligacjeIZBezCeny(wyniki);
  _diagZnacznik('E1b-IZ: wycena obligacji IZ po zindeksowanym nominale');

  // ── Szacowanie cen dla pozostałych luk — finalny krok, interpolacja liniowa między
  // najbliższymi kotwicami (dni wycenione, ceny transakcji, bieżąca cena techniczna). ──
  if (szacujCeny) {
    const cenyBiezace = _wczytajCenyBiezace(ss);
    // Load częściowy: dorzucamy kotwice z cen POZA oknem — bez nich interpolacja przy brzegu okna
    // widziałaby tylko to, co ten przebieg faktycznie policzył.
    const dodatkoweKotwice = arkuszSprzedOkna ? arkuszSprzedOkna.kotwiceSpozaOkna : null;
    nadpiszCenySzacunkoweWWynikach(wyniki, dataRange, cenyBiezace, dataEnd, dodatkoweKotwice, korektaSplitow);
  } else {
    Logger.log('Szacowanie cen wyłączone — pomijam.');
  }
  _diagZnacznik('E2-interpolacja: szacowanie cen w lukach');

  Logger.log('Przetworzono ' + licznikDni + ' dni. Wierszy danych: ' + (wyniki.length - 1));


  // ── Konsoliduj Jakość/Źródło danych — Jakość = gorszy z komponentów fx/cena
  // ("najsłabsze ogniwo"), Źródło = połączone nazwy silników, które dostarczyły wartość. ──
  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];

    const fxJakosc    = row[COL_TEMP_FX_JAKOSC];
    const fxZrodlo    = row[COL_TEMP_FX_ZRODLO];
    const cenaJakosc  = row[COL_TEMP_CENA_JAKOSC];
    const cenaZrodlo  = row[COL_TEMP_CENA_ZRODLO];

    const jakosc = (JAKOSC_RANGA[fxJakosc] <= JAKOSC_RANGA[cenaJakosc]) ? fxJakosc : cenaJakosc;
    const zrodla = [cenaZrodlo, fxZrodlo].filter(s => s);
    const zrodlo = zrodla.length > 0 ? zrodla.join('; ') : 'Brak';

    wyniki[i] = row.slice(0, COL_JAKOSC).concat([jakosc, zrodlo]);
  }
  _diagZnacznik('E3-konsolidacja: Jakość danych / Źródło danych');

  // ── Opcjonalna agregacja obligacji detalicznych (wymuszana powyżej progu ostrzeżenia
  // rozmiaru) - po konsolidacji jakości, przed bramką degradacji i scaleniem z resztą arkusza.
  if (agregujObligacje) {
    wyniki = _agregujObligacjeDetalicznePoTypie(wyniki);
  }
  _diagZnacznik('E3b-agregacja: agregacja obligacji detalicznych');

  // Liczba wierszy przeliczonych w tym przebiegu, sprzed scalenia z resztą arkusza (dla raportu).
  const liczbaWierszyOkna = wyniki.length - 1;

  // Bramka degradacji porównuje jakość tylko wierszy z odpowiednikiem w stanStary.mapa;
  // nowe wiersze nie mają z czym się porównać.
  const licznikJakosciNakladPrzed = {
    [JAKOSC_WYSOKA]: 0, [JAKOSC_PRZYBLIZONA]: 0, [JAKOSC_SZACUNKOWA]: 0, [JAKOSC_BRAK]: 0
  };
  const licznikJakosciNakladPo = {
    [JAKOSC_WYSOKA]: 0, [JAKOSC_PRZYBLIZONA]: 0, [JAKOSC_SZACUNKOWA]: 0, [JAKOSC_BRAK]: 0
  };
  let sumaNaklad = 0;
  if (stanStary.ukladOK) {
    for (let i = 1; i < wyniki.length; i++) {
      const row = wyniki[i];
      const klucz = row[0] + '##' + row[1] + '##' + row[2] + '##' + row[COL_KLASA]
                  + '##' + (row[COL_WALUTA] || '').toString().toUpperCase();
      const h = stanStary.mapa.get(klucz);
      if (!h) continue; // wiersz bez wcześniejszego odpowiednika — pomijamy
      if (licznikJakosciNakladPrzed[h.jakosc] !== undefined) licznikJakosciNakladPrzed[h.jakosc]++;
      if (licznikJakosciNakladPo[row[COL_JAKOSC]] !== undefined) licznikJakosciNakladPo[row[COL_JAKOSC]]++;
      sumaNaklad++;
    }
  }

  // ── Przytnij do finalnego układu (HISTORIA_NAGLOWEK_FINALNY), zgodnego z odczytem
  // zapisanego arkusza. ──
  const NAGLOWEK_FINALNY = HISTORIA_NAGLOWEK_FINALNY.slice();
  wyniki = [NAGLOWEK_FINALNY].concat(wyniki.slice(1).map(function(row) {
    return [row[COL_DATA], row[COL_KONTO], row[COL_TICKER], row[COL_KLASA], row[COL_WALUTA],
            row[COL_LICZBA], row[COL_WARTOSC_Z_DNIA], row[COL_JAKOSC], row[COL_ZRODLO]];
  }));

  // ── Scalenie z resztą arkusza — doklejamy wiersze spoza okna i sortujemy jak wyniki pętli dnia,
  // żeby liczniki jakości porównywały się ze stanStary "jabłka do jabłek". ──
  if (zakresCzesciowy && arkuszSprzedOkna && arkuszSprzedOkna.naglowekOK && !zapisBlokuDnia) {
    const naglowekWynikow = wyniki[0];
    const scalone = wyniki.slice(1).concat(arkuszSprzedOkna.wierszeDoZachowania);
    scalone.sort((a, b) => {
      const dataComp = a[0].localeCompare(b[0], 'pl');
      if (dataComp !== 0) return dataComp;
      const kontoComp = a[1].localeCompare(b[1], 'pl');
      if (kontoComp !== 0) return kontoComp;
      return a[COL_KLASA].localeCompare(b[COL_KLASA], 'pl');
    });
    wyniki = [naglowekWynikow].concat(scalone);
    Logger.log('Load częściowy: scalono ' + (wyniki.length - 1) + ' wierszy razem '
      + '(' + arkuszSprzedOkna.wierszeDoZachowania.length + ' zachowanych spoza okna).');
  }

  const licznikJakosci = {
    [JAKOSC_WYSOKA]: 0, [JAKOSC_PRZYBLIZONA]: 0, [JAKOSC_SZACUNKOWA]: 0, [JAKOSC_BRAK]: 0
  };
  // Load częściowy wnosi wiersze wprost z arkusza, gdzie Jakość może mieć dowolną wartość
  // (np. ręczną) - takie wiersze są pomijane w statystyce.
  let jakoscNieznanych = 0;
  for (let i = 1; i < wyniki.length; i++) {
    const jakoscWiersza = wyniki[i][COL_OUT_JAKOSC];
    if (licznikJakosci[jakoscWiersza] === undefined) { jakoscNieznanych++; continue; }
    licznikJakosci[jakoscWiersza]++;
  }
  if (jakoscNieznanych > 0) {
    Logger.log('UWAGA: ' + jakoscNieznanych + ' wierszy ma w kolumnie Jakość danych wartość spoza '
      + 'znanych etykiet - pomijam je w statystyce jakości. Najczęstsza przyczyna to ręczna edycja '
      + 'tej kolumny w arkuszu ' + shHistoriaEstymacja + '.');
  }
  Logger.log('Jakość danych: Wysoka=' + licznikJakosci[JAKOSC_WYSOKA]
    + ', Przybliżona=' + licznikJakosci[JAKOSC_PRZYBLIZONA]
    + ', Szacunkowa=' + licznikJakosci[JAKOSC_SZACUNKOWA]
    + ', Brak=' + licznikJakosci[JAKOSC_BRAK] + '.');

  const jakoscPo = {
    [JAKOSC_WYSOKA]:      licznikJakosci[JAKOSC_WYSOKA],
    [JAKOSC_PRZYBLIZONA]: licznikJakosci[JAKOSC_PRZYBLIZONA],
    [JAKOSC_SZACUNKOWA]:  licznikJakosci[JAKOSC_SZACUNKOWA],
    [JAKOSC_BRAK]:        licznikJakosci[JAKOSC_BRAK],
    suma: wyniki.length - 1
  };

  // „Ocena historii": 1-10 dla całej historii, ważona wartością z dnia PLN (Gotówka/Waluty pomijane).
  let _sumaWagOceny = 0, _sumaWagJakosciOceny = 0;
  for (let i = 1; i < wyniki.length; i++) {
    const _rowOceny = wyniki[i];
    const _klasaOceny = (_rowOceny[COL_KLASA] || '').toString().trim();
    if (_klasaOceny === kl_Gotowka || _klasaOceny === kl_Waluty) continue;
    const _wagaOceny = Number(_rowOceny[COL_OUT_WARTOSC_Z_DNIA]) || 0;
    _sumaWagOceny += _wagaOceny;
    _sumaWagJakosciOceny += _wagaOceny * (JAKOSC_RANGA[_rowOceny[COL_OUT_JAKOSC]] || 0);
  }
  const ocenaHistorii = (_sumaWagOceny > 0)
    ? Math.round((_sumaWagJakosciOceny / _sumaWagOceny) / JAKOSC_RANGA[JAKOSC_WYSOKA] * 10 * 10) / 10
    : null;
  Logger.log('Ocena historii (1-10, ważona wartością z dnia): ' + (ocenaHistorii == null ? 'brak (brak ważonych wierszy)' : ocenaHistorii));

  // Miara postępu łańcucha triggerów — brak przyrostu wierszy z realną ceną między ogniwami = koniec łańcucha.
  const tickeryPokryte = licznikJakosci[JAKOSC_WYSOKA] + licznikJakosci[JAKOSC_PRZYBLIZONA];
  const trybOpisu = trybZebrane ? 'zebrane' : 'odNowa';
  // Pole raportu dla panelu - rozróżnia tylko „od nowa" / nie.
  const pobierzOdNowaRaport = (trybOpisu === 'odNowa');
  // Pokazuje faktycznie PRZELICZONE okno ('pelny' = dataStart/dataEnd, 'czesciowy' = wybrany fragment).
  const zakresRaport = { od: _formatDate(oknoOd), do: _formatDate(oknoDo), typ: zakresCzesciowy ? 'czesciowy' : 'pelny' };
  // Które tickery NIGDY nie dostały realnej ceny — dokładniejszy sygnał niż "źródło nic nie zwróciło".
  const jakoscPerTicker = new Map(); // ticker → { realne, nierzeczywiste }
  for (let i = 1; i < wyniki.length; i++) {
    const ticker = (wyniki[i][2] || '').toString().trim().toUpperCase();
    if (!ticker || ticker === 'GOTÓWKA') continue;
    if (!jakoscPerTicker.has(ticker)) jakoscPerTicker.set(ticker, { realne: 0, nierzeczywiste: 0 });
    const wpis = jakoscPerTicker.get(ticker);
    const jakoscWiersza = wyniki[i][COL_OUT_JAKOSC];
    if (jakoscWiersza === JAKOSC_WYSOKA || jakoscWiersza === JAKOSC_PRZYBLIZONA) wpis.realne++;
    else wpis.nierzeczywiste++;
  }
  const tickerowLacznie = jakoscPerTicker.size;
  const tickeryBezRealnejCeny = [];
  jakoscPerTicker.forEach(function(wpis, ticker) {
    if (wpis.realne > 0) return;
    // Ticker własny z definicji nie ma ceny z żadnego źródła - użytkownik wpisuje ją sam,
    // więc wskazywanie go do sprawdzenia byłoby stałym szumem w każdym przebiegu.
    if (_wlasneTickery().has(ticker)) return;
    tickeryBezRealnejCeny.push(ticker);
  });
  tickeryBezRealnejCeny.sort();
  const tickeryDoSprawdzenia = _ograniczListe(tickeryBezRealnejCeny, HISTORIA_LIMIT_TICKEROW_RAPORT);

  // Tickerów w wyniku bywa mniej niż kandydatów przez agregację obligacji detalicznych -
  // log wyjaśnia różnicę, a braki niewyjaśnione agregacją pokazuje osobno.
  const _kandydaciLacznie = Object.keys(_kandydaci.tickery).length;
  const _brakWWyniku = Object.keys(_kandydaci.tickery).filter(function(t) {
    return t !== 'GOTÓWKA' && !jakoscPerTicker.has(t);
  });
  if (_brakWWyniku.length > 0) {
    const _scaloneTypy = {};
    const _niewyjasnione = [];
    _brakWWyniku.forEach(function(t) {
      const myslnik = t.indexOf('-');
      const typ = (myslnik > 0) ? t.slice(0, myslnik) : '';
      if (typ && jakoscPerTicker.has(typ + ' (ZBIORCZO)')) _scaloneTypy[typ] = (_scaloneTypy[typ] || 0) + 1;
      else _niewyjasnione.push(t);
    });
    const _opisTypow = Object.keys(_scaloneTypy).sort().map(function(typ) {
      return typ + ': ' + _scaloneTypy[typ] + ' serii → „' + typ + ' (zbiorczo)"';
    }).join('; ');
    Logger.log('Tickery w wyniku: ' + tickerowLacznie + ' z ' + _kandydaciLacznie + ' kandydatów. '
      + (_opisTypow
          ? 'Różnicę tłumaczy agregacja obligacji detalicznych — żaden ticker nie zginął, ich wartość '
            + 'jest w wierszach zbiorczych (' + _opisTypow + ').'
          : '')
      + (_niewyjasnione.length > 0
          ? ' Bez wiersza w wyniku i bez wyjaśnienia agregacją: ' + _niewyjasnione.length + ' — '
            + _ograniczListe(_niewyjasnione, HISTORIA_LIMIT_TICKEROW_RAPORT).przyklady.join(', ') + '.'
          : ''));
  }
  _diagZnacznik('E4-scalanie+raport: scalenie z resztą arkusza + liczniki jakości + tickery do sprawdzenia');

  // ── Dane do zwartego bloku PODSUMOWANIE — liczone z tego, co już jest w zasięgu. ──
  const _yahooPuste = [];
  // Gdy rotacja pominęła Yahoo, każda grupa wyglądałaby na pustą — a nic nie było odpytywane.
  if (!kolektorPominiety.Yahoo) {
    Object.keys(zakresyYahoo.grupy).forEach(function(k) {
      const g = zakresyYahoo.grupy[k];
      const m = cacheYahoo[g.tickery[0]];
      if (!m || Object.keys(m).length === 0) _yahooPuste.push(g.tickery.join('/'));
    });
  }
  let _nbpNotowan = 0;
  Object.keys(kursy).forEach(function(w) { _nbpNotowan += Object.keys(kursy[w]).length; });
  const _danePods = {
    zakresOd: zakresRaport.od, zakresDo: zakresRaport.do,
    dni: licznikDni, wierszy: wyniki.length - 1,
    zakresTyp: zakresCzesciowy ? 'częściowy' : 'pełny',
    zrodlaTryb: (trybOpisu === 'odNowa') ? 'pełne pobranie' : 'zapisane dane',
    szacowanie: szacujCeny ? 'włączone' : 'wyłączone',
    konta: kontaWybrane ? Array.from(kontaWybrane).join(', ') : null,
    jakosc: {
      wys: licznikJakosci[JAKOSC_WYSOKA], prz: licznikJakosci[JAKOSC_PRZYBLIZONA],
      sza: licznikJakosci[JAKOSC_SZACUNKOWA], brak: licznikJakosci[JAKOSC_BRAK]
    },
    jakoscSuma: wyniki.length - 1,
    nbpWalut: Object.keys(kursy).length, nbpNotowan: _nbpNotowan, nbpPadlo: zrodloPadlo.NBP,
    yahooGrup: Object.keys(zakresyYahoo.grupy).length, yahooPuste: _yahooPuste,
    analizyTickerow: Object.keys(zakresyAnalizy).length, analizyPadlo: zrodloPadlo.Analizy,
    // Rotacja kolektorów — bez tych pól podsumowanie nie odróżnia „źródło nic nie dało"
    // od „źródło nie dostało w tym ogniwie czasu".
    yahooPominiety: kolektorPominiety.Yahoo, analizyPominiety: kolektorPominiety.Analizy,
    nbpPominiety: nbpPominiety,
    kolejkaOd: HISTORIA_KOLEJKA_FAZA_A[kolejkaStart.a] + ' / ' + HISTORIA_KOLEJKA_FAZA_B[kolejkaStart.b],
    kolejkaNast: HISTORIA_KOLEJKA_FAZA_A[_kolejkaNastepna.a] + ' / ' + HISTORIA_KOLEJKA_FAZA_B[_kolejkaNastepna.b],
    obligacjiSerii: tickeryObligacji.length,
    doSprawdzenia: tickeryDoSprawdzenia, tickerowLacznie: tickerowLacznie,
    odNowaDzisWczesniej: odNowaDzisWczesniej, tickeryBezRealnejCeny: tickeryBezRealnejCeny,
    klasyTickerow: Object.keys(_kandydaci.tickery).reduce(function(m, t) {
      m[t] = _kandydaci.tickery[t].klasa; return m;
    }, {}),
    niedokonczone: _postep.niedokonczone,
    breaker: PropertiesService.getScriptProperties().getProperty('br_status') === '0'
  };

  // Wspólny kształt raportu końcowego — pola specyficzne dla statusu przychodzą w `dodatki`.
  function _raportKoncowy(status, dodatki) {
    return Object.assign({
      status: status,
      niedokonczone: _postep.niedokonczone,
      tickeryPokryte: tickeryPokryte,
      nowychNotowan: _nowychWierszyCen,
      zapytanKolektorow: _liczbaZapytanCen,
      kolejka: _kolejkaDoRaportu(),
      zakres: zakresRaport,
      opcje: { szacowanieCen: szacujCeny, pobierzOdNowa: pobierzOdNowaRaport },
      zrodla: zrodloPadlo,
      zrodlaSzczegoly: zrodlaSzczegoly,
      tickerowLacznie: tickerowLacznie,
      tickeryDoSprawdzenia: tickeryDoSprawdzenia, odNowaDzisWczesniej: odNowaDzisWczesniej,
      jakoscPrzed: stanStary.ukladOK ? _raportJakoscZeStanu(stanStary) : null,
      jakoscPo: jakoscPo,
      ocenaHistorii: ocenaHistorii,
      cache: { pominiete: _postep.cachePominiete, pobrane: _postep.cachePobrane },
      rozmiarPliku: _rozmiarPlikuDoRaportu(),
      niezgodnosciWaluty: _niezgodnosciWalutyDoRaportu(),
      wierszy: liczbaWierszyOkna,
      dni: licznikDni,
      czasSek: Math.round((new Date() - startTime) / 100) / 10
    }, dodatki || {});
  }

  // ── „Bez zmian" / bramka jakości (tylko panel): (a) każdy wiersz identyczny — pomijamy zapis;
  // (b) średnia jakość spadła o więcej niż próg — wstrzymujemy. ──
  if (stanStary.ukladOK && stanStary.suma > 0) {
    const bezZmian = _czyIdentyczneZeStarymArkuszem(wyniki, stanStary);

    if (bezZmian) {
      Logger.log('Zapis wyniku pominięty — brak zmian względem obecnego arkusza „' + shHistoriaEstymacja + '".');
      SpreadsheetApp.getActiveSpreadsheet().toast(
        'Brak nowych danych — arkusz już jest aktualny.', shHistoriaEstymacja, 10);
      Logger.log(_podsumowaniePrzebiegu(_danePods, 'bez-zmian'));
      _diagPodsumuj('status: bez-zmian');
      return _raportKoncowy('bez-zmian');
    }

    // Bramka degradacji nie sprawdza niedokończonych ogniw — spadek jakości po ucięciu budżetu jest
    // oczekiwany i przejściowy, łańcuch triggerów go naprawi.
    if (HISTORIA_GUARD_WLACZONY && !wymusZapis && !_postep.niedokonczone) {
      // Porównanie "przed/po" tylko dla wierszy istniejących wcześniej; sumaNaklad = 0 (nowy arkusz/okno) pomija bramkę.
      const sredniaStara = _sredniaJakoscProcent(licznikJakosciNakladPrzed, sumaNaklad);
      const sredniaNowa  = _sredniaJakoscProcent(licznikJakosciNakladPo, sumaNaklad);

      if (sredniaStara != null && sredniaNowa != null && (sredniaStara - sredniaNowa) > HISTORIA_PROG_POGORSZENIA_PP) {
        const powod = 'Średnia jakość danych spadła z ' + sredniaStara.toFixed(1) + '% do '
          + sredniaNowa.toFixed(1) + '% (próg ' + HISTORIA_PROG_POGORSZENIA_PP + ' pkt proc.).';
        Logger.log('Zapis wyniku WSTRZYMANY — arkusz „' + shHistoriaEstymacja + '" bez zmian. Powód: ' + powod);
        SpreadsheetApp.getActiveSpreadsheet().toast(
          'Zapis wstrzymany — jakość danych spadła. Arkusz bez zmian.', shHistoriaEstymacja, 15);
        Logger.log(_podsumowaniePrzebiegu(_danePods, 'wstrzymano'));
        _diagPodsumuj('status: wstrzymano');
        return _raportKoncowy('wstrzymano', {
          powod: powod,
          jakoscPrzed: _raportJakoscZeStanu({ licznik: licznikJakosciNakladPrzed, suma: sumaNaklad }),
          jakoscPo: Object.assign({}, licznikJakosciNakladPo, { suma: sumaNaklad })
        });
      }
    }
  }


  // ── Twarda bramka rozmiaru całego pliku (przed zapisem wyniku) — szacuje siatkę PO zapisie (suma siatek
  // minus obecny target plus nowe wiersze), więc zapis który plik ZMNIEJSZA nigdy nie jest blokowany. ──
  if (wyniki.length > 1) {
    // Zapis bloku dnia dokłada wiersze do obecnej siatki, więc liczymy ją w całości.
    const _komorkiPozostale = _policzKomorkiPliku()
      - (zapisBlokuDnia ? 0 : shTarget.getMaxRows() * shTarget.getMaxColumns());
    const komorekPoZapisie = _komorkiPozostale + wyniki.length * wyniki[0].length;
    if (komorekPoZapisie >= HISTORIA_LIMIT_KOMOREK_BLOKADA) {
      const powod = 'Plik osiągnąłby ok. ' + Math.round(komorekPoZapisie / 100000) / 10
        + ' mln komórek (próg ' + (HISTORIA_LIMIT_KOMOREK_BLOKADA / 1000000) + ' mln, twardy limit '
        + 'Google Sheets to 10 mln). Zapis wstrzymany, arkusz „' + shHistoriaEstymacja + '" bez zmian.';
      Logger.log('Zapis wyniku ODMÓWIONY — ' + powod);
      SpreadsheetApp.getActiveSpreadsheet().toast(
        'Zapis odrzucony — plik za duży. Arkusz bez zmian.', shHistoriaEstymacja, 15);
      Logger.log(_podsumowaniePrzebiegu(_danePods, 'za-duzo'));
      _diagPodsumuj('status: za-duzo');
      return _raportKoncowy('za-duzo', {
        powod: powod,
        komorekPliku: komorekPoZapisie,
        progBlokada: HISTORIA_LIMIT_KOMOREK_BLOKADA
      });
    }
  }


  // ── Bramka budżetu czasu przed zapisem wyniku - tylko load częściowy: przerwany zapis przesortowanego
  // arkusza mógłby zgubić wiersze spoza okna, więc zapisu, który może się nie zmieścić, nie zaczynamy. ──
  if (zakresCzesciowy && wyniki.length > 1) {
    const czasZuzytyMs = new Date() - startTime;
    const szacowanyZapisMs = _szacowanyCzasZapisuMs(wyniki.length);   // surowy czas zapisu, nie rezerwa

    const twardyLimitMs = HISTORIA_TWARDY_LIMIT_MS;

    if (czasZuzytyMs + szacowanyZapisMs > twardyLimitMs) {
      const powod = 'Do zapisu zostało ' + (wyniki.length - 1) + ' wierszy (ok. '
        + Math.round(szacowanyZapisMs / 1000) + ' s), a od startu minęło już '
        + Math.round(czasZuzytyMs / 1000) + ' s z twardego limitu '
        + Math.round(twardyLimitMs / 1000) + ' s. Zapis przerwany w połowie mógłby trwale '
        + 'usunąć wiersze kont spoza przeliczanego zakresu, więc arkusz „' + shHistoriaEstymacja
        + '" zostaje bez zmian. Uruchom ponownie - kolejny przebieg będzie szybszy, bo ceny są już '
        + 'zapisane w zakładce „' + shHistoriaCeny + '".';
      Logger.log('Zapis wyniku ODMÓWIONY (brak czasu) — ' + powod);
      SpreadsheetApp.getActiveSpreadsheet().toast(
        'Zapis odrzucony - za mało czasu na bezpieczne zapisanie. Arkusz bez zmian.',
        shHistoriaEstymacja, 15);
      Logger.log(_podsumowaniePrzebiegu(_danePods, 'brak-czasu'));
      _diagPodsumuj('status: brak-czasu');
      return _raportKoncowy('brak-czasu', { powod: powod });
    }
  }


  // ── Zapis wyniku jednym blokiem - najpierw zapis, potem czyszczenie ogona, więc przerwane
  // wykonanie zostawia starą lub częściowo nadpisaną treść, nigdy pusty arkusz. ──
  const _t0 = new Date();
  const staryMaxWierszy = shTarget.getMaxRows();
  if (zapisBlokuDnia) {
    const blok = _zapiszBlokDniaHistorii(shTarget, wyniki.slice(1), arkuszSprzedOkna);
    Logger.log('Zapis wyniku (tryb dzienny): zapisano blok ' + (wyniki.length - 1) + ' wierszy od wiersza '
      + blok.od + (blok.wyczyszczono > 0 ? ', wyczyszczono ' + blok.wyczyszczono + ' starych wierszy bloku' : '')
      + ', w ' + ((new Date() - _t0) / 1000).toFixed(1) + ' s.');
  } else if (wyniki.length > 1) {
    let metodaZapisu = 'setValues';
    if (HISTORIA_ZAPIS_PRZEZ_API) {
      try {
        _zapiszWynikiPrzezSheetsAPI(ss, shTarget, wyniki);
        metodaZapisu = 'Sheets API';
      } catch (e) {
        Logger.log('Zapis wyniku przez Sheets API nieudany, fallback do setValues: ' + e);
      }
    }
    if (metodaZapisu === 'setValues') {
      shTarget.getRange(1, 1, wyniki.length, wyniki[0].length).setValues(wyniki);
    }
    const _t1 = new Date();

    // ── Kroki porządkowe po zapisie - każdy tylko przy zapasie do twardego limitu ──
    // Nie wpływają na poprawność danych; ważniejsze jest dojście do `return` z czystym statusem.
    const _pozostaloMs = function() {
      return HISTORIA_TWARDY_LIMIT_MS - (new Date() - startTime);
    };
    const pominietePorzadki = [];

    // Progi z zapasem — to szacunki rzędu wielkości, nie pomiary. Lepiej pominąć krok, który by
    // się zmieścił, niż stracić cały przebieg tuż przed metą.
    const _MS_NA_PORZADKI_OGON       = 15000;
    const _MS_NA_PORZADKI_FORMAT     = 20000;
    const _MS_NA_PORZADKI_PRZYCIECIE = 25000;

    // Czyszczenie "ogona" — dodatkowe zabezpieczenie na wypadek, gdyby przycięcie siatki niżej się nie powiodło.
    if (staryMaxWierszy > wyniki.length) {
      if (_pozostaloMs() > _MS_NA_PORZADKI_OGON) {
        shTarget.getRange(wyniki.length + 1, 1, staryMaxWierszy - wyniki.length, wyniki[0].length).clearContent();
      } else {
        pominietePorzadki.push('czyszczenie ogona');
      }
    }
    const _t2 = new Date();
    if (FORMATOWANIE_JAKOSCI_W_SKRYPCIE) {
      if (_pozostaloMs() > _MS_NA_PORZADKI_FORMAT) {
        _ustawFormatowanieJakosci(shTarget, COL_OUT_JAKOSC + 1, wyniki.length);
      } else {
        pominietePorzadki.push('formatowanie warunkowe');
      }
    }
    const _t3 = new Date();
    // Przytnij nadmiarowe puste wiersze/kolumny — siatka sama się nie kurczy po zapisie krótszej tablicy.
    if (_pozostaloMs() > _MS_NA_PORZADKI_PRZYCIECIE) {
      _przytnijNadmiarArkusza(shTarget, wyniki.length, wyniki[0].length);
    } else {
      pominietePorzadki.push('przycięcie siatki');
    }
    const _t4 = new Date();
    Logger.log('Zapis wyniku - czasy [s]: zapis(' + metodaZapisu + ')=' + ((_t1 - _t0) / 1000).toFixed(1)
      + ', czyszczenie ogona=' + ((_t2 - _t1) / 1000).toFixed(1)
      + ', formatowanie=' + ((_t3 - _t2) / 1000).toFixed(1)
      + ', przycięcie siatki=' + ((_t4 - _t3) / 1000).toFixed(1) + '.');
    if (pominietePorzadki.length > 0) {
      Logger.log('UWAGA: zabrakło czasu na kroki porządkowe po zapisie (' + pominietePorzadki.join(', ')
        + '). Dane w arkuszu ' + shHistoriaEstymacja + ' są kompletne i poprawne - pominięte kroki '
        + 'zwalniają tylko nadmiarowe komórki i kolorują kolumnę Jakość. Wykonają się przy '
        + 'najbliższym przeliczeniu.');
    }

    Logger.log('Zapisano ' + (wyniki.length - 1) + ' wierszy do zakładki ' + shHistoriaEstymacja + '.');
    SpreadsheetApp.getActiveSpreadsheet().toast(
      'Wygenerowano historię: ' + liczbaWierszyOkna + ' wierszy (' + licznikDni + ' dni).',
      shHistoriaEstymacja,
      15
    );
  } else {
    // Brak wierszy do zapisania — czyścimy dane, nagłówek zostaje (czyta go „Uzupełnij Historia").
    const ostatniWiersz = shTarget.getLastRow();
    if (ostatniWiersz > 1) {
      shTarget.getRange(2, 1, ostatniWiersz - 1, shTarget.getMaxColumns()).clearContent();
    }
    shTarget.getRange(1, 1, 1, HISTORIA_NAGLOWEK_FINALNY.length).setValues([HISTORIA_NAGLOWEK_FINALNY]);
    Logger.log('Brak danych do zapisania.');
  }


  _diagZnacznik('F: bramki + zapis wyniku (zapis + czyszczenie ogona + formatowanie + przycięcie siatki)');
  Logger.log('Koniec generujHistorieEstymacja: ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss'));

  Logger.log(_podsumowaniePrzebiegu(_danePods, (wyniki.length > 1) ? 'zapisano' : 'pusty'));
  _diagPodsumuj('status: ' + ((wyniki.length > 1) ? 'zapisano' : 'pusty'));

  return _raportKoncowy((wyniki.length > 1) ? 'zapisano' : 'pusty');
}


// ============================================================
// Łańcuch dzienny (masterDaily, makra.js) - etapy Historia estymacja
// ============================================================

// Komunikat, gdy trwa przebieg lub łańcuch z panelu Historia estymacja albo „Uzupełnij Historia";
// '' gdy nic nie koliduje. Etapy dzienne w takiej sytuacji odraczają start.
function historiaDziennaKolizja() {
  return _blokadaOdHistoriiEstymacji() || _blokadaOdHistoriiZbiorczej();
}

// Etap „ceny dnia": zapisuje do „Historia - ceny" ceny z „Arkusz techniczny" (etykieta
// HISTORIA_CENY_ZRODLO_DZIENNE) dla instrumentów trzymanych w dniu łańcucha oraz kursy NBP na ten dzień.
// Pomija ceny ze znacznikiem starszym niż dzień łańcucha; nie nadpisuje wpisów użytkownika ani kolektorów.
// Catalyst trafia w PLN za sztukę (kurs % × nominał / 100), IZ jako cena czysta na 1000 zł nominału,
// obligacje detaliczne, gotówka i waluty nie mają tu ceny. `dzien` - 'yyyy-MM-dd'.
function historiaZapiszCenyDnia(dzien) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSource = ss.getSheetByName(shTransakcje);
  const shTech = ss.getSheetByName(shTechniczny);
  if (!shSource || !shTech) {
    throw new Error('Brak zakładki „' + shTransakcje + '" lub „' + shTechniczny + '".');
  }

  // Te same rodzaje transakcji co przy wyznaczaniu zakresu dat w przebiegu estymacji.
  const rodzaje = ['Zakup', 'DRIP', 'Split', 'Sprzedaż', 'Wpłata środków'];
  const transakcje = removeEmptyLines(shSource.getRange('A2:M').getValues())
    .filter(function(r) { return rodzaje.indexOf(r[6]) !== -1; });
  const kandydaci = _kandydaciDoPobrania(transakcje, new Date(dzien), null);

  // Nominał z „Transakcje" - zapas, gdy „Arkusz techniczny" nie ma nominału obligacji Catalyst.
  const nominalyTransakcji = {};
  transakcje.forEach(function(r) {
    const n = Number(r[11]);
    if (n > 0) nominalyTransakcji[(r[2] || '').toString().trim().toUpperCase()] = n;
  });

  // „Arkusz techniczny" D:J = ticker, znacznik, kurs, odsetki, zmiana, zmiana %, nominał.
  const ostatni = shTech.getLastRow();
  const techniczny = {};
  if (ostatni >= 2) {
    shTech.getRange(2, 4, ostatni - 1, 7).getValues().forEach(function(r) {
      const t = (r[0] || '').toString().trim().toUpperCase();
      if (t && !techniczny[t]) techniczny[t] = r;
    });
  }

  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  const tz = ss.getSpreadsheetTimeZone();
  const licz = { zapisane: 0, nieaktualne: [], brakCeny: [], chronione: 0, bezCenyZTypu: 0 };

  Object.keys(kandydaci.tickery).forEach(function(ticker) {
    const k = kandydaci.tickery[ticker];
    // Tylko pozycje trzymane w dniu łańcucha - otwarty przedział kończy się na tym dniu.
    if (k.przedzialy[k.przedzialy.length - 1].end !== dzien) return;

    const iz = typeof czyTickerIZ === 'function' && czyTickerIZ(ticker, k.klasa);
    const catalyst = !iz && _zrodlaDlaTickera(ticker, k.klasa)[0] === 'Catalyst';
    const obligacja = k.klasa === kl_KorpoPL || k.klasa === kl_OblPL;
    if (ticker === 'GOTÓWKA' || k.klasa === kl_Waluty || (obligacja && !iz && !catalyst)) {
      licz.bezCenyZTypu++;
      return;
    }

    const r = techniczny[ticker];
    const kurs = r ? Number(r[2]) : NaN;
    if (!r || !isFinite(kurs) || kurs <= 0) { licz.brakCeny.push(ticker); return; }

    const znacznik = (r[1] instanceof Date)
      ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd')
      : String(r[1] || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(znacznik) || znacznik < dzien) { licz.nieaktualne.push(ticker); return; }

    // Catalyst i IZ liczone i zaokrąglane tak samo jak w kolektorze Catalyst.
    let cena = kurs, waluta = k.waluta || 'PLN', jakosc = JAKOSC_WYSOKA;
    if (iz || catalyst) {
      const nominal = iz ? IZ_NOMINAL : (Number(r[6]) > 0 ? Number(r[6]) : nominalyTransakcji[ticker]);
      if (!(nominal > 0)) { licz.brakCeny.push(ticker); return; }
      cena = Math.round(nominal * kurs / 100 * 100) / 100;
      waluta = 'PLN';
      jakosc = JAKOSC_PRZYBLIZONA;
    }

    const klucz = ticker + '|' + znacznik;
    const istn = mapa[klucz];
    if (istn && istn.zrodlo !== HISTORIA_CENY_ZRODLO_DZIENNE) { licz.chronione++; return; }
    mapa[klucz] = { kurs: cena, waluta: waluta, zrodlo: HISTORIA_CENY_ZRODLO_DZIENNE, jakosc: jakosc };
    licz.zapisane++;
  });

  Logger.log('Ceny dnia ' + dzien + ': ' + licz.zapisane + ' do zapisu, ' + licz.chronione
    + ' pominiętych (jest już notowanie ze źródła albo wpis użytkownika), ' + licz.bezCenyZTypu
    + ' bez ceny z definicji (gotówka, waluty, obligacje detaliczne).');
  if (licz.nieaktualne.length > 0) {
    Logger.log('Ceny dnia: pominięto ' + licz.nieaktualne.length + ' nieaktualnych cen (pobranie notowań '
      + 'się nie udało, znacznik starszy niż ' + dzien + '): ' + licz.nieaktualne.sort().join(', ') + '.');
  }
  if (licz.brakCeny.length > 0) {
    Logger.log('Ceny dnia: brak ceny w „' + shTechniczny + '" dla ' + licz.brakCeny.length + ' tickerów: '
      + licz.brakCeny.sort().join(', ') + '.');
  }
  if (licz.zapisane > 0) _zapiszHistoriaCeny(sh, mapa);

  // Kursy NBP na dzień łańcucha, zawsze z zapytaniem do API. Bez obiektu stanu, żeby jednodniowe
  // zapytanie nie nadpisało pamięci prób, z której korzysta panel.
  const zakresy = {};
  Object.keys(kandydaci.waluty).forEach(function(w) { zakresy[w] = [{ start: dzien, end: dzien }]; });
  if (Object.keys(zakresy).length > 0) pobierzKursyNBP(zakresy, null, null, false);
}

// Etap „estymacja dnia": load częściowy za dzień łańcucha, wszystkie konta, „zapisane dane",
// z agregacją obligacji i bez szacowania cen (jak domyślnie w panelu). Bez łańcucha kontynuacji,
// bez raportu dla panelu i bez UI; zapisuje tylko blok tego dnia. Zwraca 'ok' albo status przebiegu.
function historiaEstymacjaDnia(dzien) {
  const raport = generujHistorieEstymacja({
    zakres: { typ: 'czesciowy', dataOd: dzien, dataDo: dzien },
    pobierzOdNowa: false,
    szacowanieCen: false,
    agregujObligacjeDetaliczne: true,
    tylkoPobieranie: false,
    trybDzienny: true
  });
  const status = raport ? raport.status : 'blad';
  Logger.log('Estymacja dnia ' + dzien + ': status ' + status
    + (raport && raport.powod ? ' - ' + raport.powod : '')
    + (raport && raport.komunikat ? ' - ' + raport.komunikat : '') + '.');
  return (status === 'zapisano' || status === 'bez-zmian' || status === 'pusty') ? 'ok' : status;
}


// Scala wiersze obligacji detalicznych (EDO/COI/ROS/ROD/TOS) tego samego typu/konta/dnia w jeden wiersz
// „TYP (zbiorczo)"; grupa z jednej serii zostaje nietknięta (zachowuje prawdziwy ticker).
function _agregujObligacjeDetalicznePoTypie(wyniki) {
  const TYPY_DETALICZNE = ['EDO', 'COI', 'ROS', 'ROD', 'TOS'];
  const grupy = new Map();   // klucz "Data##Konto##Typ" -> tablica indeksów w `wyniki`
  const porzadek = [];       // kolejność pierwszego wystąpienia każdego klucza — deterministyczny log/wynik

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    if (row[COL_KLASA] !== kl_OblPL) continue;
    if (row[COL_ZRODLO] !== 'Obligacje') continue;

    const ticker = (row[COL_TICKER] || '').toString().trim().toUpperCase();
    const myslnik = ticker.indexOf('-');
    if (myslnik <= 0) continue;   // brak "-" / pusty prefiks — nie pasuje do wzorca serii detalicznej
    const typ = ticker.substring(0, myslnik);
    if (TYPY_DETALICZNE.indexOf(typ) === -1) continue;

    const klucz = row[COL_DATA] + '##' + row[COL_KONTO] + '##' + typ;
    if (!grupy.has(klucz)) {
      grupy.set(klucz, []);
      porzadek.push(klucz);
    }
    grupy.get(klucz).push(i);
  }

  const doUsuniecia = new Set();
  const nowe = [];

  porzadek.forEach(function(klucz) {
    const indeksy = grupy.get(klucz);
    if (indeksy.length < 2) return;   // pojedyncza seria — zostaje bez zmian

    const typ = klucz.split('##')[2];
    let liczba = 0, kosztPln = 0, wartoscZDnia = 0;
    const wzor = wyniki[indeksy[0]];

    indeksy.forEach(function(i) {
      const row = wyniki[i];
      liczba       += Number(row[COL_LICZBA]) || 0;
      kosztPln     += Number(row[COL_KOSZT_PLN]) || 0;
      wartoscZDnia += Number(row[COL_WARTOSC_Z_DNIA]) || 0;
      doUsuniecia.add(i);
    });

    const wiersz = wzor.slice();
    wiersz[COL_TICKER] = typ + ' (zbiorczo)';
    wiersz[COL_LICZBA] = liczba;
    wiersz[COL_KOSZT_PLN] = _round2(kosztPln);
    wiersz[COL_WARTOSC_Z_DNIA] = _round2(wartoscZDnia);
    // Kolumny robocze (cena/kurs) świadomie NIEPOLICZONE — znikają przy przycięciu do finalnego układu; Jakość/Źródło przepisane ze wzorca.

    nowe.push(wiersz);
  });

  if (nowe.length === 0) return wyniki;   // nic do scalenia — bez zbędnej kopii tablicy

  const wynikKoncowy = [wyniki[0]];   // nagłówek
  for (let i = 1; i < wyniki.length; i++) {
    if (doUsuniecia.has(i)) continue;
    wynikKoncowy.push(wyniki[i]);
  }
  nowe.forEach(function(w) { wynikKoncowy.push(w); });

  // Wiersze zbiorcze dopisane na końcu - sortujemy jak wyniki pętli dnia, bo przy zakresie pełnym nic
  // później nie sortuje, a generujHistorieZbiorcza() wymaga porządku dat.
  const naglowekWyniku = wynikKoncowy.shift();
  wynikKoncowy.sort(function(a, b) {
    const dataComp = a[COL_DATA].localeCompare(b[COL_DATA], 'pl');
    if (dataComp !== 0) return dataComp;
    const kontoComp = a[COL_KONTO].localeCompare(b[COL_KONTO], 'pl');
    if (kontoComp !== 0) return kontoComp;
    return a[COL_KLASA].localeCompare(b[COL_KLASA], 'pl');
  });
  wynikKoncowy.unshift(naglowekWyniku);

  Logger.log('Obligacje detaliczne: agregacja scaliła ' + doUsuniecia.size + ' wierszy w '
    + nowe.length + ' wierszy zbiorczych (wynik posortowany ponownie po dacie).');

  return wynikKoncowy;
}


// Łączna liczba komórek SIATKI pliku — to ona liczy się do limitu Google Sheets, nie treść.
function _policzKomorkiPliku() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets().reduce(function(suma, sh) {
    return suma + sh.getMaxRows() * sh.getMaxColumns();
  }, 0);
}

// Rozmiar pliku dla panelu podsumowania - ta sama metadana siatek co bramka rozmiaru przed
// zapisem wyniku; progi jadą razem z liczbą, żeby panel nie musiał ich znać.
function _rozmiarPlikuDoRaportu() {
  return {
    komorki: _policzKomorkiPliku(),
    progOstrzezenia: HISTORIA_LIMIT_KOMOREK_OSTRZEZENIE,
    progBlokady: HISTORIA_LIMIT_KOMOREK_BLOKADA
  };
}



// Przycina arkusz do faktycznie potrzebnego rozmiaru — clearContents() czyści treść, ale nie siatkę.
// Bezpieczne: usuwa wyłącznie wiersze/kolumny POZA danymi właśnie zapisanymi w tym wywołaniu.
function _przytnijNadmiarArkusza(sh, potrzebneWiersze, potrzebneKolumny) {
  try {
    const maxWiersze = sh.getMaxRows();
    if (maxWiersze > potrzebneWiersze) {
      sh.deleteRows(potrzebneWiersze + 1, maxWiersze - potrzebneWiersze);
    }
    if (potrzebneKolumny) {
      const maxKolumny = sh.getMaxColumns();
      if (maxKolumny > potrzebneKolumny) {
        sh.deleteColumns(potrzebneKolumny + 1, maxKolumny - potrzebneKolumny);
      }
    }
  } catch (e) {
    Logger.log('Przycinanie nadmiarowych wierszy/kolumn nieudane (' + sh.getName() + '): ' + e);
  }
}

// Zapisuje "wyniki" przez usługę Sheets API (szybsze od setValues), w porcjach po HISTORIA_ZAPIS_CHUNK
// (cała tablica w jednym żądaniu bywa odrzucana). valueInputOption 'USER_ENTERED' odwzorowuje setValues.
function _zapiszWynikiPrzezSheetsAPI(ss, shTarget, wyniki) {
  const liczbaWierszy = wyniki.length;
  const liczbaKolumn  = wyniki[0].length;

  // W przeciwieństwie do setValues() (samo rozszerza siatkę), Sheets API odrzuca zakres poza max rows/columns
  // ("Range exceeds grid limits") — rozszerzamy więc siatkę ręcznie.
  if (shTarget.getMaxRows() < liczbaWierszy) {
    shTarget.insertRowsAfter(shTarget.getMaxRows(), liczbaWierszy - shTarget.getMaxRows());
  }
  if (shTarget.getMaxColumns() < liczbaKolumn) {
    shTarget.insertColumnsAfter(shTarget.getMaxColumns(), liczbaKolumn - shTarget.getMaxColumns());
  }
  SpreadsheetApp.flush();

  const nazwaArkusza = "'" + String(shHistoriaEstymacja).replace(/'/g, "''") + "'";

  for (let start = 0; start < liczbaWierszy; start += HISTORIA_ZAPIS_CHUNK) {
    const porcja = wyniki.slice(start, start + HISTORIA_ZAPIS_CHUNK);
    const wierszA1 = start + 1; // A1 liczy wiersze od 1
    const zakres = nazwaArkusza + '!A' + wierszA1;
    Sheets.Spreadsheets.Values.update(
      { values: porcja },
      ss.getId(),
      zakres,
      { valueInputOption: 'USER_ENTERED' }
    );
  }
}

// Tryb dzienny: podmienia blok okna na końcu „Historia - estymacja" (albo dokleja go za ostatnim
// wierszem), a wiersze starego bloku, których nowy nie przykrył, czyści. Starszych dni nie dotyka.
// `arkusz` to wynik _odczytajPelnyArkuszHistorii() z oknoNaKoncu = true.
function _zapiszBlokDniaHistorii(shTarget, wiersze, arkusz) {
  const kolumn = HISTORIA_NAGLOWEK_FINALNY.length;
  const od = arkusz.pierwszyWierszOkna || Math.max(arkusz.ostatniWiersz, 1) + 1;
  const koniec = od + wiersze.length - 1;

  // Pusta zakładka dostaje nagłówek - czyta go „Uzupełnij Historia" i kolejne odczyty tej zakładki.
  if (arkusz.ostatniWiersz < 2) {
    shTarget.getRange(1, 1, 1, kolumn).setValues([HISTORIA_NAGLOWEK_FINALNY]);
  }
  if (wiersze.length > 0) {
    if (shTarget.getMaxRows() < koniec) shTarget.insertRowsAfter(shTarget.getMaxRows(), koniec - shTarget.getMaxRows());
    shTarget.getRange(od, 1, wiersze.length, kolumn).setValues(wiersze);
  }
  let wyczyszczono = 0;
  if (arkusz.ostatniWiersz > koniec) {
    wyczyszczono = arkusz.ostatniWiersz - koniec;
    shTarget.getRange(koniec + 1, 1, wyczyszczono, kolumn).clearContent();
  }
  if (FORMATOWANIE_JAKOSCI_W_SKRYPCIE) _ustawFormatowanieJakosci(shTarget, COL_OUT_JAKOSC + 1, koniec);
  return { od: od, wyczyszczono: wyczyszczono };
}


// Kolumna "Źródło danych" w arkuszu Historia (1-based, R) — osobna stała, bo COL_HISTORIA z Benchmarki.js jej nie obejmuje.
const COL_HISTORIA_ZRODLO_DANYCH = 18;

// Agreguje "Historia - estymacja" do dziennych wierszy arkusza "Historia" (klasy aktywów, Wartość konta,
// Wpłaty netto, XIRR/Zysk-Strata/Drawdown jak w copyDailyValue()). Wołana z panelu „Uzupełnij Historia"
// i z łańcucha dokańczania; tryb 'pelna' przepisuje treść od wiersza 2 w dół.
// @param {string} tryb 'pelna' | 'luki' | 'podglad'
// @param {Object=} stanKontynuacji tylko tryb 'pelna' — { dataOd, wierszZrodlaOd, wierszDocelowy }
//   zapisane przez poprzednie ogniwo łańcucha (Historia_zbiorcza_UI_BE.js). Bez niego: zwykły przebieg od zera.
function generujHistorieZbiorcza(tryb, stanKontynuacji) {
  // tryb: 'pelna' (domyślnie) = pełne przepisanie; 'luki' = tylko brakujące dni ≤ wczoraj;
  //       'podglad' = liczy jak 'pelna', bez zapisu, zwraca raport porównawczy.
  tryb = (tryb === 'luki') ? 'luki' : (tryb === 'podglad') ? 'podglad' : 'pelna';

  const startTime = new Date();

  // ── Pomiar czasu bloków (ten sam wzorzec co w generujHistorieEstymacja) ──
  const _diagCzasy = [];
  let _diagOstatni = startTime;
  function _diagZnacznik(nazwa) {
    const teraz = new Date();
    _diagCzasy.push({ nazwa: nazwa, ms: teraz - _diagOstatni });
    _diagOstatni = teraz;
  }
  // Ślad w logu po każdej fazie - zostaje nawet wtedy, gdy twarde ubicie nie pozwoli wypisać tabeli.
  function _slad(tekst) {
    Logger.log('[historia zbiorcza +' + ((new Date() - startTime) / 1000).toFixed(1) + ' s] ' + tekst);
  }

  function _diagPodsumuj(gdzie) {
    const total = new Date() - startTime;
    const linie = ['', '════════ DIAGNOSTYKA CZASU — Historia zbiorcza (' + gdzie + ') ════════'];
    _diagCzasy.forEach(function(w) {
      const pct = total > 0 ? Math.round((w.ms / total) * 100) : 0;
      linie.push('  ' + (w.ms / 1000).toFixed(1).padStart(7) + ' s  ' + String(pct).padStart(3) + '%   ' + w.nazwa);
    });
    linie.push('  ' + (total / 1000).toFixed(1).padStart(7) + ' s  100%   RAZEM');
    linie.push('═══════════════════════════════════════════════════════════');
    Logger.log(linie.join('\n'));
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shSzczegoly = ss.getSheetByName(shHistoriaEstymacja);
  const shZbiorcza = ss.getSheetByName(shHistoria);

  if (!shSzczegoly || !shZbiorcza) {
    const komunikat = 'Brak zakładki ' + shHistoriaEstymacja + ' lub ' + shHistoria + '.';
    Logger.log('BŁĄD: ' + komunikat);
    return { status: 'blad', tryb: tryb, powod: komunikat };
  }

  const ostatniWierszZrodla = shSzczegoly.getLastRow();
  if (ostatniWierszZrodla <= 1) {
    const komunikat = 'Brak danych w zakładce ' + shHistoriaEstymacja + '.';
    Logger.log(komunikat);
    return { status: 'brak-danych', tryb: tryb, powod: komunikat };
  }

  // Bezpiecznik nagłówka ŹRÓDŁA: czytamy je po numerach kolumn (COL_DATA/COL_TICKER/COL_KLASA/
  // COL_OUT_WARTOSC_Z_DNIA), więc przestawiony układ dałby cicho zagregowaną bzdurę w "Historia".
  let naglowekZrodla;
  try {
    naglowekZrodla = shSzczegoly.getRange(1, 1, 1, COL_OUT_ZRODLO + 1).getValues()[0];
  } catch (e) {
    const komunikat = 'Nie udało się odczytać nagłówka zakładki ' + shHistoriaEstymacja
      + ' (arkusz może mieć mniej niż ' + (COL_OUT_ZRODLO + 1) + ' kolumn). Przerwano bez zapisu. ' + e;
    Logger.log('BŁĄD: ' + komunikat);
    return { status: 'blad', tryb: tryb, powod: komunikat };
  }
  if (!_czyNaglowekHistoriiOK(naglowekZrodla)) {
    const komunikat = 'Nagłówek zakładki ' + shHistoriaEstymacja + ' nie zgadza się z oczekiwanym układem. '
      + _opisRoznicyNaglowka(naglowekZrodla) + '. Przerwano bez zapisu - uruchom najpierw estymowanie historii.';
    Logger.log('BŁĄD: ' + komunikat);
    return { status: 'blad', tryb: tryb, powod: komunikat };
  }

  const naglowekOczekiwany = [
    'Data',
    'Gotówka',
    'Akcje polskie',
    'Akcje zagraniczne',
    'Obligacje skarbowe polskie',
    'Obligacje skarbowe zagraniczne',
    'Obligacje korporacyjne polskie',
    'Obligacje korporacyjne zagraniczne',
    'Metale i surowce',
    'Kryptowaluty',
    'Inne',
    'Waluty',
    'Wartość konta',
    'Wpłaty netto',
    'XIRR',
    'Zysk / strata',
    'Drawdown portfela',
    'Źródło danych'
  ];

  // Bezpiecznik: zapis tylko przy nagłówku A1:R1 zgodnym z oczekiwanym układem.
  let naglowekFaktyczny;
  try {
    naglowekFaktyczny = shZbiorcza.getRange(1, 1, 1, COL_HISTORIA_ZRODLO_DANYCH).getValues()[0]
      .map(function(v) { return (v || '').toString().trim(); });
  } catch (e) {
    const komunikat = 'Nie udało się odczytać nagłówka A1:R1 zakładki ' + shHistoria +
      ' (arkusz może mieć mniej niż ' + COL_HISTORIA_ZRODLO_DANYCH + ' kolumn). Przerwano bez zapisu. ' + e;
    Logger.log('BŁĄD: ' + komunikat);
    return { status: 'blad', tryb: tryb, powod: komunikat };
  }
  const naglowekZgodny = naglowekOczekiwany.every(function(nazwa, i) {
    return naglowekFaktyczny[i] === nazwa;
  });
  if (!naglowekZgodny) {
    const komunikat = 'Nagłówek A1:R1 zakładki ' + shHistoria + ' nie zgadza się z oczekiwanym układem. ' +
      'Oczekiwano: [' + naglowekOczekiwany.join(', ') + ']. Znaleziono: [' + naglowekFaktyczny.join(', ') + '].';
    Logger.log('BŁĄD: ' + komunikat + ' Przerwano bez zapisu.');
    return { status: 'blad', tryb: tryb, powod: komunikat };
  }

  const multiassetMap = zbudujMapeMultiasset();
  const brakujaceMultiasset = {};

  const idxTicker = COL_TICKER;
  const idxKlasa = COL_KLASA;
  // Czyta JUŻ ZAPISANY, finalny 9-kolumnowy arkusz — Wartość z dnia PLN pod COL_OUT_WARTOSC_Z_DNIA (6), nie roboczym (11).
  const idxWartoscPLN = COL_OUT_WARTOSC_Z_DNIA;

  const agregaty = {};

  // Dokłada jeden wiersz źródła do agregatu jego dnia. `dataStr` policzone przez pętlę odczytu,
  // która i tak musi znać datę, żeby wiedzieć, gdzie kończy się dzień przy przerwaniu budżetem.
  function dodajWierszDoAgregatow(row, dataStr) {
    const ticker = (row[idxTicker] || '').toString().trim().toUpperCase();
    const klasa = (row[idxKlasa] || '').toString().trim();
    const wartosc = Number(row[idxWartoscPLN]) || 0;

    if (!agregaty[dataStr]) {
      agregaty[dataStr] = {
        gotowka: 0,
        akcjePL: 0,
        akcjeZAGR: 0,
        oblSkarbPL: 0,
        oblSkarbZAGR: 0,
        oblKorpoPL: 0,
        oblKorpoZAGR: 0,
        metaleSurowce: 0,
        krypto: 0,
        inne: 0,
        waluty: 0
      };
    }

    const a = agregaty[dataStr];

    if (klasa === kl_MultiAsset) {
      const udzialy = multiassetMap[ticker];

      if (!udzialy) {
        a.inne += wartosc;
        brakujaceMultiasset[ticker] = true;
        return;
      }

      a.gotowka += wartosc * udzialy.gotowka;
      a.waluty += wartosc * udzialy.waluty;
      a.akcjePL += wartosc * udzialy.akcjePL;
      a.akcjeZAGR += wartosc * udzialy.akcjeZAGR;
      a.oblSkarbPL += wartosc * udzialy.oblSkarbPL;
      a.oblSkarbZAGR += wartosc * udzialy.oblSkarbZAGR;
      a.oblKorpoPL += wartosc * udzialy.oblKorpoPL;
      a.oblKorpoZAGR += wartosc * udzialy.oblKorpoZAGR;
      a.metaleSurowce += wartosc * udzialy.metaleSurowce;
      a.krypto += wartosc * udzialy.krypto;
      a.inne += wartosc * udzialy.inne;
      return;
    }

    switch (klasa) {
      case kl_Gotowka:
        a.gotowka += wartosc;
        break;
      case kl_AkcjePL:
        a.akcjePL += wartosc;
        break;
      case kl_AkcjeZagr:
        a.akcjeZAGR += wartosc;
        break;
      // Obligacje detaliczne (EDO/COI/OTS…) mają klasę 'Obligacje skarbowe polskie'.
      case kl_OblPL:
        a.oblSkarbPL += wartosc;
        break;
      case kl_OblZagr:
        a.oblSkarbZAGR += wartosc;
        break;
      case kl_KorpoPL:
        a.oblKorpoPL += wartosc;
        break;
      case kl_KorpoZagr:
        a.oblKorpoZAGR += wartosc;
        break;
      case kl_MetaleSurowce:
        a.metaleSurowce += wartosc;
        break;
      case kl_Krypto:
        a.krypto += wartosc;
        break;
      case kl_Inne:
        a.inne += wartosc;
        break;
      case kl_Waluty:
        a.waluty += wartosc;
        break;
      default:
        break;
    }
  }

  // ── Odczyt źródła porcjami (kolumny A:G) z kontrolą budżetu po każdej porcji ──
  // Dokańczanie tylko w trybie 'pelna' (wynik idempotentny per dzień); 'luki'/'podglad' przerywają bez zapisu.
  const mozeKontynuowac = (tryb === 'pelna');
  const dataOdKontynuacji = (mozeKontynuowac && stanKontynuacji && stanKontynuacji.dataOd)
    ? String(stanKontynuacji.dataOd) : null;
  const wierszZrodlaOd = (mozeKontynuowac && stanKontynuacji && stanKontynuacji.wierszZrodlaOd > 1)
    ? stanKontynuacji.wierszZrodlaOd : 2;
  const wierszDocelowy = (mozeKontynuowac && stanKontynuacji && stanKontynuacji.wierszDocelowy > 1)
    ? stanKontynuacji.wierszDocelowy : 2;

  // Dzień dzisiejszy w "Historia" należy do zapisu dziennego (copyDailyValue) - żaden tryb go nie liczy.
  // Łańcuch trzyma datę z pierwszego ogniwa, żeby przejście przez północ nie zmieniło pomijanego dnia.
  const dzisISO = (mozeKontynuowac && stanKontynuacji && stanKontynuacji.dzisISO)
    ? String(stanKontynuacji.dzisISO)
    : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  // Tryb 'pelna' przepisuje całą zakładkę, więc istniejący wiersz dnia dzisiejszego zapamiętujemy
  // w pierwszym ogniwie i odkładamy z powrotem na koniec w ostatnim.
  let wierszDzisiaj = (mozeKontynuowac && stanKontynuacji) ? (stanKontynuacji.wierszDzisiaj || null) : null;
  if (mozeKontynuowac && !stanKontynuacji) {
    const ostatniWierszZbiorczej = shZbiorcza.getLastRow();
    if (ostatniWierszZbiorczej >= 2) {
      const ostatni = shZbiorcza.getRange(ostatniWierszZbiorczej, 1, 1, COL_HISTORIA_ZRODLO_DANYCH).getValues()[0];
      const ostatniaDataISO = (ostatni[0] instanceof Date) ? _isoZDaty(ostatni[0]) : String(ostatni[0]).trim();
      if (ostatniaDataISO === dzisISO) wierszDzisiaj = ostatni;
    }
  }

  // Rezerwa czasu na zapis w trybach bez dokańczania ('luki'/'podglad') — liczona z liczby dni już
  // obecnych w "Historia", z sufitem 60% budżetu. Tryb 'pelna' liczy ją na bieżąco w budzetPrzekroczony().
  const dniWArkuszu = Math.max(0, shZbiorcza.getLastRow() - 1);
  const limitCzasuMs = HISTORIA_LIMIT_MS;
  const rezerwaZapisuMs = Math.min(
    Math.max(HISTORIA_ZBIORCZA_REZERWA_ZAPIS_MS, dniWArkuszu * HISTORIA_ZBIORCZA_SZACOWANY_MS_NA_DZIEN),
    limitCzasuMs * 0.6
  );
  // Tryb 'pelna': rezerwa na zapis rośnie z liczbą dni w agregacie, więc ogniwo kończy odczyt na czas.
  // Pozostałe tryby nie potrafią dzielić pracy i zostają przy rezerwie liczonej z arkusza.
  function budzetPrzekroczony() {
    const uplynelo = new Date() - startTime;
    if (!mozeKontynuowac) return uplynelo > (limitCzasuMs - rezerwaZapisuMs);
    const zapisMs = Math.max(HISTORIA_ZBIORCZA_REZERWA_ZAPIS_MS,
      Object.keys(agregaty).length * HISTORIA_ZBIORCZA_SZACOWANY_MS_NA_DZIEN);
    return uplynelo + zapisMs > limitCzasuMs;
  }

  _slad('start odczytu: tryb ' + tryb + ', wiersze ' + wierszZrodlaOd + '-' + ostatniWierszZrodla
    + ', zapis od wiersza ' + wierszDocelowy + ', budżet '
    + (mozeKontynuowac
        ? (limitCzasuMs / 1000).toFixed(0) + ' s minus zapis (' + HISTORIA_ZBIORCZA_SZACOWANY_MS_NA_DZIEN
          + ' ms na dzień w agregacie)'
        : ((limitCzasuMs - rezerwaZapisuMs) / 1000).toFixed(0) + ' s')
    + ', porcja ' + HISTORIA_ZBIORCZA_ODCZYT_CHUNK + ' wierszy.');

  let wierszCzytany = wierszZrodlaOd;
  let ostatniaData = null;                       // data ostatnio napotkanego wiersza (ISO)
  let wierszPoczatkuOstatniejDaty = wierszZrodlaOd;
  let posortowaneRosnaco = true;                 // źródło zapisujemy posortowane; sprawdzamy, bo od tego zależy podział
  let przerwanoOdczyt = false;
  let wierszyPrzeczytanych = 0;

  // Rozbicie kosztu odczytu na dwie części — inaczej nie wiadomo, czy czas idzie na pobranie danych
  // z arkusza, czy na ich przetworzenie w JS.
  let msGetValues = 0;
  let msAgregacja = 0;

  while (wierszCzytany <= ostatniWierszZrodla) {
    const ilePorcji = Math.min(HISTORIA_ZBIORCZA_ODCZYT_CHUNK, ostatniWierszZrodla - wierszCzytany + 1);
    const tGet = new Date();
    const porcja = shSzczegoly.getRange(wierszCzytany, 1, ilePorcji, COL_OUT_WARTOSC_Z_DNIA + 1).getValues();
    msGetValues += new Date() - tGet;
    const tAgr = new Date();

    for (let i = 0; i < porcja.length; i++) {
      const row = porcja[i];
      const dataCell = row[COL_DATA];
      if (!dataCell) continue;

      // _isoZDaty zamiast Utilities.formatDate - to samo wyjście bez wywołania usługi na każdy wiersz.
      const dataStr = (dataCell instanceof Date) ? _isoZDaty(dataCell) : String(dataCell).trim();

      if (dataStr !== ostatniaData) {
        if (ostatniaData !== null && dataStr < ostatniaData) posortowaneRosnaco = false;
        ostatniaData = dataStr;
        wierszPoczatkuOstatniejDaty = wierszCzytany + i;
      }

      // Zabezpieczenie na wypadek, gdyby ogniwo dostało wiersz startowy sprzed swojej daty.
      if (dataOdKontynuacji && dataStr < dataOdKontynuacji) continue;

      dodajWierszDoAgregatow(row, dataStr);
      wierszyPrzeczytanych++;
    }

    msAgregacja += new Date() - tAgr;
    wierszCzytany += ilePorcji;

    if (wierszCzytany > ostatniWierszZrodla || !budzetPrzekroczony()) continue;

    // Budżet wyczerpany, a źródło jeszcze się nie skończyło.
    if (!mozeKontynuowac) {
      _diagZnacznik('odczyt źródła (przerwany budżetem)');
      _diagPodsumuj('przerwano');
      const komunikat = 'Zabrakło czasu na przeczytanie całej zakładki ' + shHistoriaEstymacja
        + ' (przeczytano ' + (wierszCzytany - wierszZrodlaOd) + ' z ' + (ostatniWierszZrodla - 1)
        + ' wierszy). Zakładka ' + shHistoria + ' nie została zmieniona. '
        + 'Użyj „Przepisz całość" - ten tryb potrafi dokończyć pracę w tle.';
      Logger.log('UWAGA: ' + komunikat);
      return { status: 'przerwano', tryb: tryb, powod: komunikat };
    }
    if (!posortowaneRosnaco) {
      // Bez rosnących dat nie da się bezpiecznie powiedzieć „dni do X są kompletne".
      _diagPodsumuj('przerwano');
      const komunikat = 'Zabrakło czasu, a zakładka ' + shHistoriaEstymacja + ' nie jest posortowana '
        + 'rosnąco po dacie - nie da się bezpiecznie podzielić pracy na kilka przebiegów. '
        + 'Uruchom najpierw estymowanie historii (zapisze arkusz posortowany). Zakładka '
        + shHistoria + ' nie została zmieniona.';
      Logger.log('BŁĄD: ' + komunikat);
      return { status: 'blad', tryb: tryb, powod: komunikat };
    }
    // Ostatnia napotkana data może być niekompletna (urwana w połowie) — oddajemy ją kolejnemu
    // ogniwu w całości. Przerywamy tylko wtedy, gdy zostaje co najmniej jeden kompletny dzień do zapisania.
    if (Object.keys(agregaty).length < 2) continue;

    delete agregaty[ostatniaData];
    przerwanoOdczyt = true;
    Logger.log('UWAGA: przekroczono budżet czasu przy wierszu ' + wierszCzytany + ' z ' + ostatniWierszZrodla
      + '. Zapisuję dni < ' + ostatniaData + ', resztę dokończy kolejny przebieg w tle.');
    break;
  }

  if (agregaty[dzisISO]) {
    delete agregaty[dzisISO];
    _slad('pominięto dzień dzisiejszy (' + dzisISO + ') - zapisuje go łańcuch dzienny.');
  }

  _slad('odczyt zakończony: ' + wierszyPrzeczytanych + ' wierszy, ' + Object.keys(agregaty).length
    + ' dni w agregacie' + (przerwanoOdczyt ? ' (PRZERWANY budżetem)' : ' (całość)') + '.');
  _diagZnacznik('odczyt źródła + agregacja (' + wierszyPrzeczytanych + ' wierszy) — getValues '
    + (msGetValues / 1000).toFixed(1) + ' s, przetwarzanie ' + (msAgregacja / 1000).toFixed(1) + ' s');

  if (Object.keys(brakujaceMultiasset).length > 0) {
    Logger.log('BŁĄD: tickery Multi-asset bez definicji w ' + shMultiasset +
      ' (cała wartość przypisana do "Inne"): ' + Object.keys(brakujaceMultiasset).join(', '));
  }

  const mapaWplatNetto = zbudujMapeWplatNettoDoDnia();
  _slad('mapa wpłat netto gotowa.');

  const daty = Object.keys(agregaty).sort(function(a, b) {
    return new Date(a) - new Date(b);
  });

  _slad('daty posortowane: ' + daty.length + ' dni.');

  const wynikiZbiorcze = [];

  // Formuły XIRR, Zysk/Strata i Drawdown - te same co w copyDailyValue() (makra.js); odwołania
  // względne (ROW()), więc jeden tekst formuły pasuje do każdego wiersza.
  const formulaXIRR = `=LET(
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
  const formulaZyskStrata = '=INDIRECT("M"&row())-INDIRECT("N"&row())';
  const formulaDrawdown = '=(INDIRECT("M"&row())/ MAXIFS($M:$M;$A:$A;"<="&INDIRECT("A"&row())))-1';

  daty.forEach(function(dataStr) {
    const a = agregaty[dataStr];

    const d = new Date(dataStr);
    // dataStr jest już w formacie ISO (klucz agregatu) — _isoZDaty tylko go normalizuje, bez usługi GAS.
    const dataISO = _isoZDaty(d);

    const wartoscKonta = _round2(
      a.gotowka +
      a.akcjePL +
      a.akcjeZAGR +
      a.oblSkarbPL +
      a.oblSkarbZAGR +
      a.oblKorpoPL +
      a.oblKorpoZAGR +
      a.metaleSurowce +
      a.krypto +
      a.inne +
      a.waluty
    );

    const wplatyNetto = pobierzWplatyNettoNaDzien(mapaWplatNetto, dataISO);

    wynikiZbiorcze.push([
      dataISO,
      _round2(a.gotowka),
      _round2(a.akcjePL),
      _round2(a.akcjeZAGR),
      _round2(a.oblSkarbPL),
      _round2(a.oblSkarbZAGR),
      _round2(a.oblKorpoPL),
      _round2(a.oblKorpoZAGR),
      _round2(a.metaleSurowce),
      _round2(a.krypto),
      _round2(a.inne),
      _round2(a.waluty),
      wartoscKonta,
      wplatyNetto,
      formulaXIRR,
      formulaZyskStrata,
      formulaDrawdown,
      shHistoriaEstymacja
    ]);
  });

  _slad('zbudowano wiersze wynikowe: ' + wynikiZbiorcze.length + ' dni.');
  _diagZnacznik('budowa wierszy wynikowych (' + wynikiZbiorcze.length + ' dni)');

  // Tryby 'luki' i 'podglad' oba czytają istniejącą zawartość Historia bez modyfikacji, potem ścieżki się rozchodzą.
  let wierszeDoZapisu = wynikiZbiorcze;
  let dniDodane = wynikiZbiorcze.length;

  if (tryb === 'luki' || tryb === 'podglad') {
    const maxWierszyIstniejace = shZbiorcza.getMaxRows();
    const istniejaceWiersze = (maxWierszyIstniejace > 1)
      ? shZbiorcza.getRange(2, 1, maxWierszyIstniejace - 1, COL_HISTORIA_ZRODLO_DANYCH).getValues()
          .filter(function(row) { return row[0]; })
      : [];

    const istniejaceMapa = {};
    istniejaceWiersze.forEach(function(row) {
      const dataCell = row[0];
      const dataISOIstniejaca = (dataCell instanceof Date) ? _isoZDaty(dataCell) : String(dataCell).trim();
      // Podgląd nie porównuje dnia dzisiejszego - ten wiersz nie pochodzi z estymacji.
      if (tryb === 'podglad' && dataISOIstniejaca === dzisISO) return;
      istniejaceMapa[dataISOIstniejaca] = row;
    });

    if (tryb === 'luki') {
      // "Dziś" celowo pomijane — ten wiersz jest własnością codziennego triggera copyDailyValue().
      const wczoraj = new Date();
      wczoraj.setDate(wczoraj.getDate() - 1);
      wczoraj.setHours(0, 0, 0, 0);
      const wczorajISO = Utilities.formatDate(wczoraj, Session.getScriptTimeZone(), 'yyyy-MM-dd');

      const brakujaceWiersze = wynikiZbiorcze.filter(function(row) {
        return row[0] <= wczorajISO && !istniejaceMapa[row[0]];
      });

      if (brakujaceWiersze.length === 0) {
        const komunikat = 'Brak dni do uzupełnienia — wszystkie dni ≤ wczoraj już obecne w zakładce ' + shHistoria + '.';
        Logger.log('Tryb uzupełnienia brakujących dni: ' + komunikat);
        _diagPodsumuj('bez zmian');
        return { status: 'bez-zmian', tryb: tryb, powod: komunikat };
      }

      // Wstawienie dnia unieważnia Drawdown dni późniejszych (MAXIFS), więc istniejące wiersze dostają
      // z powrotem formuły O:Q, a końcowe zamrożenie liczy je od nowa; kolumna R zostaje bez zmian.
      istniejaceWiersze.forEach(function(row) {
        row[14] = formulaXIRR;        // O
        row[15] = formulaZyskStrata;  // P
        row[16] = formulaDrawdown;    // Q
      });

      wierszeDoZapisu = istniejaceWiersze.concat(brakujaceWiersze).sort(function(a, b) {
        return new Date(a[0]) - new Date(b[0]);
      });
      dniDodane = brakujaceWiersze.length;

      Logger.log('Tryb uzupełnienia brakujących dni: dopisano ' + dniDodane + ' brakujących dni do zakładki '
        + shHistoria + ' i odświeżono XIRR/Zysk-Strata/Drawdown w ' + istniejaceWiersze.length
        + ' istniejących wierszach (wstawienie dnia w środku historii unieważnia drawdown dni późniejszych).');

    } else {
      // tryb === 'podglad' - podgląd skutków „Przepisz całość", bez zapisu. Lista rozbieżności jest
      // PŁASKA: jeden wpis = jedna (dzień, kolumna) para. XIRR pominięty — to formuła, nie liczba.
      const ETYKIETY_KOLUMN_PODGLAD = {
        1: 'Gotówka', 2: 'Akcje polskie', 3: 'Akcje zagraniczne',
        4: 'Obligacje skarbowe polskie', 5: 'Obligacje skarbowe zagraniczne',
        6: 'Obligacje korp. polskie', 7: 'Obligacje korp. zagr.',
        8: 'Metale i surowce', 9: 'Kryptowaluty', 10: 'Inne', 11: 'Waluty',
        12: 'Wartość konta', 13: 'Wpłaty netto'
      };
      const IDX_KOLUMN_PODGLAD = Object.keys(ETYKIETY_KOLUMN_PODGLAD).map(Number);

      const agregatMapa = {};
      wynikiZbiorcze.forEach(function(row) { agregatMapa[row[0]] = row; });

      // „Zysk / strata"/„Drawdown" w wynikiZbiorcze to formuły, nie liczby — liczymy je tu wprost
      // w JS: M-N oraz drawdown tą samą funkcją co przy zapisie (obliczDrawdown, makra.js).
      const zyskStrataMapa = {};
      const drawdownProcMapa = {};
      const drawdownPodglad = obliczDrawdown(
        wynikiZbiorcze.map(function(row) { return Number(row[12]) || 0; }),
        wynikiZbiorcze.map(function(row) { return Number(row[13]) || 0; }),
        DRAWDOWN_METODA);
      wynikiZbiorcze.forEach(function(row, k) {
        const m = Number(row[12]) || 0;
        const n = Number(row[13]) || 0;
        zyskStrataMapa[row[0]] = _round2(m - n);
        drawdownProcMapa[row[0]] = _round2(drawdownPodglad[k] * 100);
      });

      const dniDoDodania = [];
      const dniDoUsuniecia = [];
      const rozbieznosci = [];
      let dniZRozbieznoscaLiczba = 0;
      let dniBezZmianLiczba = 0;

      wynikiZbiorcze.forEach(function(row) {
        const istniejacy = istniejaceMapa[row[0]];
        if (!istniejacy) {
          dniDoDodania.push(row[0]);
          return;
        }

        let dzienMaRoznice = false;
        IDX_KOLUMN_PODGLAD.forEach(function(idx) {
          const wIstniejaca = Number(istniejacy[idx]) || 0;
          const wPrzeliczona = Number(row[idx]) || 0;
          const delta = _round2(wPrzeliczona - wIstniejaca);
          if (Math.abs(delta) >= 0.01) {
            dzienMaRoznice = true;
            rozbieznosci.push({
              data: row[0],
              kolumna: ETYKIETY_KOLUMN_PODGLAD[idx],
              jednostka: 'zl',
              istniejaca: wIstniejaca,
              przeliczona: wPrzeliczona,
              delta: delta,
              deltaProc: wIstniejaca !== 0 ? _round2((delta / wIstniejaca) * 100) : null
            });
          }
        });

        // Zysk / strata — ta sama tolerancja 1 grosz co pozostałe kolumny.
        const zyskIstniejacy = Number(istniejacy[15]) || 0;
        const zyskPrzeliczony = zyskStrataMapa[row[0]];
        const deltaZysk = _round2(zyskPrzeliczony - zyskIstniejacy);
        if (Math.abs(deltaZysk) >= 0.01) {
          dzienMaRoznice = true;
          rozbieznosci.push({
            data: row[0],
            kolumna: 'Zysk / strata',
            jednostka: 'zl',
            istniejaca: zyskIstniejacy,
            przeliczona: zyskPrzeliczony,
            delta: deltaZysk,
            deltaProc: zyskIstniejacy !== 0 ? _round2((deltaZysk / zyskIstniejacy) * 100) : null
          });
        }

        // Drawdown w punktach procentowych (nie złotówki), ten sam próg 0,01.
        const drawdownIstniejacyProc = _round2((Number(istniejacy[16]) || 0) * 100);
        const drawdownPrzeliczonyProc = drawdownProcMapa[row[0]];
        const deltaDrawdown = _round2(drawdownPrzeliczonyProc - drawdownIstniejacyProc);
        if (Math.abs(deltaDrawdown) >= 0.01) {
          dzienMaRoznice = true;
          rozbieznosci.push({
            data: row[0],
            kolumna: 'Drawdown portfela',
            jednostka: 'proc',
            istniejaca: drawdownIstniejacyProc,
            przeliczona: drawdownPrzeliczonyProc,
            delta: deltaDrawdown,
            deltaProc: null
          });
        }

        if (dzienMaRoznice) {
          dniZRozbieznoscaLiczba++;
        } else {
          dniBezZmianLiczba++;
        }
      });

      Object.keys(istniejaceMapa).forEach(function(dataISOIstniejaca) {
        if (!agregatMapa[dataISOIstniejaca]) {
          dniDoUsuniecia.push(dataISOIstniejaca);
        }
      });

      rozbieznosci.sort(function(a, b) { return Math.abs(b.delta) - Math.abs(a.delta); });
      dniDoUsuniecia.sort();

      Logger.log('Tryb podglądu (Przepisz całość): ' + dniDoDodania.length + ' dni do dodania, '
        + dniDoUsuniecia.length + ' dni do usunięcia, ' + dniZRozbieznoscaLiczba + ' dni z rozbieżnością wartości, '
        + dniBezZmianLiczba + ' dni bez zmian.');

      _diagPodsumuj('podgląd');
      return {
        status: 'podglad',
        tryb: tryb,
        dniDoDodania: dniDoDodania.length,
        dniDoUsuniecia: dniDoUsuniecia.length,
        dniBezZmian: dniBezZmianLiczba,
        dniZRozbieznoscia: dniZRozbieznoscaLiczba,
        rozbieznosciTop: rozbieznosci.slice(0, 15),
        przykladoweDniDoUsuniecia: dniDoUsuniecia.slice(0, 10),
        rozmiarPliku: _rozmiarPlikuDoRaportu()
      };
    }
  }

  // Ostatnie ogniwo 'pelna' odkłada zapamiętany wiersz dnia dzisiejszego na koniec; O:Q dostają
  // z powrotem formuły, bo końcowe zamrożenie przelicza je na nowej historii.
  if (tryb === 'pelna' && !przerwanoOdczyt && wierszDzisiaj) {
    const odlozony = wierszDzisiaj.slice();
    odlozony[0] = dzisISO;
    odlozony[14] = formulaXIRR;        // O
    odlozony[15] = formulaZyskStrata;  // P
    odlozony[16] = formulaDrawdown;    // Q
    wierszeDoZapisu = wierszeDoZapisu.concat([odlozony]);
    _slad('zachowano istniejący wiersz dnia dzisiejszego (' + dzisISO + ').');
  }

  // Najpierw zapis, potem czyszczenie ogona - przerwane wykonanie nie zostawia pustego arkusza;
  // nagłówek w wierszu 1 nie jest dotykany.
  const maxWierszyPrzed = shZbiorcza.getMaxRows();
  // Ogniwo 2+ dopisuje od miejsca, w którym skończyło poprzednie; zwykły przebieg pisze od wiersza 2.
  const wierszStartZapisu = (tryb === 'pelna') ? wierszDocelowy : 2;

  _slad('zapis: ' + wierszeDoZapisu.length + ' dni od wiersza ' + wierszStartZapisu + '…');
  // Faktyczny koszt zapisu na dzień (zapis + przeliczenie + zamrożenie) — do kalibracji stałej.
  const tZapisStart = Date.now();
  const sladKosztuZapisu = function() {
    if (wierszeDoZapisu.length === 0) return;
    _slad('koszt zapisu: ' + Math.round((Date.now() - tZapisStart) / wierszeDoZapisu.length)
      + ' ms/dzień (szacunek ' + HISTORIA_ZBIORCZA_SZACOWANY_MS_NA_DZIEN + ').');
  };
  if (wierszeDoZapisu.length > 0) {
    // setValues() sam rozszerza siatkę, gdy nowych dni jest więcej niż obecnych wierszy.
    shZbiorcza.getRange(wierszStartZapisu, 1, wierszeDoZapisu.length, COL_HISTORIA_ZRODLO_DANYCH)
      .setValues(wierszeDoZapisu);
  }
  _slad('zapis zakończony.');
  _diagZnacznik('zapis wierszy (' + wierszeDoZapisu.length + ' dni od wiersza ' + wierszStartZapisu + ')');

  // Pierwszy wiersz za zapisanym zakresem — u ogniwa pośredniego to zarazem początek pracy następnego.
  const pierwszyWierszOgona = wierszStartZapisu + wierszeDoZapisu.length;
  const dniLacznieWArkuszu = pierwszyWierszOgona - 2;

  if (przerwanoOdczyt) {
    // Ogniwo pośrednie nie czyści ogona, ale zamraża swój kawałek O:Q (żywe formuły kumulowałyby koszt
    // przeliczenia); przy podejrzanym ogonie (data ≤ ostatni zapisany dzień) czeka z tym ostatnie ogniwo.
    const ostatniZapisanyDzien = (wierszeDoZapisu.length > 0)
      ? String(wierszeDoZapisu[wierszeDoZapisu.length - 1][0]) : '';
    let ogonBezpieczny = true;
    if (maxWierszyPrzed >= pierwszyWierszOgona) {
      const komorkaOgona = shZbiorcza.getRange(pierwszyWierszOgona, 1).getValue();
      if (komorkaOgona) {
        const ogonIso = (komorkaOgona instanceof Date) ? _isoZDaty(komorkaOgona) : String(komorkaOgona).trim();
        ogonBezpieczny = ogonIso > ostatniZapisanyDzien;
      }
    }

    if (ogonBezpieczny && wierszeDoZapisu.length > 0) {
      _slad('zamrażanie O:Q tego ogniwa (' + wierszeDoZapisu.length + ' dni) — flush…');
      SpreadsheetApp.flush();
      const zamrozoneOgniwa = shZbiorcza.getRange(wierszStartZapisu, 15, wierszeDoZapisu.length, 3).getValues();
      shZbiorcza.getRange(wierszStartZapisu, 15, zamrozoneOgniwa.length, 3).setValues(zamrozoneOgniwa);
      _diagZnacznik('zamrożenie O:Q tego ogniwa (' + wierszeDoZapisu.length + ' dni)');
      sladKosztuZapisu();
    } else if (!ogonBezpieczny) {
      Logger.log('UWAGA: ogon zakładki ' + shHistoria + ' zaczyna się datą nie późniejszą niż '
        + ostatniZapisanyDzien + ' — zamrożenie O:Q odłożone do ostatniego ogniwa, żeby Drawdown '
        + 'nie policzył się z niekompletnego arkusza.');
    }

    Logger.log('Zapisano częściowo historię zbiorczą: ' + wierszeDoZapisu.length + ' dni (łącznie '
      + dniLacznieWArkuszu + ' w arkuszu ' + shHistoria + '). Kolejny przebieg ruszy od ' + ostatniaData + '.');
    _diagPodsumuj('zapisano częściowo');
    return {
      status: 'zapisano', tryb: tryb, dni: dniLacznieWArkuszu, dniDodane: wierszeDoZapisu.length,
      niedokonczone: true,
      kontynuacja: {
        dataOd: ostatniaData,
        wierszZrodlaOd: wierszPoczatkuOstatniejDaty,
        wierszDocelowy: pierwszyWierszOgona,
        dzisISO: dzisISO,
        wierszDzisiaj: wierszDzisiaj
      },
      czasSek: Math.round((new Date() - startTime) / 1000),
      // Rozmiar pliku także dla ogniwa pośredniego - panel pokazuje go właśnie przy dużym pliku.
      rozmiarPliku: _rozmiarPlikuDoRaportu()
    };
  }

  // "Ogon" = wiersze po ostatnim zapisanym dniu, zostałe po dłuższym poprzednim przebiegu.
  // Gdy nowych dni jest więcej niż starych wierszy, ogona nie ma i warunek nie wchodzi.
  if (maxWierszyPrzed >= pierwszyWierszOgona) {
    shZbiorcza.getRange(pierwszyWierszOgona, 1, maxWierszyPrzed - pierwszyWierszOgona + 1,
      COL_HISTORIA_ZRODLO_DANYCH).clearContent();
  }

  _slad('czyszczenie ogona + flush…');
  SpreadsheetApp.flush();
  _diagZnacznik('czyszczenie ogona + flush');

  // Zamrożenie XIRR/Zysk-Strata/Drawdown (O:Q) do wartości statycznych, jak w copyDailyValue();
  // obejmuje cały zakres od wiersza 2, także dni zapisane przez wcześniejsze ogniwa.
  _slad('zamrażanie O:Q na całości (' + dniLacznieWArkuszu + ' dni)…');
  if (dniLacznieWArkuszu > 0) {
    const zamrozoneWartosci = shZbiorcza.getRange(2, 15, dniLacznieWArkuszu, 3).getValues(); // O:Q
    shZbiorcza.getRange(2, 15, zamrozoneWartosci.length, 3).setValues(zamrozoneWartosci);
  }
  _diagZnacznik('zamrożenie O:Q (' + dniLacznieWArkuszu + ' dni)');

  // Drawdown całej historii metodą z DRAWDOWN_METODA (makra.js) - nadpisuje zamrożony wynik formuły.
  if (dniLacznieWArkuszu > 0) przeliczDrawdownHistorii(shZbiorcza);
  _diagZnacznik('drawdown');
  sladKosztuZapisu();

  // Przycięcie nadmiarowej siatki arkusza (patrz _przytnijNadmiarArkusza
  // powyżej), tak samo jak dla Historia - estymacja / Historia - ceny.
  _przytnijNadmiarArkusza(shZbiorcza, dniLacznieWArkuszu + 1, COL_HISTORIA_ZRODLO_DANYCH);
  _diagZnacznik('przycięcie siatki');

  // Odświeżenie zakładki Historia - podsumowanie (wykresy na Dashboard) z kompletnej Historia.
  // Błąd nie psuje wyniku - Historia jest już zapisana, a podsumowanie odświeży dzienny przebieg.
  try {
    copyLastDaysOfPeriod();
  } catch (e) {
    Logger.log('Odświeżenie zakładki ' + shHistoriaPodsumowanie + ' nieudane: ' + e);
  }
  _diagZnacznik(shHistoriaPodsumowanie);

  Logger.log('Zapisano historię zbiorczą (tryb: ' + tryb + '): ' + dniLacznieWArkuszu + ' dni do zakładki ' + shHistoria + '.');
  _diagPodsumuj('zapisano');

  return { status: 'zapisano', tryb: tryb, dni: dniLacznieWArkuszu, dniDodane: dniDodane,
           czasSek: Math.round((new Date() - startTime) / 1000),
           rozmiarPliku: _rozmiarPlikuDoRaportu() };
}


function zbudujMapeMultiasset() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(shMultiasset);

  if (!sh || sh.getLastRow() < 2) return {};

  const data = sh.getRange(2, 1, sh.getLastRow() - 1, 13).getValues();
  // A = ticker, C:M = udziały klas aktywów zapisane jako 40 = 40%.

  const mapa = {};

  data.forEach(function(row) {
    const ticker = (row[0] || '').toString().trim().toUpperCase();
    if (!ticker) return;

    mapa[ticker] = {
      gotowka: Number(row[2]) / 100 || 0,
      waluty: Number(row[3]) / 100 || 0,
      akcjePL: Number(row[4]) / 100 || 0,
      akcjeZAGR: Number(row[5]) / 100 || 0,
      oblSkarbPL: Number(row[6]) / 100 || 0,
      oblSkarbZAGR: Number(row[7]) / 100 || 0,
      oblKorpoPL: Number(row[8]) / 100 || 0,
      oblKorpoZAGR: Number(row[9]) / 100 || 0,
      metaleSurowce: Number(row[10]) / 100 || 0,
      krypto: Number(row[11]) / 100 || 0,
      inne: Number(row[12]) / 100 || 0
    };
  });

  return mapa;
}


function zbudujMapeWplatNettoDoDnia() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(shTransakcje);

  if (!sh || sh.getLastRow() < 2) return {};

  const data = sh.getRange(2, 2, sh.getLastRow() - 1, 12).getValues();
  // Zakres B:M: row[0] = Data, row[5] = Akcja, row[11] = Total PLN.

  const zmianyPerData = {};

  data.forEach(function(row) {
    const dataTx = row[0];
    const akcja = (row[5] || '').toString().trim();
    const totalPLN = Number(row[11]) || 0;

    if (!dataTx || !(dataTx instanceof Date)) return;

    const dataStr = Utilities.formatDate(dataTx, Session.getScriptTimeZone(), 'yyyy-MM-dd');

    let delta = 0;
    if (akcja === 'Wpłata środków') {
      delta = totalPLN;
    } else if (akcja === 'Wypłata środków') {
      delta = -totalPLN;
    } else {
      return;
    }

    if (!zmianyPerData[dataStr]) zmianyPerData[dataStr] = 0;
    zmianyPerData[dataStr] += delta;
  });

  const daty = Object.keys(zmianyPerData).sort(function(a, b) {
    return new Date(a) - new Date(b);
  });

  const mapaSkumulowana = {};
  let suma = 0;

  daty.forEach(function(dataStr) {
    suma += zmianyPerData[dataStr];
    mapaSkumulowana[dataStr] = _round2(suma);
  });

  return mapaSkumulowana;
}


// Posortowane klucze mapy wpłat liczone raz na mapę, nie przy każdym dniu historii.
const _DATY_MAPY_WPLAT = new WeakMap();

function pobierzWplatyNettoNaDzien(mapaWplat, dataStr) {
  let daty = _DATY_MAPY_WPLAT.get(mapaWplat);
  if (!daty) {
    daty = Object.keys(mapaWplat).sort(function(a, b) {
      return new Date(a) - new Date(b);
    });
    _DATY_MAPY_WPLAT.set(mapaWplat, daty);
  }

  let wynik = 0;

  for (let i = 0; i < daty.length; i++) {
    if (daty[i] <= dataStr) {
      wynik = mapaWplat[daty[i]];
    } else {
      break;
    }
  }

  return _round2(wynik);
}


// ── Helpers ───────────────────────────────────────────────────


function _formatDate(date) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}


// Unikalne (posortowane) tickery ze wszystkich grup wyznaczonych przez
// wyznaczZakresDatTickerowYahoo — do raportu panelu, gdy Yahoo nic nie zwróci.
function _zbierzTickeryZGrupYahoo(grupy) {
  const zbior = new Set();
  Object.keys(grupy || {}).forEach(function(k) {
    (grupy[k].tickery || []).forEach(function(t) { zbior.add(t); });
  });
  return Array.from(zbior).sort();
}

// Ogranicza listę do `limit` unikalnych przykładów + podaje łączną liczbę —
// do raportu panelu (pełna lista mogłaby być długa i nieczytelna).
function _ograniczListe(lista, limit) {
  const unikalne = Array.from(new Set(lista || [])).sort();
  return { przyklady: unikalne.slice(0, limit), liczbaLacznie: unikalne.length };
}


// Czy wszystkie wartości obiektu to puste mapy ({}). Do wykrycia „źródło
// odpytane, ale zero danych" w bramce jakości przed zapisem wyniku. Pusty/nieprawidłowy
// obiekt też traktujemy jako „puste".
function _wszystkieMapyPuste(obj) {
  const klucze = Object.keys(obj || {});
  if (klucze.length === 0) return true;
  return klucze.every(function(k) {
    const m = obj[k];
    return !m || Object.keys(m).length === 0;
  });
}


// Odczyt obecnej zawartości "Historia - estymacja" (raz na przebieg, tylko z panelu) — karmi bramkę
// degradacji i sprawdzenie „bez zmian" przed zapisem wyniku. Stary 14-kolumnowy układ wymusza pełne przeliczenie.
function _odczytajStanArkusza(shTarget) {
  const wynik = {
    mapa: new Map(),
    licznik: { [JAKOSC_WYSOKA]: 0, [JAKOSC_PRZYBLIZONA]: 0, [JAKOSC_SZACUNKOWA]: 0, [JAKOSC_BRAK]: 0 },
    suma: 0, maxData: '', ukladOK: false
  };
  if (!shTarget) return wynik;

  const lastRow = shTarget.getLastRow();
  if (lastRow < 2) return wynik;

  const vals = shTarget.getRange(1, 1, lastRow, COL_OUT_ZRODLO + 1).getValues();
  const nag = vals[0];
  if (!_czyNaglowekHistoriiOK(nag)) {
    Logger.log('_odczytajStanArkusza: nagłówek „' + shHistoriaEstymacja
      + '" nie pasuje (stary 14-kolumnowy układ lub inny) — pomijam bramkę jakości; '
      + 'ten przebieg zapisze arkusz w nowym, 9-kolumnowym układzie. Rozjazd: '
      + _opisRoznicyNaglowka(nag));
    return wynik;
  }
  wynik.ukladOK = true;

  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if ((r[0] === '' || r[0] == null) && (r[1] === '' || r[1] == null) && (r[2] === '' || r[2] == null)) continue;

    const dataStr = (r[0] instanceof Date) ? _isoZDaty(r[0]) : String(r[0] || '').trim();
    const jakosc  = (r[COL_OUT_JAKOSC] || '').toString().trim();
    const klucz = dataStr + '##' + r[1] + '##' + r[2] + '##' + r[COL_KLASA]
                + '##' + (r[COL_WALUTA] || '').toString().toUpperCase();

    wynik.mapa.set(klucz, {
      liczba: Number(r[COL_LICZBA]) || 0,
      wartosc: Number(r[COL_OUT_WARTOSC_Z_DNIA]) || 0,
      jakosc: jakosc,
      zrodlo: (r[COL_OUT_ZRODLO] || '').toString()
    });
    if (wynik.licznik[jakosc] !== undefined) wynik.licznik[jakosc]++;
    wynik.suma++;
    if (dataStr > wynik.maxData) wynik.maxData = dataStr;
  }
  return wynik;
}


// Load częściowy — pełny odczyt arkusza, rozdzielony na wierszeDoZachowania (POZA oknem/kontami,
// do scalenia z resztą arkusza) i kotwiceSpozaOkna (dla interpolacji). Pusty/niepasujący arkusz -> wynik pusty.
// Dla zapisu samego bloku okna zwraca też ostatni wiersz arkusza, pierwszy wiersz okna (0 = brak)
// i to, czy za pierwszym wierszem okna nie leży już żaden wiersz spoza okna (oknoNaKoncu).
function _odczytajPelnyArkuszHistorii(shTarget, oknoOd, oknoDo, kontaWybrane, cenyWczesniejsze) {
  const wynik = { naglowekOK: false, wierszeDoZachowania: [], kotwiceSpozaOkna: [],
                  ostatniWiersz: 0, pierwszyWierszOkna: 0, oknoNaKoncu: true };
  if (!shTarget) return wynik;

  const lastRow = shTarget.getLastRow();
  wynik.ostatniWiersz = lastRow;
  if (lastRow < 2) { wynik.naglowekOK = true; return wynik; }

  const vals = shTarget.getRange(1, 1, lastRow, COL_OUT_ZRODLO + 1).getValues();
  const nag = vals[0];
  if (!_czyNaglowekHistoriiOK(nag)) {
    Logger.log('_odczytajPelnyArkuszHistorii: nagłówek „' + shHistoriaEstymacja
      + '" nie pasuje (stary 14-kolumnowy układ lub inny) — traktuję arkusz jak pusty '
      + '(load częściowy doda tylko nowe wiersze). Rozjazd: ' + _opisRoznicyNaglowka(nag));
    return wynik;
  }
  wynik.naglowekOK = true;

  const oknoOdStr = _formatDate(oknoOd);
  const oknoDoStr = _formatDate(oknoDo);

  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if ((r[0] === '' || r[0] == null) && (r[1] === '' || r[1] == null) && (r[2] === '' || r[2] == null)) continue;

    const dataStr = (r[0] instanceof Date) ? _isoZDaty(r[0]) : String(r[0] || '').trim();
    r[0] = dataStr;

    const wOknieDat  = dataStr >= oknoOdStr && dataStr <= oknoDoStr;
    const wKoncieObj = !kontaWybrane || kontaWybrane.has((r[1] || '').toString().trim());
    if (wOknieDat && wKoncieObj) {
      if (!wynik.pierwszyWierszOkna) wynik.pierwszyWierszOkna = i + 1;
      continue; // w przeliczanym zakresie — zastąpi świeżo policzony wiersz
    }

    if (wynik.pierwszyWierszOkna) wynik.oknoNaKoncu = false;
    wynik.wierszeDoZachowania.push(r);

    const jakosc = (r[COL_OUT_JAKOSC] || '').toString().trim();
    if (!jakosc || jakosc === JAKOSC_BRAK) continue;

    const klasa  = (r[COL_KLASA] || '').toString().trim();
    const ticker = (r[2] || '').toString().trim().toUpperCase();
    // Klasa "Waluty" ma cenę ≡ 1 z definicji — ticker to sam kod
    // waluty, więc szukanie go w cenach TOWARÓW/kursach NBP byłoby błędem.
    let cena, wpisCeny = null;
    if (klasa === kl_Waluty) {
      cena = 1;
    } else {
      wpisCeny = _cenaHistoriaCenyZForwardFill(cenyWczesniejsze, ticker, dataStr);
      cena = wpisCeny ? Number(wpisCeny.cena) : NaN;
    }
    if (isFinite(cena) && cena > 0) {
      // Źródło i data notowania - do korekty splitu przy szacowaniu cen.
      wynik.kotwiceSpozaOkna.push({ konto: r[1], ticker: r[2], klasa: r[COL_KLASA], waluta: r[COL_WALUTA], dataIso: dataStr, cena: cena,
        zrodlo: wpisCeny ? wpisCeny.zrodlo : '', dataZrodlowa: wpisCeny ? wpisCeny.dataZrodlowa : '' });
    }
  }
  return wynik;
}


// „Bez zmian" (przed zapisem wyniku) — porównanie ze starym arkuszem WIERSZ PO WIERSZU (Liczba/Wartość/Jakość),
// nie tylko liczności kategorii Jakości — dwa przebiegi mogą dać ten sam rozkład przy innej wartości.
function _czyIdentyczneZeStarymArkuszem(wyniki, stanStary) {
  if (!stanStary.ukladOK) return false;
  if ((wyniki.length - 1) !== stanStary.suma) return false;

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    const klucz = row[0] + '##' + row[1] + '##' + row[2] + '##' + row[COL_KLASA]
                + '##' + (row[COL_WALUTA] || '').toString().toUpperCase();
    const h = stanStary.mapa.get(klucz);
    if (!h) return false;
    if (h.jakosc !== row[COL_OUT_JAKOSC]) return false;
    if (Math.abs((Number(h.liczba) || 0) - (Number(row[COL_LICZBA]) || 0)) > 1e-9) return false;
    if (Math.abs((Number(h.wartosc) || 0) - (Number(row[COL_OUT_WARTOSC_Z_DNIA]) || 0)) > 1e-9) return false;
  }
  return true;
}

// Średnia jakość danych jako procent (0-100%), ważona JAKOSC_RANGA — nie traktuje Szacunkowej tak źle jak Brak.
function _sredniaJakoscProcent(licznik, suma) {
  if (!suma) return null;
  const sumaWag = licznik[JAKOSC_WYSOKA] * JAKOSC_RANGA[JAKOSC_WYSOKA]
                + licznik[JAKOSC_PRZYBLIZONA] * JAKOSC_RANGA[JAKOSC_PRZYBLIZONA]
                + licznik[JAKOSC_SZACUNKOWA] * JAKOSC_RANGA[JAKOSC_SZACUNKOWA]
                + licznik[JAKOSC_BRAK] * JAKOSC_RANGA[JAKOSC_BRAK];
  return (sumaWag / suma) / JAKOSC_RANGA[JAKOSC_WYSOKA] * 100;
}

// Rozkład Jakości danych ze stanu starego arkusza — do obiektu raportu panelu.
function _raportJakoscZeStanu(stan) {
  return {
    [JAKOSC_WYSOKA]:      stan.licznik[JAKOSC_WYSOKA],
    [JAKOSC_PRZYBLIZONA]: stan.licznik[JAKOSC_PRZYBLIZONA],
    [JAKOSC_SZACUNKOWA]:  stan.licznik[JAKOSC_SZACUNKOWA],
    [JAKOSC_BRAK]:        stan.licznik[JAKOSC_BRAK],
    suma: stan.suma
  };
}


function _przejdzDoNastepnegoDnia(date) {
  date.setDate(date.getDate() + 1);
}


// Zwraca nazwę silnika, który dostarczył wartość (etykieta w kolumnie „Źródło danych").
function _zrodloZAdnotacja(nazwaSilnika) {
  return nazwaSilnika;
}


// Formatowanie warunkowe kolumny jakości (Wysoka/Przybliżona/Szacunkowa/Brak); `kolumna` jest 1-bazowa.
// Reguły ustawiane raz na całej kolumnie i przestawiane tylko, gdy nie pokrywają wszystkich wierszy.
function _ustawFormatowanieJakosci(sheet, kolumna, liczbaWierszyZNaglowkiem) {
  const KOLUMNA_JAKOSC = kolumna;
  if (liczbaWierszyZNaglowkiem < 2) return;

  const wszystkie = sheet.getConditionalFormatRules();
  const naKolumnie = wszystkie.filter(regula =>
    regula.getRanges().some(r => r.getColumn() === KOLUMNA_JAKOSC)
  );
  const komplet = naKolumnie.length === 4 && naKolumnie.every(regula =>
    regula.getRanges().some(r =>
      r.getColumn() === KOLUMNA_JAKOSC && r.getLastRow() >= liczbaWierszyZNaglowkiem
    )
  );
  if (komplet) return; // reguły już są i pokrywają wszystkie wiersze — nic nie robimy

  const zakres = sheet.getRange(2, KOLUMNA_JAKOSC, Math.max(1, sheet.getMaxRows() - 1), 1);
  const pozostaleReguly = wszystkie.filter(regula =>
    !regula.getRanges().some(r => r.getColumn() === KOLUMNA_JAKOSC)
  );

  const nowaRegula = (wartosc, kolorTla) => SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(wartosc)
    .setBackground(kolorTla)
    .setRanges([zakres])
    .build();

  sheet.setConditionalFormatRules([
    ...pozostaleReguly,
    nowaRegula(JAKOSC_WYSOKA, '#d9ead3'),      // jasnozielony
    nowaRegula(JAKOSC_PRZYBLIZONA, '#fff2cc'), // jasnożółty
    nowaRegula(JAKOSC_SZACUNKOWA, '#fce5cd'),  // jasnobursztynowy (między żółtym a czerwienią)
    nowaRegula(JAKOSC_BRAK, '#f4cccc')         // jasnoczerwony
  ]);
  Logger.log(sheet.getName() + ': (re)ustawiono formatowanie warunkowe kolumny jakości.');
}



// Zwraca { kurs, jakosc, dataZrodlowa }: Wysoka (≤ FORWARD_FILL_PROG_WYSOKA dni wstecz), Przybliżona
// (dalej, do 7 dni) lub Brak (użyto średniego kursu zakupu jako przybliżenia).
function _kursZForwardFill(ceny, waluta, dzienStr, avgWaluta) {
  if (waluta === 'PLN') return { kurs: 1, jakosc: JAKOSC_WYSOKA, dataZrodlowa: dzienStr };

  const dzien = new Date(dzienStr);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    const klucz = _isoZDaty(d); // pure-JS, nie Utilities.formatDate — pętla per-wiersz
    const wpis = ceny[waluta + '|' + klucz];
    if (wpis !== undefined) {
      return {
        kurs: wpis.kurs,
        jakosc: (i <= FORWARD_FILL_PROG_WYSOKA) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA,
        dataZrodlowa: klucz
      };
    }
  }

  // Brak logowany zbiorczo per waluta przez wywołującego, nie tutaj — inaczej zalałoby log.
  return { kurs: avgWaluta, jakosc: JAKOSC_BRAK, dataZrodlowa: dzienStr };
}

// Czy próbować wyceny z Yahoo. Wykluczone: obligacje, Waluty, Gotówka, fundusze (Analizy.pl)
// i ".TFI". Akcje polskie bez prefiksu WSE: są dopuszczone, bo klasa jednoznacznie wskazuje GPW
// i buildYahooSymbol() rozwiązuje je na TICKER.WA; BiznesRadar zostaje odwrotem po nieudanej próbie.
function czyTickerNadajeSieDoYahoo(ticker, klasa) {
  const t = String(ticker || '').trim().toUpperCase();
  if (!t || t === 'GOTÓWKA') return false;

  // Tickery własne użytkownika wyklucza też routing _zrodlaDlaTickera(); tutaj powtarzamy to
  // wykluczenie, bo pełna ścieżka przebiegu buduje grupy Yahoo tą funkcją, nie routingiem.
  if (_wlasneTickery().has(t)) return false;

  const k = String(klasa || '').trim();
  if (k === kl_OblPL || k === kl_KorpoPL || k === kl_Waluty) return false;

  if (t.endsWith('.TFI')) return false;
  if (typeof shouldTryAnalizy === 'function' && shouldTryAnalizy(t)) return false;

  return true;
}

// ============================================================
// Kandydaci do pobrania — lista tickerów i dni, dla których potrzebne są ceny.
//
// Liczona wprost z „Transakcje", bez odtwarzania stanu portfela na każdy dzień. Ogniwo pobierające
// potrzebuje wyłącznie odpowiedzi na pytanie „czego brakuje", a nie całej historii wyceny.
// Zwraca { tickery: { TICKER: {klasa, waluta, przedzialy:[{start,end}]} }, waluty: { EUR:[{start,end}] } }.
//
// Przedział = ciąg dni, w których pozycja ma dodatnie saldo. Sprzedaż do zera i późniejszy odkup
// dają dwa rozłączne przedziały. Split zmienia liczbę sztuk (saldo × a/b z zapisu „a:b” w kolumnie
// liczby), ale nigdy nie zeruje pozycji, więc nie rwie przedziału.
// ============================================================
function _kandydaciDoPobrania(transakcje, dataEnd, kontaWybrane) {
  const PRIORYTET = { 'Split': 1, 'Zakup': 2, 'Sprzedaż': 3, 'DRIP': 4, 'Wpłata środków': 4 };
  const dataEndStr = _isoZDaty(dataEnd);

  // Kolejność jak w FIFO: data → rodzaj transakcji → pozycja w arkuszu.
  const pozycja = new Map();
  transakcje.forEach(function(r, i) { pozycja.set(r, i); });
  const posortowane = transakcje
    .filter(function(r) { return !isNaN(new Date(r[1]).getTime()); })
    .sort(function(a, b) {
      const da = new Date(a[1]), db = new Date(b[1]);
      if (da < db) return -1;
      if (da > db) return 1;
      const pa = PRIORYTET[a[6]] || 99, pb = PRIORYTET[b[6]] || 99;
      if (pa !== pb) return pa - pb;
      return pozycja.get(a) - pozycja.get(b);
    });

  // Saldo i otwarty przedział per pozycja (konto##ticker##klasa##waluta — ten sam klucz co FIFO).
  const salda = {};       // klucz -> liczba sztuk
  const otwarte = {};     // klucz -> data otwarcia przedziału
  const segmenty = {};    // TICKER -> [{start, end}]
  const opis = {};        // TICKER -> {klasa, waluta}
  const walutaOd = {};    // WALUTA -> najwcześniejsza data użycia

  const zamknij = function(klucz, ticker, ostatniDzienStr) {
    if (!otwarte[klucz]) return;
    if (!segmenty[ticker]) segmenty[ticker] = [];
    segmenty[ticker].push({ start: otwarte[klucz], end: ostatniDzienStr });
    otwarte[klucz] = null;
  };

  posortowane.forEach(function(r) {
    const konto  = (r[0] || '').toString().trim();
    if (kontaWybrane && !kontaWybrane.has(konto)) return;
    const ticker = (r[2] || '').toString().trim().toUpperCase();
    if (!ticker) return;
    const waluta = (r[3] || '').toString().trim().toUpperCase();
    const klasa  = (r[5] || '').toString().trim();
    const akcja  = (r[6] || '').toString().trim();
    const dzien  = _isoZDaty(new Date(r[1]));
    if (dzien > dataEndStr) return;   // transakcja z przyszłości nie tworzy zapotrzebowania na ceny

    const klucz = konto + '##' + ticker + '##' + klasa + '##' + waluta;
    const przed = salda[klucz] || 0;

    if (akcja === 'Split') {
      const ratio = String(r[7] || '').split(':');
      const a = Number(ratio[0]), b = Number(ratio[1]);
      if (a > 0 && b > 0) salda[klucz] = przed * a / b;
    } else if (akcja === 'Sprzedaż') {
      salda[klucz] = przed - (Number(r[7]) || 0);
    } else {
      salda[klucz] = przed + (Number(r[7]) || 0);
    }

    const po = salda[klucz];
    // Próg zamiast porównania z zerem — resztówki rzędu 1e-9 po serii sprzedaży nie są pozycją.
    if (przed <= 1e-8 && po > 1e-8) {
      otwarte[klucz] = dzien;
      opis[ticker] = { klasa: klasa, waluta: waluta };
    } else if (przed > 1e-8 && po <= 1e-8) {
      // Pozycja zamknięta TEGO dnia nie ma już sztuk na koniec dnia, więc ostatnim dniem
      // posiadania jest dzień poprzedni.
      const poprzedni = new Date(r[1]);
      poprzedni.setDate(poprzedni.getDate() - 1);
      zamknij(klucz, ticker, _isoZDaty(poprzedni));
    }

    if (waluta && waluta !== 'PLN' && (!walutaOd[waluta] || dzien < walutaOd[waluta])) {
      walutaOd[waluta] = dzien;
    }
  });

  // Pozycje wciąż trzymane sięgają dnia raportu.
  Object.keys(otwarte).forEach(function(klucz) {
    if (!otwarte[klucz]) return;
    zamknij(klucz, klucz.split('##')[1], dataEndStr);
  });

  const tickery = {};
  Object.keys(segmenty).forEach(function(ticker) {
    const scalone = _scalPrzedzialy(segmenty[ticker]);
    if (scalone.length === 0) return;
    tickery[ticker] = {
      klasa: (opis[ticker] || {}).klasa || '',
      waluta: (opis[ticker] || {}).waluta || '',
      przedzialy: scalone
    };
  });

  // Kursy NBP od pierwszego użycia waluty do dnia raportu, bez dzielenia na przedziały - gotówka
  // w walucie leży na koncie także bez pozycji, a zapytania NBP są tanie.
  const waluty = {};
  Object.keys(walutaOd).forEach(function(w) {
    const d = new Date(walutaOd[w]);
    d.setDate(d.getDate() - KANDYDACI_PADDING_DNI);
    waluty[w] = [{ start: _isoZDaty(d), end: dataEndStr }];
  });

  return { tickery: tickery, waluty: waluty };
}

// Tickery własne użytkownika z „Arkusz techniczny" (kolumna K od wiersza 3). Nie występują
// w żadnym zewnętrznym źródle - ceny wpisuje dla nich sam użytkownik - więc odpytywanie o nie
// jest zawsze pracą bez wyniku. Kolumna bywa pusta; odczyt raz na przebieg.
let _wlasneTickeryCache = null;
function _wlasneTickery() {
  if (_wlasneTickeryCache) return _wlasneTickeryCache;
  const zbior = new Set();
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(shTechniczny);
    const ostatni = sh ? sh.getLastRow() : 0;
    if (ostatni >= 3) {
      sh.getRange(3, 11, ostatni - 2, 1).getValues().forEach(function(r) {
        const t = (r[0] || '').toString().trim().toUpperCase();
        if (t) zbior.add(t);
      });
    }
  } catch (e) {
    // Brak arkusza albo kolumny nie może wywrócić przebiegu - po prostu nie ma własnych tickerów.
    Logger.log('Własne tickery: nie udało się odczytać kolumny K z „' + shTechniczny + '" (' + e + ').');
  }
  if (zbior.size > 0) {
    Logger.log('Własne tickery z „' + shTechniczny + '" (bez pobierania z zewnątrz): '
      + Array.from(zbior).sort().join(', ') + '.');
  }
  _wlasneTickeryCache = zbior;
  return zbior;
}

// Uporządkowana lista źródeł dla tickera - pierwsze jest podstawowe, kolejne to odwrót po nieudanej
// próbie. Pusta lista = ceny nie pobieramy (gotówka, Waluty, tickery własne, obligacje detaliczne).
function _zrodlaDlaTickera(ticker, klasa) {
  const t = String(ticker || '').trim().toUpperCase();
  const k = String(klasa || '').trim();
  if (!t || t === 'GOTÓWKA' || k === kl_Waluty) return [];
  if (_wlasneTickery().has(t)) return [];

  if (t.slice(-4) === '.TFI') return ['TFI'];
  if (typeof shouldTryAnalizy === 'function' && shouldTryAnalizy(t)) return ['Analizy'];

  if (k === kl_KorpoPL || k === kl_OblPL) {
    // Obligacje detaliczne mają wycenę liczoną lokalnie z oprocentowania i indeksacji.
    if (typeof isBond === 'function' && isBond(t, k)) return [];
    // Catalyst rozpoznajemy po czterocyfrowej końcówce serii (np. KRU0628).
    if (/\d{4}$/.test(t)) return ['Catalyst'];
    return [];
  }

  const dwukropek = t.indexOf(':');
  const gielda = (dwukropek !== -1) ? t.slice(0, dwukropek) : '';
  if (gielda && typeof FT_KOD_GIELDY_MAP !== 'undefined' && FT_KOD_GIELDY_MAP.hasOwnProperty(gielda)) {
    return ['Yahoo', 'FT'];
  }
  // Akcje polskie i ETF-y z GPW: jedno zapytanie do Yahoo (symbol TICKER.WA), a stronicowany
  // scraping BiznesRadar dopiero jako odwrót, gdy Yahoo tego papieru nie zna.
  if (gielda === 'WSE' || k === kl_AkcjePL) return ['Yahoo', 'AkcjePL'];
  if (typeof czyTickerETFzGPW === 'function' && czyTickerETFzGPW(t)) return ['Yahoo', 'AkcjePL'];

  return ['Yahoo'];
}

// Kandydaci przypadający danemu źródłu. Ticker trafia tu, gdy źródło jest na jego liście routingu
// ORAZ żadne wcześniejsze źródło z tej listy nie dowiozło jeszcze cen. „Dowiozło" sprawdzamy po
// pokryciu w „Historia - ceny", nie po etykiecie źródła: liczy się to, czy ceny są, a nie skąd.
// Dzięki temu odwrót po nieudanej próbie jest jawny, a nie wynika z kolejności kroków przebiegu.
function _kandydaciDlaZrodla(kandydaci, zrodlo, mapa, stan) {
  const wynik = [];
  if (!kandydaci || !kandydaci.tickery) return wynik;

  Object.keys(kandydaci.tickery).forEach(function(ticker) {
    const k = kandydaci.tickery[ticker];
    const lista = _zrodlaDlaTickera(ticker, k.klasa);
    const pozycja = lista.indexOf(zrodlo);
    if (pozycja === -1) return;

    // Odwrót wymaga naraz braku pokrycia i tego, że źródło podstawowe już próbowało - papiery
    // kolektora uciętego budżetem nie przechodzą do źródła zapasowego.
    if (pozycja > 0) {
      if (_przedzialyPokryte(mapa, ticker, k.przedzialy)) return;
      if (!_zrodloJuzProbowalo(stan, lista.slice(0, pozycja), ticker)) return;
    }

    wynik.push({
      ticker: ticker,
      klasa: k.klasa,
      waluta: k.waluta,
      przedzialy: k.przedzialy,
      dolnaData: k.przedzialy[0].start
    });
  });
  return wynik;
}

// Grupy Yahoo zbudowane z listy kandydatów — odpowiednik wyznaczZakresDatTickerowYahoo(), tyle że
// bez macierzy wyników. Kilka tickerów może wskazywać ten sam symbol (np. „LEG" i „WSE:LEG"), więc
// serię pobieramy raz, a wynik przypisujemy wszystkim tickerom grupy.
function _grupyYahooZKandydatow(kandydaci) {
  const grupy = {};
  if (!kandydaci || !kandydaci.tickery) return { grupy: grupy };

  Object.keys(kandydaci.tickery).forEach(function(ticker) {
    const k = kandydaci.tickery[ticker];
    if (_zrodlaDlaTickera(ticker, k.klasa).indexOf('Yahoo') === -1) return;
    if (!czyTickerNadajeSieDoYahoo(ticker, k.klasa)) return;

    const para = (String(k.klasa || '').trim() === kl_Krypto) ? _rozlozPareKrypto(ticker) : null;
    let klucz, symbol;
    if (para) {
      klucz  = 'K|' + para.base + '|' + para.quote;
      symbol = para.base + '-USD' + (para.quote === 'USD' ? '' : ' × USD' + para.quote + '=X');
    } else {
      symbol = buildYahooSymbol(ticker, k.klasa);
      if (!symbol) return;
      klucz  = 'Y|' + symbol;
    }

    if (!grupy[klucz]) {
      grupy[klucz] = { symbol: symbol, krypto: para, tickery: [], waluty: {}, przedzialy: [] };
    }
    if (String(k.klasa || '').trim() === kl_Krypto) grupy[klucz].klasaKrypto = true;
    grupy[klucz].tickery.push(ticker);
    if (k.waluta) grupy[klucz].waluty[ticker] = k.waluta;
    k.przedzialy.forEach(function(p) { grupy[klucz].przedzialy.push(p); });
  });

  // Przedziały tickerów grupy nachodzą na siebie, gdy ten sam papier jest zapisany dwojako —
  // scalamy je, żeby nie pytać dwa razy o ten sam zakres. Padding jest już w przedziałach.
  Object.keys(grupy).forEach(function(klucz) {
    grupy[klucz].tickery.sort();
    grupy[klucz].przedzialy = _scalGotowePrzedzialy(grupy[klucz].przedzialy);
  });

  return { grupy: grupy };
}

// Scalanie przedziałów, które mają już naniesiony padding — bez ponownego cofania startu.
function _scalGotowePrzedzialy(przedzialy) {
  if (!przedzialy || przedzialy.length === 0) return [];
  const s = przedzialy.slice().sort(function(a, b) { return a.start < b.start ? -1 : (a.start > b.start ? 1 : 0); });
  const wynik = [];
  let biezacy = { start: s[0].start, end: s[0].end };
  for (let i = 1; i < s.length; i++) {
    if (_numerDnia(s[i].start) - _numerDnia(biezacy.end) > KANDYDACI_MIN_PRZERWA_DNI) {
      wynik.push(biezacy);
      biezacy = { start: s[i].start, end: s[i].end };
    } else if (s[i].end > biezacy.end) {
      biezacy.end = s[i].end;
    }
  }
  wynik.push(biezacy);
  return wynik;
}

// Zakresy dla Analizy.pl z listy kandydatów: jeden przedział od najwcześniejszego do najpóźniejszego
// dnia posiadania. API zwraca całą historię funduszu jednym zapytaniem, więc dzielenie nic nie da.
function _zakresyAnalizyZKandydatow(kandydaci) {
  const zakresy = {};
  if (!kandydaci || !kandydaci.tickery) return zakresy;

  Object.keys(kandydaci.tickery).forEach(function(ticker) {
    const k = kandydaci.tickery[ticker];
    if (_zrodlaDlaTickera(ticker, k.klasa).indexOf('Analizy') === -1) return;
    const p = k.przedzialy;
    zakresy[ticker] = { start: p[0].start, end: p[p.length - 1].end };
  });
  return zakresy;
}

// Czy żadne źródło nie ma już nic do pobrania — wszystkie przedziały wszystkich kandydatów są
// pokryte w „Historia - ceny". Sprawdzenie idzie po indeksie pokrycia, nie po sieci.
function _nicDoPobrania(kandydaci, stan, trybZebrane) {
  if (!kandydaci || !kandydaci.tickery) return true;
  const mapa = _wczytajMapeHistoriaCeny(_arkuszHistoriaCeny());
  const tickery = Object.keys(kandydaci.tickery);
  // „Pobierz od nowa": nie ma nic do pobrania dopiero wtedy, gdy każdy ticker obsłużono w dniu sesji.
  if (!trybZebrane) {
    return tickery.every(function(ticker) {
      const k = kandydaci.tickery[ticker];
      const zrodla = _zrodlaDlaTickera(ticker, k.klasa);
      return zrodla.length === 0 || _tickerObsluzonyWDniuSesji(stan, mapa, ticker, k, zrodla);
    });
  }
  for (let i = 0; i < tickery.length; i++) {
    const ticker = tickery[i];
    const k = kandydaci.tickery[ticker];
    const zrodla = _zrodlaDlaTickera(ticker, k.klasa);
    if (zrodla.length === 0) continue;
    if (_przedzialyPokryte(mapa, ticker, k.przedzialy)) continue;
    // Ticker bez pokrycia, o który każde jego źródło już pytało, nie wymusza kolejnego ogniwa.
    const od = k.przedzialy[0].start;
    const doStr = k.przedzialy[k.przedzialy.length - 1].end;
    let wszystkiePytaly = true;
    for (let z = 0; z < zrodla.length; z++) {
      if (!_probaZwalniaZPobrania(stan, _kluczProbyDlaZrodla(zrodla[z], ticker), od, doStr).pokryty) {
        wszystkiePytaly = false;
        break;
      }
    }
    if (!wszystkiePytaly) return false;
  }
  return true;
}

// Klucz pamięci prób tak, jak zapisuje go sam kolektor - akcje PL zapisują próbę pod gołym
// tickerem („LEG" dla „WSE:LEG").
function _kluczProbyDlaZrodla(zrodlo, ticker) {
  const t = String(ticker || '').trim().toUpperCase();
  if (zrodlo === 'AkcjePL') {
    const dwukropek = t.indexOf(':');
    return _kluczProby(zrodlo, dwukropek !== -1 ? t.slice(dwukropek + 1) : t);
  }
  return _kluczProby(zrodlo, t);
}

// Czy wszystkie wskazane źródła zdążyły już zapytać o ten ticker. Pamięć prób jest jedynym
// śladem, który odróżnia „źródło nie ma tego papieru" od „źródło nie zdążyło do niego dojść".
function _zrodloJuzProbowalo(stan, zrodla, ticker) {
  if (!stan || !stan.proby) return false;
  for (let i = 0; i < zrodla.length; i++) {
    if (!stan.proby[_kluczProbyDlaZrodla(zrodla[i], ticker)]) return false;
  }
  return true;
}

// Czy cache pokrywa wszystkie przedziały posiadania tickera, bez dziury większej niż próg.
function _przedzialyPokryte(mapa, ticker, przedzialy) {
  if (!przedzialy || przedzialy.length === 0) return true;
  for (let i = 0; i < przedzialy.length; i++) {
    const luka = _lukaWZakresieDlaTickeraSzczegoly(mapa, ticker, przedzialy[i].start, przedzialy[i].end);
    if (!luka || luka.luka > KOLEKTOR_MAX_LUKA_DNI_ZAKRES) return false;
  }
  return true;
}

// Scala segmenty posiadania w przedziały do pobrania: przerwa nie dłuższa niż KANDYDACI_MIN_PRZERWA_DNI
// nie jest warta osobnego zapytania, więc sąsiednie segmenty łączymy. Start cofamy o padding, żeby
// forward-fill miał czym wycenić pierwszy dzień posiadania, gdy wypada w dzień bez notowań.
function _scalPrzedzialy(segmenty) {
  if (!segmenty || segmenty.length === 0) return [];
  const s = segmenty.slice().sort(function(a, b) { return a.start < b.start ? -1 : (a.start > b.start ? 1 : 0); });
  const wynik = [];
  let biezacy = { start: s[0].start, end: s[0].end };
  for (let i = 1; i < s.length; i++) {
    const przerwa = _numerDnia(s[i].start) - _numerDnia(biezacy.end);
    if (przerwa > KANDYDACI_MIN_PRZERWA_DNI) {
      wynik.push(biezacy);
      biezacy = { start: s[i].start, end: s[i].end };
    } else if (s[i].end > biezacy.end) {
      biezacy.end = s[i].end;
    }
  }
  wynik.push(biezacy);
  return wynik.map(function(p) {
    const d = new Date(p.start);
    d.setDate(d.getDate() - KANDYDACI_PADDING_DNI);
    return { start: _isoZDaty(d), end: p.end };
  });
}

// Grupy Yahoo i ich rozłączne przedziały dat wyznaczone z wierszy wyniku.
function wyznaczZakresDatTickerowYahoo(wyniki) {
  const MILLIS = 1000 * 60 * 60 * 24;

  // Grupy po kluczu pobrania (symbol Yahoo lub para krypto), nie po tickerze - każdą serię pobieramy
  // raz; `waluty` trzyma walutę każdego tickera osobno, żeby zapis zgadzał się z Walutą wiersza.
  const grupy = {};

  wyniki.forEach(function(r) {
    const ticker = (r[2] || '').toString().trim().toUpperCase();
    const klasa = r[COL_KLASA];
    const data = r[0];
    const waluta = (r[COL_WALUTA] || '').toString().trim().toUpperCase();

    if (!czyTickerNadajeSieDoYahoo(ticker, klasa)) return;
    if (!data) return;

    const para = (String(klasa || '').trim() === kl_Krypto) ? _rozlozPareKrypto(ticker) : null;
    let klucz, symbol;
    if (para) {
      klucz  = 'K|' + para.base + '|' + para.quote;
      symbol = para.base + '-USD' + (para.quote === 'USD' ? '' : ' × USD' + para.quote + '=X');
    } else {
      symbol = buildYahooSymbol(ticker, klasa);
      if (!symbol) return; // nic sensownego do pobrania
      klucz = 'Y|' + symbol;
    }

    if (!grupy[klucz]) {
      grupy[klucz] = { symbol: symbol, krypto: para, tickery: new Set(), daty: new Set(), waluty: {} };
    }
    if (String(klasa || '').trim() === kl_Krypto) grupy[klucz].klasaKrypto = true;
    grupy[klucz].tickery.add(ticker);
    grupy[klucz].daty.add(data);
    if (waluta) grupy[klucz].waluty[ticker] = waluta;
  });

  // Rozłączne zakresy dat per grupa; start cofamy o KANDYDACI_PADDING_DNI, żeby forward-fill mógł
  // wycenić też pierwszy dzień trzymania pozycji (ten sam mechanizm co wyznaczZakresDatWalut).
  Object.keys(grupy).forEach(function(klucz) {
    const g = grupy[klucz];
    const daty = Array.from(g.daty).sort();
    g.tickery = Array.from(g.tickery).sort();
    delete g.daty;

    const przedzialy = [];
    if (daty.length > 0) {
      let startPrzedzialu = daty[0];
      let poprzednia = daty[0];
      for (let i = 1; i < daty.length; i++) {
        const przerwa = (new Date(daty[i]).getTime() - new Date(poprzednia).getTime()) / MILLIS;
        if (przerwa > KANDYDACI_MIN_PRZERWA_DNI) {
          przedzialy.push({ start: startPrzedzialu, end: poprzednia });
          startPrzedzialu = daty[i];
        }
        poprzednia = daty[i];
      }
      przedzialy.push({ start: startPrzedzialu, end: poprzednia });
    }
    g.przedzialy = przedzialy.map(function(p) {
      const d = new Date(p.start);
      d.setDate(d.getDate() - KANDYDACI_PADDING_DNI);
      return { start: _isoZDaty(d), end: p.end };
    });
  });

  // Planowane zakresy NIE są tu logowane — dublowałyby sekcję wyników, która pokazuje to samo.

  return { grupy: grupy };
}


// Rozłączne przedziały dat per waluta z wierszy wyniku, ze startem cofniętym o padding.
function wyznaczZakresDatWalut(wyniki) {
  const MILLIS          = 1000 * 60 * 60 * 24;
  const zakresy         = {}; // { 'EUR': [ {start, end}, {start, end} ], ... }

  // Zbierz unikalne daty per waluta
  const datyPerWaluta = {};
  wyniki.forEach(function(r) {
    const waluta = (r[COL_WALUTA] || '').toString().trim().toUpperCase();
    const data   = r[0];
    if (!waluta || waluta === 'PLN') return;
    if (!datyPerWaluta[waluta]) datyPerWaluta[waluta] = new Set();
    datyPerWaluta[waluta].add(data);
  });

  // Dla każdej waluty — znajdź rozłączne zakresy
  Object.keys(datyPerWaluta).forEach(function(waluta) {
    const daty = Array.from(datyPerWaluta[waluta]).sort();
    const przedzialy = [];
    let startPrzedzialu = daty[0];
    let poprzednia      = daty[0];

    for (let i = 1; i < daty.length; i++) {
      const obecna       = daty[i];
      const poprzedniaMs = new Date(poprzednia).getTime();
      const obecnaMs     = new Date(obecna).getTime();
      const przerwa      = (obecnaMs - poprzedniaMs) / MILLIS;

      if (przerwa > KANDYDACI_MIN_PRZERWA_DNI) {
        // Dziura — zamknij bieżący przedział i zacznij nowy
        przedzialy.push({ start: startPrzedzialu, end: poprzednia });
        startPrzedzialu = obecna;
      }

      poprzednia = obecna;
    }
    // Zamknij ostatni przedział
    przedzialy.push({ start: startPrzedzialu, end: poprzednia });

    // Cofnij start o KANDYDACI_PADDING_DNI (patrz komentarz przy stałej).
    zakresy[waluta] = przedzialy.map(function(p) {
      const d = new Date(p.start);
      d.setDate(d.getDate() - KANDYDACI_PADDING_DNI);
      return { start: _isoZDaty(d), end: p.end };
    });
  });

  // Planowane przedziały NIE są tu logowane — sekcja wyników NBP pokazuje to samo plus rezultat.

  return zakresy;
}

// ============================================================
// POBIERANIE KURSÓW WALUT Z NBP — ZBIORCZO
// ============================================================
// `startTime`/`stan` (opcjonalne) - gdy podane, pobieranie przerywa się po przekroczeniu budżetu kolektorów.
// Pobrane kursy trafiają do wspólnej mapy i jednym zapisem do "Historia - ceny" po pętli walut (także
// po przerwaniu). Przedział pokryty w cache'u nie generuje zapytań - opublikowany kurs się nie zmienia.
function pobierzKursyNBP(zakresy, startTime, stan, trybZebrane) {
  if (!zakresy) {
    const wczoraj = new Date();
    wczoraj.setDate(wczoraj.getDate() - 1);
    wczoraj.setHours(0, 0, 0, 0);
    const start5lat = new Date(wczoraj);
    start5lat.setFullYear(start5lat.getFullYear() - 5);
    zakresy = {
      'USD': { start: start5lat, end: wczoraj },
      'EUR': { start: start5lat, end: wczoraj },
      'GBP': { start: start5lat, end: wczoraj }
    };
  }

  const DNI_CHUNK = 90;
  const MILLIS    = 1000 * 60 * 60 * 24;
  const kursy     = {};

  // Pusta lista walut — osobny, wyraźny komunikat zamiast myląco pustej listy po dwukropku.
  if (Object.keys(zakresy).length === 0) {
    Logger.log('Pobieranie kursów NBP: brak walut do sprawdzenia w tym przebiegu.');
  } else {
    Logger.log('Pobieranie kursów NBP dla walut: ' + Object.keys(zakresy).join(', '));
  }

  // Aktualna zawartość "Historia - ceny" → mapa 'WALUTA|DATA' (ten sam wzorzec co kolektory BiznesRadar).
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  const waluty = Object.keys(zakresy);
  // Czy któraś waluta faktycznie coś pobrała - decyduje o jednym zapisie po pętli.
  let trzebaZapisac = false;
  // Waluty bez ani jednego zapytania - jedna linia zbiorcza w logu.
  const walutyBezPobrania = [];
  const pominietePrzezProbe = [];   // waluty pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": waluty pobrane już w dniu sesji
  for (let wi = 0; wi < waluty.length; wi++) {
    const waluta = waluty[wi];
    kursy[waluta] = {};
    let zapytania = 0, notowania = 0, przerwano = false, dopisano = 0, pominietoPokryte = 0;

    for (const przedzial of zakresy[waluta]) {
      // Znormalizowane do ISO — domyślne zakresy wbudowane wyżej dają obiekty Date, nie tekst.
      const startStr = _isoZDaty(new Date(przedzial.start));
      const endStr   = _isoZDaty(new Date(przedzial.end));

      // Już pokryty w cache'u W OBRĘBIE tego przedziału? Tylko w trybie "zebrane".
      const najstarsza = trybZebrane ? _najstarszaWCacheDlaTickera(mapa, waluta, 'NBP') : '';
      const najnowsza  = trybZebrane ? _najnowszaWCacheDlaTickera(mapa, waluta, 'NBP') : '';
      // Zasięg liczony od podłogi źródła, bo zakres cofnięty o padding może sięgać przed pierwsze
      // notowanie NBP - inaczej waluta byłaby pobierana w każdym przebiegu.
      const podloga = trybZebrane ? _podlogaZrodla(stan, _kluczProby('NBP', waluta), startStr) : '';
      const wymaganyPoczatek = (podloga && podloga > startStr) ? podloga : startStr;
      const zasiegOK = !!najstarsza && najstarsza <= wymaganyPoczatek
        && !!najnowsza && (_numerDnia(endStr) - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI;
      const lukaInfo = zasiegOK ? _lukaWZakresieDlaTickeraSzczegoly(mapa, waluta, startStr, endStr) : null;
      let pokryty = zasiegOK && lukaInfo.luka <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES;

      if (zasiegOK && !pokryty) {
        Logger.log(waluta + ': pominięto reużycie mimo pokrytego zasięgu — przerwa '
          + lukaInfo.luka + ' dni w cache\'u między ' + lukaInfo.przed + ' a ' + lukaInfo.po
          + ' (próg ' + KOLEKTOR_MAX_LUKA_DNI_ZAKRES + ') — pobieram mimo pamięci prób.');
      }

      // Druga przesłanka: świeża próba o ten sam zakres - ratuje dane, których źródło po prostu nie ma.
      if (!pokryty && trybZebrane && !_dziuraBlokujePamiecProb(zasiegOK, lukaInfo, stan, _kluczProby('NBP', waluta))) {
        const proba = _probaZwalniaZPobrania(stan, _kluczProby('NBP', waluta), startStr, endStr);
        if (proba.pokryty) {
          pominietePrzezProbe.push(waluta);
          pokryty = true;
        } else if (!zasiegOK && najstarsza) {
          Logger.log(waluta + ': pobieram mimo cache\'u — zasięg od ' + najstarsza
            + ', wymagane od ' + wymaganyPoczatek + ', ostatnie notowanie ' + (najnowsza || 'brak') + '.');
        }
      }
      // „Od nowa": waluta pobrana już w dniu sesji idzie z cache'u.
      if (!pokryty && !trybZebrane && _pobranoWDniuSesji(stan, _kluczProby('NBP', waluta), startStr, endStr)) {
        pominieteDzis.push(waluta);
        pokryty = true;
      }

      if (pokryty) {
        // Daty bierzemy z indeksu pokrycia, nie ze skanu całej mapy — koszt zależy wtedy od
        // liczby notowań tej waluty, a nie od rozmiaru całej „Historia - ceny".
        const wpisIdx = _wpisIndeksuCache(mapa, waluta);
        if (wpisIdx) _datyTickeraZIndeksu(wpisIdx).forEach(function(d) {
          if (d >= startStr && d <= endStr) kursy[waluta][d] = Number(mapa[waluta + '|' + d].kurs);
        });
        pominietoPokryte++;
        if (stan) stan.cachePominiete++;
        continue;
      }

      if (stan) stan.cachePobrane++;
      const dataStart = new Date(przedzial.start);
      const dataEnd   = new Date(przedzial.end);
      let chunk_start = new Date(dataStart);

      while (chunk_start <= dataEnd) {
        if (startTime && _budzetPrzekroczonyKolektor(startTime)) {
          przerwano = true;
          break;
        }

        const chunk_end = new Date(Math.min(
          chunk_start.getTime() + DNI_CHUNK * MILLIS,
          dataEnd.getTime()
        ));

        const url = 'https://api.nbp.pl/api/exchangerates/rates/a/'
          + waluta.toLowerCase() + '/'
          + _formatDate(chunk_start) + '/'
          + _formatDate(chunk_end)
          + '/?format=json';

        const response = _fetchZRetry(url);
        zapytania++;
        _oznaczPobranieCen();

        if (response && response.getResponseCode() === 200) {
          const json = JSON.parse(response.getContentText());
          json['rates'].forEach(function(r) {
            kursy[waluta][r['effectiveDate']] = r['mid'];
            const klucz = waluta + '|' + r['effectiveDate'];
            notowania++;
            if (_czyWpisUzytkownika(mapa[klucz])) return;   // wpisów użytkownika nie ruszamy
            if (mapa[klucz] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
            // Kurs NBP dla effectiveDate to zawsze realne notowanie (nie forward-fillowane) — od razu Wysoka.
            mapa[klucz] = { kurs: r['mid'], waluta: 'PLN', zrodlo: 'NBP', jakosc: JAKOSC_WYSOKA };
          });
        } else if (response && response.getResponseCode() === 404) {
          Logger.log(waluta + ': brak notowań '
            + _formatDate(chunk_start) + ' → ' + _formatDate(chunk_end));
        } else if (response) {
          Logger.log('BŁĄD ' + waluta + ' HTTP ' + response.getResponseCode()
            + ' dla ' + _formatDate(chunk_start) + ' → ' + _formatDate(chunk_end));
        }

        chunk_start = new Date(chunk_end.getTime() + MILLIS);
      }
      // Próba zapamiętana także bez wyniku - dowodzi, że źródło nie ma danych dla początku zakresu;
      // przy przerwaniu budżetem nie, bo zakres nie został przepytany do końca.
      if (!przerwano) {
        const dniWaluty = Object.keys(kursy[waluta]).sort();
        _zapamietajProbe(stan, _kluczProby('NBP', waluta), startStr, endStr,
          dniWaluty.length ? dniWaluty[0] : '', dniWaluty.length === 0);
      }
      if (przerwano) break;
    }

    // Waluta bez zapytań i bez nowych wpisów idzie do linii zbiorczej po pętli; przerwanie budżetem
    // zawsze dostaje własną linię.
    const dni = Object.keys(kursy[waluta]).sort();
    const zakresTxt = dni.length > 0 ? ' (zakres ' + dni[0] + ' → ' + dni[dni.length - 1] + ')' : '';
    if (zapytania === 0 && notowania === 0 && dopisano === 0 && !przerwano) {
      walutyBezPobrania.push(waluta);
    } else {
      Logger.log(waluta + ': pobrano ' + notowania + ' notowań w ' + zapytania + ' zapytaniach'
        + ' (' + dopisano + ' nowych w cache\'u)' + zakresTxt
        + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ' przedziałów)' : '')
        + (przerwano ? ' — przerwano (budżet czasu)' : '') + '.');
    }

    // Zapis „Historia - ceny" raz po pętli walut; utrata przy twardym ubiciu jest akceptowalna,
    // bo NBP to tanie API.
    if (zapytania > 0) trzebaZapisac = true;

    if (przerwano) {
      Logger.log('NBP: budżet czasu — przerwano po ' + wi + ' z ' + waluty.length
        + ' walut; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }
  }

  if (walutyBezPobrania.length > 0) {
    Logger.log('NBP: bez pobrania — komplet kursów już w cache\'u dla '
      + walutyBezPobrania.length + ' walut: ' + walutyBezPobrania.join(', ') + '.');
  }
  _logPominietychProb('NBP', pominietePrzezProbe);
  _logPominietychDzis('NBP', pominieteDzis);

  // Jeden zapis na cały kolektor — także po przerwaniu budżetem, żeby notowania pobrane
  // przed przerwaniem nie przepadły.
  if (trzebaZapisac) _zapiszHistoriaCeny(sh, mapa);

  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
  return kursy;
}


function _fetchZRetry(url, maxProby) {
  maxProby = maxProby || 2;
  for (let proba = 1; proba <= maxProby; proba++) {
    try {
      const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      return response;
    } catch(e) {
      if (proba < maxProby) {
        Logger.log('Próba ' + proba + ' nieudana dla ' + url + ': ' + e.message + ' — ponawiam...');
        Utilities.sleep(1000); // czekaj 1 sekundę przed ponowieniem
      } else {
        Logger.log('BŁĄD po ' + maxProby + ' próbach dla ' + url + ': ' + e.message);
        return null;
      }
    }
  }
}

// ============================================================
// Yahoo
// ============================================================
// Precyzja zapisu notowań Yahoo w „Historia - ceny": krypto potrzebuje więcej miejsc po przecinku.
const YAHOO_MIEJSCA_PO_PRZECINKU = 3;
const YAHOO_MIEJSCA_PO_PRZECINKU_KRYPTO = 8;

function _zaokraglNotowanieYahoo(wartosc, krypto) {
  const m = Math.pow(10, krypto ? YAHOO_MIEJSCA_PO_PRZECINKU_KRYPTO : YAHOO_MIEJSCA_PO_PRZECINKU);
  return Math.round(Number(wartosc) * m) / m;
}

// Czas pobrania i parsowania odpowiedzi Yahoo oraz flaga błędu sieci — zerowane przed każdą grupą.
let _yahooCzasPobraniaMs = 0;
let _yahooCzasParsowaniaMs = 0;
let _yahooBladSieci = false;

// `symbolGotowy` — symbol rozwiązany już przez wywołującego. Grupa zna swój symbol (wyliczony
// z tickera ORAZ klasy), a ponowne wyliczanie go tutaj z samego tickera dawałoby inny wynik.
function pobierzHistorieYahooZakres(ticker, dataStart, dataEnd, symbolGotowy) {
  const symbol = symbolGotowy || buildYahooSymbol(ticker);
  if (!symbol) return {};

  const startDate = new Date(dataStart);
  const endDate = new Date(dataEnd);

  // Dodaj 1 dzień na końcu, żeby nie uciąć ostatniej sesji
  const period1 = Math.floor(startDate.getTime() / 1000);
  const period2 = Math.floor((endDate.getTime() + 24 * 60 * 60 * 1000) / 1000);

  const url =
    'https://query2.finance.yahoo.com/v8/finance/chart/' +
    encodeURIComponent(symbol) +
    '?period1=' + period1 +
    '&period2=' + period2 +
    '&interval=1d&includeAdjustedClose=true';

  const options = {
    method: 'get',
    muteHttpExceptions: true,
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0'
    }
  };

  // Błąd sieci albo uszkodzona odpowiedź = pusta odpowiedź tej grupy; przebieg idzie dalej.
  const tPobranie = Date.now();
  let response, json;
  try {
    response = UrlFetchApp.fetch(url, options);
  } catch (e) {
    _yahooBladSieci = true;
    _yahooCzasPobraniaMs += Date.now() - tPobranie;
    Logger.log('Yahoo: błąd sieci dla ' + ticker + ' [' + symbol + '] ' + dataStart + ' → ' + dataEnd
      + ': ' + e.message);
    return {};
  }
  _yahooCzasPobraniaMs += Date.now() - tPobranie;
  const code = response.getResponseCode();

  if (code !== 200) {
    // HTTP 404 = Yahoo nie zna symbolu (spodziewane) — nie logujemy, zbiorcza linia grupy pokaże „0 notowań".
    if (code !== 404) {
      Logger.log('Yahoo HTTP ' + code + ' dla ' + ticker + ' [' + symbol + '] ' + dataStart + ' → ' + dataEnd);
    }
    return {};
  }

  const tParsowanie = Date.now();
  try {
    json = JSON.parse(response.getContentText());
  } catch (e) {
    _yahooBladSieci = true;
    Logger.log('Yahoo: nieprawidłowy JSON dla ' + ticker + ' [' + symbol + ']: ' + e.message);
    return {};
  }
  const result = json?.chart?.result?.[0];

  if (!result) {   // 200 bez danych — zbiorcza linia grupy pokaże „0 notowań"
    _yahooCzasParsowaniaMs += Date.now() - tParsowanie;
    return {};
  }

  const timestamps = result.timestamp || [];
  const closes = result.indicators?.quote?.[0]?.close || [];
  const mapa = {};

  // Yahoo notuje część instrumentów londyńskich w pensach ("GBp") — dzielimy przez 100, jak getKursYahoo().
  const walutaYahoo = result.meta?.currency || null;
  const wPensach = (walutaYahoo === 'GBp');

  for (let i = 0; i < timestamps.length; i++) {
    if (closes[i] == null) continue;

    // Data w strefie skryptu przez _isoZDaty — bez wywołania usługi na każde notowanie.
    const dateStr = _isoZDaty(new Date(timestamps[i] * 1000));

    // Surowe notowanie; precyzję zapisu ustala kolektor (_zaokraglNotowanieYahoo).
    mapa[dateStr] = wPensach ? Number(closes[i]) / 100 : Number(closes[i]);
  }
  _yahooCzasParsowaniaMs += Date.now() - tParsowanie;

  return mapa;
}

// `startTime`/`stan` (opcjonalne) - jak w pobierzKursyNBP(): przerwanie po przekroczeniu budżetu
// kolektorów. Zapis do "Historia - ceny" raz, na końcu funkcji (twarde ubicie traci jej postęp).
// Pokrycie sprawdzane per ticker, nie per grupa - grupa łączy aliasy tego samego symbolu, więc
// pominięcie zapytania wymaga pokrycia każdego tickera grupy. Tylko w trybie zwykłym (nie „od nowa").
function pobierzHistorieYahooDlaZakresow(grupy, startTime, stan, trybZebrane) {
  const cache = {}; // { 'WSE:PKN': { '2026-01-02': 63.12, ... } }

  const klucze = Object.keys(grupy);
  Logger.log('Pobieranie historii Yahoo — grup: ' + klucze.length);

  // Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA' (ten sam wzorzec co pobierzKursyNBP()).
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  let zapytania = 0, pominietoPokryte = 0, bledySieci = 0;
  let sumaPobranieMs = 0, sumaParsowanieMs = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": grupy pobrane już w dniu sesji

  for (let ki = 0; ki < klucze.length; ki++) {
    const g = grupy[klucze[ki]];
    const walutyGrupy = g.waluty || {};
    // „Od nowa": grupa, której każdy ticker pobrano już w dniu sesji, idzie z cache'u.
    const pobranaDzis = !trybZebrane && g.tickery.length > 0 && g.tickery.every(function(ticker) {
      return g.przedzialy.every(function(p) {
        return _pobranoWDniuSesji(stan, _kluczProby('Yahoo', ticker), p.start, p.end);
      });
    });
    if (pobranaDzis) pominieteDzis.push(g.symbol);
    // Pokrycie sprawdzane per ticker grupy — patrz komentarz nad funkcją.
    let pokryte = !!trybZebrane || pobranaDzis;
    for (let ti = 0; trybZebrane && pokryte && ti < g.tickery.length; ti++) {
      const ticker = g.tickery[ti];
      const najstarsza = _najstarszaWCacheDlaTickera(mapa, ticker, 'Yahoo');
      const najnowsza  = _najnowszaWCacheDlaTickera(mapa, ticker, 'Yahoo');
      // Zasięg liczony od podłogi źródła - Yahoo często nie ma notowań aż do pierwszej transakcji.
      for (let pi = 0; pi < g.przedzialy.length; pi++) {
        const przedzial = g.przedzialy[pi];
        // Podłoga liczona per przedział — patrz komentarz przy _podlogaZrodla().
        const podloga = _podlogaZrodla(stan, _kluczProby('Yahoo', ticker), przedzial.start);
        const wymaganyPoczatek = (podloga && podloga > przedzial.start) ? podloga : przedzial.start;
        const zasiegOK = !!najstarsza && najstarsza <= wymaganyPoczatek
          && !!najnowsza && (_numerDnia(przedzial.end) - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI;
        const lukaInfo = zasiegOK ? _lukaWZakresieDlaTickeraSzczegoly(mapa, ticker, przedzial.start, przedzial.end) : null;
        let ok = zasiegOK && lukaInfo.luka <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES;
        if (zasiegOK && !ok) {
          Logger.log(ticker + ': pominięto reużycie mimo pokrytego zasięgu — przerwa '
            + lukaInfo.luka + ' dni w cache\'u między ' + lukaInfo.przed + ' a ' + lukaInfo.po
            + ' (próg ' + KOLEKTOR_MAX_LUKA_DNI_ZAKRES + ') — pobieram mimo pamięci prób.');
        }
        // Druga przesłanka: świeża próba o ten sam przedział.
        if (!ok && !_dziuraBlokujePamiecProb(zasiegOK, lukaInfo, stan, _kluczProby('Yahoo', ticker))) {
          const proba = _probaZwalniaZPobrania(stan, _kluczProby('Yahoo', ticker), przedzial.start, przedzial.end);
          if (proba.pokryty) {
            pominietePrzezProbe.push(ticker);
            ok = true;
          }
        }
        if (!ok) { pokryte = false; break; }
      }
    }

    if (pokryte) {
      // Odtwórz mapę cen z cache'u zamiast pytać sieć.
      const mapaGrupy = {};
      g.tickery.forEach(function(ticker) {
        // Odtworzenie z indeksu pokrycia, nie ze skanu całej mapy.
        const wpisIdx = _wpisIndeksuCache(mapa, ticker);
        if (!wpisIdx) return;
        _datyTickeraZIndeksu(wpisIdx).forEach(function(d) {
          mapaGrupy[d] = Number(mapa[ticker + '|' + d].kurs);
        });
      });
      g.tickery.forEach(function(ticker) { cache[ticker] = mapaGrupy; });
      pominietoPokryte++;
      if (stan) stan.cachePominiete++;
      continue;
    }

    if (startTime && _brakCzasuNaKrok(startTime, 'Yahoo')) {
      Logger.log('Yahoo: budżet czasu — przerwano po ' + ki + ' z ' + klucze.length
        + ' grup; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }


    const mapaGrupy = {};
    let rekordy = 0;
    _yahooCzasPobraniaMs = 0;
    _yahooCzasParsowaniaMs = 0;
    _yahooBladSieci = false;

    g.przedzialy.forEach(function(przedzial) {
      // Grupa krypto → ścieżka par; grupa zwykła → jeden fetch symbolem wyliczonym przy grupowaniu.
      const dane = g.krypto
        ? _pobierzHistorieKryptoZakres(g.krypto, przedzial.start, przedzial.end)
        : pobierzHistorieYahooZakres(g.tickery[0], przedzial.start, przedzial.end, g.symbol);

      const krypto = !!(g.krypto || g.klasaKrypto);
      Object.keys(dane).forEach(function(data) {
        mapaGrupy[data] = _zaokraglNotowanieYahoo(dane[data], krypto);
        rekordy++;
      });
    });
    _zacznijKrokKolektora('Yahoo');
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;

    // Ta sama mapa cen dla każdego tickera grupy (dalsze kroki tylko ją czytają).
    g.tickery.forEach(function(ticker) {
      cache[ticker] = mapaGrupy;
    });

    // Zapis pod KAŻDYM tickerem grupy z osobna, kluczowanie po oryginalnym tickerze (nie symbolu Yahoo).
    // Waluta = zadeklarowana waluta TEGO tickera (g.waluty), bo nadpiszCenyZHistoriaCenyWWynikach() porównuje ją z wierszem.
    const nowychPrzedZapisem = _oczekujaceNoweWierszeCen;
    g.tickery.forEach(function(ticker) {
      const walutaTickera = walutyGrupy[ticker] || 'PLN';
      Object.keys(mapaGrupy).forEach(function(data) {
        // Licznik wierszy czekających na dopisanie - od niego zależy rezerwa czasu zapisu.
        const k = ticker + '|' + data;
        if (_czyWpisUzytkownika(mapa[k])) return;   // wpisów użytkownika nie ruszamy
        if (mapa[k] === undefined) _oczekujaceNoweWierszeCen++;
        mapa[k] = {
          kurs: mapaGrupy[data],
          waluta: walutaTickera,
          zrodlo: 'Yahoo',
          jakosc: JAKOSC_WYSOKA
        };
      });
    });
    sumaPobranieMs += _yahooCzasPobraniaMs;
    sumaParsowanieMs += _yahooCzasParsowaniaMs;
    if (_yahooBladSieci) bledySieci++;
    // Próba zapamiętana per ticker grupy (podłoga = najstarsze zwrócone notowanie); pobranie bez nowych
    // notowań liczy się jako nieudane, a próby z błędem sieci nie zapamiętujemy.
    if (stan && stan.proby && !_yahooBladSieci) {
      const startyGrupy = g.przedzialy.map(function(p) { return p.start; }).sort();
      const koniceGrupy = g.przedzialy.map(function(p) { return p.end; }).sort();
      const dniPobrane = Object.keys(mapaGrupy).sort();
      // W trybie „od nowa" brak nowych wierszy jest normalny (cache już je ma), więc nie jest porażką.
      const bezNowych = trybZebrane && (_oczekujaceNoweWierszeCen === nowychPrzedZapisem);
      g.tickery.forEach(function(ticker) {
        _zapamietajProbe(stan, _kluczProby('Yahoo', ticker), startyGrupy[0], koniceGrupy[koniceGrupy.length - 1],
          dniPobrane.length ? dniPobrane[0] : '', dniPobrane.length === 0 || bezNowych);
      });
    }


    // Zakres dat z faktycznie pobranych notowań; wiele tickerów źródłowych → dopisek „(N tickerów)".
    const dni = Object.keys(mapaGrupy).sort();
    const wielo = (g.tickery.length > 1) ? ' (' + g.tickery.length + ' tickerów)' : '';
    const czasy = ' [pobranie ' + (_yahooCzasPobraniaMs / 1000).toFixed(1)
      + ' s, parsowanie ' + (_yahooCzasParsowaniaMs / 1000).toFixed(1) + ' s]';
    if (rekordy === 0 && _yahooBladSieci) {
      Logger.log(g.tickery.join(', ') + ' [' + g.symbol + ']: 0 notowań — błąd połączenia z Yahoo' + wielo + czasy + '.');
    } else if (rekordy === 0) {
      Logger.log(g.tickery.join(', ') + ' [' + g.symbol + ']: 0 notowań — Yahoo nie ma tego symbolu' + wielo + czasy + '.');
    } else {
      Logger.log(g.tickery.join(', ') + ' [' + g.symbol + ']: pobrano ' + rekordy
        + ' notowań (zakres ' + dni[0] + ' → ' + dni[dni.length - 1] + ')' + wielo + czasy + '.');
    }
  }

  if (zapytania > 0) {
    Logger.log('Yahoo: czas grup razem — pobranie ' + (sumaPobranieMs / 1000).toFixed(1)
      + ' s, parsowanie ' + (sumaParsowanieMs / 1000).toFixed(1) + ' s (' + zapytania + ' grup'
      + (bledySieci > 0 ? ', w tym ' + bledySieci + ' z błędem połączenia' : '') + ').');
  }
  if (pominietoPokryte > 0) {
    Logger.log('Yahoo: pominięto ' + pominietoPokryte + ' z ' + klucze.length + ' grup — bez zapytania do sieci.');
  }
  _logPominietychProb('Yahoo', pominietePrzezProbe);
  _logPominietychDzis('Yahoo', pominieteDzis);

  // Zapis raz, gdy padło choć jedno zapytanie - także bez nowych dat, bo „od nowa" domyka też
  // zaległości na starych wierszach.
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
  }

  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
  return cache;
}

// Rozbija ticker pary krypto na { base, quote } (zapis "/", "-" lub sklejony jak BTCUSD). Zwraca null,
// gdy to nie wygląda na parę krypto-fiat (odwzorowanie z getKursKryptoYahoo()); ":" = krypto-ETF, nie para.
function _rozlozPareKrypto(ticker) {
  const t = String(ticker || '').trim().toUpperCase().replace('/', '-');
  if (!t || t.indexOf(':') !== -1) return null;

  if (t.indexOf('-') !== -1) {
    const czesci = t.split('-');
    if (czesci.length === 2 && czesci[0] && KRYPTO_WALUTY_FIAT.indexOf(czesci[1]) !== -1) {
      return { base: czesci[0], quote: czesci[1] };
    }
    return null;
  }

  // Zapis sklejony: szukamy waluty fiat na końcu (np. BTCUSD → BTC + USD).
  for (let i = 0; i < KRYPTO_WALUTY_FIAT.length; i++) {
    const fiat = KRYPTO_WALUTY_FIAT[i];
    if (t.length > fiat.length && t.slice(-fiat.length) === fiat) {
      return { base: t.slice(0, t.length - fiat.length), quote: fiat };
    }
  }
  return null;
}

// Historia dla pary krypto — zawsze BASE-USD; dla innej waluty fiat: cena[d] = close(BASE-USD,d) × kurs
// USD/FIAT. Brak którejś serii => pusta mapa.
function _pobierzHistorieKryptoZakres(para, dataStart, dataEnd) {
  const baseUsd = pobierzHistorieYahooZakres(para.base + '-USD', dataStart, dataEnd);
  if (para.quote === 'USD') return baseUsd;
  if (Object.keys(baseUsd).length === 0) return {};

  const fx = pobierzHistorieYahooZakres('USD' + para.quote + '=X', dataStart, dataEnd);
  if (Object.keys(fx).length === 0) {
    Logger.log('Brak historii kursu USD' + para.quote + '=X — para ' +
               para.base + '/' + para.quote + ' zostaje bez wyceny Yahoo.');
    return {};
  }

  const wynik = {};
  Object.keys(baseUsd).forEach(function(dzien) {
    const kursFx = _fxNaDzienZForwardFill(fx, dzien);
    if (kursFx == null) return;
    wynik[dzien] = baseUsd[dzien] * kursFx;
  });
  return wynik;
}

// Kurs USD/FIAT na dany dzień z serii USD<FIAT>=X, z forward-fillem do 7 dni
// wstecz. Pure-JS daty (_isoZDaty) — bez Utilities.formatDate w pętli.
function _fxNaDzienZForwardFill(fxMapa, dzienStr) {
  const dzien = new Date(dzienStr);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    const klucz = _isoZDaty(d);
    if (fxMapa[klucz] !== undefined) return fxMapa[klucz];
  }
  return null;
}

// Zwraca { cena, jakosc, dataZrodlowa, zrodlo } lub null, gdy brak danych z Yahoo dla tickera.
function _cenaYahooZForwardFill(ceny, ticker, dzienStr) {
  const dzien = new Date(dzienStr);

  for (let i = 0; i <= 7; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    const klucz = _isoZDaty(d); // pure-JS, nie Utilities.formatDate — pętla per-wiersz

    const wpis = ceny[ticker + '|' + klucz];
    if (wpis !== undefined) {
      return {
        cena: wpis.kurs,
        jakosc: (i <= FORWARD_FILL_PROG_WYSOKA) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA,
        dataZrodlowa: klucz,
        zrodlo: wpis.zrodlo
      };
    }
  }

  return null;
}

// ── Niezgodność waluty: zbieranie i raportowanie ─────────────
// Wpis w innej walucie niż wiersz dałby po cichu błędną wartość PLN, więc wiersz jest pomijany;
// log zbiorczy per ticker, bo rozjazd dotyczy zwykle całej historii tickera.
let _niezgodnosciWaluty = {};   // ticker -> { liczba, minData, maxData, walutaWpisu, walutaWiersza, zrodla:Set }

function _dopiszNiezgodnoscWaluty(mapa, ticker, dzienStr, walutaWpisu, walutaWiersza) {
  const w = mapa[ticker] || (mapa[ticker] = {
    liczba: 0, minData: dzienStr, maxData: dzienStr,
    walutaWpisu: walutaWpisu, walutaWiersza: walutaWiersza
  });
  w.liczba++;
  if (dzienStr < w.minData) w.minData = dzienStr;
  if (dzienStr > w.maxData) w.maxData = dzienStr;
}

// Jedna linia na ticker po zakończeniu przebiegu + scalenie do mapy całego przebiegu (dla raportu panelu).
function _zalogujIScalNiezgodnosci(nazwaPrzebiegu, mapa) {
  const tickery = Object.keys(mapa).sort();
  if (tickery.length === 0) return 0;

  let pominietych = 0;
  tickery.forEach(function(ticker) {
    const w = mapa[ticker];
    pominietych += w.liczba;
    Logger.log(nazwaPrzebiegu + ': pomijam ' + ticker + ' — waluta wpisu (' + w.walutaWpisu
      + ') ≠ waluta wiersza (' + w.walutaWiersza + '), ' + w.liczba + ' wierszy ('
      + w.minData + ' → ' + w.maxData + ').');

    const globalny = _niezgodnosciWaluty[ticker];
    if (!globalny) {
      _niezgodnosciWaluty[ticker] = {
        liczba: w.liczba, minData: w.minData, maxData: w.maxData,
        walutaWpisu: w.walutaWpisu, walutaWiersza: w.walutaWiersza
      };
    } else {
      // Ten sam wiersz może zostać pominięty przez kilka przebiegów — dla raportu liczy się zakres dat
      // i sam fakt rozjazdu, więc bierzemy sumę wierszy tylko jako rząd wielkości.
      globalny.liczba = Math.max(globalny.liczba, w.liczba);
      if (w.minData < globalny.minData) globalny.minData = w.minData;
      if (w.maxData > globalny.maxData) globalny.maxData = w.maxData;
    }
  });
  return pominietych;
}

// Lista do raportu panelu — posortowana, gotowa do wyświetlenia użytkownikowi.
function _niezgodnosciWalutyDoRaportu() {
  return Object.keys(_niezgodnosciWaluty).sort().map(function(ticker) {
    const w = _niezgodnosciWaluty[ticker];
    return {
      ticker: ticker, wierszy: w.liczba, od: w.minData, do: w.maxData,
      walutaWpisu: w.walutaWpisu, walutaWiersza: w.walutaWiersza
    };
  });
}

// ============================================================
// Splity - korekta cen notowań względem liczby sztuk z FIFO
// ============================================================
// Liczba sztuk w wierszu dnia D uwzględnia splity z datą ≤ D (jak FIFO). Źródła notowań podają ceny
// sprzed splitu różnie: jedne przeliczają historię wstecz, inne nie, a notowania dzienne są zawsze
// z dnia zapisu. Rodzaj serii rozpoznajemy po danych - osobno dla tickera, źródła i splitu - i mnożymy
// cenę tak, żeby była w jednostkach z dnia wiersza. „Historia - ceny" zostaje bez zmian.

// Splity per pozycja (klucz _kluczSeriiSzac): [{data, t, f, proporcja}] rosnąco po dacie, f = a/b
// z zapisu „a:b". Pomija niepoprawną proporcję, proporcję 1:1 i daty po dniu raportu.
function _splityPozycji(transakcje, dataEnd) {
  const dataEndStr = _isoZDaty(dataEnd);
  const mapa = new Map();
  (transakcje || []).forEach(function(r) {
    if ((r[6] || '').toString().trim() !== 'Split') return;
    const d = new Date(r[1]);
    if (isNaN(d.getTime())) return;
    const data = _isoZDaty(d);
    if (data > dataEndStr) return;
    const ratio = String(r[7] || '').split(':');
    const a = Number(ratio[0]), b = Number(ratio[1]);
    if (!(a > 0) || !(b > 0) || a === b) return;
    const klucz = _kluczSeriiSzac(r[0], r[2], r[5], r[3]);
    if (!mapa.has(klucz)) mapa.set(klucz, []);
    mapa.get(klucz).push({ data: data, t: _numerDnia(data), f: a / b, proporcja: a + ':' + b });
  });
  mapa.forEach(function(arr) { arr.sort(function(x, y) { return x.t - y.t; }); });
  return mapa;
}

// Grupa źródła wpisu „Historia - ceny" do rozpoznania serii; wszystkie wpisy użytkownika to jedna grupa.
function _grupaZrodlaSplitu(zrodlo) {
  const z = String(zrodlo || '').trim();
  return HISTORIA_CENY_ZRODLA_AUTOMATYCZNE.indexOf(z) === -1 ? 'Ręcznie' : z;
}

// Rodzaj serii jednego źródła przy splicie: { przeliczona, J, powod }. Seria nieprzeliczona ma notowania
// po splicie od dnia J. `seria` - [{d, p}] rosnąco po dacie.
function _rozpoznajSerieSplitu(seria, split, grupa) {
  const domyslnaPrzeliczona = HISTORIA_SPLIT_ZRODLA_PRZELICZAJACE.indexOf(grupa) !== -1;
  // Seria przeliczona wymaga pobrania po splicie, a takie pobranie ma notowania od dnia splitu.
  if (!seria.some(function(x) { return x.d >= split.data; })) {
    return { przeliczona: false, J: split.data, powod: 'brak-po' };
  }
  const L = Math.log(split.f);
  if (Math.abs(L) < Math.log(HISTORIA_SPLIT_MIN_PROPORCJA)) {
    return { przeliczona: domyslnaPrzeliczona, J: split.data, powod: 'mala-proporcja' };
  }

  const okno = seria.filter(function(x) { return Math.abs(_numerDnia(x.d) - split.t) <= HISTORIA_SPLIT_OKNO_DNI; });
  // Skok = para kolejnych notowań, której stosunek jest bliższy 1/f niż 1 (w skali logarytmicznej).
  let skok = null;
  for (let i = 1; i < okno.length; i++) {
    const odl = Math.abs(Math.log(okno[i].p / okno[i - 1].p) + L);
    if (odl < Math.abs(L) / 2 && (!skok || odl < skok.odl)) skok = { odl: odl, J: okno[i].d };
  }
  if (skok) return { przeliczona: false, J: skok.J, powod: 'skok' };

  const przed = okno.some(function(x) { return x.d < split.data; });
  const po = okno.some(function(x) { return x.d >= split.data; });
  if (przed && po) return { przeliczona: true, J: null, powod: 'bez-skoku' };
  return { przeliczona: domyslnaPrzeliczona, J: split.data, powod: 'brak-w-oknie' };
}

// Mnożnik zapisany czytelnie do logu: ×100 przy splicie, ÷8 przy scaleniu.
function _opisMnoznikaSplitu(f) {
  const r = function(x) { return Math.round(x * 1000) / 1000; };
  return f >= 1 ? '×' + r(f) : '÷' + r(1 / f);
}

// Obiekt korekty cen albo null, gdy żadna pozycja nie ma splitu. `ceny` - mapa 'TICKER|data' ->
// {kurs, zrodlo}; `loguj` - jedna linia logu na ticker ze splitem.
// mnoznik(): cena notowania z dnia dataNotowania × mnożnik = cena w jednostkach z dnia wiersza.
// jednostki(): iloczyn proporcji splitów pozycji z datą po dniu `t` - do sprowadzenia ceny z dnia `t`
// do jednostek po wszystkich splitach (szacowanie cen).
function _korektaSplitow(splityPozycji, ceny, loguj) {
  if (!splityPozycji || splityPozycji.size === 0) return null;

  // Unikalne splity per ticker (to samo zdarzenie bywa zapisane na kilku kontach).
  const splityTickera = {};
  splityPozycji.forEach(function(arr, klucz) {
    const ticker = klucz.split('##')[1];
    const lista = splityTickera[ticker] || (splityTickera[ticker] = []);
    arr.forEach(function(s) {
      if (!lista.some(function(x) { return x.data === s.data && x.f === s.f; })) lista.push(s);
    });
  });

  // Serie notowań tickerów ze splitem, osobno dla każdej grupy źródła - jedno przejście po mapie cen.
  const serie = {};
  Object.keys(splityTickera).forEach(function(t) { serie[t] = {}; });
  Object.keys(ceny || {}).forEach(function(k) {
    const sep = k.lastIndexOf('|');
    if (sep <= 0) return;
    const grupySerii = serie[k.slice(0, sep)];
    if (!grupySerii) return;
    const p = Number(ceny[k].kurs);
    if (!(p > 0)) return;
    const g = _grupaZrodlaSplitu(ceny[k].zrodlo);
    (grupySerii[g] || (grupySerii[g] = [])).push({ d: k.slice(sep + 1), p: p });
  });
  Object.keys(serie).forEach(function(t) {
    Object.keys(serie[t]).forEach(function(g) {
      serie[t][g].sort(function(x, y) { return x.d < y.d ? -1 : (x.d > y.d ? 1 : 0); });
    });
  });

  const rozpoznanie = {};   // 'TICKER|grupa|data|f' -> wynik _rozpoznajSerieSplitu()
  Object.keys(splityTickera).forEach(function(ticker) {
    const opisy = [];
    splityTickera[ticker].forEach(function(s) {
      Object.keys(serie[ticker]).sort().forEach(function(g) {
        const r = _rozpoznajSerieSplitu(serie[ticker][g], s, g);
        rozpoznanie[ticker + '|' + g + '|' + s.data + '|' + s.f] = r;
        if (!loguj) return;
        let opis;
        if (r.powod === 'skok') {
          opis = 'notowania bez przeliczenia, pierwsza sesja po splicie ' + r.J
            + (r.J !== s.data ? ' (inna niż data transakcji Split)' : '');
        } else if (r.powod === 'brak-po') {
          opis = 'brak notowań od dnia splitu, ceny traktowane jako sprzed splitu';
        } else {
          opis = r.przeliczona
            ? 'notowania przeliczone wstecz, ceny sprzed splitu ' + _opisMnoznikaSplitu(s.f)
            : 'notowania bez przeliczenia';
          if (r.powod === 'mala-proporcja') {
            opis += ' (przyjęte - proporcja za mała do rozpoznania)';
          } else if (r.powod === 'brak-w-oknie') {
            opis += ' (przyjęte - brak notowań po obu stronach daty splitu w oknie ±'
              + HISTORIA_SPLIT_OKNO_DNI + ' dni)';
          }
        }
        opisy.push(s.proporcja + ' z ' + s.data + ': ' + g + ' - ' + opis);
      });
    });
    if (loguj) {
      Logger.log('Split ' + ticker + ': ' + (opisy.length ? opisy.join('; ') : 'brak notowań w „'
        + shHistoriaCeny + '" - bez korekty') + '.');
    }
  });

  return {
    tickery: new Set(Object.keys(splityTickera)),
    mnoznik: function(kluczPozycji, ticker, zrodlo, dataNotowania, dzien) {
      const arr = splityPozycji.get(kluczPozycji);
      if (!arr) return 1;
      const g = _grupaZrodlaSplitu(zrodlo);
      let m = 1;
      arr.forEach(function(s) {
        const r = rozpoznanie[ticker + '|' + g + '|' + s.data + '|' + s.f];
        const notowaniePo = r ? (r.przeliczona || r.J <= dataNotowania) : (s.data <= dataNotowania);
        const wierszPo = s.data <= dzien;
        if (notowaniePo && !wierszPo) m *= s.f;
        else if (!notowaniePo && wierszPo) m /= s.f;
      });
      return m;
    },
    jednostki: function(kluczPozycji, t) {
      const arr = splityPozycji.get(kluczPozycji);
      if (!arr) return 1;
      let m = 1;
      arr.forEach(function(s) { if (s.t > t) m *= s.f; });
      return m;
    }
  };
}

// Nakłada ceny Yahoo z „Historia - ceny" na wiersze wyniku (forward-fill do 7 dni).
// `korektaSplitow` (opcjonalny) - obiekt z _korektaSplitow(); bez niego ceny bez korekty.
function nadpiszCenyYahooWWynikach(wyniki, ceny, waluty, korektaSplitow) {
  const niezgodne = {};

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];

    const dzienStr = row[0];
    const ticker = (row[2] || '').toString().trim().toUpperCase();
    const klasa = row[COL_KLASA];
    const waluta = (row[COL_WALUTA] || '').toString().trim().toUpperCase();
    const liczba = Number(row[COL_LICZBA]) || 0;
    const kursZDnia = Number(row[COL_KURS_Z_DNIA]) || 0;

    if (!czyTickerNadajeSieDoYahoo(ticker, klasa)) continue;
    if (ticker === 'GOTÓWKA') continue;
    if (liczba <= 0) continue;

    const wynikYahoo = _cenaYahooZForwardFill(ceny, ticker, dzienStr);
    if (wynikYahoo == null) continue;

    // Kontrola waluty jak dla funduszy i „Historia - ceny" - wpis w innej walucie niż wiersz jest pomijany.
    const walutaWpisu = waluty ? waluty[ticker] : null;
    if (walutaWpisu && walutaWpisu !== waluta) {
      _dopiszNiezgodnoscWaluty(niezgodne, ticker, dzienStr, walutaWpisu, waluta);
      continue;
    }

    let cenaZDnia = wynikYahoo.cena;
    if (korektaSplitow && korektaSplitow.tickery.has(ticker)) {
      cenaZDnia *= korektaSplitow.mnoznik(_kluczSeriiSzac(row[COL_KONTO], ticker, klasa, waluta), ticker,
        wynikYahoo.zrodlo, wynikYahoo.dataZrodlowa, dzienStr);
    }
    const wartoscZDnia = _round2(liczba * cenaZDnia * kursZDnia);

    row[COL_CENA_Z_DNIA] = cenaZDnia;     // Cena z dnia
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;  // Wartość z dnia PLN
    row[COL_TEMP_CENA_JAKOSC] = wynikYahoo.jakosc;  // Jakość danych (komponent ceny)
    row[COL_TEMP_CENA_ZRODLO] = _zrodloZAdnotacja('Yahoo');  // Źródło danych (komponent ceny)
  }

  _zalogujIScalNiezgodnosci('Yahoo', niezgodne);
}

// ============================================================
// Analizy.pl — historia wycen funduszy (PPK / TFI / FIO / OFE)
// ============================================================
// Źródło cen dla tickerów wyglądających na ID funduszu (shouldTryAnalizy()). API zwraca CAŁĄ historię
// jednym zapytaniem, bez podziału na zakresy — to samo, nieoficjalne API co getKursAnalizy().

// Zbiera z historii unikalne tickery wyglądające na ID funduszu, razem z
// zakresem dat, w którym są trzymane. Zakres służy WYŁĄCZNIE do sprawdzenia
// "już pokryte" — samo zapytanie do Analizy.pl zawsze zwraca całą historię.
function _zbierzTickeryAnalizy(wyniki) {
  const zakresy = {}; // { TICKER: { start, end } }
  wyniki.forEach(function(r) {
    const ticker = (r[2] || '').toString().trim().toUpperCase();
    const data = r[0];
    if (!ticker || ticker === 'GOTÓWKA' || !data) return;
    if (typeof shouldTryAnalizy === 'function' && shouldTryAnalizy(ticker)) {
      if (!zakresy[ticker]) {
        zakresy[ticker] = { start: data, end: data };
      } else {
        if (data < zakresy[ticker].start) zakresy[ticker].start = data;
        if (data > zakresy[ticker].end) zakresy[ticker].end = data;
      }
    }
  });
  return zakresy;
}

// `zakresy` z _zbierzTickeryAnalizy(); `startTime`/`stan`/`trybZebrane` jak w pobierzKursyNBP(). Zapis
// RAZ na końcu funkcji, jak Yahoo. Błąd/brak danych => pusta mapa (wiersz zostaje Brak), nigdy nie przerywa.
function pobierzHistorieAnalizyDlaTickerow(zakresy, startTime, stan, trybZebrane) {
  const cache  = {};
  const waluty = {};

  const tickery = Object.keys(zakresy || {});
  if (tickery.length === 0) {
    Logger.log('Analizy.pl: brak tickerów funduszy do pobrania.');
    return { cache: cache, waluty: waluty };
  }

  Logger.log('Pobieranie historii Analizy.pl dla tickerów: ' + tickery.join(', '));

  // Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA' (ten sam wzorzec co pobierzKursyNBP()).
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  let zapytania = 0, pominietoPokryte = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": tickery pobrane już w dniu sesji

  for (let ti = 0; ti < tickery.length; ti++) {
    const ticker = tickery[ti];
    const zakres = zakresy[ticker];

    // Już pokryty w cache'u? Ten sam wzorzec co NBP/Yahoo.
    const najstarsza = trybZebrane ? _najstarszaWCacheDlaTickera(mapa, ticker, 'Analizy') : '';
    const najnowsza  = trybZebrane ? _najnowszaWCacheDlaTickera(mapa, ticker, 'Analizy') : '';
    // Zasięg od podłogi źródła - fundusz mógł powstać później, niż sięga żądany zakres.
    const podloga = trybZebrane ? _podlogaZrodla(stan, _kluczProby('Analizy', ticker), zakres.start) : '';
    const wymaganyPoczatek = (podloga && podloga > zakres.start) ? podloga : zakres.start;
    const zasiegOK = !!najstarsza && najstarsza <= wymaganyPoczatek
      && !!najnowsza && (_numerDnia(zakres.end) - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI;
    const lukaInfo = zasiegOK ? _lukaWZakresieDlaTickeraSzczegoly(mapa, ticker, zakres.start, zakres.end) : null;
    let pokryty = zasiegOK && lukaInfo.luka <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES;

    if (zasiegOK && !pokryty) {
      Logger.log(ticker + ': pominięto reużycie mimo pokrytego zasięgu — przerwa '
        + lukaInfo.luka + ' dni w cache\'u między ' + lukaInfo.przed + ' a ' + lukaInfo.po
        + ' (próg ' + KOLEKTOR_MAX_LUKA_DNI_ZAKRES + ') — pobieram mimo pamięci prób.');
    }

    // Druga przesłanka: świeża próba o ten sam zakres - NAV bywa publikowany z opóźnieniem,
    // więc sam warunek świeżości potrafi nie przejść nigdy.
    if (!pokryty && trybZebrane && !_dziuraBlokujePamiecProb(zasiegOK, lukaInfo, stan, _kluczProby('Analizy', ticker))) {
      const proba = _probaZwalniaZPobrania(stan, _kluczProby('Analizy', ticker), zakres.start, zakres.end);
      if (proba.pokryty) {
        pominietePrzezProbe.push(ticker);
        pokryty = true;
      }
    }
    // „Od nowa": ticker pobrany już w dniu sesji idzie z cache'u.
    if (!pokryty && !trybZebrane && _pobranoWDniuSesji(stan, _kluczProby('Analizy', ticker), zakres.start, zakres.end)) {
      pominieteDzis.push(ticker);
      pokryty = true;
    }

    if (pokryty) {
      const daneTickera = {};
      let walutaZCache = null;
      // Jak w pozostałych kolektorach — daty z indeksu pokrycia zamiast skanu całej mapy.
      const wpisIdx = _wpisIndeksuCache(mapa, ticker);
      if (wpisIdx) _datyTickeraZIndeksu(wpisIdx).forEach(function(d) {
        const wpisCeny = mapa[ticker + '|' + d];
        daneTickera[d] = Number(wpisCeny.kurs);
        if (!walutaZCache) walutaZCache = wpisCeny.waluta;
      });
      cache[ticker] = daneTickera;
      if (walutaZCache) waluty[ticker] = walutaZCache;
      pominietoPokryte++;
      if (stan) stan.cachePominiete++;
      continue;
    }

    if (startTime && _budzetPrzekroczonyKolektor(startTime)) {
      Logger.log('Analizy.pl: budżet czasu — przerwano po ' + ti + ' z ' + tickery.length
        + ' tickerów; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }

    cache[ticker] = {};

    const url = 'https://www.analizy.pl/api/quotation/fio/'
      + encodeURIComponent(ticker.trim().toUpperCase());

    const response = _fetchZRetry(url);
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;
    _zapamietajProbe(stan, _kluczProby('Analizy', ticker), zakres.start, zakres.end, '', true);

    if (!response || response.getResponseCode() !== 200) {
      Logger.log('Analizy.pl: brak danych dla ' + ticker
        + ' (HTTP ' + (response ? response.getResponseCode() : 'brak odpowiedzi') + ').');
      continue;
    }

    let json;
    try {
      json = JSON.parse(response.getContentText());
    } catch (e) {
      Logger.log('Analizy.pl: nieprawidłowy JSON dla ' + ticker + ': ' + e.message);
      continue;
    }

    // series[0] = "Fundusz" (spójnie z getKursAnalizy); series[1] ("z dywidendą") celowo pomijamy.
    const price = (json && json.series && json.series[0]) ? json.series[0].price : null;
    const walutaApi = (json && json.currency) ? String(json.currency).trim().toUpperCase() : null;
    if (walutaApi) waluty[ticker] = walutaApi;

    if (!price || price.length === 0) {
      Logger.log('Analizy.pl: pusta seria wycen dla ' + ticker + '.');
      continue;
    }

    let rekordy = 0;
    price.forEach(function(p) {
      if (!p || p.date == null || p.value == null) return;
      cache[ticker][p.date] = Number(p.value);
      rekordy++;
      // Waluta z API (porównywana z wierszem w nadpiszCenyAnalizyWWynikach()); licznik nowych
      // wierszy zasila rezerwę czasu zapisu.
      const k = ticker + '|' + p.date;
      if (_czyWpisUzytkownika(mapa[k])) return;   // wpisów użytkownika nie ruszamy
      if (mapa[k] === undefined) _oczekujaceNoweWierszeCen++;
      mapa[k] = {
        kurs: Number(p.value),
        waluta: walutaApi || 'PLN',
        zrodlo: 'Analizy',
        jakosc: JAKOSC_WYSOKA
      };
    });
    // Próba zapamiętana dopiero tu, z realną podłogą - ścieżki błędu wyżej zapisują ją bez podłogi.
    const dniAnalizy = Object.keys(cache[ticker]).sort();
    _zapamietajProbe(stan, _kluczProby('Analizy', ticker), zakres.start, zakres.end,
      dniAnalizy.length ? dniAnalizy[0] : '', dniAnalizy.length === 0);

    Logger.log(ticker + ' [' + (waluty[ticker] || '?') + ']: pobrano ' + rekordy
      + ' wycen z Analizy.pl (zakres ' + price[0].date
      + ' → ' + price[price.length - 1].date + ').');
  }

  if (pominietoPokryte > 0) {
    Logger.log('Analizy.pl: pominięto ' + pominietoPokryte + ' z ' + tickery.length + ' tickerów — bez zapytania do sieci.');
  }
  _logPominietychProb('Analizy.pl', pominietePrzezProbe);
  _logPominietychDzis('Analizy.pl', pominieteDzis);

  // Zapis RAZ, na końcu całej funkcji (patrz komentarz nad nią) — warunek
  // "wykonano choć jedno zapytanie" (zapytania > 0), NIE "coś nowego dopisano".
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
  }
  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);

  return { cache: cache, waluty: waluty };
}

// Analogiczne do _cenaYahooZForwardFill — zwraca { cena, jakosc, dataZrodlowa } lub null.
function _cenaAnalizyZForwardFill(ceny, ticker, dzienStr) {
  const dzien = new Date(dzienStr);

  for (let i = 0; i <= 7; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    const klucz = _isoZDaty(d); // pure-JS, nie Utilities.formatDate — pętla per-wiersz

    const wpis = ceny[ticker + '|' + klucz];
    if (wpis !== undefined) {
      return {
        cena: wpis.kurs,
        jakosc: (i <= FORWARD_FILL_PROG_WYSOKA) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA,
        dataZrodlowa: klucz
      };
    }
  }

  return null;
}

// Nadpisuje komponent CENY dla wierszy funduszy (kurs waluty już ustawiony kursem NBP).
// `waluty` pochodzi z „Historia - ceny" (tam zapisana jest waluta z API); gdy nie zgadza się
// z walutą wiersza, wiersz jest pomijany zamiast ryzykować błędną wartość.
function nadpiszCenyAnalizyWWynikach(wyniki, ceny, waluty) {
  let nadpisane = 0;
  const niezgodne = {};

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];

    const dzienStr  = row[0];
    const ticker    = (row[2] || '').toString().trim().toUpperCase();
    const waluta    = (row[COL_WALUTA] || '').toString().trim().toUpperCase();
    const liczba    = Number(row[COL_LICZBA]) || 0;
    const kursZDnia = Number(row[COL_KURS_Z_DNIA]) || 0;

    if (ticker === 'GOTÓWKA') continue;
    if (!(typeof shouldTryAnalizy === 'function' && shouldTryAnalizy(ticker))) continue;
    if (liczba <= 0) continue;

    const wynik = _cenaAnalizyZForwardFill(ceny, ticker, dzienStr);
    if (wynik == null) continue;

    // Cena z Analizy.pl musi odpowiadać walucie wiersza, bo przeliczenie na PLN realizuje kursZDnia.
    // Log zbiorczy po pętli — patrz _zalogujIScalNiezgodnosci().
    const walutaApi = waluty[ticker];
    if (walutaApi && walutaApi !== waluta) {
      _dopiszNiezgodnoscWaluty(niezgodne, ticker, dzienStr, walutaApi, waluta);
      continue;
    }

    const cenaZDnia    = wynik.cena;
    const wartoscZDnia = _round2(liczba * cenaZDnia * kursZDnia);

    row[COL_CENA_Z_DNIA] = cenaZDnia;     // Cena z dnia
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;  // Wartość z dnia PLN
    row[COL_TEMP_CENA_JAKOSC] = wynik.jakosc;  // Jakość danych (komponent ceny)
    // Etykieta bez ".pl" — inaczej Arkusze Google zamieniają ją na automatyczny link.
    row[COL_TEMP_CENA_ZRODLO] = _zrodloZAdnotacja('Analizy'); // Źródło danych (komponent ceny)
    nadpisane++;
  }

  const pominieteWaluta = _zalogujIScalNiezgodnosci('Analizy', niezgodne);
  Logger.log('Analizy.pl: nadpisano ceny w ' + nadpisane + ' wierszach funduszy'
    + (pominieteWaluta > 0 ? ' (pominięto ' + pominieteWaluta + ' z powodu niezgodności waluty)' : '') + '.');
}

// ============================================================
// Historia - ceny — arkusz cen uzupełniających (ręczne + automat)
// ============================================================
// Wspólny arkusz na ręcznie wpisane ceny/korekty oraz notowania zebrane automatycznie. Kolumny:
// Ticker | Data | Kurs | Waluta | Źródło. Przy tym samym Ticker+Data wpis użytkownika ma pierwszeństwo (_czyWpisUzytkownika).

// Zwraca arkusz "Historia - ceny"; tworzy go z nagłówkiem, gdy nie istnieje
// (arkusz musi powstać w każdej kopii szablonu — stąd tworzenie w kodzie).
function _arkuszHistoriaCeny() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(shHistoriaCeny);
  if (!sh) {
    sh = ss.insertSheet(shHistoriaCeny);
    sh.getRange(1, 1, 1, 6).setValues([['Ticker', 'Data', 'Kurs', 'Waluta', 'Źródło', 'Jakość']]);
    sh.getRange('B:B').setNumberFormat('@'); // Data trzymana jako tekst YYYY-MM-DD
    sh.setFrozenRows(1);
    Logger.log('Utworzono arkusz ' + shHistoriaCeny + '.');
  } else if ((sh.getRange(1, 6).getValue() || '').toString().trim() !== 'Jakość') {
    // Dopisanie nagłówka F w arkuszach sprzed kolumny Jakość.
    sh.getRange(1, 6).setValue('Jakość');
  }
  return sh;
}

// Normalizuje wartość z kolumny Data (Date albo tekst) do 'YYYY-MM-DD' / ''.
function _dataDoISO(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return _isoZDaty(v);
  const s = String(v == null ? '' : v).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

// Wczytuje arkusz do map:
//   { ceny: { 'TICKER|YYYY-MM-DD': { kurs, zrodlo } }, waluty: { TICKER: 'PLN' } }
// Wpisu użytkownika nie nadpisuje wpis automatyczny o tym samym kluczu.
function wczytajCacheHistoriaCeny() {
  const sh = _arkuszHistoriaCeny();
  const ceny = {};
  const waluty = {};

  let pominiete = 0;
  let pominieteIZ = 0;
  // Surowe wiersze współdzielone z kolektorami — patrz _surowaHistoriaCeny(). Sam odczyt jest
  // wspólny, ale budowana niżej struktura i pierwszeństwo wpisów „Ręcznie" zostają bez zmian.
  _surowaHistoriaCeny(sh).forEach(function(r) {
    const ticker = (r[0] || '').toString().trim().toUpperCase();
    const dataStr = _dataDoISO(r[1]);
    const kurs = Number(r[2]);
    if (!ticker || !dataStr || isNaN(kurs)) {
      if ((r[0] || r[1] || r[2]) !== '') pominiete++;
      return;
    }
    const waluta = (r[3] || 'PLN').toString().trim().toUpperCase();
    const zrodlo = (r[4] || '').toString().trim() || 'Ręcznie';
    // Stare wpisy IZ (sprzed indeksacji) pomijamy — dzień bez świeżego wpisu zostanie wyceniony
    // po zindeksowanym nominale, zamiast dostać cenę policzoną z zamrożonego nominału.
    if (_czyPrzestarzalyWpisIZ(ticker, zrodlo)) { pominieteIZ++; return; }
    const klucz = ticker + '|' + dataStr;

    const istn = ceny[klucz];
    if (istn === undefined || !_czyWpisUzytkownika(istn)) {
      ceny[klucz] = { kurs: kurs, zrodlo: zrodlo };
    }
    if (!waluty[ticker] || _czyWpisUzytkownika({ zrodlo: zrodlo })) waluty[ticker] = waluta;
  });

  if (pominiete > 0) {
    Logger.log('Historia - ceny: pominięto ' + pominiete + ' wierszy o niepełnych/błędnych danych.');
  }
  if (pominieteIZ > 0) {
    Logger.log('Historia - ceny: pominięto ' + pominieteIZ + ' starych wpisów IZ (sprzed indeksacji) — zostaną nadpisane.');
  }
  return { ceny: ceny, waluty: waluty };
}

// ── Wspólna mapa „Historia - ceny" dla kolektorów ─────────────────────
// Wczytywana raz na przebieg i współdzielona; wpis ma też `jakosc`, bo kolektory przepisują
// mapę z powrotem do arkusza przez _zapiszHistoriaCeny().
let _mapaHistoriaCenyWspolna = null;

// ── Wspólny surowy odczyt zakładki ────────────────────────────────────
// Kolektory (_wczytajMapeHistoriaCeny) i wycena (wczytajCacheHistoriaCeny) budują różne mapy z jednego
// odczytu; po zapisie różnicowym jest uzupełniany w pamięci, po pełnym przepisaniu unieważniany.
let _surowaHistoriaCenyCache = null;

// Sumaryczny koszt FIZYCZNYCH odczytów „Historia - ceny" w przebiegu — do diagnostyki czasu.
let _diagOdczytyHistoriaCeny = { ile: 0, ms: 0 };

function _surowaHistoriaCeny(sh) {
  if (_surowaHistoriaCenyCache) return _surowaHistoriaCenyCache;
  const t0 = Date.now();
  const lastRow = sh.getLastRow();
  _surowaHistoriaCenyCache = (lastRow < 2) ? [] : sh.getRange(2, 1, lastRow - 1, 6).getValues();
  _diagOdczytyHistoriaCeny.ile++;
  _diagOdczytyHistoriaCeny.ms += Date.now() - t0;
  return _surowaHistoriaCenyCache;
}

// Wołane po pełnym przepisaniu „Historia - ceny" oraz na starcie przebiegu.
// Zerujemy też rezerwę na zapis cen: skoro mapy nie ma, to nic nie czeka na zapisanie,
// a kolejne wczytanie mapy ustawi rezerwę od nowa.
function _uniewaznijCacheHistoriaCeny() {
  _surowaHistoriaCenyCache = null;
  _mapaHistoriaCenyWspolna = null;
  _rezerwaZapisCenAktywnaMs = 0;
  _rezerwaZapisCenPelnaMs = 0;
  _rezerwaZapisCenPelnePrzepisanie = false;
  _oczekujaceNoweWierszeCen = 0;   // mapy nie ma, więc nic nie czeka na dopisanie
  _ukladHistoriaCeny = null;
  _ukladLiczbaKluczy = 0;
  _ukladObceWiersze = 0;
  _ukladDuplikaty = 0;
  _ukladPozaPorzadkiem = 0;
  _ukladOstatniWiersz = null;
}

function _wczytajMapeHistoriaCeny(sh) {
  if (_mapaHistoriaCenyWspolna) return _mapaHistoriaCenyWspolna;

  const mapa = {};
  // Model układu fizycznego arkusza: klucz → numer wiersza i treść, budowany z tego samego odczytu.
  const uklad = {};
  let obce = 0;          // wiersze bez poprawnego klucza — pełne przepisanie je usuwa
  let duplikaty = 0;     // ten sam klucz w dwóch wierszach — też tylko pełne przepisanie
  let pozaPorzadkiem = 0;
  let poprzedniT = '';
  let poprzedniaD = '';

  _surowaHistoriaCeny(sh).forEach(function(r, i) {
    const t = (r[0] || '').toString().trim().toUpperCase();
    const dataStr = _dataDoISO(r[1]);
    if (!t || !dataStr) { obce++; return; }
    const klucz = t + '|' + dataStr;
    const wpis = {
      kurs: r[2],
      waluta: (r[3] || 'PLN').toString().trim().toUpperCase(),
      zrodlo: (r[4] || '').toString().trim() || 'Ręcznie',
      jakosc: (r[5] || '').toString().trim()
    };
    mapa[klucz] = wpis;
    if (uklad[klucz] !== undefined) duplikaty++;
    // +2, bo surowy odczyt zaczyna się od wiersza 2 (wiersz 1 to nagłówek).
    uklad[klucz] = { w: i + 2, v: _wierszCen(klucz, wpis) };
    // Fragmentacja: ile wierszy łamie porządek (ticker, data). Rośnie przez doklejanie nowych
    // notowań na końcu i decyduje o tym, kiedy zrobić porządkujące pełne przepisanie.
    if (poprzedniT && (t < poprzedniT || (t === poprzedniT && dataStr < poprzedniaD))) pozaPorzadkiem++;
    poprzedniT = t;
    poprzedniaD = dataStr;
  });

  _mapaHistoriaCenyWspolna = mapa;
  _ukladHistoriaCeny = uklad;
  _ukladLiczbaKluczy = Object.keys(uklad).length;
  _ukladObceWiersze = obce;
  _ukladDuplikaty = duplikaty;
  _ukladPozaPorzadkiem = pozaPorzadkiem;
  _ukladOstatniWiersz = poprzedniT ? [poprzedniT, poprzedniaD] : null;
  _ustawRezerweZapisuCen();
  return mapa;
}

// Rozmiar rezerwy na zapis „Historia - ceny" wyliczony z bieżącego modelu układu arkusza.
// Pełne przepisanie wchodzi przy tych samych warunkach co w _zapiszHistoriaCeny(); warunku
// „z arkusza ubyło kluczy" nie da się tu przewidzieć, ale mapa w trakcie przebiegu tylko rośnie.
// W każdym innym przypadku zapis jest różnicowy, a jego rezerwa liczy się z liczby nowych wierszy.
function _ustawRezerweZapisuCen() {
  const pelnePrzepisanieCen = (_ukladObceWiersze > 0) || (_ukladDuplikaty > 0)
    || (_ukladPozaPorzadkiem > _ukladLiczbaKluczy * HISTORIA_CENY_PROG_UPORZADKOWANIA);
  _rezerwaZapisCenPelnePrzepisanie = pelnePrzepisanieCen;
  _rezerwaZapisCenPelnaMs = pelnePrzepisanieCen
    ? _szacowanyCzasZapisuCenMs(_ukladLiczbaKluczy)
    // Ścieżka różnicowa: wartość niezerowa tylko jako znacznik włączonej rezerwy; jej rozmiar
    // liczy _rezerwaZapisCenMs() z liczby dopisywanych wierszy.
    : HISTORIA_REZERWA_ZAPIS_CEN_MIN_MS;
  if (pelnePrzepisanieCen) {
    Logger.log('Historia - ceny: rezerwa czasu liczona dla PEŁNEGO przepisania ('
      + Math.round(_rezerwaZapisCenPelnaMs / 1000) + ' s) — zakładka wymaga uporządkowania.');
  }
}

// Wiersze „Historia - ceny" w postaci zapisywanej do arkusza, posortowane po tickerze i dacie.
function _wierszeDoZapisuCen(mapa) {
  const wiersze = Object.keys(mapa).map(function(k) {
    return _wierszCen(k, mapa[k]);
  });
  wiersze.sort(function(a, b) {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    return a[1] < b[1] ? -1 : (a[1] > b[1] ? 1 : 0);
  });
  return wiersze;
}

// Forward-fill po "Historia - ceny" (klucz TICKER|data). Zwraca { cena, jakosc, dataZrodlowa, zrodlo } lub null.
function _cenaHistoriaCenyZForwardFill(ceny, ticker, dzienStr) {
  const dzien = new Date(dzienStr);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    const iso = _isoZDaty(d);
    const wpis = ceny[ticker + '|' + iso];
    if (wpis !== undefined) {
      return {
        cena: wpis.kurs,
        jakosc: (i <= FORWARD_FILL_PROG_WYSOKA) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA,
        dataZrodlowa: iso,
        zrodlo: wpis.zrodlo
      };
    }
  }
  return null;
}

// Szybkie 'YYYY-MM-DD' bez Utilities.formatDate — ta pętla forward-fill wywoływana dla tysięcy wierszy, a formatDate jest wolne.
function _isoZDaty(d) {
  const m = d.getMonth() + 1;
  const dd = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd);
}

// Etykieta cen dnia zapisywanych przez łańcuch dzienny z „Arkusz techniczny". Wspólna dla wszystkich
// instrumentów, więc Catalyst i IZ wycena rozpoznaje po tickerze, a nie po etykiecie.
const HISTORIA_CENY_ZRODLO_DZIENNE = 'Notowania dzienne z Arkusza technicznego';

// Etykiety źródeł, które zapisują kolektory (także historyczna 'Catalyst'). Wpis z każdą inną
// etykietą albo bez niej to cena użytkownika: kolektory jej nie nadpisują, a wycena daje jej pierwszeństwo.
const HISTORIA_CENY_ZRODLA_AUTOMATYCZNE = [
  'NBP', 'Yahoo', 'Analizy', 'BiznesRadar', 'FT Markets', 'Catalyst',
  'BiznesRadar Catalyst', 'Stockwatch Catalyst', 'BiznesRadar IZ', 'Stockwatch IZ',
  'Stockwatch', HISTORIA_CENY_ZRODLO_DZIENNE
];

function _czyWpisUzytkownika(wpis) {
  return !!wpis && HISTORIA_CENY_ZRODLA_AUTOMATYCZNE.indexOf(String(wpis.zrodlo || '').trim()) === -1;
}

// Czy wpis pochodzi z kolektora obligacji Catalyst (akceptuje starą etykietę 'Catalyst' bez migracji).
// Etykiety IZ zapisuje ten sam kolektor — mają korzystać z tego samego, szerszego forward-fillu.
function _czyZrodloCatalyst(zrodlo) {
  return zrodlo === 'Catalyst' || zrodlo === 'BiznesRadar Catalyst' || zrodlo === 'Stockwatch Catalyst'
      || _czyZrodloIZ(zrodlo);
}

// Etykiety wpisów IZ: cena czysta znormalizowana do 1000 zł nominału (indeksację i odsetki
// dokłada dopiero nadpiszCenyZHistoriaCenyWWynikach()), w odróżnieniu od etykiet Catalyst, gdzie kurs jest już w złotych.
function _czyZrodloIZ(zrodlo) {
  return zrodlo === 'Stockwatch IZ' || zrodlo === 'BiznesRadar IZ';
}

// Wpis IZ zapisany PRZED wdrożeniem indeksacji (etykieta Catalyst = kurs × zamrożony nominał
// z "Transakcje") ma inną semantykę niż dzisiejsza — ignorujemy go i nadpisujemy przy pobraniu.
function _czyPrzestarzalyWpisIZ(ticker, zrodlo) {
  if (!/^IZ\d{4}$/.test(ticker)) return false;
  if (typeof czyZnanaSeriaIZ !== 'function' || !czyZnanaSeriaIZ(ticker)) return false;
  return zrodlo === 'Catalyst' || zrodlo === 'Stockwatch Catalyst' || zrodlo === 'BiznesRadar Catalyst';
}

// Czy cache ma już choć jeden wpis tej serii o dzisiejszej semantyce (cena czysta na 1000 zł).
function _maWpisIZwCache(mapa, ticker) {
  const prefiks = ticker + '|';
  const klucze = Object.keys(mapa);
  for (let i = 0; i < klucze.length; i++) {
    if (klucze[i].indexOf(prefiks) !== 0) continue;
    if (_czyZrodloIZ(mapa[klucze[i]].zrodlo)) return true;
  }
  return false;
}

// Forward-fill dla Catalyst — szerszy niż standardowy: z późniejszym notowaniem w horyzoncie
// CATALYST_FILL_BRACKET_DNI, bez niego węższe okno CATALYST_FILL_MAX_DNI (nie ciągnąć "ceny przed wykupem").
function _cenaCatalystZForwardFill(ceny, ticker, dzienStr) {
  const dzien = new Date(dzienStr);

  // Najbliższe wcześniejsze notowanie (do 60 dni wstecz).
  let przesuniecie = -1;
  for (let i = 0; i <= CATALYST_FILL_BRACKET_DNI; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() - i);
    if (ceny[ticker + '|' + _isoZDaty(d)] !== undefined) { przesuniecie = i; break; }
  }
  if (przesuniecie < 0) return null;

  // Czy istnieje późniejsze notowanie w horyzoncie 60 dni?
  let maPozniejsze = false;
  for (let i = 1; i <= CATALYST_FILL_BRACKET_DNI; i++) {
    const d = new Date(dzien);
    d.setDate(d.getDate() + i);
    if (ceny[ticker + '|' + _isoZDaty(d)] !== undefined) { maPozniejsze = true; break; }
  }

  if (!maPozniejsze && przesuniecie > CATALYST_FILL_MAX_DNI) return null;

  const dZrodlo = new Date(dzien);
  dZrodlo.setDate(dZrodlo.getDate() - przesuniecie);
  const iso = _isoZDaty(dZrodlo);
  const wpis = ceny[ticker + '|' + iso];

  // Funkcję wołamy tylko dla tickerów Catalyst, więc cena dnia to tu też kurs Catalyst.
  const jakosc = (_czyZrodloCatalyst(wpis.zrodlo) || wpis.zrodlo === HISTORIA_CENY_ZRODLO_DZIENNE)
    ? JAKOSC_PRZYBLIZONA
    : ((przesuniecie <= FORWARD_FILL_PROG_WYSOKA) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA);

  return { cena: wpis.kurs, jakosc: jakosc, dataZrodlowa: iso, zrodlo: wpis.zrodlo };
}

// Nadpisuje komponent CENY dla każdego wiersza z wpisem w "Historia - ceny" (po forward-fill).
// `korektaSplitow` (opcjonalny) - obiekt z _korektaSplitow(); bez niego ceny bez korekty.
function nadpiszCenyZHistoriaCenyWWynikach(wyniki, ceny, waluty, korektaSplitow) {
  let nadpisane = 0;
  const niezgodne = {};

  // Zbiór tickerów faktycznie obecnych w arkuszu — ogranicza pętlę do tickerów z wpisami w cache.
  const tickeryWCache = new Set();
  const tickeryCatalyst = new Set(); // tickery, których wpisy pochodzą z Catalyst
  const tickeryDzienne = new Set();  // tickery z cenami dnia - Catalyst/IZ rozpoznajemy u nich po tickerze
  Object.keys(ceny).forEach(function(k) {
    const p = k.lastIndexOf('|');
    if (p <= 0) return;
    const t = k.slice(0, p);
    tickeryWCache.add(t);
    if (_czyZrodloCatalyst(ceny[k].zrodlo)) tickeryCatalyst.add(t);
    if (ceny[k].zrodlo === HISTORIA_CENY_ZRODLO_DZIENNE) tickeryDzienne.add(t);
  });
  const catalystPoTickerze = {};   // ticker|klasa -> bool, liczone raz na parę
  if (tickeryWCache.size === 0) {
    Logger.log('Historia - ceny: brak wpisów — pomijam nadpisywanie.');
    return;
  }

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    const dzienStr  = row[0];
    const ticker    = (row[2] || '').toString().trim().toUpperCase();
    const klasa     = (row[COL_KLASA] || '').toString().trim();
    const waluta    = (row[COL_WALUTA] || '').toString().trim().toUpperCase();
    const liczba    = Number(row[COL_LICZBA]) || 0;
    const kursZDnia = Number(row[COL_KURS_Z_DNIA]) || 0;

    if (ticker === 'GOTÓWKA') continue;
    // Klasa "Waluty" ma cenę ≡ 1 — bez wykluczenia ten pass podwoiłby przeliczenie walutowe.
    if (klasa === kl_Waluty) continue;
    if (!tickeryWCache.has(ticker)) continue;
    if (liczba <= 0) continue;

    // Catalyst ma własną, szerszą regułę forward-fill (cena czysta = zawsze Przybliżona).
    let catalyst = tickeryCatalyst.has(ticker);
    if (!catalyst && tickeryDzienne.has(ticker)) {
      const kp = ticker + '|' + klasa;
      if (catalystPoTickerze[kp] === undefined) {
        catalystPoTickerze[kp] = _zrodlaDlaTickera(ticker, klasa)[0] === 'Catalyst';
      }
      catalyst = catalystPoTickerze[kp];
    }
    const wynik = catalyst
      ? _cenaCatalystZForwardFill(ceny, ticker, dzienStr)
      : _cenaHistoriaCenyZForwardFill(ceny, ticker, dzienStr);
    if (wynik == null) continue;

    // Log zbiorczy po pętli — patrz _zalogujIScalNiezgodnosci().
    const walutaWpisu = waluty[ticker];
    if (walutaWpisu && walutaWpisu !== waluta) {
      _dopiszNiezgodnoscWaluty(niezgodne, ticker, dzienStr, walutaWpisu, waluta);
      continue;
    }

    let cenaZDnia = wynik.cena;
    let jakoscZDnia = wynik.jakosc;

    // Obligacje IZ: cache trzyma cenę czystą na 1000 zł nominału - tu dochodzi indeksacja i odsetki;
    // dzień z realnym notowaniem dostaje jakość Wysoka. Cena dnia serii IZ ma tę samą semantykę.
    const wpisIZ = _czyZrodloIZ(wynik.zrodlo) || (wynik.zrodlo === HISTORIA_CENY_ZRODLO_DZIENNE
      && typeof czyTickerIZ === 'function' && czyTickerIZ(ticker, klasa));
    if (wpisIZ && typeof wartoscIZNaDzien === 'function') {
      const wartoscIZ = wartoscIZNaDzien(ticker, dzienStr, wynik.cena);
      if (wartoscIZ !== null) {
        cenaZDnia = wartoscIZ;
        jakoscZDnia = (wynik.dataZrodlowa === dzienStr) ? JAKOSC_WYSOKA : JAKOSC_PRZYBLIZONA;
      }
    } else if (korektaSplitow && korektaSplitow.tickery.has(ticker)) {
      cenaZDnia *= korektaSplitow.mnoznik(_kluczSeriiSzac(row[COL_KONTO], ticker, klasa, waluta), ticker,
        wynik.zrodlo, wynik.dataZrodlowa, dzienStr);
    }

    const wartoscZDnia = _round2(liczba * cenaZDnia * kursZDnia);

    row[COL_CENA_Z_DNIA] = cenaZDnia;
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;
    row[COL_TEMP_CENA_JAKOSC] = jakoscZDnia;
    row[COL_TEMP_CENA_ZRODLO] = _zrodloZAdnotacja(wynik.zrodlo);
    nadpisane++;
  }

  const pominieteWaluta = _zalogujIScalNiezgodnosci('Historia - ceny', niezgodne);
  Logger.log('Historia - ceny: nadpisano ceny w ' + nadpisane + ' wierszach'
    + (pominieteWaluta > 0 ? ' (pominięto ' + pominieteWaluta + ' — niezgodność waluty)' : '') + '.');
}

// ============================================================
// Akcje polskie / NewConnect z BiznesRadar (inline)
// ============================================================
// Pobiera historię notowań (tabela OHLC, Zamknięcie = cena PLN) do "Historia - ceny" (Źródło 'BiznesRadar',
// Jakość Wysoka); na wiersze nakłada je nadpiszCenyZHistoriaCenyWWynikach(). Grupowanie po gołym tickerze (WSE:LEG i LEG = jeden
// fetch). Poza trybem „od nowa" pomija spółki pokryte (zasięg, świeżość, brak dziur) albo z niedawną próbą.
function pobierzCenyAkcjiPLzBiznesRadar(kandydaci, startTime, dataEnd, stan, trybZebrane) {
  const props = PropertiesService.getScriptProperties();
  const dataEndNum = _numerDnia(_isoZDaty(dataEnd));

  // 1. Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA'.
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  // 2. Kandydaci tego źródła, grupowani po GOŁYM tickerze: WSE:LEG i LEG to jeden fetch.
  const doPobrania = {}; // GOŁY -> { formy:Set<forma z Transakcje>, dolnaData:'YYYY-MM-DD' }
  _kandydaciDlaZrodla(kandydaci, 'AkcjePL', mapa, stan).forEach(function(k) {
    const forma = k.ticker;
    const dwukropek = forma.indexOf(':');
    const goly = dwukropek !== -1 ? forma.slice(dwukropek + 1) : forma;
    if (!goly) return;

    if (!doPobrania[goly]) doPobrania[goly] = { formy: new Set(), dolnaData: k.dolnaData };
    doPobrania[goly].formy.add(forma);
    if (k.dolnaData < doPobrania[goly].dolnaData) doPobrania[goly].dolnaData = k.dolnaData;
  });
  const golyTickery = Object.keys(doPobrania);
  if (golyTickery.length === 0) return;

  let pobranoSpolek = 0, dopisano = 0, pominietoPokryte = 0, zapytania = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": tickery pobrane już w dniu sesji

  for (let gi = 0; gi < golyTickery.length; gi++) {
    if (_brakCzasuNaKrok(startTime, 'AkcjePL')) {
      Logger.log('Akcje PL (BiznesRadar): budżet czasu — przerwano po ' + pobranoSpolek
        + ' spółkach; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }
    if (props.getProperty('br_status') === '0') {
      Logger.log('Akcje PL (BiznesRadar): BiznesRadar niedostępny (bezpiecznik) — przerywam; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }


    const goly = golyTickery[gi];
    const dolnaDataStr = doPobrania[goly].dolnaData;
    const formy = Array.from(doPobrania[goly].formy);

    // Pomiń, jeśli którakolwiek forma tickera ma już wpisy 'BiznesRadar' pokryte i świeże — tylko w trybie "zebrane".
    let pokryty = false;
    if (trybZebrane) {
      for (let fi = 0; fi < formy.length; fi++) {
        const najstarsza = _najstarszaWCacheDlaTickera(mapa, formy[fi], 'BiznesRadar');
        // Zasięg od podłogi źródła (BiznesRadar nie ma notowań sprzed debiutu); klucz próby to goły
        // ticker, tak jak zapisuje go _zapamietajProbe() niżej.
        const podloga = _podlogaZrodla(stan, _kluczProby('AkcjePL', goly), dolnaDataStr);
        const wymaganyPoczatek = (podloga && podloga > dolnaDataStr) ? podloga : dolnaDataStr;
        if (!najstarsza || najstarsza > wymaganyPoczatek) continue;
        const najnowsza = _najnowszaWCacheDlaTickera(mapa, formy[fi], 'BiznesRadar');
        if (najnowsza && (dataEndNum - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI
            && _najwiekszaLukaWCacheDlaTickera(mapa, formy[fi]) <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES) {
          pokryty = true; break;
        }
      }
      // Druga przesłanka: świeża próba - spółka notowana rzadko nigdy nie przejdzie warunku świeżości.
      if (!pokryty) {
        const proba = _probaZwalniaZPobrania(stan, _kluczProby('AkcjePL', goly), dolnaDataStr, _formatDate(dataEnd));
        if (proba.pokryty) {
          pominietePrzezProbe.push(goly);
          pokryty = true;
        }
      }
    }
    // „Od nowa": spółka pobrana już w dniu sesji idzie z cache'u.
    if (!pokryty && !trybZebrane
        && _pobranoWDniuSesji(stan, _kluczProby('AkcjePL', goly), dolnaDataStr, _formatDate(dataEnd))) {
      pominieteDzis.push(goly);
      pokryty = true;
    }
    if (pokryty) { pominietoPokryte++; if (stan) stan.cachePominiete++; continue; }
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;

    // Pobierz strony wstecz do dolnaDataStr.
    const notowania = {}; // 'YYYY-MM-DD' -> cena PLN
    let strona = 1, maxStrona = AKCJE_MAX_STRON, brak404 = false;
    while (strona <= maxStrona) {
      if (strona > AKCJE_MAX_STRON) break;
      if (_budzetPrzekroczonyKolektor(startTime)) { _oznaczUciecieKolektora(stan); break; }
      if (props.getProperty('br_status') === '0') { _oznaczUciecieKolektora(stan); break; }

      const url = 'https://www.biznesradar.pl/notowania-historyczne/'
        + encodeURIComponent(goly) + (strona > 1 ? ',' + strona : '');
      const wynik = _pobierzStroneCatalyst(url, goly);

      if (wynik.notFound) { brak404 = true; break; }   // powód doklejony do jednej linii niżej
      if (!wynik.ok) { _tfiZlicznBlad(props); break; }
      if (wynik.maxStrona) maxStrona = wynik.maxStrona;

      let najstarszaNaStronie = '';
      wynik.rows.forEach(function(w) {
        najstarszaNaStronie = w.data;            // wiersze malejąco → ostatni = najstarszy
        if (notowania[w.data] === undefined) notowania[w.data] = w.kursProc; // dla akcji: cena PLN
      });
      strona++;

      if (wynik.rows.length === 0) break;
      if (najstarszaNaStronie && najstarszaNaStronie <= dolnaDataStr) break;
    }

    const daty = Object.keys(notowania).sort();
    _zacznijKrokKolektora('AkcjePL');
    // Próba zapamiętana niezależnie od wyniku - pusta odpowiedź też jest informacją.
    _zapamietajProbe(stan, _kluczProby('AkcjePL', goly), dolnaDataStr, _formatDate(dataEnd),
      daty.length ? daty[0] : '', daty.length === 0);
    if (daty.length === 0) {
      Logger.log('Akcje PL (BiznesRadar): brak notowań BiznesRadar dla ' + goly
        + (brak404 ? ' (HTTP 404).' : '.'));
      continue;
    }
    pobranoSpolek++;

    // Wpisz pod KAŻDĄ formą tickera z historii; wpisów użytkownika nie ruszamy.
    formy.forEach(function(forma) {
      daty.forEach(function(d) {
        const k = forma + '|' + d;
        if (_czyWpisUzytkownika(mapa[k])) return;
        if (mapa[k] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
        mapa[k] = { kurs: notowania[d], waluta: 'PLN', zrodlo: 'BiznesRadar', jakosc: JAKOSC_WYSOKA };
      });
    });
  }

  // Warunek zapisu: "zapytania > 0", nie "coś nowego dopisano" — żeby "od nowa" mogło uzupełnić Jakość na starych wierszach.
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
    Logger.log('Akcje PL (BiznesRadar): dopisano ' + dopisano + ' notowań dla '
      + pobranoSpolek + ' spółek do "' + shHistoriaCeny + '"'
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  } else {
    Logger.log('Akcje PL (BiznesRadar): nic nowego do dopisania'
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  }
  _logPominietychProb('Akcje PL (BiznesRadar)', pominietePrzezProbe);
  _logPominietychDzis('Akcje PL (BiznesRadar)', pominieteDzis);
  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
}

// ============================================================
// Obligacje Catalyst: stockwatch.pl + fallback BiznesRadar (inline)
// ============================================================
// Obligacje korporacyjne/skarbowe polskie (nie detaliczne) bez ceny: (1) stockwatch.pl - jedno zapytanie,
// cała historia cen czystych (% nominału), zapis Nominalna×value/100, Źródło 'Stockwatch Catalyst';
// (2) gdy stockwatch nic nie zwróci - scraping BiznesRadar, Źródło 'BiznesRadar Catalyst'. Jakość zawsze
// Przybliżona (cena czysta); stockwatch ma własny licznik awarii (STOCKWATCH_MAX_AWARII).
const STOCKWATCH_MAX_AWARII = 3;

// Pobiera z stockwatch.pl całą dostępną historię cen czystych (% nominału) dla
// jednej obligacji. Zwraca { notowania: {'YYYY-MM-DD': procent} } (pusto, gdy
// brak/404) lub { blad: true } przy błędzie sieci/HTTP/parsowania.
function _pobierzHistorieStockwatchCatalyst(ticker) {
  const url = 'https://beta-qt.stockwatch.pl/trendingviewlight/quotesLines?Symbol='
    + encodeURIComponent(ticker) + '&Resolution=D&From=0&To=' + Math.floor(Date.now() / 1000);
  let resp;
  try {
    resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  } catch (e) {
    Logger.log('Obligacje Catalyst (stockwatch): błąd sieci dla ' + ticker + ': ' + e);
    return { blad: true };
  }
  const kod = resp.getResponseCode();
  if (kod === 404) return { notowania: {} };
  if (kod !== 200) {
    Logger.log('Obligacje Catalyst (stockwatch): HTTP ' + kod + ' dla ' + ticker + '.');
    return { blad: true };
  }
  let json;
  try { json = JSON.parse(resp.getContentText()); } catch (e) { return { blad: true }; }
  const lista = (json && json.Quotes) || [];
  const notowania = {};
  lista.forEach(function(q) {
    if (q && typeof q.time === 'string' && typeof q.value === 'number') notowania[q.time] = q.value;
  });
  return { notowania: notowania };
}

function pobierzCenyObligacjiCatalystInline(kandydaci, startTime, dataEnd, stan, trybZebrane) {
  const props = PropertiesService.getScriptProperties();
  const dataEndNum = _numerDnia(_isoZDaty(dataEnd));

  // 1. Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA'. Wczytana przed filtrowaniem
  //    kandydatów, bo odwrót po nieudanej próbie innego źródła sprawdza pokrycie w tej mapie.
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  // 2. Kandydaci tego źródła (obligacje Catalyst; detaliczne mają wycenę liczoną lokalnie).
  const doPobrania = {}; // TICKER -> { dolnaData:'YYYY-MM-DD' }
  _kandydaciDlaZrodla(kandydaci, 'Catalyst', mapa, stan).forEach(function(k) {
    doPobrania[k.ticker] = { dolnaData: k.dolnaData };
  });
  const tickery = Object.keys(doPobrania);
  if (tickery.length === 0) return;

  // 3. Nominalna na ticker — z "Transakcje" (kol. L), wczytanych raz na przebieg (stan.transakcje).
  let wierszeTr = stan && stan.transakcje;
  if (!wierszeTr) {
    const shTr = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(shTransakcje);
    wierszeTr = shTr ? removeEmptyLines(shTr.getRange('A2:M').getValues()) : [];
  }
  const nominaly = {};
  wierszeTr.forEach(function(r) {
    const t = (r[2] || '').toString().trim().toUpperCase();
    if (!doPobrania[t] || nominaly[t]) return;
    const nom = Number(r[11]);
    if (!isNaN(nom) && nom > 1) nominaly[t] = nom;
  });

  let pobranoSW = 0, pobranoBR = 0, dopisano = 0, brakNominalu = 0, pominietoPokryte = 0, zapytania = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": tickery pobrane już w dniu sesji
  let awarieStockwatch = 0;

  for (let ti = 0; ti < tickery.length; ti++) {
    if (_brakCzasuNaKrok(startTime, 'Catalyst')) {
      Logger.log('Obligacje Catalyst (inline): budżet czasu — przerwano po '
        + (pobranoSW + pobranoBR) + ' obligacjach; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }

    const ticker = tickery[ti];
    // Seria IZ: cena czysta odnoszona do nominału 1000 zł (indeksację i odsetki dokłada nadpiszCenyZHistoriaCenyWWynikach()),
    // więc nominał z "Transakcje" nie jest potrzebny.
    const seriaIZ = /^IZ\d{4}$/.test(ticker) && typeof parametrySeriiIZ === 'function'
      && !!parametrySeriiIZ(ticker);
    const nominal = seriaIZ ? IZ_NOMINAL : nominaly[ticker];
    if (!nominal) { brakNominalu++; continue; }
    const dolnaDataStr = doPobrania[ticker].dolnaData;

    // Seria IZ bez żadnego wpisu z etykietą IZ ma w cache wpisy o starej semantyce - pobieramy ponownie.
    const wymagaMigracjiIZ = seriaIZ && !_maWpisIZwCache(mapa, ticker);
    if (wymagaMigracjiIZ) {
      Logger.log('Obligacje IZ: ' + ticker + ' — brak wpisów z indeksacją, pobieram historię ponownie.');
    }

    // Już pokryte DOWOLNYM źródłem (bez filtra), wstecz do pierwszej transakcji, świeże i bez dziury.
    if (trybZebrane && !wymagaMigracjiIZ) {
      const najstarsza = _najstarszaWCacheDlaTickera(mapa, ticker);
      const najnowsza   = _najnowszaWCacheDlaTickera(mapa, ticker);
      // Zasięg od podłogi źródła - obligacja mogła trafić na Catalyst później niż pierwsza transakcja.
      const podloga = _podlogaZrodla(stan, _kluczProby('Catalyst', ticker), dolnaDataStr);
      const wymaganyPoczatek = (podloga && podloga > dolnaDataStr) ? podloga : dolnaDataStr;
      if (najstarsza && najstarsza <= wymaganyPoczatek && najnowsza
          && (dataEndNum - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI
          && _najwiekszaLukaWCacheDlaTickera(mapa, ticker) <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES) {
        pominietoPokryte++;
        if (stan) stan.cachePominiete++;
        continue;
      }
      // Druga przesłanka: świeża próba - obligacja potrafi nie mieć transakcji tygodniami, więc
      // warunku świeżości nie spełni nigdy.
      const proba = _probaZwalniaZPobrania(stan, _kluczProby('Catalyst', ticker), dolnaDataStr, _formatDate(dataEnd));
      if (proba.pokryty) {
        pominietePrzezProbe.push(ticker);
        pominietoPokryte++;
        if (stan) stan.cachePominiete++;
        continue;
      }
    }
    // „Od nowa": obligacja pobrana już w dniu sesji idzie z cache'u.
    if (!trybZebrane && !wymagaMigracjiIZ
        && _pobranoWDniuSesji(stan, _kluczProby('Catalyst', ticker), dolnaDataStr, _formatDate(dataEnd))) {
      pominieteDzis.push(ticker);
      pominietoPokryte++;
      if (stan) stan.cachePominiete++;
      continue;
    }
    _zacznijKrokKolektora('Catalyst');
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;
    // Próba zapamiętana od razu; ścieżki sukcesu niżej dopiszą jeszcze podłogę.
    _zapamietajProbe(stan, _kluczProby('Catalyst', ticker), dolnaDataStr, _formatDate(dataEnd), '', true);

    // 3a. Stockwatch — jedno zapytanie, cała historia.
    let pokrytePrzezStockwatch = false;
    if (awarieStockwatch < STOCKWATCH_MAX_AWARII) {
      const wynikSW = _pobierzHistorieStockwatchCatalyst(ticker);
      if (wynikSW.blad) {
        awarieStockwatch++;
      } else {
        const daty = Object.keys(wynikSW.notowania);
        if (daty.length > 0) {
          pobranoSW++;
          pokrytePrzezStockwatch = true;
          daty.forEach(function(d) {
            const k = ticker + '|' + d;
            if (_czyWpisUzytkownika(mapa[k])) return;
            const kursPLN = Math.round(nominal * wynikSW.notowania[d] / 100 * 100) / 100;
            if (mapa[k] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
            // Przybliżona zawsze — cena czysta obligacji to z definicji przybliżenie. Dla IZ jakość
            // ustala dopiero nadpiszCenyZHistoriaCenyWWynikach(), bo tam dochodzi dokładny nominał i dokładne odsetki.
            mapa[k] = {
              kurs: kursPLN,
              waluta: 'PLN',
              zrodlo: seriaIZ ? 'Stockwatch IZ' : 'Stockwatch Catalyst',
              jakosc: JAKOSC_PRZYBLIZONA
            };
          });
          // Podłoga źródła = najstarsze notowanie, jakie stockwatch w ogóle ma.
          _zapamietajProbe(stan, _kluczProby('Catalyst', ticker), dolnaDataStr, _formatDate(dataEnd),
            daty.sort()[0], false);
        }
      }
    }
    if (pokrytePrzezStockwatch) continue;

    // 3b. Fallback BiznesRadar.
    if (props.getProperty('br_status') === '0') continue;

    const notowania = {};
    let strona = 1, maxStrona = CATALYST_MAX_STRON;
    while (strona <= maxStrona) {
      if (strona > CATALYST_MAX_STRON) break;
      if (_budzetPrzekroczonyKolektor(startTime)) { _oznaczUciecieKolektora(stan); break; }
      if (props.getProperty('br_status') === '0') break;

      const url = 'https://www.biznesradar.pl/notowania-historyczne/'
        + encodeURIComponent(ticker) + (strona > 1 ? ',' + strona : '');
      const wynikBR = _pobierzStroneCatalyst(url, ticker);

      if (wynikBR.notFound) { Logger.log('Obligacje Catalyst (BiznesRadar fallback): HTTP 404 dla ' + ticker + ' — pomijam.'); break; }
      if (!wynikBR.ok) { _tfiZlicznBlad(props); break; }
      if (wynikBR.maxStrona) maxStrona = wynikBR.maxStrona;

      let najstarszaNaStronie = '';
      wynikBR.rows.forEach(function(w) {
        najstarszaNaStronie = w.data;
        if (notowania[w.data] === undefined) notowania[w.data] = w.kursProc;
      });
      strona++;

      if (wynikBR.rows.length === 0) break;
      if (najstarszaNaStronie && najstarszaNaStronie <= dolnaDataStr) break;
    }

    const datyBR = Object.keys(notowania);
    if (datyBR.length === 0) continue;
    pobranoBR++;
    // Udane pobranie z fallbacku kasuje zapisany wcześniej licznik nieudanych prób i utrwala podłogę.
    _zapamietajProbe(stan, _kluczProby('Catalyst', ticker), dolnaDataStr, _formatDate(dataEnd),
      datyBR.sort()[0], false);

    datyBR.forEach(function(d) {
      const k = ticker + '|' + d;
      if (_czyWpisUzytkownika(mapa[k])) return;
      const kursPLN = Math.round(nominal * notowania[d] / 100 * 100) / 100;
      if (mapa[k] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
      mapa[k] = {
        kurs: kursPLN,
        waluta: 'PLN',
        zrodlo: seriaIZ ? 'BiznesRadar IZ' : 'BiznesRadar Catalyst',
        jakosc: JAKOSC_PRZYBLIZONA
      };
    });
  }

  // Warunek zapisu: wykonano choć jedno zapytanie (zapytania > 0), nie
  // "coś nowego dopisano" — inaczej "od nowa" na już pokrytych danych nic by nie zapisało.
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
    Logger.log('Obligacje Catalyst (inline): dopisano ' + dopisano + ' notowań — stockwatch: '
      + pobranoSW + ', BiznesRadar (fallback): ' + pobranoBR + ' obligacji do "' + shHistoriaCeny + '"'
      + (brakNominalu > 0 ? '; ' + brakNominalu + ' bez Nominalnej — pominięto' : '')
      + (pominietoPokryte > 0 ? '; pominięto bez zapytania: ' + pominietoPokryte + ' (BiznesRadar)' : '') + '.');
  } else {
    Logger.log('Obligacje Catalyst (inline): nic nowego do dopisania'
      + (brakNominalu > 0 ? ' (' + brakNominalu + ' bez Nominalnej)' : '')
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  }
  _logPominietychProb('Obligacje Catalyst (inline)', pominietePrzezProbe);
  _logPominietychDzis('Obligacje Catalyst (inline)', pominieteDzis);
  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
}

// ============================================================
// Obligacje IZ bez ceny rynkowej: wycena po zindeksowanym nominale
// ============================================================
// Uruchamiany po nałożeniu cen z „Historia - ceny", a przed interpolacją, żeby dzień bez
// notowania dostał wartość liczoną z danych MF zamiast zgadywanej. Wartość = 1000 zł × współczynnik
// indeksacji + narosłe odsetki, czyli kurs czysty przyjęty na 100%; stąd jakość Szacunkowa.
function wycenObligacjeIZBezCeny(wyniki) {
  if (typeof czyTickerIZ !== 'function' || typeof wartoscIZNaDzien !== 'function') return;

  let wycenione = 0;
  const naSerie = {};

  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    if (row[COL_TEMP_CENA_JAKOSC] !== JAKOSC_BRAK) continue;   // cena z realnego źródła ma pierwszeństwo
    const liczba = Number(row[COL_LICZBA]) || 0;
    if (liczba <= 0) continue;

    const ticker = (row[COL_TICKER] || '').toString().trim().toUpperCase();
    const klasa = (row[COL_KLASA] || '').toString().trim();
    if (!czyTickerIZ(ticker, klasa)) continue;
    if ((row[COL_WALUTA] || '').toString().trim().toUpperCase() !== 'PLN') continue;

    const wartoscJednej = wartoscIZNaDzien(ticker, row[COL_DATA], null);
    if (wartoscJednej === null) continue;

    const kursZDnia = Number(row[COL_KURS_Z_DNIA]) || 1;
    row[COL_CENA_Z_DNIA] = wartoscJednej;
    row[COL_WARTOSC_Z_DNIA] = _round2(liczba * wartoscJednej * kursZDnia);
    row[COL_TEMP_CENA_JAKOSC] = JAKOSC_SZACUNKOWA;
    row[COL_TEMP_CENA_ZRODLO] = 'Obligacje IZ';
    wycenione++;
    naSerie[ticker] = (naSerie[ticker] || 0) + 1;
  }

  if (wycenione > 0) {
    const opis = Object.keys(naSerie).map(function(t) { return t + ': ' + naSerie[t]; }).join(', ');
    Logger.log('Obligacje IZ: wyceniono po zindeksowanym nominale ' + wycenione
      + ' wierszy (' + opis + ').');
  }
}

// ============================================================
// Zagraniczne tickery bez pokrycia Yahoo: FT Markets (inline)
// ============================================================
// Dla tickerów "GIEŁDA:SYMBOL" bez ceny z Yahoo, gdy giełda jest w FT_KOD_GIELDY_MAP: rozwiązanie na
// wewnętrzny xid FT, potem jedno zapytanie zwraca całą historię (GBP jako GBX/100). Sprawdzenie
// "już pokryte" aktywne wyłącznie w trybie "zebrane". Własny licznik awarii (FT_MAX_AWARII).
const FT_MAX_AWARII = 3;
const FT_NO_RESULTS = 'There were no results found for';

// Wyciąga wewnętrzny xid FT, próbując tę samą drabinkę co getKursFT(). Zwraca { xid, serwisOdpowiadal,
// walutaFT, poczatekNotowan, paywall }. `serwisOdpowiadal` odróżnia niedostępne FT (wyjątek lub HTTP ≠ 200
// na każdej próbie) od FT, które nie zna symbolu - tylko to pierwsze liczy się jako awaria. `walutaFT` to
// waluta notowań znalezionej strony, `poczatekNotowan` - data debiutu instrumentu (RRRR-MM-DD albo '').
// `paywall`: FT udostępnia historię notowań akcji tylko subskrybentom - tej blokady nie omijamy.
function _ftPobierzXid(exchangeCode, symbol, walutaFT) {
  const kodGieldyFT = FT_KOD_GIELDY_MAP.hasOwnProperty(exchangeCode)
    ? FT_KOD_GIELDY_MAP[exchangeCode]
    : exchangeCode;
  const tickerZWaluta   = symbol + ':' + kodGieldyFT + ':' + walutaFT;
  const tickerBezWaluty = symbol + ':' + kodGieldyFT;

  const proby = [{ rodzaj: 'etfs', ticker: tickerZWaluta, waluta: walutaFT }];
  // ETF-y londyńskie FT notuje także w funtach, nie tylko w pensach.
  if (walutaFT === 'GBX') {
    proby.push({ rodzaj: 'etfs', ticker: symbol + ':' + kodGieldyFT + ':GBP', waluta: 'GBP' });
  }
  proby.push(
    { rodzaj: 'etfs',     ticker: tickerBezWaluty, waluta: walutaFT },
    { rodzaj: 'equities', ticker: tickerBezWaluty, waluta: walutaFT }
  );
  if (exchangeCode === 'NASDAQ') {
    proby.push({ rodzaj: 'equities', ticker: symbol + ':NSQ', waluta: walutaFT });
  }

  // Ustawiane, gdy którakolwiek próba dostała poprawną odpowiedź HTTP 200 — wtedy serwis żyje,
  // niezależnie od tego, czy znalazł symbol.
  let serwisOdpowiadal = false;

  for (let i = 0; i < proby.length; i++) {
    const url = 'https://markets.ft.com/data/' + proby[i].rodzaj + '/tearsheet/historical?s='
      + encodeURIComponent(proby[i].ticker);
    let resp;
    try {
      resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0' } });
    } catch (e) {
      Logger.log('Zagraniczne (FT): błąd sieci dla ' + proby[i].ticker + ' (' + proby[i].rodzaj + '): ' + e);
      continue;
    }
    const kod = resp.getResponseCode();
    if (kod !== 200) {
      Logger.log('Zagraniczne (FT): HTTP ' + kod + ' dla ' + proby[i].ticker + ' (' + proby[i].rodzaj + ').');
      continue;
    }
    serwisOdpowiadal = true;
    const html = resp.getContentText();
    if (html.indexOf(FT_NO_RESULTS) !== -1) {
      Logger.log('Zagraniczne (FT): "no results" dla ' + proby[i].ticker + ' (' + proby[i].rodzaj + ').');
      continue;
    }
    const m = html.match(/mod-tearsheet-historical-prices[^"]*"\s+data-mod-config="([^"]*)"/);
    if (!m) {
      // Strona akcji z historią tylko dla subskrybentów - dalsze próby nic nie dadzą.
      if (html.indexOf('BarrierInlineApp') !== -1) return { xid: null, serwisOdpowiadal: true, paywall: true };
      Logger.log('Zagraniczne (FT): brak bloku historical-prices w odpowiedzi dla '
        + proby[i].ticker + ' (' + proby[i].rodzaj + ') — struktura strony mogła się zmienić.');
      continue;
    }
    try {
      const config = JSON.parse(m[1].replace(/&quot;/g, '"'));
      if (config && config.symbol) {
        return {
          xid: String(config.symbol), serwisOdpowiadal: true, walutaFT: proby[i].waluta,
          poczatekNotowan: config.inception ? String(config.inception).slice(0, 10) : ''
        };
      }
    } catch (e) {
      Logger.log('Zagraniczne (FT): nie udało się sparsować data-mod-config dla '
        + proby[i].ticker + ' (' + proby[i].rodzaj + '): ' + e);
    }
  }
  return { xid: null, serwisOdpowiadal: serwisOdpowiadal };
}

// Wydziela z HTML wiersze tabeli historii FT (Data | ... | Zamknięcie). Zwraca { 'YYYY-MM-DD': cena }.
function _ftParsujHistorie(html) {
  const wyniki = {};
  const reWiersz = /<tr>([\s\S]*?)<\/tr>/g;
  let mr;
  while ((mr = reWiersz.exec(html)) !== null) {
    const wiersz = mr[1];
    const mData = wiersz.match(/mod-ui-hide-medium-above">([^<]+)</);
    if (!mData) continue;
    const komorki = (wiersz.match(/<td(?:\s[^>]*)?>([\s\S]*?)<\/td>/g) || []).map(function(c) {
      return c.replace(/<[^>]*>/g, '').trim();
    });
    if (komorki.length < 5) continue; // Data, Otwarcie, Max, Min, Zamknięcie, (Wolumen)
    const zamkniecie = Number(komorki[4].replace(/,/g, ''));
    if (isNaN(zamkniecie)) continue;
    const d = new Date(mData[1]);
    if (isNaN(d.getTime())) continue;
    wyniki[_isoZDaty(d)] = zamkniecie;
  }
  return wyniki;
}

// Krótki powód nieudanej odpowiedzi FT do logu zamiast zrzutu HTML-a.
function _ftPowodOdpowiedzi(surowyTekst) {
  const t = String(surowyTekst || '').trim();
  if (!t) return 'pusta odpowiedź';
  const poczatek = t.slice(0, 200).toLowerCase();
  if (poczatek.indexOf('<!doctype') === 0 || poczatek.indexOf('<html') === 0) {
    return 'FT zwróciło stronę HTML zamiast danych (najpewniej strona błędu albo przekierowanie)';
  }
  // Nieznany kształt odpowiedzi — sam początek wystarczy, żeby ją rozpoznać przy zgłoszeniu.
  return 'nierozpoznana odpowiedź zaczynająca się od „' + t.slice(0, 60) + '"';
}

// Najdłuższy zakres jednego zapytania o historię FT, w latach - dłuższy FT odrzuca błędem serwera.
const FT_ZAKRES_LAT = 10;

// Pobiera z FT Markets historię cen zamknięcia dla danego xid od daty odDaty (RRRR-MM-DD, domyślnie
// 2000-01-01) do dziś, w częściach po FT_ZAKRES_LAT lat. Zwraca { notowania: {...} } (pusto, gdy brak
// danych) lub { blad: true }, gdy którakolwiek część się nie powiodła.
function _ftPobierzHistorie(xid, odDaty) {
  const dzis = _isoZDaty(new Date());
  const notowania = {};
  let od = String(odDaty || '2000-01-01');
  while (od <= dzis) {
    const p = od.split('-').map(Number);
    let doDaty = _isoZDaty(new Date(p[0] + FT_ZAKRES_LAT, p[1] - 1, p[2] - 1));
    if (doDaty > dzis) doDaty = dzis;
    const czesc = _ftPobierzHistorieZakres(xid, od, doDaty);
    if (czesc.blad) return { blad: true };
    Object.assign(notowania, czesc.notowania);
    const k = doDaty.split('-').map(Number);
    od = _isoZDaty(new Date(k[0], k[1] - 1, k[2] + 1));
  }
  return { notowania: notowania };
}

// Jedno zapytanie o historię FT w zakresie odDaty-doDaty (RRRR-MM-DD). Wynik jak w _ftPobierzHistorie().
function _ftPobierzHistorieZakres(xid, odDaty, doDaty) {
  const url = 'https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=' + odDaty.replace(/-/g, '/')
    + '&endDate=' + doDaty.replace(/-/g, '/') + '&symbol=' + encodeURIComponent(xid);
  let resp;
  try {
    resp = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      headers: { 'User-Agent': 'Mozilla/5.0', 'X-Requested-With': 'XMLHttpRequest' }
    });
  } catch (e) {
    Logger.log('Zagraniczne (FT): błąd sieci dla xid ' + xid + ': ' + e);
    return { blad: true };
  }
  if (resp.getResponseCode() !== 200) {
    Logger.log('Zagraniczne (FT): HTTP ' + resp.getResponseCode() + ' dla xid ' + xid + '.');
    return { blad: true };
  }
  const surowyTekst = resp.getContentText();
  let json;
  try { json = JSON.parse(surowyTekst); } catch (e) {
    Logger.log('Zagraniczne (FT): odpowiedź dla xid ' + xid + ' nie jest JSON-em — '
      + _ftPowodOdpowiedzi(surowyTekst) + '.');
    return { blad: true };
  }
  // Pole "html" jest na najwyższym poziomie odpowiedzi, nie zagnieżdżone w "data".
  const html = (json && (json.html || (json.data && json.data.html))) || '';
  if (!html) {
    Logger.log('Zagraniczne (FT): pusty html dla xid ' + xid + ' — '
      + _ftPowodOdpowiedzi(surowyTekst) + '.');
    return { notowania: {} };
  }
  return { notowania: _ftParsujHistorie(html) };
}

function pobierzCenyZagranicznychZFT(kandydaci, startTime, dataEnd, stan, trybZebrane) {
  if (typeof DISABLE_FT !== 'undefined' && DISABLE_FT) {
    Logger.log('Zagraniczne (FT): źródło wyłączone (DISABLE_FT) — pomijam.');
    return;
  }
  const dataEndNum = _numerDnia(_isoZDaty(dataEnd));

  // 1. Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA'. Wczytana przed filtrowaniem
  //    kandydatów, bo FT jest odwrotem po Yahoo i sprawdza pokrycie w tej mapie.
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  // 2. Kandydaci tego źródła. Waluta bierze się z Transakcje, nie z mapy giełd — ta sama giełda
  //    notuje w różnych walutach.
  const doPobrania = {}; // 'GIEŁDA:SYMBOL' -> { dolnaData:'YYYY-MM-DD', waluta }
  _kandydaciDlaZrodla(kandydaci, 'FT', mapa, stan).forEach(function(k) {
    if (!k.waluta) return;
    doPobrania[k.ticker] = { dolnaData: k.dolnaData, waluta: k.waluta };
  });
  const tickery = Object.keys(doPobrania);
  if (tickery.length === 0) return;

  let pobrano = 0, dopisano = 0, brakXid = 0, pominietoPokryte = 0, zapytania = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": tickery pobrane już w dniu sesji
  const zaPaywallem = [];           // akcje z historią FT tylko dla subskrybentów - log zbiorczy
  let awarie = 0;

  for (let ti = 0; ti < tickery.length; ti++) {
    if (_brakCzasuNaKrok(startTime, 'FT')) {
      Logger.log('Zagraniczne (FT): budżet czasu — przerwano po ' + pobrano + ' tickerach; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }
    if (awarie >= FT_MAX_AWARII) {
      Logger.log('Zagraniczne (FT): ' + awarie + ' awarie z rzędu — przerywam resztę tego przebiegu.');
      break;
    }

    const forma = tickery[ti];

    // Już pokryte wpisami 'FT Markets' wstecz do pierwszej transakcji, świeże i bez dziury? Tylko "zebrane".
    if (trybZebrane) {
      const najstarsza = _najstarszaWCacheDlaTickera(mapa, forma, 'FT Markets');
      const najnowsza  = _najnowszaWCacheDlaTickera(mapa, forma, 'FT Markets');
      // Zasięg od podłogi źródła - patrz komentarz przy pamięci prób.
      const podloga = _podlogaZrodla(stan, _kluczProby('FT', forma), doPobrania[forma].dolnaData);
      const wymaganyPoczatek = (podloga && podloga > doPobrania[forma].dolnaData)
        ? podloga : doPobrania[forma].dolnaData;
      if (najstarsza && najstarsza <= wymaganyPoczatek && najnowsza
          && (dataEndNum - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI
          && _najwiekszaLukaWCacheDlaTickera(mapa, forma) <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES) {
        pominietoPokryte++;
        if (stan) stan.cachePominiete++;
        continue;
      }
      // Druga przesłanka: świeża próba o ten sam zakres.
      const proba = _probaZwalniaZPobrania(stan, _kluczProby('FT', forma), doPobrania[forma].dolnaData, _formatDate(dataEnd));
      if (proba.pokryty) {
        pominietePrzezProbe.push(forma);
        pominietoPokryte++;
        if (stan) stan.cachePominiete++;
        continue;
      }
    }
    // „Od nowa": ticker pobrany już w dniu sesji idzie z cache'u.
    if (!trybZebrane && _pobranoWDniuSesji(stan, _kluczProby('FT', forma),
        doPobrania[forma].dolnaData, _formatDate(dataEnd))) {
      pominieteDzis.push(forma);
      pominietoPokryte++;
      if (stan) stan.cachePominiete++;
      continue;
    }
    _zacznijKrokKolektora('FT');
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;
    _zapamietajProbe(stan, _kluczProby('FT', forma), doPobrania[forma].dolnaData, _formatDate(dataEnd), '', true);

    const dwukropek = forma.indexOf(':');
    const gielda = forma.slice(0, dwukropek);
    // Jak w getKursFT(): myślniki w symbolu → spacje.
    const symbol = forma.slice(dwukropek + 1).replace(/-/g, ' ');
    const waluta = doPobrania[forma].waluta;
    // Jak w getKursFT(): Londyn notuje w GBX (pensy) pod symbolem FT, nie GBP.
    const walutaFT = (waluta === 'GBP') ? 'GBX' : waluta;

    // Uprzejmościowe opóźnienie przed odpytaniem FT (jak w getKursFT()).
    Utilities.sleep(500);

    const wynikXid = _ftPobierzXid(gielda, symbol, walutaFT);
    const xid = wynikXid.xid;
    if (!xid) {
      if (wynikXid.paywall) {
        // Historia akcji w FT jest tylko dla subskrybentów - ceny tej akcji zostaną oszacowane.
        zaPaywallem.push(forma);
        continue;
      }
      brakXid++;
      if (wynikXid.serwisOdpowiadal) {
        // FT działa i po prostu nie zna symbolu — to wada danych użytkownika, nie awaria źródła.
        Logger.log('Zagraniczne (FT): ' + forma + ' — nie rozpoznano symbolu w FT Markets.');
      } else {
        // Żadna próba nie dostała HTTP 200 - serwis niedostępny, więc naliczamy awarię (wyłącznik).
        awarie++;
        Logger.log('Zagraniczne (FT): ' + forma + ' — FT Markets nie odpowiada (awaria nr '
          + awarie + ' / ' + FT_MAX_AWARII + ').');
      }
      continue;
    }

    // Zakres od pierwszej potrzebnej daty, ale nie sprzed debiutu - na zbyt wczesny początek FT odpowiada błędem.
    const odDaty = (wynikXid.poczatekNotowan && wynikXid.poczatekNotowan > doPobrania[forma].dolnaData)
      ? wynikXid.poczatekNotowan : doPobrania[forma].dolnaData;
    const wynik = _ftPobierzHistorie(xid, odDaty);
    if (wynik.blad) { awarie++; continue; }

    const daty = Object.keys(wynik.notowania);
    if (daty.length === 0) {
      Logger.log('Zagraniczne (FT): ' + forma + ' — FT Markets zwróciło 0 notowań.');
      continue;
    }
    pobrano++;
    // Udane pobranie kasuje zapisany wcześniej licznik nieudanych prób i utrwala podłogę źródła.
    _zapamietajProbe(stan, _kluczProby('FT', forma), doPobrania[forma].dolnaData,
      _formatDate(dataEnd), daty.sort()[0], false);

    daty.forEach(function(d) {
      const k = forma + '|' + d;
      if (_czyWpisUzytkownika(mapa[k])) return;
      if (mapa[k] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
      const cena = ((wynikXid.walutaFT || walutaFT) === 'GBX') ? wynik.notowania[d] / 100 : wynik.notowania[d];
      mapa[k] = { kurs: cena, waluta: waluta, zrodlo: 'FT Markets', jakosc: JAKOSC_WYSOKA };
    });
  }

  // Warunek zapisu: wykonano choć jedno zapytanie (zapytania > 0), nie
  // "coś nowego dopisano" — inaczej "od nowa" na już pokrytych danych nic by nie zapisało.
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
    Logger.log('Zagraniczne (FT): dopisano ' + dopisano + ' notowań dla ' + pobrano + ' tickerów do "' + shHistoriaCeny + '"'
      + (brakXid > 0 ? ' (' + brakXid + ' bez rozpoznanego xid)' : '')
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  } else {
    Logger.log('Zagraniczne (FT): nic nowego do dopisania'
      + (brakXid > 0 ? ' (' + brakXid + ' bez rozpoznanego xid)' : '')
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  }
  if (zaPaywallem.length > 0) {
    Logger.log('Zagraniczne (FT): historia notowań akcji w FT Markets jest dostępna tylko dla subskrybentów - '
      + 'bez cen z FT, ceny będą szacowane: ' + zaPaywallem.join(', ') + '.');
  }
  _logPominietychProb('Zagraniczne (FT)', pominietePrzezProbe);
  _logPominietychDzis('Zagraniczne (FT)', pominieteDzis);
  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
}

// ============================================================
// Fundusze .TFI z BiznesRadar (inline)
// ============================================================
// Dla tickerów ".TFI" pobiera historię notowań z biznesradar.pl (_pobierzStroneTFI/_parsujStroneTFI)
// do "Historia - ceny" (Źródło 'BiznesRadar', Jakość Wysoka); nakłada je nadpiszCenyZHistoriaCenyWWynikach(). Poza trybem
// „od nowa" pomija fundusze pokryte (zasięg, świeżość, brak dziur) albo z niedawną próbą.
function pobierzCenyFunduszyTFIInline(kandydaci, startTime, dataEnd, stan, trybZebrane) {
  const props = PropertiesService.getScriptProperties();
  const dataEndNum = _numerDnia(_isoZDaty(dataEnd));

  // 1. Aktualna zawartość "Historia - ceny" → mapa 'TICKER|DATA'.
  const sh = _arkuszHistoriaCeny();
  const mapa = _wczytajMapeHistoriaCeny(sh);
  // Mapa jest wspólna dla kolektorów, więc indeks pokrycia mógł się zestarzeć
  // o wpisy dodane przez poprzedni kolektor — wymuszamy przebudowę.
  _odswiezIndeksCache(mapa);

  // 2. Kandydaci tego źródła (tickery kończące się '.TFI').
  const doPobrania = {}; // TICKER -> { dolnaData:'YYYY-MM-DD' }
  _kandydaciDlaZrodla(kandydaci, 'TFI', mapa, stan).forEach(function(k) {
    doPobrania[k.ticker] = { dolnaData: k.dolnaData };
  });
  const tickery = Object.keys(doPobrania);
  if (tickery.length === 0) return;

  let pobranoFunduszy = 0, dopisano = 0, pominietoPokryte = 0, zapytania = 0;
  const pominietePrzezProbe = [];   // tickery pominięte dzięki pamięci prób - log zbiorczy
  const pominieteDzis = [];         // „od nowa": tickery pobrane już w dniu sesji

  for (let ti = 0; ti < tickery.length; ti++) {
    if (_brakCzasuNaKrok(startTime, 'TFI')) {
      Logger.log('.TFI (BiznesRadar): budżet czasu — przerwano po ' + pobranoFunduszy
        + ' funduszach; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }
    if (props.getProperty('br_status') === '0') {
      Logger.log('.TFI (BiznesRadar): BiznesRadar niedostępny (bezpiecznik) — przerywam; reszta w kolejnym przebiegu.');
      _oznaczUciecieKolektora(stan);
      break;
    }

    const ticker = tickery[ti];
    const dolnaDataStr = doPobrania[ticker].dolnaData;

    // Pomiń fundusz już pokryty, świeży i bez dziury. Tylko w trybie "zebrane".
    let pokryty = false;
    if (trybZebrane) {
      const najstarsza = _najstarszaWCacheDlaTickera(mapa, ticker, 'BiznesRadar');
      const najnowsza  = _najnowszaWCacheDlaTickera(mapa, ticker, 'BiznesRadar');
      // Zasięg od podłogi źródła - BiznesRadar ma notowania funduszu dopiero od jakiejś daty.
      const podloga = _podlogaZrodla(stan, _kluczProby('TFI', ticker), dolnaDataStr);
      const wymaganyPoczatek = (podloga && podloga > dolnaDataStr) ? podloga : dolnaDataStr;
      pokryty = !!najstarsza && najstarsza <= wymaganyPoczatek && !!najnowsza
        && (dataEndNum - _numerDnia(najnowsza)) <= KOLEKTOR_SWIEZOSC_TOLERANCJA_DNI
        && _najwiekszaLukaWCacheDlaTickera(mapa, ticker) <= KOLEKTOR_MAX_LUKA_DNI_ZAKRES;
      // Druga przesłanka: świeża próba - NAV bywa publikowany z opóźnieniem, więc warunek
      // świeżości potrafi nie przejść mimo kompletu danych.
      if (!pokryty) {
        const proba = _probaZwalniaZPobrania(stan, _kluczProby('TFI', ticker), dolnaDataStr, _formatDate(dataEnd));
        if (proba.pokryty) {
          pominietePrzezProbe.push(ticker);
          pokryty = true;
        }
      }
    }
    // „Od nowa": fundusz pobrany już w dniu sesji idzie z cache'u.
    if (!pokryty && !trybZebrane
        && _pobranoWDniuSesji(stan, _kluczProby('TFI', ticker), dolnaDataStr, _formatDate(dataEnd))) {
      pominieteDzis.push(ticker);
      pokryty = true;
    }
    if (pokryty) { pominietoPokryte++; if (stan) stan.cachePominiete++; continue; }
    _zacznijKrokKolektora('TFI');
    zapytania++;
    _oznaczPobranieCen();
    if (stan) stan.cachePobrane++;

    const notowania = {}; // 'YYYY-MM-DD' -> Kurs
    let strona = 1, maxStrona = TFI_MAX_STRON, brak404 = false;
    while (strona <= maxStrona) {
      if (strona > TFI_MAX_STRON) break;
      if (_budzetPrzekroczonyKolektor(startTime)) { _oznaczUciecieKolektora(stan); break; }
      if (props.getProperty('br_status') === '0') { _oznaczUciecieKolektora(stan); break; }

      const url = 'https://www.biznesradar.pl/notowania-historyczne/'
        + encodeURIComponent(ticker) + (strona > 1 ? ',' + strona : '');
      const wynik = _pobierzStroneTFI(url, ticker);

      // Nieznany fundusz (404) pomijamy bez naliczania awarii — tak samo jak kolektor akcji.
      if (wynik.notFound) { brak404 = true; break; }   // powód doklejony do linii podsumowania niżej
      if (!wynik.ok) { _tfiZlicznBlad(props); break; }
      if (wynik.maxStrona) maxStrona = wynik.maxStrona;

      let najstarszaNaStronie = '';
      wynik.rows.forEach(function(w) {
        najstarszaNaStronie = w.data; // wiersze malejąco → ostatni = najstarszy
        if (notowania[w.data] === undefined) notowania[w.data] = w.kurs;
      });
      strona++;

      if (wynik.rows.length === 0) break;
      if (najstarszaNaStronie && najstarszaNaStronie <= dolnaDataStr) break;
    }

    const daty = Object.keys(notowania).sort();
    // Próba zapamiętana niezależnie od wyniku.
    _zapamietajProbe(stan, _kluczProby('TFI', ticker), dolnaDataStr, _formatDate(dataEnd),
      daty.length ? daty[0] : '', daty.length === 0);
    if (daty.length === 0) {
      Logger.log('.TFI (BiznesRadar): brak notowań BiznesRadar dla ' + ticker
        + (brak404 ? ' (HTTP 404 - BiznesRadar nie zna tego funduszu).' : '.'));
      continue;
    }
    pobranoFunduszy++;

    daty.forEach(function(d) {
      const k = ticker + '|' + d;
      if (_czyWpisUzytkownika(mapa[k])) return; // nie ruszaj wpisów użytkownika
      if (mapa[k] === undefined) { dopisano++; _oczekujaceNoweWierszeCen++; }
      mapa[k] = { kurs: notowania[d], waluta: 'PLN', zrodlo: 'BiznesRadar', jakosc: JAKOSC_WYSOKA };
    });
  }

  // Warunek zapisu: wykonano choć jedno zapytanie (zapytania > 0), nie
  // "coś nowego dopisano" — inaczej "od nowa" na już pokrytych danych nic by nie zapisało.
  if (zapytania > 0) {
    _zapiszHistoriaCeny(sh, mapa);
    Logger.log('.TFI (BiznesRadar): dopisano ' + dopisano + ' notowań dla '
      + pobranoFunduszy + ' funduszy do "' + shHistoriaCeny + '"'
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  } else {
    Logger.log('.TFI (BiznesRadar): nic nowego do dopisania'
      + (pominietoPokryte > 0 ? ' (pominięto bez zapytania: ' + pominietoPokryte + ')' : '') + '.');
  }
  _logPominietychProb('.TFI (BiznesRadar)', pominietePrzezProbe);
  _logPominietychDzis('.TFI (BiznesRadar)', pominieteDzis);
  // Pamięć prób - zapis raz na kolektor.
  _zapiszProbyPobran(stan ? stan.proby : null);
}

// ============================================================
// Szacowanie cen (interpolacja liniowa)
// ============================================================
// Finalny krok wyceny, po wszystkich źródłach cen. Dla wierszy bez ceny
// odtwarza "Cenę z dnia" interpolacją liniową między najbliższą kotwicą
// PRZED i PO (odcinkowo). Kotwice: (1) dni tej samej pozycji już wycenione
// realnym źródłem, (2) ceny transakcji Zakup/Sprzedaż, (3) bieżąca cena z
// "Arkusz techniczny" (tylko dla pozycji wciąż utrzymywanych, datowana na
// dataEnd). Wiersz dostaje Jakość = Szacunkowa, Źródło = "Szacowanie".

// Numer dnia (liczba całkowita) z łańcucha 'YYYY-MM-DD' — bez Utilities, żeby
// nie robić wolnych wywołań usługowych w pętli po tysiącach wierszy.
function _numerDnia(iso) {
  const p = String(iso).split('-');
  if (p.length !== 3) return NaN;
  const y = +p[0], m = +p[1], d = +p[2];
  if (!y || !m || !d) return NaN;
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// Klucz serii pozycji: Konto ## Ticker ## Klasa ## Waluta — spójny z kluczem
// FIFO z pętli dziennej (r[0]##r[2]##r[5]##r[3] dla Transakcji).
function _kluczSeriiSzac(konto, ticker, klasa, waluta) {
  return String(konto).trim() + '##' + String(ticker).trim().toUpperCase()
    + '##' + String(klasa).trim() + '##' + String(waluta).trim().toUpperCase();
}

// Wczytuje bieżące ceny z "Arkusz techniczny" (kol. D = ticker, F = cena;
// układ zapisywany przez kurs()/updatePricesArray w daneGieldowe.js).
// Zwraca Map: TICKER (wielkie litery) -> cena (Number > 0). Tylko do odczytu.
function _wczytajCenyBiezace(ss) {
  const mapa = new Map();
  const sh = ss.getSheetByName(shTechniczny);
  if (!sh) {
    Logger.log('Szacowanie: brak arkusza "' + shTechniczny + '" — pomijam kotwice ceny bieżącej.');
    return mapa;
  }
  const ostatniWiersz = sh.getLastRow();
  if (ostatniWiersz < 2) return mapa;

  const dane = sh.getRange(2, 4, ostatniWiersz - 1, 3).getValues(); // D:F
  dane.forEach(function(r) {
    const ticker = (r[0] || '').toString().trim().toUpperCase();
    const cena   = Number(r[2]);
    if (!ticker || mapa.has(ticker)) return;
    if (!isFinite(cena) || cena <= 0) return;
    mapa.set(ticker, cena);
  });
  Logger.log('Szacowanie: wczytano ' + mapa.size + ' cen bieżących z "' + shTechniczny + '".');
  return mapa;
}

// Buduje mapę: klucz serii -> posortowana rosnąco tablica kotwic [{t, cena}].
// Deduplikacja po dniu (pierwsza wygrywa — realne źródło przed transakcją i
// ceną bieżącą, sort V8 stabilny). dodatkoweKotwice (load częściowy):
// {konto,ticker,klasa,waluta,dataIso,cena,zrodlo,dataZrodlowa} spoza przeliczanego okna dat.
// korektaSplitow (opcjonalny): kotwice pozycji ze splitem w jednostkach po wszystkich splitach.
function _zbudujAnkryCen(wyniki, dataRange, cenyBiezace, dataEnd, dodatkoweKotwice, korektaSplitow) {
  const serie        = new Map();  // klucz -> [{t, cena}]
  const tickerySerii = new Map();  // klucz -> TICKER (do dopasowania ceny bieżącej)
  const ostatnieDni  = new Map();  // klucz -> najpóźniejszy numer dnia wiersza serii

  // `cena` w jednostkach z dnia `t`; interpolacja przez datę splitu wymaga jednych jednostek.
  const dodaj = function(klucz, t, cena) {
    if (!isFinite(t) || !isFinite(cena) || cena <= 0) return;
    if (korektaSplitow) cena = cena / korektaSplitow.jednostki(klucz, t);
    let a = serie.get(klucz);
    if (!a) { a = []; serie.set(klucz, a); }
    a.push({ t: t, cena: cena });
  };

  // 1) Kotwice z wierszy już wycenionych realnym źródłem (komponent ceny ≠ Brak).
  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];
    if ((row[2] || '') === 'Gotówka') continue;

    const klucz = _kluczSeriiSzac(row[1], row[2], row[COL_KLASA], row[COL_WALUTA]);
    if (!tickerySerii.has(klucz)) {
      tickerySerii.set(klucz, String(row[2] || '').trim().toUpperCase());
    }

    const t = _numerDnia(row[0]);
    if (isFinite(t)) {
      const prev = ostatnieDni.get(klucz);
      if (prev === undefined || t > prev) ostatnieDni.set(klucz, t);
    }

    const cenaJakosc = row[COL_TEMP_CENA_JAKOSC];
    if (cenaJakosc && cenaJakosc !== JAKOSC_BRAK) {
      dodaj(klucz, t, Number(row[COL_CENA_Z_DNIA]));
    }
  }

  // 2) Kotwice z transakcji Zakup/Sprzedaż — kol. I (r[8]) to cena za sztukę, ta sama jednostka co "Cena z dnia".
  (dataRange || []).forEach(function(r) {
    const rodzaj = (r[6] || '').toString().trim();
    if (rodzaj !== 'Zakup' && rodzaj !== 'Sprzedaż') return;
    const d = new Date(r[1]);
    if (isNaN(d.getTime())) return;
    const cena = Number(r[8]);
    if (!isFinite(cena) || cena <= 0) return;
    dodaj(_kluczSeriiSzac(r[0], r[2], r[5], r[3]), _numerDnia(_isoZDaty(d)), cena);
  });

  // 3) Kotwica "cena bieżąca" (Arkusz techniczny) — tylko gdy pozycja ma wiersz w promieniu SZACOWANIE_BIEZACA_TOLERANCJA_DNI od dataEnd.
  const dataEndNum = _numerDnia(_isoZDaty(dataEnd));
  tickerySerii.forEach(function(ticker, klucz) {
    const cb = cenyBiezace.get(ticker);
    if (cb === undefined) return;
    const ostatni = ostatnieDni.get(klucz);
    if (ostatni === undefined) return;
    if (dataEndNum - ostatni > SZACOWANIE_BIEZACA_TOLERANCJA_DNI) return;
    dodaj(klucz, dataEndNum, cb);
  });

  // 4) Kotwice spoza przeliczanego okna (load częściowy) - realne ceny z arkusza sprzed przeliczenia.
  // Cena prosto z „Historia - ceny", więc najpierw korekta splitu do jednostek z dnia kotwicy.
  (dodatkoweKotwice || []).forEach(function(k) {
    const klucz = _kluczSeriiSzac(k.konto, k.ticker, k.klasa, k.waluta);
    const ticker = String(k.ticker || '').trim().toUpperCase();
    let cena = k.cena;
    if (korektaSplitow && k.dataZrodlowa && korektaSplitow.tickery.has(ticker)) {
      cena *= korektaSplitow.mnoznik(klucz, ticker, k.zrodlo, k.dataZrodlowa, k.dataIso);
    }
    dodaj(klucz, _numerDnia(k.dataIso), cena);
  });

  // Sortowanie + deduplikacja po dniu.
  serie.forEach(function(arr, klucz) {
    arr.sort(function(x, y) { return x.t - y.t; });
    const out = [];
    for (let k = 0; k < arr.length; k++) {
      if (out.length > 0 && out[out.length - 1].t === arr[k].t) continue;
      out.push(arr[k]);
    }
    serie.set(klucz, out);
  });

  return serie;
}

// Interpolacja liniowa ceny na dzień dzienNum z posortowanej tablicy kotwic. Zwraca liczbę albo null.
function _cenaZInterpolacji(arr, dzienNum) {
  if (!arr || arr.length === 0 || !isFinite(dzienNum)) return null;

  // loIdx = ostatnia kotwica z t < dzienNum (wyszukiwanie binarne).
  let loIdx = -1, a = 0, b = arr.length - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (arr[m].t < dzienNum) { loIdx = m; a = m + 1; }
    else { b = m - 1; }
  }

  const hiIdx = (loIdx + 1 < arr.length) ? loIdx + 1 : -1;

  // Trafienie w dokładną datę kotwicy.
  if (hiIdx !== -1 && arr[hiIdx].t === dzienNum) return arr[hiIdx].cena;

  if (loIdx < 0) return null;                 // brak wcześniejszej kotwicy
  if (hiIdx === -1) {                          // brak późniejszej kotwicy
    return SZACOWANIE_PRZEDLUZ_OSTATNIA ? arr[loIdx].cena : null;
  }

  const p0 = arr[loIdx], p1 = arr[hiIdx];
  if (p1.t === p0.t) return p1.cena;
  return p0.cena + (p1.cena - p0.cena) * (dzienNum - p0.t) / (p1.t - p0.t);
}

// Nadpisuje komponent CENY dla każdego wiersza, którego komponent ceny to nadal Brak.
// `korektaSplitow` (opcjonalny) - interpolacja w jednostkach po wszystkich splitach, wynik w jednostkach dnia.
function nadpiszCenySzacunkoweWWynikach(wyniki, dataRange, cenyBiezace, dataEnd, dodatkoweKotwice, korektaSplitow) {
  const serie = _zbudujAnkryCen(wyniki, dataRange, cenyBiezace, dataEnd, dodatkoweKotwice, korektaSplitow);

  let oszacowane = 0, bezKotwic = 0;
  for (let i = 1; i < wyniki.length; i++) {
    const row = wyniki[i];

    if (row[COL_TEMP_CENA_JAKOSC] !== JAKOSC_BRAK) continue;      // tylko luki w cenie
    if ((row[2] || '') === 'Gotówka') continue;
    const liczba = Number(row[COL_LICZBA]) || 0;
    if (liczba <= 0) continue;

    const kluczSerii = _kluczSeriiSzac(row[1], row[2], row[COL_KLASA], row[COL_WALUTA]);
    const arr = serie.get(kluczSerii);
    if (!arr || arr.length === 0) { bezKotwic++; continue; }

    const dzienNum = _numerDnia(row[0]);
    let cena = _cenaZInterpolacji(arr, dzienNum);
    if (cena == null || !isFinite(cena) || cena <= 0) { bezKotwic++; continue; }
    if (korektaSplitow) cena = cena * korektaSplitow.jednostki(kluczSerii, dzienNum);

    const kursZDnia    = Number(row[COL_KURS_Z_DNIA]) || 0;
    const wartoscZDnia = _round2(liczba * cena * kursZDnia);

    row[COL_CENA_Z_DNIA] = cena;
    row[COL_WARTOSC_Z_DNIA] = wartoscZDnia;
    row[COL_TEMP_CENA_JAKOSC] = JAKOSC_SZACUNKOWA;
    row[COL_TEMP_CENA_ZRODLO] = SZACOWANIE_ZRODLO;
    oszacowane++;
  }

  Logger.log('Szacowanie cen: oszacowano ' + oszacowane
    + ' wierszy; bez możliwości interpolacji ' + bezKotwic + '.');
}

// ── Indeks pokrycia cache'u ──────────────────────────────────────────────
// Funkcje niżej odpowiadają na pytania „od kiedy / do kiedy / z jaką największą przerwą mamy notowania
// tickera" z indeksu `ticker -> { min, max, daty[], zrodla{} }`, budowanego raz na obiekt mapy (WeakMap),
// zamiast skanować całą mapę. Mapa jest wspólna, więc kolektory wołają _odswiezIndeksCache() na starcie;
// nieaktualny indeks może dać co najwyżej zbędne pobranie, nigdy fałszywe pokrycie.
const _INDEKS_CACHE_CEN = new WeakMap();

function _zbudujIndeksCache(mapa) {
  const idx = Object.create(null);
  const klucze = Object.keys(mapa);
  for (let i = 0; i < klucze.length; i++) {
    const k = klucze[i];
    // Klucz to `ticker|data` — dzielimy na PIERWSZYM separatorze, tak samo jak robi to
    // _zapiszHistoriaCeny() przez k.split('|') i p[0]/p[1].
    const sep = k.indexOf('|');
    if (sep <= 0) continue;
    const ticker = k.slice(0, sep);
    const data   = k.slice(sep + 1);
    if (!data) continue;
    // Cena dnia z „Arkusz techniczny" nie jest notowaniem zamknięcia - nie może zwolnić kolektora z pobrania.
    if (mapa[k] && mapa[k].zrodlo === HISTORIA_CENY_ZRODLO_DZIENNE) continue;

    let wpis = idx[ticker];
    if (!wpis) {
      wpis = idx[ticker] = { min: data, max: data, daty: [], zrodla: Object.create(null), posortowane: false };
    } else {
      if (data < wpis.min) wpis.min = data;
      if (data > wpis.max) wpis.max = data;
    }
    wpis.daty.push(data);

    // Min/max per źródło - tyle potrzebują pytania o zasięg z opt_zrodlo; luki liczone po wszystkich źródłach.
    const w = mapa[k];
    const zrodlo = (w && w.zrodlo) ? w.zrodlo : '';
    const z = wpis.zrodla[zrodlo];
    if (!z) {
      wpis.zrodla[zrodlo] = { min: data, max: data };
    } else {
      if (data < z.min) z.min = data;
      if (data > z.max) z.max = data;
    }
  }
  _INDEKS_CACHE_CEN.set(mapa, idx);
  return idx;
}

// Wpis indeksu dla tickera albo null. Buduje indeks przy pierwszym pytaniu o daną mapę.
function _wpisIndeksuCache(mapa, ticker) {
  if (!mapa) return null;
  let idx = _INDEKS_CACHE_CEN.get(mapa);
  if (!idx) idx = _zbudujIndeksCache(mapa);
  return idx[ticker] || null;
}

// Wymusza przebudowę indeksu przy najbliższym pytaniu. Wołane na starcie każdego kolektora,
// bo poprzedni kolektor mógł dopisać do mapy nowe notowania.
function _odswiezIndeksCache(mapa) {
  if (mapa) _INDEKS_CACHE_CEN.delete(mapa);
}

// Posortowana lista dat tickera. Sortujemy LENIWIE — pytania o sam zasięg (min/max) są częstsze
// niż o luki, a te pierwsze sortowania nie potrzebują.
function _datyTickeraZIndeksu(wpis) {
  if (!wpis.posortowane) {
    wpis.daty.sort();
    wpis.posortowane = true;
  }
  return wpis.daty;
}

// Najstarsza data w mapie dla tickera; '' gdy brak. opt_zrodlo: gdy podane, liczy tylko wpisy o tym Źródle.
function _najstarszaWCacheDlaTickera(mapa, ticker, opt_zrodlo) {
  const wpis = _wpisIndeksuCache(mapa, ticker);
  if (!wpis) return '';
  if (opt_zrodlo) {
    const z = wpis.zrodla[opt_zrodlo];
    return z ? z.min : '';
  }
  return wpis.min;
}

// Lustrzane odbicie _najstarszaWCacheDlaTickera — najnowsza data w cache.
function _najnowszaWCacheDlaTickera(mapa, ticker, opt_zrodlo) {
  const wpis = _wpisIndeksuCache(mapa, ticker);
  if (!wpis) return '';
  if (opt_zrodlo) {
    const z = wpis.zrodla[opt_zrodlo];
    return z ? z.max : '';
  }
  return wpis.max;
}

// Długość najdłuższej przerwy między KOLEJNYMI datami notowań w cache — widzi dziury w środku zakresu, nie tylko skrajne daty.
function _najwiekszaLukaWCacheDlaTickera(mapa, ticker) {
  const wpis = _wpisIndeksuCache(mapa, ticker);
  if (!wpis) return 0;
  const daty = _datyTickeraZIndeksu(wpis);
  let maxLuka = 0;
  for (let i = 1; i < daty.length; i++) {
    const luka = _numerDnia(daty[i]) - _numerDnia(daty[i - 1]);
    if (luka > maxLuka) maxLuka = luka;
  }
  return maxLuka;
}

// ── Pamięć prób pobrania ─────────────────────────────────────────────────
// Script Properties pamiętają per źródło|ticker: zakres ostatniej próby, jej datę, najstarszą datę
// zwróconą przez źródło (podłoga) i liczbę nieudanych prób z rzędu. Dwie przesłanki pominięcia:
//   1. podłoga - brak danych przed nią nie jest luką, tylko faktem,
//   2. świeża próba - o zakres sięgający tak samo daleko w przód; nowy dzień wygasza ją sam.
// Obie działają poza trybem „od nowa"; „od nowa" pobiera każdy papier najwyżej raz na dobę.
// Wspólny początek nazw kluczy pamięci prób — korzystają z niego narzędzia w skrypty_testowe.js.
const HISTORIA_PROBY_PROP = 'historia_ceny_proby';
const HISTORIA_PROBY_PROP_PREFIX = 'historia_ceny_proby_';
const KOLEKTOR_PROBA_WAZNA_DNI = 3;
// Limit Script Properties to 9 KB na wartość, więc mapa jest rozbita po haszu klucza na
// HISTORIA_PROBY_SHARDY właściwości - równomiernie, niezależnie od dominującego źródła.
const HISTORIA_PROBY_SHARDY = 8;
const HISTORIA_PROBY_MAX_BAJTOW = 8000;

// Migawka treści shardów zapisanej w TYM wykonaniu skryptu — zapis po każdym kolektorze
// wysyła tylko te shardy, które faktycznie się zmieniły.
let _probyZapisaneShardy = {};

// Numer sharda dla klucza — wariant djb2. Musi być deterministyczny, bo kolejne ogniwa
// łańcucha muszą trafiać tym samym kluczem w ten sam shard.
function _shardProby(klucz) {
  let h = 0;
  for (let i = 0; i < klucz.length; i++) {
    h = ((h << 5) - h + klucz.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % HISTORIA_PROBY_SHARDY;
}

// Odczyt mapy prób; uszkodzony JSON = brak pamięci (skutkiem jest co najwyżej zbędne pobranie).
// Format wpisu (tablica - krótsza w JSON niż obiekt): [od, do, kiedy, podłoga, nieudanych z rzędu].
function _wczytajProbyPobran() {
  const mapa = {};
  _probyZapisaneShardy = {};
  try {
    // Jedno wywołanie zwraca wszystkie właściwości, więc sharding nie mnoży round tripów.
    const wszystkie = PropertiesService.getScriptProperties().getProperties();

    const fragmenty = [];
    for (let i = 0; i < HISTORIA_PROBY_SHARDY; i++) {
      const tekst = wszystkie[HISTORIA_PROBY_PROP_PREFIX + i];
      if (tekst) {
        fragmenty.push(tekst);
        _probyZapisaneShardy[i] = tekst;
      }
    }

    fragmenty.forEach(function(tekst) {
      let czesc;
      try {
        czesc = JSON.parse(tekst);
      } catch (e) {
        Logger.log('Pamięć prób pobrania: jeden fragment nieczytelny, pomijam go (' + e + ').');
        return;
      }
      if (!czesc || typeof czesc !== 'object') return;
      Object.keys(czesc).forEach(function(klucz) {
        const wpis = czesc[klucz];
        if (!Array.isArray(wpis)) return;
        // Ten sam klucz w dwóch fragmentach (po zmianie liczby shardów) - wygrywa nowsza próba.
        const poprzedni = mapa[klucz];
        if (!poprzedni || (wpis[2] || '') > (poprzedni[2] || '')) mapa[klucz] = wpis;
      });
    });
  } catch (e) {
    Logger.log('Pamięć prób pobrania: nieczytelna zawartość, zaczynam od zera (' + e + ').');
    _probyZapisaneShardy = {};
    return {};
  }
  return mapa;
}

// Zapis mapy prób na końcu każdego kolektora, żeby przebieg ubity w połowie nie tracił wiedzy; do
// magazynu idą tylko zmienione shardy. Po przekroczeniu limitu odpadają wpisy o najstarszej dacie próby.
function _zapiszProbyPobran(proby) {
  if (!proby) return;
  try {
    const shardy = [];
    for (let i = 0; i < HISTORIA_PROBY_SHARDY; i++) shardy.push({});
    Object.keys(proby).forEach(function(klucz) {
      shardy[_shardProby(klucz)][klucz] = proby[klucz];
    });

    const doZapisu = {};
    let usunieteRazem = 0;
    for (let i = 0; i < HISTORIA_PROBY_SHARDY; i++) {
      let tekst = JSON.stringify(shardy[i]);
      // Eksmisja w obrębie sharda nie powinna się zdarzać - linia w logu sygnalizuje potrzebę większej pojemności.
      if (tekst.length > HISTORIA_PROBY_MAX_BAJTOW) {
        const klucze = Object.keys(shardy[i]).sort(function(a, b) {
          return (shardy[i][a][2] || '').localeCompare(shardy[i][b][2] || '');
        });
        while (tekst.length > HISTORIA_PROBY_MAX_BAJTOW && klucze.length > 0) {
          const doUsuniecia = klucze.shift();
          delete shardy[i][doUsuniecia];
          delete proby[doUsuniecia];   // mapa w pamięci musi zgadzać się z tym, co zapisane
          usunieteRazem++;
          tekst = JSON.stringify(shardy[i]);
        }
      }
      if (_probyZapisaneShardy[i] !== tekst) doZapisu[HISTORIA_PROBY_PROP_PREFIX + i] = tekst;
    }

    if (usunieteRazem > 0) {
      Logger.log('Pamięć prób pobrania: przekroczony limit właściwości skryptu — usunięto '
        + usunieteRazem + ' najstarszych wpisów, zostało ' + Object.keys(proby).length
        + '. Rozważ zwiększenie HISTORIA_PROBY_SHARDY.');
    }

    if (Object.keys(doZapisu).length === 0) return;
    // setProperties bez drugiego argumentu NIE kasuje pozostałych właściwości skryptu.
    PropertiesService.getScriptProperties().setProperties(doZapisu);
    Object.keys(doZapisu).forEach(function(k) {
      _probyZapisaneShardy[Number(k.slice(HISTORIA_PROBY_PROP_PREFIX.length))] = doZapisu[k];
    });
  } catch (e) {
    Logger.log('Pamięć prób pobrania: zapis nieudany (' + e + ').');
  }
}

// Klucz wpisu w pamięci prób: ŹRÓDŁO|TICKER - próba i podłoga są z natury per źródło.
function _kluczProby(zrodlo, ticker) {
  return String(zrodlo) + '|' + String(ticker || '').trim().toUpperCase();
}

// Ile nieudanych prób z rzędu musi zebrać ticker, zanim pamięć zacznie go pomijać - pojedyncze
// przypadkowe 404 nie wycina papieru na cały okres ważności próby.
const KOLEKTOR_PROB_NIEUDANYCH_PRZED_POMINIECIEM = 2;

// Zapamiętuje próbę. najstarszaZwrocona = najstarsza data, jaką źródło faktycznie oddało
// w tym pobraniu (pusta, gdy nic nie zwróciło — wtedy podłogi nie ruszamy, bo jedno puste
// pobranie nie dowodzi, że danych nie ma). nieudana = źródło odpowiedziało błędem albo pustką;
// takie próby liczymy osobno (wpis[4]), bo nie dowodzą, że danych nie ma.
function _zapamietajProbe(stan, klucz, odStr, doStr, najstarszaZwrocona, nieudana) {
  if (!stan || !stan.proby || !klucz || !odStr || !doStr) return;
  const wpis = stan.proby[klucz] || ['', '', '', '', 0];
  wpis[0] = odStr;
  wpis[1] = doStr;
  wpis[2] = _formatDate(new Date());
  if (najstarszaZwrocona) {
    // Podłoga nie może się cofać w przód — bierzemy najstarszą datę, jaką kiedykolwiek
    // udało się zobaczyć dla tego tickera.
    wpis[3] = (!wpis[3] || najstarszaZwrocona < wpis[3]) ? najstarszaZwrocona : wpis[3];
  }
  // Licznik nieudanych z rzędu; udana próba kasuje go do zera.
  wpis[4] = nieudana ? (Number(wpis[4]) || 0) + 1 : 0;
  stan.proby[klucz] = wpis;
}

// Podłoga źródła dla tickera ('' gdy nieznana albo nieprzydatna w tym zapytaniu).
// UWAGA na warunek `wpis[0] <= odStr`: podłoga dowodzi tylko tego, że źródło nie miało danych
// przed nią W ZAKRESIE, O KTÓRY WTEDY PYTALIŚMY. Jeśli teraz pytamy o WCZEŚNIEJSZY początek
// (użytkownik dopisał starszą transakcję, doszło konto z dłuższą historią), stara podłoga nie
// mówi nic o tym nowym kawałku i musi zostać zignorowana — inaczej zamaskowałaby realną dziurę.
function _podlogaZrodla(stan, klucz, odStr) {
  const wpis = (stan && stan.proby) ? stan.proby[klucz] : null;
  if (!wpis || !wpis[3] || !wpis[0]) return '';
  if (odStr && wpis[0] > odStr) return '';
  return wpis[3];
}

// Czy w pokrytym zasięgu widać realną dziurę? Jeśli tak, pamięć prób NIE zwalnia z pobrania:
// bez tego jedno nieudane zapytanie zostawia lukę, którą każde kolejne ogniwo poprawnie wykrywa,
// po czym przesłanka „świeża próba" natychmiast ją zamurowuje.
// Wyjątek: dziura, której źródło nie potrafi zasypać (seria kolejnych pobrań bez ani jednego
// nowego notowania). Bez niego taki papier jest odpytywany w każdej turze i każdym ogniwie,
// zawsze z tym samym, zerowym skutkiem.
function _dziuraBlokujePamiecProb(zasiegOK, lukaInfo, stan, klucz) {
  if (!(zasiegOK && lukaInfo && lukaInfo.luka > KOLEKTOR_MAX_LUKA_DNI_ZAKRES)) return false;
  const wpis = (stan && stan.proby && klucz) ? stan.proby[klucz] : null;
  const nieudanych = wpis ? (Number(wpis[4]) || 0) : 0;
  return nieudanych < KOLEKTOR_PROB_NIEUDANYCH_PRZED_POMINIECIEM;
}

// Czy wcześniejsza próba o TEN SAM (lub szerszy) zakres zwalnia nas z pobrania?
// Zwraca { pokryty, powod } — powod idzie do loga, żeby pominięcie nigdy nie było nieme.
function _probaZwalniaZPobrania(stan, klucz, odStr, doStr) {
  const wpis = (stan && stan.proby) ? stan.proby[klucz] : null;
  if (!wpis || !wpis[0] || !wpis[1] || !wpis[2]) return { pokryty: false, powod: '' };

  const wiek = _numerDnia(_formatDate(new Date())) - _numerDnia(wpis[2]);
  if (wiek > KOLEKTOR_PROBA_WAZNA_DNI) return { pokryty: false, powod: '' };
  // Pojedyncza nieudana próba nie zamyka drogi - dopiero seria.
  const nieudanych = Number(wpis[4]) || 0;
  if (nieudanych > 0 && nieudanych < KOLEKTOR_PROB_NIEUDANYCH_PRZED_POMINIECIEM) {
    return { pokryty: false, powod: '' };
  }
  // Poprzednia próba musi obejmować to, o co pytamy teraz. Warunek na "do" jest tym, który
  // sam wygasa: jutro pytamy o dzień późniejszy, więc pobranie znów dojdzie do skutku.
  if (wpis[0] > odStr || wpis[1] < doStr) return { pokryty: false, powod: '' };

  return {
    pokryty: true,
    powod: 'próba z ' + wpis[2] + ' obejmowała ten zakres (' + wpis[0] + ' → ' + wpis[1] + ')'
  };
}

/**
 * Tryb „pobierz od nowa" pobiera każdy papier najwyżej raz na dobę. Próba z dnia sesji
 * (stan.odNowaDzien — dzień startu łańcucha) obejmująca cały zakres zwalnia z ponownego pobrania,
 * a dane bierzemy wtedy z „Historia - ceny". Dzień później ta sama próba już nie wystarcza.
 * Nieudane próby liczą się dopiero od serii, tak samo jak w _probaZwalniaZPobrania().
 */
function _pobranoWDniuSesji(stan, klucz, odStr, doStr) {
  if (!stan || !stan.odNowaDzien || !stan.proby) return false;
  const wpis = stan.proby[klucz];
  if (!wpis || !wpis[0] || !wpis[1] || !wpis[2]) return false;
  if (wpis[2] < stan.odNowaDzien) return false;
  const nieudanych = Number(wpis[4]) || 0;
  if (nieudanych > 0 && nieudanych < KOLEKTOR_PROB_NIEUDANYCH_PRZED_POMINIECIEM) return false;
  return !(wpis[0] > odStr || wpis[1] < doStr);
}

/**
 * Czy ticker jest już w pełni obsłużony w dniu sesji „od nowa": źródła z listy routingu idą po
 * kolei, a kolejne liczy się tylko wtedy, gdy poprzednie nie dowiozło cen — tak samo jak
 * w _kandydaciDlaZrodla().
 */
function _tickerObsluzonyWDniuSesji(stan, mapa, ticker, k, zrodla) {
  const od = k.przedzialy[0].start;
  const doStr = k.przedzialy[k.przedzialy.length - 1].end;
  for (let z = 0; z < zrodla.length; z++) {
    if (!_pobranoWDniuSesji(stan, _kluczProbyDlaZrodla(zrodla[z], ticker), od, doStr)) return false;
    if (_przedzialyPokryte(mapa, ticker, k.przedzialy)) return true;
  }
  return true;
}

// Zbiorcza linia o pozycjach wziętych z cache'u, bo w trybie „od nowa" pobrano je już dziś.
function _logPominietychDzis(etykieta, lista) {
  if (!lista || lista.length === 0) return;
  const unikalne = lista.filter(function(t, i) { return lista.indexOf(t) === i; });
  const ILE_W_LOGU = 8;
  Logger.log(etykieta + ': ' + unikalne.length + ' pobranych już dziś — dane z „'
    + shHistoriaCeny + '" (pełne pobranie od nowa raz na dobę): '
    + unikalne.slice(0, ILE_W_LOGU).join(', ')
    + (unikalne.length > ILE_W_LOGU ? ' (+' + (unikalne.length - ILE_W_LOGU) + ')' : '') + '.');
}

// Zbiorcza linia o tickerach pominiętych dzięki pamięci prób - jedna linia z listą zamiast linii na ticker.
function _logPominietychProb(etykieta, lista) {
  if (!lista || lista.length === 0) return;
  const unikalne = [];
  const widziane = {};
  lista.forEach(function(t) {
    if (!widziane[t]) { widziane[t] = true; unikalne.push(t); }
  });
  const ILE_W_LOGU = 8;
  const przyklady = unikalne.slice(0, ILE_W_LOGU).join(', ')
    + (unikalne.length > ILE_W_LOGU ? ' (+' + (unikalne.length - ILE_W_LOGU) + ')' : '');
  // „z tego", nie „pominięto" - te tickery są już policzone w linii wyżej.
  Logger.log(etykieta + ': z tego ' + unikalne.length
    + ' mimo braku pełnego pokrycia w danych — świeża próba obejmowała ten sam zakres: '
    + przyklady + '.');
}

// Największa luka ograniczona do przedziału [start, end] - przy rozłącznych przedziałach przerwa między
// okresami nie może wyglądać na niepokrytą. Zwraca też daty graniczące z luką, do logu.
function _lukaWZakresieDlaTickeraSzczegoly(mapa, ticker, start, end) {
  const wpis = _wpisIndeksuCache(mapa, ticker);

  // Bez wpisu w cache'u cały przedział jest jedną luką.
  if (!wpis) {
    return { luka: _numerDnia(end) - _numerDnia(start), przed: start, po: end };
  }

  const wszystkie = _datyTickeraZIndeksu(wpis);

  // Wycinek (start, end) z posortowanej listy — wyszukiwanie binarne pierwszej daty > start,
  // potem przejście w przód do end. Daty są w ISO, więc porządek leksykalny = chronologiczny.
  let lo = 0, hi = wszystkie.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (wszystkie[mid] > start) hi = mid; else lo = mid + 1;
  }

  // Luka liczy się od `start` do pierwszej znanej daty i od ostatniej znanej do `end`.
  let maxLuka = 0, przed = start, po = start, poprzednia = start;
  for (let i = lo; i < wszystkie.length && wszystkie[i] < end; i++) {
    const luka = _numerDnia(wszystkie[i]) - _numerDnia(poprzednia);
    if (luka > maxLuka) { maxLuka = luka; przed = poprzednia; po = wszystkie[i]; }
    poprzednia = wszystkie[i];
  }
  const lukaKoncowa = _numerDnia(end) - _numerDnia(poprzednia);
  if (lukaKoncowa > maxLuka) { maxLuka = lukaKoncowa; przed = poprzednia; po = end; }

  return { luka: maxLuka, przed: przed, po: po };
}

// Zapisuje mapę do "Historia - ceny": różnicowo albo pełnym, posortowanym przepisaniem.
function _zapiszHistoriaCeny(sh, mapa) {
  const tZapis = new Date();
  const klucze = Object.keys(mapa);

  // ── Decyzja: zapis różnicowy czy pełne przepisanie ───────────────────────
  // Pełne przepisanie, gdy model układu nie jest godny zaufania albo zakładka wymaga uporządkowania.
  let pelne = false;
  let powodPelnego = '';
  if (!_ukladHistoriaCeny) {
    pelne = true; powodPelnego = 'brak modelu układu arkusza';
  } else if (_ukladObceWiersze > 0) {
    pelne = true; powodPelnego = _ukladObceWiersze + ' wierszy bez poprawnego klucza do usunięcia';
  } else if (_ukladDuplikaty > 0) {
    pelne = true; powodPelnego = _ukladDuplikaty + ' zdublowanych kluczy do scalenia';
  } else if (_ukladPozaPorzadkiem > _ukladLiczbaKluczy * HISTORIA_CENY_PROG_UPORZADKOWANIA) {
    pelne = true;
    powodPelnego = 'porządkowanie — ' + _ukladPozaPorzadkiem + ' z ' + _ukladLiczbaKluczy
      + ' wierszy poza kolejnością';
  }

  // ── Delta wobec tego, co fizycznie leży w arkuszu ────────────────────────
  const zmienione = [];   // { w: numer wiersza, v: nowa treść }
  const nowe = [];        // treść wierszy do doklejenia na końcu
  if (!pelne) {
    let znanych = 0;
    klucze.forEach(function(klucz) {
      const v = _wierszCen(klucz, mapa[klucz]);
      const stary = _ukladHistoriaCeny[klucz];
      if (!stary) { nowe.push(v); return; }
      znanych++;
      if (!_rowneWierszeCen(stary.v, v)) zmienione.push({ w: stary.w, v: v });
    });
    // Klucz, który zniknął z mapy, zostawiłby nieaktualny wiersz - usunąć go umie tylko pełne przepisanie.
    if (znanych < _ukladLiczbaKluczy) {
      pelne = true;
      powodPelnego = 'z arkusza ubyło ' + (_ukladLiczbaKluczy - znanych) + ' kluczy';
    } else if (zmienione.length === 0 && nowe.length === 0) {
      Logger.log('Historia - ceny: bez zmian (' + klucze.length + ' wierszy) — pomijam zapis.');
      return;
    }
  }

  // Ostrzeżenie w logu, gdy pełne przepisanie może nie zmieścić się przed twardym limitem - zapis
  // i tak idzie, bo pobrane notowania żyją tylko w pamięci.
  if (_startPrzebieguMs && pelne) {
    const zostaloMs = HISTORIA_TWARDY_LIMIT_MS - (Date.now() - _startPrzebieguMs);
    const potrzebaMs = _szacowanyCzasZapisuCenMs(klucze.length);
    if (potrzebaMs > zostaloMs) {
      Logger.log('Historia - ceny: UWAGA — pełne przepisanie ' + klucze.length
        + ' wierszy potrzebuje ok. ' + Math.round(potrzebaMs / 1000)
        + ' s, a do twardego limitu zostało ok. ' + Math.round(zostaloMs / 1000)
        + ' s. Zapisuję mimo to, żeby nie stracić pobranych notowań.');
    }
  }

  if (pelne) {
    _zapiszHistoriaCenyPelne(sh, mapa, powodPelnego, tZapis);
    // Pełne przepisanie zmienia numery wszystkich wierszy — model i surowy odczyt trzeba zbudować od nowa.
    _uniewaznijCacheHistoriaCeny();
  } else {
    _zapiszHistoriaCenyRoznicowo(sh, zmienione, nowe, tZapis);
    _uzupelnijModelPoZapisieRoznicowym(zmienione, nowe);
  }
}

// Po zapisie różnicowym mapa w pamięci jest zgodna z arkuszem, więc zamiast ponownego odczytu
// całej zakładki dopisujemy do modelu układu i surowego odczytu dokładnie to, co trafiło do arkusza.
// To jedyny writer tej zakładki, więc model nie może rozjechać się z jej treścią.
function _uzupelnijModelPoZapisieRoznicowym(zmienione, nowe) {
  const surowe = _surowaHistoriaCenyCache;
  zmienione.forEach(function(z) {
    _ukladHistoriaCeny[z.v[0] + '|' + z.v[1]].v = z.v;
    if (surowe) surowe[z.w - 2] = z.v;
  });
  const pierwszyNowy = _ukladLiczbaKluczy + 2;
  nowe.forEach(function(v, i) {
    _ukladHistoriaCeny[v[0] + '|' + v[1]] = { w: pierwszyNowy + i, v: v };
    if (surowe) surowe.push(v);
    const ost = _ukladOstatniWiersz;
    if (ost && (v[0] < ost[0] || (v[0] === ost[0] && v[1] < ost[1]))) _ukladPozaPorzadkiem++;
    _ukladOstatniWiersz = [v[0], v[1]];
  });
  _ukladLiczbaKluczy += nowe.length;
  // Nic nie czeka już na zapis; rezerwa włączy się znowu przy kolejnym pobraniu.
  _oczekujaceNoweWierszeCen = 0;
  _rezerwaZapisCenAktywnaMs = 0;
  _ustawRezerweZapisuCen();
}

// Pełne przepisanie zakładki (ścieżka awaryjna i porządkująca): najpierw zapis, potem czyszczenie
// ogona - tego cache'u nie da się odtworzyć przeliczeniem (zescrapowane notowania, ręczne korekty).
function _zapiszHistoriaCenyPelne(sh, mapa, powod, tZapis) {
  const wiersze = _wierszeDoZapisuCen(mapa);
  const ostatni = sh.getLastRow();
  if (wiersze.length > 0) sh.getRange(2, 1, wiersze.length, 6).setValues(wiersze);
  const pierwszyDoCzyszczenia = wiersze.length + 2;
  if (ostatni >= pierwszyDoCzyszczenia) {
    sh.getRange(pierwszyDoCzyszczenia, 1, ostatni - pierwszyDoCzyszczenia + 1, 6).clearContent();
  }
  // Kolumna F (Jakość) — formatowanie ustawiane tu, jedynym wspólnym miejscu zapisu dla wszystkich kolektorów.
  if (FORMATOWANIE_JAKOSCI_W_SKRYPCIE) _ustawFormatowanieJakosci(sh, 6 /* F: Jakość */, wiersze.length + 1);
  // Przycięcie pustych wierszy i kolumn (insertSheet daje 26 kolumn, używamy 6), żeby cache nie
  // dobijał pliku do bramki HISTORIA_LIMIT_KOMOREK_*.
  _przytnijNadmiarArkusza(sh, wiersze.length + 1, 6);

  // Przyrost liczby wierszy = nowe notowania - dowód postępu dla łańcucha dokańczania.
  _nowychWierszyCen += Math.max(0, wiersze.length - Math.max(0, ostatni - 1));

  Logger.log('Historia - ceny: PEŁNE przepisanie ' + wiersze.length + ' wierszy w '
    + Math.round((new Date() - tZapis) / 100) / 10 + ' s (' + powod + ').');
}

// Zapis różnicowy — punktowa aktualizacja zmienionych wierszy plus jeden blok doklejony na końcu.
// Koszt przestaje zależeć od rozmiaru zakładki, a zaczyna od liczby zmian: w typowym ogniwie
// kolektor pobiera tysiące notowań, z których realnie nowych są pojedyncze sztuki.
function _zapiszHistoriaCenyRoznicowo(sh, zmienione, nowe, tZapis) {
  // Zmienione wiersze sklejamy w bloki; bloki oddzielone krótką przerwą idą jednym setValues,
  // a wiersze z przerwy dostają swoją obecną treść ze wspólnego surowego odczytu.
  let blokow = 0, zapisanychWierszy = 0;
  const surowe = _surowaHistoriaCenyCache;
  const maxLuka = surowe ? HISTORIA_CENY_SKLEJ_LUKA_WIERSZY : 0;
  if (zmienione.length > 0) {
    zmienione.sort(function(a, b) { return a.w - b.w; });
    let i = 0;
    while (i < zmienione.length) {
      let j = i;
      while (j + 1 < zmienione.length && zmienione[j + 1].w - zmienione[j].w <= maxLuka + 1) j++;
      const tresc = [];
      let k = i;
      for (let w = zmienione[i].w; w <= zmienione[j].w; w++) {
        if (k <= j && zmienione[k].w === w) {
          tresc.push(zmienione[k].v);
          k++;
        } else {
          // Data z komórki typu Date zapisywana jako tekst, w formacie kolumny B.
          const r = surowe[w - 2].slice();
          r[1] = _dataDoISO(r[1]) || r[1];
          tresc.push(r);
        }
      }
      sh.getRange(zmienione[i].w, 1, tresc.length, 6).setValues(tresc);
      blokow++;
      zapisanychWierszy += tresc.length;
      i = j + 1;
    }
  }

  if (nowe.length > 0) {
    // Siatka bywa przycięta co do wiersza (_przytnijNadmiarArkusza), więc przed doklejeniem
    // trzeba się upewnić, że jest gdzie pisać — inaczej setValues wyjdzie poza zakres.
    const pierwszyNowy = _ukladLiczbaKluczy + 2;
    const potrzeba = pierwszyNowy + nowe.length - 1;
    if (sh.getMaxRows() < potrzeba) sh.insertRowsAfter(sh.getMaxRows(), potrzeba - sh.getMaxRows());
    sh.getRange(pierwszyNowy, 1, nowe.length, 6).setValues(nowe);
    if (FORMATOWANIE_JAKOSCI_W_SKRYPCIE) _ustawFormatowanieJakosci(sh, 6 /* F: Jakość */, potrzeba);
    _nowychWierszyCen += nowe.length;
  }

  // Przycięcie pustego ogona - pełne przepisanie zdarza się rzadko, więc bez tego puste wiersze
  // by się kumulowały; kolumn zakładka ma dokładnie 6.
  _przytnijNadmiarArkusza(sh, _ukladLiczbaKluczy + 1 + nowe.length, 6);

  Logger.log('Historia - ceny: zapis różnicowy — ' + zmienione.length + ' zmienionych ('
    + blokow + ' blok(ów), ' + zapisanychWierszy + ' wierszy zapisanych), ' + nowe.length + ' nowych, w '
    + Math.round((new Date() - tZapis) / 100) / 10 + ' s.');
}

// Wiersz arkusza w postaci zapisywanej — jedno miejsce, żeby model układu i zapis nigdy
// nie rozjechały się na domyślnych wartościach kolumn.
function _wierszCen(klucz, w) {
  const p = klucz.split('|');
  return [p[0], p[1], w.kurs, w.waluta || 'PLN', w.zrodlo || 'Ręcznie', w.jakosc || ''];
}

// Porównanie treści wiersza. Celowo luźne na typie kursu (z arkusza bywa liczbą, ze scrapingu
// napisem), bo różnica typu przy tej samej wartości nie jest zmianą wartą zapisu.
function _rowneWierszeCen(a, b) {
  for (let i = 0; i < 6; i++) {
    if (i === 2) { if (Number(a[2]) !== Number(b[2])) return false; continue; }
    if (String(a[i]) !== String(b[i])) return false;
  }
  return true;
}

// Licznik awarii BiznesRadar; po 3 oznacza źródło jako niedostępne
// (te same właściwości Script Properties co w daneGieldowe.js).
function _tfiZlicznBlad(props) {
  const n = Number(props.getProperty('br_fail_count') || '0') + 1;
  props.setProperty('br_fail_count', String(n));
  if (n >= 3) {
    props.setProperty('br_status', '0');
    Logger.log('BiznesRadar: ' + n + ' awarie — oznaczam źródło jako niedostępne.');
  } else {
    Logger.log('BiznesRadar: awaria nr ' + n + ' / 3.');
  }
}

// Pobiera i parsuje jedną stronę "notowania historyczne" BiznesRadar.
// Zwraca { ok, rows: [{ data:'YYYY-MM-DD', kurs:Number }], maxStrona:Number }.
function _pobierzStroneTFI(url, ticker) {
  let response;
  try {
    response = UrlFetchApp.fetch(url, {
      method: 'get',
      muteHttpExceptions: true,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
  } catch (e) {
    Logger.log('BiznesRadar TFI: błąd połączenia (' + ticker + '): ' + e.message);
    return { ok: false, notFound: false, rows: [], maxStrona: 0 };
  }
  const code = response.getResponseCode();
  // 404 = BiznesRadar nie zna funduszu, a nie awaria serwisu - bez naliczania awarii
  // (jak w _pobierzStroneCatalyst()).
  if (code === 404) {
    return { ok: false, notFound: true, rows: [], maxStrona: 0 };
  }
  if (code !== 200) {
    Logger.log('BiznesRadar TFI: HTTP ' + code + ' dla ' + url + '.');
    return { ok: false, notFound: false, rows: [], maxStrona: 0 };
  }
  const p = _parsujStroneTFI(response.getContentText(), ticker);
  return { ok: true, notFound: false, rows: p.rows, maxStrona: p.maxStrona };
}

// Wydziela z HTML wiersze tabeli qTableFull (malejąco po dacie) oraz liczbę
// stron z linków paginacji ",N".
function _parsujStroneTFI(html, ticker) {
  const tab = html.match(/<table class="qTableFull">([\s\S]*?)<\/table>/);
  const rows = [];
  if (tab) {
    const re = /<td>\s*(\d{2})\.(\d{2})\.(\d{4})\s*<\/td>\s*<td>\s*([\d.,]+)\s*<\/td>/g;
    let m;
    while ((m = re.exec(tab[1])) !== null) {
      const kurs = Number(m[4].replace(/\s/g, '').replace(',', '.'));
      if (!isNaN(kurs)) rows.push({ data: m[3] + '-' + m[2] + '-' + m[1], kurs: kurs });
    }
  } else {
    Logger.log('BiznesRadar TFI: brak tabeli qTableFull dla ' + ticker
      + ' — struktura strony mogła się zmienić.');
  }

  let maxStrona = 1;
  const tickerRe = String(ticker).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reStrony = new RegExp('notowania-historyczne/' + tickerRe + ',(\\d+)', 'g');
  let s;
  while ((s = reStrony.exec(html)) !== null) maxStrona = Math.max(maxStrona, Number(s[1]));

  return { rows: rows, maxStrona: maxStrona };
}


// Pobiera jedną stronę "notowania historyczne" BiznesRadar dla obligacji.
// Zwraca { ok, notFound, rows: [{ data:'YYYY-MM-DD', kursProc:Number }], maxStrona }.
// notFound=true dla HTTP 404 (obligacja nienotowana) — wołający pomija ticker
// bez naliczania awarii bezpiecznikowi.
function _pobierzStroneCatalyst(url, ticker) {
  let response;
  try {
    response = UrlFetchApp.fetch(url, {
      method: 'get',
      muteHttpExceptions: true,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
  } catch (e) {
    Logger.log('BiznesRadar Catalyst: błąd połączenia (' + ticker + '): ' + e.message);
    return { ok: false, notFound: false, rows: [], maxStrona: 0 };
  }
  const code = response.getResponseCode();
  if (code === 404) {
    return { ok: false, notFound: true, rows: [], maxStrona: 0 };
  }
  if (code !== 200) {
    Logger.log('BiznesRadar Catalyst: HTTP ' + code + ' dla ' + url + '.');
    return { ok: false, notFound: false, rows: [], maxStrona: 0 };
  }
  const p = _parsujStroneCatalyst(response.getContentText(), ticker);
  return { ok: true, notFound: false, rows: p.rows, maxStrona: p.maxStrona };
}

// Wydziela z HTML wiersze tabeli qTableFull obligacji (7 kolumn:
// Data | Otwarcie | Max | Min | Zamknięcie | Wolumen | Obrót) — bierzemy Datę
// i Zamknięcie. Wiersze malejąco po dacie. maxStrona z linków paginacji ",N".
function _parsujStroneCatalyst(html, ticker) {
  const tab = html.match(/<table class="qTableFull">([\s\S]*?)<\/table>/);
  const rows = [];
  if (tab) {
    const reWiersz = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
    let mr;
    while ((mr = reWiersz.exec(tab[1])) !== null) {
      const komorki = (mr[1].match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map(function(c) {
        return c.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
      });
      if (komorki.length < 5) continue; // wiersz nagłówka (<th>) lub niepełny
      const md = komorki[0].match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
      if (!md) continue;
      const kursProc = Number(komorki[4].replace(/\s/g, '').replace(',', '.'));
      if (isNaN(kursProc)) continue;
      rows.push({ data: md[3] + '-' + md[2] + '-' + md[1], kursProc: kursProc });
    }
  } else {
    Logger.log('BiznesRadar Catalyst: brak tabeli qTableFull dla ' + ticker
      + ' — struktura strony mogła się zmienić.');
  }

  let maxStrona = 1;
  const tickerRe = String(ticker).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reStrony = new RegExp('notowania-historyczne/' + tickerRe + ',(\\d+)', 'g');
  let s;
  while ((s = reStrony.exec(html)) !== null) maxStrona = Math.max(maxStrona, Number(s[1]));

  return { rows: rows, maxStrona: maxStrona };
}
