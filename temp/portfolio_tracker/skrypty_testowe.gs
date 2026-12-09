// ============================================================
// NARZĘDZIA SERWISOWE
// ============================================================
// Funkcje uruchamiane ręcznie z edytora Apps Script (Rozszerzenia → Apps Script → wybór funkcji
// na liście → Uruchom). Nie woła ich żadne menu, panel ani wyzwalacz. Wynik każdej funkcji
// pojawia się w dzienniku wykonania (Wykonania → wybrane uruchomienie).
//
// Narzędzia serwisowe dla użytkowników. Bezpieczne dla danych: nie zmieniają
// transakcji ani zakładek z historią. Funkcje z prefiksem `audyt_` wyłącznie czytają i wypisują
// raport; pozostałe czyszczą wewnętrzne znaczniki stanu skryptu.
// ============================================================

// Rozmiar pliku wobec limitu Google Sheets: 10 mln komórek na cały plik, liczone łącznie dla
// wszystkich zakładek. Do limitu wlicza się cała siatka zakładki (wszystkie wiersze × kolumny),
// także puste komórki. Raport pokazuje dla każdej zakładki siatkę i faktycznie użyty zakres -
// różnica to miejsce do odzyskania przez usunięcie pustych wierszy i kolumn.
// Niczego nie zmienia.
function audyt_policzKomorkiArkusza() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const arkusze = ss.getSheets();
  const LIMIT = 10000000;

  let sumaSiatka = 0, sumaUzyte = 0;
  const wiersze = arkusze.map(function(sh) {
    const siatka = sh.getMaxRows() * sh.getMaxColumns();
    const uzyte  = sh.getLastRow() * sh.getLastColumn();
    sumaSiatka += siatka;
    sumaUzyte  += uzyte;
    return { nazwa: sh.getName(), siatka: siatka, uzyte: uzyte };
  });
  wiersze.sort(function(a, b) { return b.siatka - a.siatka; });

  const L = [];
  L.push('════════ LICZBA KOMÓREK W CAŁYM PLIKU ════════');
  L.push('Plik: ' + ss.getName() + '  (' + arkusze.length + ' zakładek)');
  L.push('─────────────────────────────────────────────────────────────');
  wiersze.forEach(function(w) {
    L.push('  ' + w.nazwa + ': siatka=' + w.siatka.toLocaleString('pl-PL') +
           '  użyte=' + w.uzyte.toLocaleString('pl-PL'));
  });
  L.push('─────────────────────────────────────────────────────────────');
  L.push('SUMA (siatka, liczy się do limitu 10 mln): ' + sumaSiatka.toLocaleString('pl-PL') +
         '  (' + (sumaSiatka / LIMIT * 100).toFixed(1) + '% limitu)');
  L.push('SUMA (realnie użyte komórki)              : ' + sumaUzyte.toLocaleString('pl-PL'));
  L.push('Rezerwa do limitu 10 mln                   : ' + (LIMIT - sumaSiatka).toLocaleString('pl-PL'));
  L.push('════════ KONIEC ════════');
  Logger.log(L.join('\n'));

  return { plik: ss.getName(), sumaSiatka: sumaSiatka, sumaUzyte: sumaUzyte, arkusze: wiersze };
}

// Odblokowanie paneli „Historia estymacja" i „Uzupełnij Historia", gdy panel uparcie pokazuje, że
// przeliczenie albo dokańczanie w tle wciąż trwa, choć nic już nie działa. Najpierw sprawdź
// w edytorze Apps Script: Wykonania (czy coś jest „W toku") i Wyzwalacze (czy jest wyzwalacz
// historiaEstymacjaKontynuacja albo historiaZbiorczaKontynuacja). Jeśli nic nie trwa, a panel
// blokuje, zostały znaczniki po awaryjnie przerwanym przebiegu. Funkcja kasuje je dla obu paneli
// (blokada działa w obie strony) razem z wiszącymi wyzwalaczami. Zakładek nie dotyka.
function resetStanHistoriaEstymacja() {
  const propsSkryptu = PropertiesService.getScriptProperties();
  const propsUzytkownika = PropertiesService.getUserProperties();

  propsSkryptu.deleteProperty(HISTORIA_KONTYNUACJA);
  propsSkryptu.deleteProperty(HISTORIA_BEZPIECZNIK);
  propsUzytkownika.deleteProperty(HISTORIA_PANEL_PROP_START);
  deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);

  propsSkryptu.deleteProperty(HISTORIA_ZBIORCZA_KONTYNUACJA);
  propsSkryptu.deleteProperty(HISTORIA_ZBIORCZA_BEZPIECZNIK);
  propsUzytkownika.deleteProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);

  Logger.log('Zresetowano stan łańcuchów obu paneli — Historia estymacja i Uzupełnij Historia '
    + '(kontynuacja, bezpiecznik, blokada panelu, triggery). Panele powinny teraz otworzyć się '
    + 'normalnie. Transakcje, Historia - estymacja i Historia nietknięte.');
}

// Odblokowanie samego panelu „Uzupełnij Historia" - jak resetStanHistoriaEstymacja(), tylko dla
// łańcucha przepisywania zakładki „Historia". Zakładka zostaje bez zmian; jeśli przerwany
// przebieg zapisał ją częściowo, po resecie uruchom „Przepisz całość" jeszcze raz.
function resetStanHistoriaZbiorczej() {
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_ZBIORCZA_KONTYNUACJA);
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_ZBIORCZA_BEZPIECZNIK);
  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);
  Logger.log('Zresetowano stan łańcucha „Uzupełnij Historia" (kontynuacja, bezpiecznik, trigger). '
    + 'Zakładka ' + shHistoria + ' nietknięta — jeśli była zapisana częściowo, uruchom „Przepisz całość" ponownie.');
}

// Czyści pamięć prób pobrania cen: skrypt pamięta, o co i kiedy pytał każde źródło oraz od kiedy
// źródło ma dane, żeby nie pytać w kółko o to samo. Zwykle nie trzeba tego ruszać - wpisy same
// wygasają po kilku dniach, a tryb „Pobierz wszystko od nowa" je pomija. Przydaje się, gdy
// źródło dodało starsze notowania, których wcześniej nie miało, a skrypt dalej ich nie pobiera.
// Nie dotyka „Historia - ceny" ani „Historia - estymacja".
function wyczyscPamiecProbPobran() {
  const props = PropertiesService.getScriptProperties();
  // Pamięć jest rozbita na kilka właściwości; kasujemy też starszy, pojedynczy klucz.
  const klucze = [HISTORIA_PROBY_PROP];
  for (let i = 0; i < HISTORIA_PROBY_SHARDY; i++) klucze.push(HISTORIA_PROBY_PROP_PREFIX + i);

  const istniejace = props.getProperties();
  let usuniete = 0;
  klucze.forEach(function(k) {
    if (istniejace[k] === undefined) return;
    props.deleteProperty(k);
    usuniete++;
  });

  Logger.log('Wyczyszczono pamięć prób pobrania (' + usuniete + ' właściwości). '
    + 'Najbliższy przebieg w trybie „zapisane dane" sprawdzi każde źródło od nowa. '
    + 'Arkusze nietknięte.');
}

// Zużycie magazynu właściwości skryptu (Script Properties), w którym skrypt trzyma swój stan.
// Magazyn ma dwa limity: 9 KB na pojedynczą wartość i 500 KB łącznie. Raport pokazuje każdy
// klucz z rozmiarem i procentem limitu 9 KB, sumę wobec limitu 500 KB, a dla kluczy z mapą JSON
// liczbę wpisów i średni rozmiar wpisu. Najwięcej mówi uruchomiony tuż po dużym przeliczeniu
// historii. Niczego nie zmienia.
function audyt_rozmiarScriptProperties() {
  const LIMIT_WARTOSCI = 9 * 1024;
  const LIMIT_MAGAZYNU = 500 * 1024;

  let wszystkie;
  try {
    wszystkie = PropertiesService.getScriptProperties().getProperties();
  } catch (e) {
    Logger.log('BŁĄD: nie udało się odczytać właściwości skryptu (' + e + ').');
    return;
  }

  const klucze = Object.keys(wszystkie);
  if (klucze.length === 0) {
    Logger.log('Magazyn właściwości skryptu jest pusty.');
    return;
  }

  // Rozmiar w bajtach UTF-8 - polskie znaki zajmują po 2 bajty.
  const bajty = function(tekst) { return Utilities.newBlob(tekst).getBytes().length; };

  let suma = 0;
  const pozycje = klucze.map(function(k) {
    const wartosc = wszystkie[k] || '';
    const rozmiar = bajty(k) + bajty(wartosc);
    suma += rozmiar;

    // Liczba wpisów, jeśli wartość to mapa JSON.
    let wpisy = null;
    try {
      const parsed = JSON.parse(wartosc);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        wpisy = Object.keys(parsed).length;
      }
    } catch (e) { /* nie JSON — normalne dla liczników i znaczników */ }

    return { klucz: k, rozmiar: rozmiar, wpisy: wpisy };
  });

  pozycje.sort(function(a, b) { return b.rozmiar - a.rozmiar; });

  const L = [];
  L.push('=== Zużycie Script Properties ===');
  L.push('Kluczy: ' + klucze.length + '. Łącznie: ' + suma + ' B ('
    + (Math.round(suma / LIMIT_MAGAZYNU * 1000) / 10) + '% limitu 500 KB).');
  L.push('');
  L.push('Klucz | rozmiar | % limitu 9 KB | wpisy | śr. wpis');
  pozycje.forEach(function(p) {
    const proc = Math.round(p.rozmiar / LIMIT_WARTOSCI * 1000) / 10;
    const sredni = (p.wpisy > 0) ? (Math.round(p.rozmiar / p.wpisy * 10) / 10) + ' B' : '-';
    L.push('  ' + p.klucz + ' | ' + p.rozmiar + ' B | ' + proc + '% | '
      + (p.wpisy === null ? '-' : p.wpisy) + ' | ' + sredni
      + (proc >= 85 ? '   <-- BLISKO LIMITU WARTOŚCI' : ''));
  });

  // Pamięć prób jest rozbita na kilka właściwości - linia zbiorcza pokazuje jej łączną pojemność.
  let probyBajty = 0;
  let probyWpisy = 0;
  let probySzardow = 0;
  pozycje.forEach(function(p) {
    if (p.klucz.indexOf(HISTORIA_PROBY_PROP) !== 0) return;
    probyBajty += p.rozmiar;
    probyWpisy += (p.wpisy || 0);
    probySzardow++;
  });
  if (probySzardow > 0) {
    const sredni = probyWpisy > 0 ? probyBajty / probyWpisy : 0;
    L.push('');
    L.push('Pamięć prób pobrania: ' + probyWpisy + ' wpisów w ' + probySzardow
      + ' właściwościach, ' + probyBajty + ' B, śr. ' + (Math.round(sredni * 10) / 10) + ' B/wpis.');
    if (sredni > 0) {
      L.push('  Pojemność przy obecnej liczbie shardów: ok. '
        + Math.round(HISTORIA_PROBY_SHARDY * HISTORIA_PROBY_MAX_BAJTOW / sredni) + ' wpisów.');
    }
  }

  Logger.log(L.join('\n'));
}

// Sprawdza, czy serwery Google (z których działa skrypt) mogą połączyć się ze stronami, z których
// arkusz pobiera dane obligacji: strona MF z plikiem oprocentowania, sam plik XLS, współczynniki
// indeksacji, GUS, biblioteka do odczytu XLS oraz źródła zastępcze i adres kontrolny. Każdy adres
// dostaje jedną próbę, a wynik trafia do dziennika od razu - połączenie z zablokowanym serwerem
// może wisieć do przekroczenia czasu, więc raport musi przetrwać przerwanie przebiegu.
// Adresy spoza gov.pl idą pierwsze. Niczego nie zmienia w arkuszu.
function audyt_dostepGovPl() {
  const ADRESY = [
    { opis: 'Kontrola: google.com',               url: 'https://www.google.com/' },
    { opis: 'GitHub (raw)',                       url: 'https://raw.githubusercontent.com/github/gitignore/main/README.md' },
    { opis: 'Biblioteka XLS (cdn.sheetjs.com)',   url: 'https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js' },
    { opis: 'obligacjeskarbowe.pl',               url: 'https://www.obligacjeskarbowe.pl/' },
    { opis: 'GUS (inflacja)',                     url: 'https://stat.gov.pl/' },
    { opis: 'GUS - nowy portal',                  url: 'https://new.stat.gov.pl/' },
    { opis: 'GUS - nowy portal publikacji (CSV)', url: 'https://publikacje.new.stat.gov.pl/portal-publikacje/miesieczne-wskazniki-cen-towarow-i-uslug-konsumpcyjnych-od-1982-r' },
    { opis: 'GUS - stara strona z CSV inflacji',  url: 'https://stat.gov.pl/obszary-tematyczne/ceny-handel/wskazniki-cen/wskazniki-cen-towarow-i-uslug-konsumpcyjnych-pot-inflacja-/miesieczne-wskazniki-cen-towarow-i-uslug-konsumpcyjnych-od-1982-roku/' },
    { opis: 'GUS - API DBW, inflacja X 2026',     url: 'https://api-dbw.stat.gov.pl/api/1.1.0/variable/variable-data-section?id-zmienna=305&id-przekroj=1722&id-rok=2026&id-okres=256&ile-na-stronie=5000&numer-strony=0&lang=pl' },
    { opis: 'GUS - API Dziedzinowych Baz Wiedzy', url: 'https://api-dbw.stat.gov.pl/api/1.1.0/area/area-area' },
    { opis: 'GUS - API Banku Danych Lokalnych',   url: 'https://bdl.stat.gov.pl/api/v1/subjects?format=json' },
    { opis: 'NBP - API kursów walut',             url: 'https://api.nbp.pl/api/exchangerates/tables/A/?format=json' },
    { opis: 'Blog (cyber_folks) - plik statyczny', url: 'https://portfoliotracker.pl/wp-includes/css/dist/block-library/style.min.css' },
    { opis: 'Blog (cyber_folks) - robots.txt',    url: 'https://portfoliotracker.pl/robots.txt' },
    { opis: 'Strona MF z plikiem oprocentowania', url: 'https://www.gov.pl/web/finanse/obligacje-detaliczne1' },
    { opis: 'Plik XLS MF (bezpośrednio)',         url: 'https://www.gov.pl/attachment/5f04608e-880a-4f67-9115-cbe91b17cc4d' },
    { opis: 'Współczynniki indeksacji (IZ)',      url: 'https://www.gov.pl/web/finanse/wspolczynniki-indeksacji2' },
    { opis: 'Strona główna gov.pl',               url: 'https://www.gov.pl/' }
  ];
  // Zapas wobec limitu 6 minut na uruchomienie - po jego przekroczeniu kolejne adresy są pomijane.
  const BUDZET_MS = 4.5 * 60 * 1000;
  const start = Date.now();

  Logger.log('════════ DOSTĘP DO ŹRÓDEŁ DANYCH OBLIGACJI ════════ Uruchomiono: ' + Utilities.formatDate(new Date(),
    SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss'));

  // Adres IP, z którego wychodzą zapytania skryptu - potrzebny, jeśli trzeba będzie zgłosić blokadę.
  try {
    Logger.log('Adres IP serwera Google: ' + UrlFetchApp.fetch('https://api.ipify.org', { muteHttpExceptions: true }).getContentText());
  } catch (e) {
    Logger.log('Adres IP serwera Google: nie udało się ustalić (' + e.message + ')');
  }

  ADRESY.forEach(function(a) {
    if (Date.now() - start > BUDZET_MS) {
      Logger.log('POMINIĘTO (brak czasu) ' + a.opis + ' - ' + a.url);
      return;
    }
    const t0 = Date.now();
    let wynik;
    try {
      const odp = UrlFetchApp.fetch(a.url, { muteHttpExceptions: true, followRedirects: true });
      const kod = odp.getResponseCode();
      wynik = (kod === 200 ? 'OK     ' : 'BŁĄD   ') + 'HTTP ' + kod + ', ' + odp.getContent().length + ' B';
      // Przy odpowiedzi innej niż 200 początek treści zwykle mówi, kto i dlaczego odmówił.
      if (kod !== 200) wynik += ', treść: ' + odp.getContentText().replace(/\s+/g, ' ').substring(0, 150);
    } catch (e) {
      wynik = 'BŁĄD   WYJĄTEK: ' + e.message;
    }
    Logger.log(wynik + ' (' + Math.round((Date.now() - t0) / 1000) + ' s) - ' + a.opis + ' - ' + a.url);
  });

  Logger.log('════════ KONIEC ════════ Czas całości: ' + Math.round((Date.now() - start) / 1000) + ' s');
}