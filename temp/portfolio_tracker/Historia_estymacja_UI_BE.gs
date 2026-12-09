// ============================================================
// Historia estymacja — panel sterujący (UI) + wejście backendu
// ============================================================
// Panel uruchamia przeliczenie historii (pełny lub częściowy zakres, z
// szacowaniem lub bez, z użyciem wcześniej zebranych danych lub od nowa).

// Właściwości użytkownika (per użytkownik+skrypt): START = znacznik trwającego przebiegu (chroni przed
// odpaleniem drugiego z innej karty); RAPORT = ostatni niepokazany raport, kasowany po pokazaniu.
const HISTORIA_PANEL_PROP_START  = 'historia_panel_start';
const HISTORIA_PANEL_PROP_RAPORT = 'historia_panel_raport';

// Trwały ostatni raport (ScriptProperties, współdzielony) — NIGDY kasowany, do obejrzenia z menu dowolną liczbę razy.
const HISTORIA_OSTATNI_RAPORT = 'historia_ostatni_raport';

// Stan łańcucha dokańczania przez jednorazowe triggery - JSON { ogniwo, opcje, tickeryPokryte,
// czasLacznieSek, wykonania, proba, odroczenia, rozpoczeto }. Klucz istnieje tylko, gdy łańcuch trwa.
const HISTORIA_KONTYNUACJA        = 'historia_kontynuacja';
const HISTORIA_KONTYNUACJA_HANDLER = 'historiaEstymacjaKontynuacja';

// "Dead man's switch" (patrz HISTORIA_BEZPIECZNIK_ZA_MS) — zapasowy punkt startu wyłącznie dla ogniwa 1 (z panelu).
const HISTORIA_BEZPIECZNIK = 'historia_bezpiecznik_ogniwo1';

// Ile minut od startu uznajemy przebieg za wciąż aktywny — po tym czasie znacznik uznajemy za martwy (poprzedni przebieg padł awaryjnie).
const HISTORIA_PANEL_TRWA_MIN = 8;

// HISTORIA_KONTYNUACJA_MAX_MIN (próg martwego łańcucha) jest wyliczany w Historia_estymacja.js
// z HISTORIA_MAX_OGNIW — tam, gdzie stałe, z których powstaje.

// Ślad po wygaszonym łańcuchu — panel pokazuje ostrzeżenie raz i kasuje klucz.
const HISTORIA_LANCUCH_WYGASL = 'historia_lancuch_wygasl';

// Ile razy ogniwo może odroczyć start, gdy druga strona klastra pracuje na tych samych zakładkach
// (odroczenie = jeden odstęp triggera); potem łańcuch się poddaje, żeby nie zszyć wyniku z dwóch wersji.
const HISTORIA_KOLIZJA_MAX_ODROCZEN = 3;

// Ile razy z rzędu ogniwo może paść awaryjnie (twarde zabicie, wznowienie bezpiecznikiem), zanim
// łańcuch się podda - osobno od HISTORIA_MAX_OGNIW, bo twarde zabicie zawsze oznacza defekt.
const HISTORIA_MAX_PROB_BEZPIECZNIKA = 5;

/**
 * Czy jest aktywny przebieg wywołany z tego panelu (dla tego użytkownika).
 * Samoczyszcząca się: martwy (zbyt stary) znacznik jest kasowany i traktowany
 * jako "nie trwa".
 */
function _czyPrzeliczenieHistoriiWToku() {
  const props = PropertiesService.getUserProperties();
  const start = props.getProperty(HISTORIA_PANEL_PROP_START);
  if (!start) return false;

  const minutyOd = (Date.now() - Number(start)) / 60000;
  if (minutyOd > HISTORIA_PANEL_TRWA_MIN) {
    props.deleteProperty(HISTORIA_PANEL_PROP_START);
    return false;
  }
  return true;
}

/**
 * Czy druga strona klastra (panel „Uzupełnij Historia") właśnie pracuje — i dlaczego to nas blokuje.
 *
 * Oba przeliczenia dotykają tej samej zakładki: generujHistorieZbiorcza() czyta
 * „Historia - estymacja" porcjami przez kilkadziesiąt sekund, a generujHistorieEstymacja()
 * przepisuje ją jednym blokiem. Zapis w środku odczytu daje agregat zszyty z dwóch różnych wersji
 * arkusza, a przy dokańczaniu jest gorzej: zapamiętany numer wiersza źródła może się w międzyczasie
 * przesunąć. Dlatego blokada jest twarda w obie strony.
 *
 * Sprawdzamy oba znaczniki drugiej strony — łańcuch dokańczania ORAZ pojedynczy przebieg w toku.
 * Sam łańcuch nie wystarcza: między ogniwami klucz kontynuacji żyje, ale przebieg nie trwa, a sam
 * znacznik „w toku" nie wystarcza, bo między ogniwami go nie ma.
 *
 * @return {string} gotowy komunikat dla użytkownika albo '' gdy nic nie blokuje.
 */
function _blokadaOdHistoriiZbiorczej() {
  // Wołamy _wczytajKontynuacjeZbiorczej(), a nie surową właściwość — ta funkcja sama wygasza
  // martwy stan łańcucha (HISTORIA_KONTYNUACJA_MAX_MIN), więc blokada nigdy nie jest wieczna.
  const kontynuacja = _wczytajKontynuacjeZbiorczej();
  if (kontynuacja) {
    return 'Trwa automatyczne dokańczanie przepisywania zakładki „' + shHistoria + '" w tle '
         + '(przebieg ' + kontynuacja.ogniwo + ' z maks. ' + HISTORIA_ZBIORCZA_MAX_OGNIW + '). '
         + 'Oba przeliczenia korzystają z tych samych danych, więc nie mogą działać naraz. '
         + 'Odczekaj kilka minut i spróbuj ponownie.';
  }

  if (_czyHistoriaZbiorczaWToku()) {
    return 'Trwa przepisywanie zakładki „' + shHistoria + '" uruchomione z panelu '
         + '„Uzupełnij Historia". Oba przeliczenia korzystają z tych samych danych, więc nie mogą '
         + 'działać naraz. Odczekaj, aż się zakończy, i spróbuj ponownie.';
  }

  return '';
}

/**
 * Otwiera panel „Historia estymacja" jako okno modalne. Gdy przebieg z tego panelu wciąż trwa albo
 * czeka niepokazany raport, pokazuje to zamiast formularza.
 */
function pokazHistoriaEstymacjaModal() {
  const ui = SpreadsheetApp.getUi();

  // Trwa dokańczanie w tle (łańcuch triggerów). Nie otwieramy formularza —
  // pokazujemy stan łańcucha.
  const kontynuacja = _wczytajKontynuacje();
  if (kontynuacja) {
    ui.alert(
      'Historia estymacja',
      'Trwa automatyczne dokańczanie poprzedniego przeliczenia w tle '
      + '(przebieg ' + kontynuacja.ogniwo + ' z maks. ' + HISTORIA_MAX_OGNIW + ', co ~1 min). '
      + 'Gdy się zakończy, dostaniesz powiadomienie na dole arkusza, a podsumowanie '
      + 'będzie w menu → „Historia estymacja - ostatnie podsumowanie".',
      ui.ButtonSet.OK
    );
    return;
  }

  if (_czyPrzeliczenieHistoriiWToku()) {
    ui.alert(
      'Historia estymacja',
      'Przeliczenie uruchomione z tego panelu jeszcze trwa (może to potrwać kilka minut). ' +
      'Otwórz panel ponownie, gdy się zakończy - zobaczysz wtedy podsumowanie.',
      ui.ButtonSet.OK
    );
    return;
  }

  // Pracuje druga strona klastra — patrz _blokadaOdHistoriiZbiorczej().
  const blokadaZbiorczej = _blokadaOdHistoriiZbiorczej();
  if (blokadaZbiorczej) {
    ui.alert('Historia estymacja', blokadaZbiorczej, ui.ButtonSet.OK);
    return;
  }

  if (PropertiesService.getUserProperties().getProperty(HISTORIA_PANEL_PROP_RAPORT)) {
    pokazPodsumowanieHistoriaEstymacja();
    return;
  }

  // Ostrzeżenie (bez blokady) przy zbliżaniu się do limitu 10 mln komórek; twarda blokada zapisu
  // jest dopiero przy zapisie wyniku (status 'za-duzo').
  try {
    const komorekPliku = _policzKomorkiPliku();
    if (komorekPliku >= HISTORIA_LIMIT_KOMOREK_OSTRZEZENIE) {
      ui.alert(
        'Historia estymacja',
        'Ten plik ma już ok. ' + (Math.round(komorekPliku / 100000) / 10) + ' mln komórek '
        + '(twardy limit Google Sheets to 10 mln na cały plik). Estymowanie historii nadal '
        + 'zadziała, ale gdy plik zbliży się do ' + (HISTORIA_LIMIT_KOMOREK_BLOKADA / 1000000)
        + ' mln komórek, zapis zostanie wstrzymany. Warto przyciąć nieużywane wiersze/kolumny '
        + 'w innych zakładkach.',
        ui.ButtonSet.OK
      );
    }
  } catch (e) {
    Logger.log('pokazHistoriaEstymacjaModal: nie udało się policzyć rozmiaru pliku (' + e + ') — pomijam ostrzeżenie.');
  }

  const szablon = HtmlService.createTemplateFromFile('Historia_estymacja_modal_FE');
  ui.showModalDialog(
    // Wysokość 540 — sekcja "OBLIGACJE DETALICZNE" wymaga miejsca bez przewijania.
    szablon.evaluate().setWidth(480).setHeight(540),
    'Historia estymacja'
  );
}

/** Czy panel ma wymusić checkbox "Agreguj obligacje detaliczne" — ten sam próg co ostrzeżenie o rozmiarze pliku. */
function czyWymusicAgregacjeObligacji() {
  try {
    return _policzKomorkiPliku() >= HISTORIA_LIMIT_KOMOREK_OSTRZEZENIE;
  } catch (e) {
    Logger.log('czyWymusicAgregacjeObligacji: nie udało się policzyć rozmiaru pliku (' + e + ').');
    return false;
  }
}

/**
 * Lista unikalnych kont z arkusza „Transakcje" (cała historia), posortowana alfabetycznie — w
 * odróżnieniu od getDropDownArrayKlasyPortfolio() obejmuje też konta już zlikwidowane.
 */
function getKontaZTransakcjiHistoriaEstymacja() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(shTransakcje);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues()
    .map(function(r) { return (r[0] || '').toString().trim(); })
    .filter(function(v, i, arr) { return v && arr.indexOf(v) === i; })
    .sort();
}

/**
 * Wejście backendu dla panelu (google.script.run z Historia_estymacja_modal_FE.html, funkcja uruchom()).
 * Dla statusów 'zapisano'/'wstrzymano'/'bez-zmian'/'za-duzo'/'brak-czasu' podmienia okno na podsumowanie przed
 * powrotem do klienta; pozostałe statusy klient pokazuje sam.
 *
 * @param {Object} cfg konfiguracja zebrana w panelu (zbierzDane()):
 *   { zakresTyp:'pelny'|'czesciowy', czesciowyTryb:'ostatnieDni'|'zakresDat'|'wszystkieDni',
 *     ostatnieDni:number, dataOd:string, dataDo:string, wszystkieKonta:bool,
 *     konta:string[], szacowanieCen:bool, pobierzOdNowa:bool,
 *     agregujObligacjeDetaliczne:bool }
 * @return {Object} raport przebiegu (pole `status` + szczegóły).
 */
function uruchomHistoriaEstymacjaZPanelu(cfg) {
  cfg = cfg || {};

  let opcjeZakres = { typ: 'pelny' };

  if (cfg.zakresTyp === 'czesciowy') {
    let dataOd, dataDo;
    if (cfg.czesciowyTryb === 'ostatnieDni') {
      const n    = Math.max(1, parseInt(cfg.ostatnieDni, 10) || 1);
      const dzis = new Date();
      const od   = new Date(dzis);
      od.setDate(od.getDate() - (n - 1));
      dataOd = _formatDate(od);
      dataDo = _formatDate(dzis);
    } else if (cfg.czesciowyTryb === 'zakresDat') {
      dataOd = cfg.dataOd;
      dataDo = cfg.dataDo;
    } else if (cfg.czesciowyTryb === 'wszystkieDni') {
      // Cała historia, ale przez ścieżkę load częściowego, żeby dało się połączyć z filtrem kont.
      dataOd = '0001-01-01';
      dataDo = _formatDate(new Date());
    }

    if (!dataOd || !dataDo) {
      return { status: 'blad', komunikat: 'Nie udało się ustalić zakresu dat do przeliczenia.' };
    }

    opcjeZakres = { typ: 'czesciowy', dataOd: dataOd, dataDo: dataDo };

    // Filtr kont — gdy user odznaczył "Wszystkie konta", zawężamy przeliczenie
    // WYŁĄCZNIE do wskazanych kont; pozostałe zostają nietknięte przy scalaniu z resztą arkusza.
    if (cfg.wszystkieKonta === false) {
      const konta = Array.isArray(cfg.konta) ? cfg.konta.filter(function(k) { return k; }) : [];
      if (konta.length === 0) {
        return { status: 'blad', komunikat: 'Nie wskazano żadnego konta do przeliczenia.' };
      }
      opcjeZakres.konta = konta;
    }
  }

  if (_czyPrzeliczenieHistoriiWToku()) {
    return {
      status: 'w-toku',
      komunikat: 'Przeliczenie uruchomione z tego panelu już trwa (inna karta / poprzednie okno). '
               + 'Odczekaj, aż się zakończy, i otwórz panel ponownie - zobaczysz wtedy podsumowanie.'
    };
  }

  // Trwa dokańczanie w tle - między ogniwami znacznik HISTORIA_PANEL_PROP_START bywa skasowany.
  const kontynuacjaWToku = _wczytajKontynuacje();
  if (kontynuacjaWToku) {
    return {
      status: 'w-toku',
      komunikat: 'Trwa automatyczne dokańczanie poprzedniego przeliczenia w tle '
               + '(przebieg ' + kontynuacjaWToku.ogniwo + ' z maks. ' + HISTORIA_MAX_OGNIW + '). '
               + 'Odczekaj kilka minut i otwórz panel ponownie - zobaczysz podsumowanie.'
    };
  }

  // Pracuje druga strona klastra — patrz _blokadaOdHistoriiZbiorczej().
  const blokadaZbiorczej = _blokadaOdHistoriiZbiorczej();
  if (blokadaZbiorczej) {
    return { status: 'w-toku', komunikat: blokadaZbiorczej };
  }

  // Ostrzeżenie o „Pobierz wszystko od nowa" (wolniejsze, może "zgubić" zebrane notowania) jest
  // w samym panelu — żółty box przy wyborze „od nowa" (Historia_estymacja_modal_FE.html).

  const opcje = {
    zakres: opcjeZakres,
    // false = sprawdź "Historia - ceny", pobierz tylko czego brakuje; true = pełne pobranie od nowa.
    pobierzOdNowa: !!cfg.pobierzOdNowa,
    // Dzień sesji „od nowa" — pełne pobranie raz na dobę, liczone od dnia startu łańcucha.
    odNowaDzien: cfg.pobierzOdNowa ? _formatDate(new Date()) : '',
    szacowanieCen: !!cfg.szacowanieCen,
    // Backend liczy jeszcze raz, gdyby plik urósł między otwarciem panelu a kliknięciem "Uruchom".
    agregujObligacjeDetaliczne: (_policzKomorkiPliku() >= HISTORIA_LIMIT_KOMOREK_OSTRZEZENIE)
      || !!cfg.agregujObligacjeDetaliczne,
    // Pełny zakres zaczyna od ogniwa „tylko pobieranie"; przy komplecie cen generujHistorieEstymacja()
    // przechodzi do zapisu w tym samym wykonaniu. Load częściowy nie ma łańcucha ani bezpiecznika.
    tylkoPobieranie: (!opcjeZakres || opcjeZakres.typ === 'pelny'),
    // Identyfikator przebiegu - okno podsumowania rozpoznaje po nim raport końcowy swojego łańcucha.
    idPrzebiegu: String(Date.now())
  };

  const props = PropertiesService.getUserProperties();
  props.setProperty(HISTORIA_PANEL_PROP_START, String(Date.now()));
  // Bezpiecznik czasu (patrz _uzbrojBezpiecznikCzasu_()) tylko dla zakresu 'pelny' - load częściowy
  // po twardym zabiciu kończy się bez śladu, a użytkownik wznawia go ręcznie.
  const pelnyZakres = !opcje.zakres || opcje.zakres.typ === 'pelny';
  if (pelnyZakres) {
    // Ziarno bezpiecznika zachowuje tryb „od nowa" razem z dniem sesji: wznowienie dokańcza tę
    // samą sesję, a to, co zabite wykonanie zdążyło pobrać, bierze z cache'u.
    _zapiszBezpiecznikOgniwo1_(Object.assign({}, opcje), 0, 0,
      { wykonania: 1, czasLacznieSek: 0, rozpoczeto: Date.now() });
    _uzbrojBezpiecznikCzasu_();
  }
  let raport;
  try {
    raport = generujHistorieEstymacja(opcje);
  } finally {
    props.deleteProperty(HISTORIA_PANEL_PROP_START);
    if (pelnyZakres) _skasujBezpiecznikOgniwo1_();
  }

  if (raport && (raport.status === 'zapisano' || raport.status === 'wstrzymano'
      || raport.status === 'bez-zmian' || raport.status === 'za-duzo'
      || raport.status === 'brak-czasu' || raport.status === 'blad-danych'
      || raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone')) {
    raport = Object.assign({}, raport, { _idPrzebiegu: opcje.idPrzebiegu });
    // Ogniwo 1: przy niedokończeniu planujemy łańcuch i dokładamy do raportu dane dla okna
    // podsumowania (pozostałe przebiegi, szacowany czas).
    const plan = _zaplanujKontynuacjeJesliTrzeba(raport, opcje, 1, null, 0, 1);
    if (plan.zaplanowano) {
      const czasOgniwaSek = (typeof raport.czasSek === 'number' && raport.czasSek > 0)
        ? raport.czasSek : 90;
      raport = Object.assign({}, raport, {
        _kontynuacja: {
          pozostaleOgniwa: plan.pozostaleOgniwa,
          // Górne oszacowanie: każde kolejne ogniwo ~ tyle co to + ~1 min odstępu triggera.
          szacMin: Math.max(1, Math.ceil(plan.pozostaleOgniwa * (czasOgniwaSek + 60) / 60))
        }
      });
    } else if (raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone') {
      // Ogniwo pobierające bez zaplanowanej kontynuacji - znacznik, żeby panel nie pokazywał „trwa pobieranie".
      raport = Object.assign({}, raport, {
        _lancuchPrzerwany: { powod: plan.powodStop || 'nieznany', ogniw: 1 }
      });
    }

    // Zapisujemy PRZED próbą pokazania okna — raport nie przepadnie nawet gdyby to się nie udało.
    props.setProperty(HISTORIA_PANEL_PROP_RAPORT, JSON.stringify(raport));
    _zapiszOstatniRaport(raport); // trwały klucz dla menu „ostatnie podsumowanie" — nie kasowany po pokazaniu
    try {
      // Podmieniamy TREŚĆ TEGO SAMEGO okna, synchronicznie — działa niezależnie od tego, czy panel jest otwarty.
      pokazPodsumowanieHistoriaEstymacja(raport);
    } catch (e) {
      // Brak aktywnego okna po stronie klienta — nic straconego, raport pokaże się przy najbliższym otwarciu panelu.
      Logger.log('uruchomHistoriaEstymacjaZPanelu: nie udało się pokazać podsumowania od razu (' + e
        + '); pokaże się przy następnym otwarciu panelu.');
    }
  } else {
    // Status spoza znanego zbioru — łańcuch się tu nie zaczyna, sprzątamy trigger.
    deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);
  }

  return raport;
}

/**
 * Otwiera (lub podmienia treść panelu, jeśli jest na ekranie) okno modalne z podsumowaniem przebiegu.
 * Bez argumentu czyta ostatni zapisany raport z właściwości użytkownika.
 */
function pokazPodsumowanieHistoriaEstymacja(raport) {
  const props = PropertiesService.getUserProperties();

  if (!raport) {
    const zapisany = props.getProperty(HISTORIA_PANEL_PROP_RAPORT);
    if (zapisany) {
      try { raport = JSON.parse(zapisany); } catch (e) { raport = null; }
    }
  }

  if (!raport) {
    SpreadsheetApp.getUi().alert(
      'Historia estymacja',
      'Nie znaleziono zapisanego podsumowania ostatniego przeliczenia.',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
    return;
  }

  // Raz pokazane — nie pokazuj ponownie przy kolejnym otwarciu panelu.
  props.deleteProperty(HISTORIA_PANEL_PROP_RAPORT);

  _pokazOknoPodsumowania(raport);
}

/**
 * Menu „📊 Inwestycje → 🕒 Historia estymacja - ostatnie podsumowanie".
 * Pokazuje na żądanie okno z podsumowaniem OSTATNIEGO zakończonego przebiegu,
 * czytając trwały klucz HISTORIA_OSTATNI_RAPORT (ScriptProperties). W
 * przeciwieństwie do pokazPodsumowanieHistoriaEstymacja() NIE kasuje klucza —
 * można otwierać dowolną liczbę razy, aż do następnego przebiegu.
 */
function pokazOstatniePodsumowanieHistoriaEstymacja() {
  const zapisany = PropertiesService.getScriptProperties().getProperty(HISTORIA_OSTATNI_RAPORT);
  let raport = null;
  if (zapisany) {
    try { raport = JSON.parse(zapisany); } catch (e) { raport = null; }
  }

  if (!raport) {
    const ui = SpreadsheetApp.getUi();
    ui.alert(
      'Historia estymacja',
      'Nie ma jeszcze zapisanego podsumowania. Uruchom najpierw estymowanie historii '
      + '(menu: 📊 Inwestycje → 🕒 Uruchom estymowanie historii).',
      ui.ButtonSet.OK
    );
    return;
  }

  _pokazOknoPodsumowania(raport);
}

// Ile czekamy na drugi zapis raportu (znacznik przerwania) po skasowaniu stanu łańcucha.
const HISTORIA_KONIEC_LANCUCHA_ZAPAS_MS = 2 * 60 * 1000;

/**
 * Odpytywane z okna podsumowania (google.script.run), gdy okno pokazuje stan pośredni łańcucha.
 * Nie zmienia stanu - poza samowygaszaniem martwego łańcucha w _wczytajKontynuacje().
 * 'trwa' - łańcuch jeszcze pracuje; 'gotowe' - raport końcowy tego przebiegu (pole `raport`);
 * 'bez-raportu' - łańcuch się skończył, ale nie zostawił raportu końcowego tego przebiegu.
 *
 * @param {string} idPrzebiegu identyfikator z raportu pokazanego w oknie (`_idPrzebiegu`).
 * @return {{stan:string, raport:(Object|undefined)}}
 */
function sprawdzKoniecLancuchaHistoriaEstymacja(idPrzebiegu) {
  if (_wczytajKontynuacje() || _wczytajBezpiecznikOgniwo1_()) return { stan: 'trwa' };

  const zapisany = PropertiesService.getScriptProperties().getProperty(HISTORIA_OSTATNI_RAPORT);
  let raport = null;
  if (zapisany) {
    try { raport = JSON.parse(zapisany); } catch (e) { raport = null; }
  }
  if (!raport || !idPrzebiegu || raport._idPrzebiegu !== idPrzebiegu) return { stan: 'bez-raportu' };

  // Raport pośredni bez znacznika przerwania: chwilę po końcu łańcucha to jeszcze trwający zapis,
  // później - łańcuch przerwany awarią (wyjątek, padnięcia, kolizja), który raportu nie zostawił.
  const posredni = (raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone')
    && !raport._lancuchPrzerwany;
  if (posredni) {
    const wiekMs = Date.now() - (Number(raport._zapisano) || 0);
    return { stan: (wiekMs < HISTORIA_KONIEC_LANCUCHA_ZAPAS_MS) ? 'trwa' : 'bez-raportu' };
  }

  // Łańcuch skończony, a arkusz zapisany bez kompletu - dokańczanie się urwało.
  if (raport.status === 'zapisano' && raport.niedokonczone) {
    raport._dokonczeniePrzerwane = true;
  }
  if (raport._zapisano) {
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    raport._zapisanoTekst = Utilities.formatDate(new Date(raport._zapisano), tz, 'yyyy-MM-dd HH:mm');
  }
  return { stan: 'gotowe', raport: raport };
}

/** Zapisuje raport do trwałego klucza HISTORIA_OSTATNI_RAPORT; gdy przekroczy limit Properties (~9 KB), próbuje bez pola `zrodlaSzczegoly`. */
function _zapiszOstatniRaport(raport) {
  const props = PropertiesService.getScriptProperties();
  const zRezerwa = Object.assign({}, raport, { _zapisano: Date.now() });
  try {
    props.setProperty(HISTORIA_OSTATNI_RAPORT, JSON.stringify(zRezerwa));
  } catch (e) {
    try {
      const okrojony = Object.assign({}, zRezerwa, { zrodlaSzczegoly: null });
      props.setProperty(HISTORIA_OSTATNI_RAPORT, JSON.stringify(okrojony));
    } catch (e2) {
      Logger.log('_zapiszOstatniRaport: nie udało się zapisać trwałego raportu: ' + e2);
    }
  }
}

// ============================================================
// Dokańczanie przez łańcuch jednorazowych triggerów
// ============================================================
// Gdy przebiegowi zabraknie budżetu, jednorazowy trigger po ~1 min uruchamia kolejne ogniwo z tymi samymi
// opcjami (także „od nowa" - w obrębie dnia sesji). Łańcuch kończy się przy komplecie, limicie
// HISTORIA_MAX_OGNIW, braku postępu albo bramce jakości/rozmiaru pliku. Na wypadek awaryjnego zabicia
// każde ogniwo zbroi trigger „dead man's switch" (_uzbrojBezpiecznikCzasu_()).

function _wczytajKontynuacje() {
  const zapis = PropertiesService.getScriptProperties().getProperty(HISTORIA_KONTYNUACJA);
  if (!zapis) return null;

  let stan;
  try { stan = JSON.parse(zapis); } catch (e) { return null; }

  // Stan bez oznak życia dłużej niż HISTORIA_KONTYNUACJA_MAX_MIN (osierocony po skasowanym triggerze)
  // jest wygaszany, żeby panel nie był zablokowany na zawsze; brak pola `rozpoczeto` = stan wygasły.
  const minutyOd = stan.rozpoczeto ? (Date.now() - Number(stan.rozpoczeto)) / 60000 : Infinity;
  if (minutyOd > HISTORIA_KONTYNUACJA_MAX_MIN) {
    Logger.log('Historia estymacja: stan łańcucha bez oznak życia od '
      + (isFinite(minutyOd) ? Math.round(minutyOd) + ' min' : 'nieznanego czasu (brak pola rozpoczeto)')
      + ' — uznaję za martwy, kasuję stan i odblokowuję panel.');
    PropertiesService.getScriptProperties().setProperty(
      HISTORIA_LANCUCH_WYGASL, String(stan.rozpoczeto || ''));
    _skasujKontynuacje();   // kasuje też osierocony trigger, jeśli jeszcze istnieje
    return null;
  }

  return stan;
}

/**
 * Ostrzeżenie dla panelu: czy poprzedni łańcuch dokańczania został uznany za martwy.
 * Zwraca tekst do pokazania (i kasuje znacznik) albo '' — wołane raz przy otwarciu formularza.
 */
function ostrzezenieOWygaslymLancuchu() {
  const props = PropertiesService.getScriptProperties();
  const zapis = props.getProperty(HISTORIA_LANCUCH_WYGASL);
  if (zapis === null) return '';
  props.deleteProperty(HISTORIA_LANCUCH_WYGASL);

  // Godzina w strefie ARKUSZA, nie skryptu — użytkownik czyta ją razem z datami w zakładkach.
  let kiedy = '';
  if (zapis) {
    try {
      kiedy = ' (rozpoczęte ' + Utilities.formatDate(
        new Date(Number(zapis)),
        SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(),
        'yyyy-MM-dd HH:mm') + ')';
    } catch (e) {
      Logger.log('ostrzezenieOWygaslymLancuchu: nie udało się sformatować daty (' + e + ').');
    }
  }
  return 'Poprzednie automatyczne dokańczanie nie zostało ukończone' + kiedy
    + ' - historia może być niekompletna. Uruchom przeliczenie ponownie.';
}

function _zapiszKontynuacje(obj) {
  PropertiesService.getScriptProperties().setProperty(HISTORIA_KONTYNUACJA, JSON.stringify(obj));
}

function _skasujKontynuacje() {
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_KONTYNUACJA);
  // Koniec łańcucha — żaden kolejny automatyczny przebieg nie powinien się już odpalić.
  deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);
}

// Ziarno bezpiecznika ogniwa 1. `odroczenia` liczy przełożenia startu z powodu kolizji z panelem
// zbiorczym (osobno od `proba` - awaryjnych padów); `extra` niesie to, co musi przeżyć twarde zabicie:
// licznik wykonań, czas dotychczas zużyty i moment startu bieżącego wykonania.
function _zapiszBezpiecznikOgniwo1_(opcje, proba, odroczenia, extra) {
  const e = extra || {};
  PropertiesService.getScriptProperties().setProperty(
    HISTORIA_BEZPIECZNIK, JSON.stringify({
      opcje: opcje,
      proba: proba || 0,
      odroczenia: odroczenia || 0,
      wykonania: e.wykonania || 1,
      czasLacznieSek: e.czasLacznieSek || 0,
      rozpoczeto: e.rozpoczeto || Date.now()
    })
  );
}

function _wczytajBezpiecznikOgniwo1_() {
  const zapis = PropertiesService.getScriptProperties().getProperty(HISTORIA_BEZPIECZNIK);
  if (!zapis) return null;
  try { return JSON.parse(zapis); } catch (e) { return null; }
}

function _skasujBezpiecznikOgniwo1_() {
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_BEZPIECZNIK);
}

// Zbroi jednorazowy trigger "dead man's switch" na START ogniwa. Gdy ogniwo zdąży się bezpiecznie
// zakończyć, _skasujKontynuacje()/_zaplanujKontynuacjeJesliTrzeba() skasują lub zastąpią ten trigger.
function _uzbrojBezpiecznikCzasu_() {
  deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);
  scheduleOneTimeTrigger_(HISTORIA_KONTYNUACJA_HANDLER, new Date(Date.now() + HISTORIA_BEZPIECZNIK_ZA_MS));
}

/**
 * Czy kolejne ogniwo ma znowu tylko pobierać, czy już domykać arkusz. O zapisie decyduje domknięcie
 * procesu pobierania, a nie komplet cen: ticker nieznany żadnemu źródłu nie blokuje zapisu, ale
 * wyczerpanie ogniw pobierających oznacza przerwany proces - wtedy łańcuch kończy się bez zapisu.
 * @return {'pobieranie'|'zapis'|'stop-niedokonczone'}
 */
function _trybKolejnegoOgniwa(raport, ogniwo) {
  if (!raport || raport.status !== 'pobrano') return 'zapis';
  if (!raport.niedokonczone) return 'zapis';
  const ogniwNaPobieranie = HISTORIA_MAX_OGNIW - HISTORIA_OGNIW_NA_ZAPIS;
  return (ogniwo < ogniwNaPobieranie) ? 'pobieranie' : 'stop-niedokonczone';
}

// Pozycja rotacji dla kolejnego ogniwa: z raportu, a bez niej (przebieg przerwany przed kolektorami)
// bez zmian z opcji, żeby pominięty kolektor nie stracił kolejki.
function _kolejkaZRaportu(raport, opcje) {
  const k = raport && raport.kolejka;
  if (k && typeof k.a === 'number' && typeof k.b === 'number') return { a: k.a, b: k.b };
  return (opcje && opcje.kolejka) || { a: 0, b: 0 };
}

/**
 * Decyduje, czy po zakończonym przebiegu zaplanować kolejne ogniwo łańcucha. Wspólne dla ogniwa 1
 * (z panelu) i ogniw 2..N (z triggera).
 * @param {?number} tickeryPokrytePrzed liczba pokrytych wierszy sprzed przebiegu (null dla ogniwa 1).
 * @param {number=} czasLacznieDotychczasSek łączny czas ogniw POPRZEDZAJĄCYCH to (0 dla ogniwa 1) —
 *   czas tego przebiegu dokładamy tutaj, żeby stan łańcucha niósł sumę, a nie tylko ostatni pomiar.
 * @return {{zaplanowano:boolean, ogniwo?:number, pozostaleOgniwa?:number, powodStop?:string}}
 */
function _zaplanujKontynuacjeJesliTrzeba(raport, opcje, ogniwo, tickeryPokrytePrzed, czasLacznieDotychczasSek, wykonaniaDotychczas) {
  // Kontynuujemy, gdy przebieg doszedł do końca liczenia i zgłasza niedokończenie; `bez-zmian` też,
  // bo pominięty zapis nie znaczy, że nie ma już nic do pobrania.
  const statusDopuszcza = raport
    && (raport.status === 'zapisano' || raport.status === 'bez-zmian'
        || raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone');
  // Ogniwo liczące z uciętą pętlą dnia nie zapisało arkusza — kolejne ogniwo liczy całość od nowa.
  const liczenieUciete = !!raport && raport.status === 'liczenie-niedokonczone';
  // Po ogniwie pobierającym zawsze musi przyjść ogniwo domykające - także przy komplecie pobierania.
  const wymagaDomkniecia = raport && raport.status === 'pobrano' && !raport.niedokonczone;
  if (statusDopuszcza && (raport.niedokonczone || wymagaDomkniecia)) {
    // Ogniwo pobierające: decyzja o trybie kolejnego ogniwa zapada tutaj, zanim zadziałają
    // bezpieczniki postępu liczone na wierszach wyniku (ogniwo pobierające ich nie ma).
    const tryb = _trybKolejnegoOgniwa(raport, ogniwo);
    if (tryb === 'stop-niedokonczone') {
      Logger.log('Historia estymacja: wyczerpano ' + (HISTORIA_MAX_OGNIW - HISTORIA_OGNIW_NA_ZAPIS)
        + ' przebiegów pobierania, a kolektory wciąż mają pracę — przerywam łańcuch BEZ zapisu '
        + 'arkusza „' + shHistoriaEstymacja + '". Pobrane ceny zostają w „' + shHistoriaCeny
        + '", więc ponowne uruchomienie ruszy od miejsca, w którym stanęliśmy.');
      _skasujKontynuacje();
      _skasujBezpiecznikOgniwo1_();
      return { zaplanowano: false, powodStop: 'pobieranie-niedokonczone' };
    }
  }

  if (!statusDopuszcza || (!raport.niedokonczone && !wymagaDomkniecia)) {
    _skasujKontynuacje();
    // Każde zakończenie łańcucha zostawia linię w logu.
    Logger.log('Historia estymacja: łańcuch zakończony po ogniwie ' + ogniwo + ' — status „'
      + (raport ? raport.status : 'brak raportu') + '", zakończone: '
      + (raport && raport.niedokonczone ? 'nie' : 'tak') + '.');
    return { zaplanowano: false };
  }

  if (ogniwo >= HISTORIA_MAX_OGNIW) {
    _skasujKontynuacje();
    Logger.log('Historia estymacja: łańcuch dokańczania osiągnął limit '
      + HISTORIA_MAX_OGNIW + ' ogniw — przerywam.');
    return { zaplanowano: false, powodStop: 'limit-ogniw' };
  }

  // Postęp = wzrost liczby pokrytych wierszy ALBO choć jedno nowe notowanie w „Historia - ceny";
  // ogranicznikiem pozostaje HISTORIA_MAX_OGNIW.
  const nowychNotowan = (typeof raport.nowychNotowan === 'number') ? raport.nowychNotowan : 0;
  // Ogniwo bez ani jednego zapytania do źródeł to brak czasu, nie brak pracy - dostaje kolejną szansę.
  const zadnegoZapytania = (typeof raport.zapytanKolektorow === 'number')
    && raport.zapytanKolektorow === 0;
  if (zadnegoZapytania) {
    Logger.log('Historia estymacja: ogniwo ' + ogniwo + ' nie zdążyło wykonać ani jednego '
      + 'zapytania do źródeł — traktuję to jako brak czasu, nie brak pracy, i planuję kolejne.');
  }
  // Bezpiecznik „brak postępu" pilnuje POBIERANIA. Gdy kolejne ogniwo ma tylko policzyć i zapisać
  // arkusz, brak nowych cen jest stanem oczekiwanym, a nie powodem do zerwania łańcucha.
  if (!wymagaDomkniecia
      && !liczenieUciete
      && !zadnegoZapytania
      && tickeryPokrytePrzed != null
      && typeof raport.tickeryPokryte === 'number'
      && raport.tickeryPokryte <= tickeryPokrytePrzed
      && nowychNotowan === 0) {
    _skasujKontynuacje();
    // „wierszy pokrytych", bo raport.tickeryPokryte liczy wiersze Wysoka + Przybliżona, nie instrumenty.
    Logger.log('Historia estymacja: ogniwo ' + ogniwo + ' nie przyniosło nowych cen — '
      + 'wierszy pokrytych ' + raport.tickeryPokryte + ' ≤ ' + tickeryPokrytePrzed
      + ', nowych notowań 0 — przerywam łańcuch.');
    return { zaplanowano: false, powodStop: 'brak-postepu' };
  }

  const nastepneOgniwo = ogniwo + 1;
  _zapiszKontynuacje({
    ogniwo: nastepneOgniwo,
    // Kolejne ogniwo zaczyna rotację tam, gdzie to skończyło; „od nowa" przechodzi na cały łańcuch
    // razem z dniem sesji (odNowaDzien) - patrz _pobranoWDniuSesji().
    opcje: Object.assign({}, opcje, {
      pobierzOdNowa: !!(opcje && opcje.pobierzOdNowa),
      kolejka: _kolejkaZRaportu(raport, opcje),
      // 'pobieranie' → kolejne ogniwo znowu tylko uzupełnia „Historia - ceny";
      // 'zapis' → pobieranie domknięte, ogniwo liczy wynik i zapisuje arkusz.
      tylkoPobieranie: (_trybKolejnegoOgniwa(raport, ogniwo) === 'pobieranie')
    }),
    tickeryPokryte: (typeof raport.tickeryPokryte === 'number') ? raport.tickeryPokryte : null,
    // Czas całego łańcucha narastająco - panel pokazuje sumę, nie czas ostatniego ogniwa.
    czasLacznieSek: (Number(czasLacznieDotychczasSek) || 0)
      + ((typeof raport.czasSek === 'number') ? raport.czasSek : 0),
    // Licznik wykonań, nie ogniw - rośnie też przy wznowieniach bezpiecznikiem, które numerują ogniwa od 1.
    wykonania: (Number(wykonaniaDotychczas) || 1) + 1,
    rozpoczeto: Date.now()
  });

  // Sprzątnij ewentualny osierocony trigger, potem zaplanuj nowy ~1 min naprzód.
  deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);
  scheduleOneTimeTrigger_(HISTORIA_KONTYNUACJA_HANDLER, new Date(Date.now() + HISTORIA_TRIGGER_ZA_MS));

  return {
    zaplanowano: true,
    ogniwo: nastepneOgniwo,
    pozostaleOgniwa: HISTORIA_MAX_OGNIW - ogniwo
  };
}

/** Handler jednorazowego triggera dokańczającego. Bez UI. Samousuwa swój trigger na starcie (wzorem issueChecker() w makra.js). */
function historiaEstymacjaKontynuacja() {
  deleteOwnTrigger_(HISTORIA_KONTYNUACJA_HANDLER);

  let stan = _wczytajKontynuacje();
  let zBezpiecznika = false;
  if (!stan) {
    // Normalny stan pusty — sprawdź zapasowy punkt startu ogniwa 1 (istnieje tylko po awaryjnym padzie ogniwa 1).
    const bezpiecznik = _wczytajBezpiecznikOgniwo1_();
    if (bezpiecznik) {
      // Czas zabitego wykonania mierzymy zegarem ściennym od zapisania ziarna — samo wykonanie
      // nie miało jak nic zaraportować, bo zginęło na twardym limicie.
      const zuzyteSek = bezpiecznik.rozpoczeto
        ? Math.round((Date.now() - bezpiecznik.rozpoczeto) / 1000) : 0;
      stan = { ogniwo: 1, opcje: bezpiecznik.opcje, tickeryPokryte: null, proba: bezpiecznik.proba,
               odroczenia: bezpiecznik.odroczenia,
               wykonania: (bezpiecznik.wykonania || 1) + 1,
               czasLacznieSek: (bezpiecznik.czasLacznieSek || 0) + zuzyteSek };
      zBezpiecznika = true;
      // Wznowienie zawsze w logu; numeracja ogniw startuje od 1, licznik wykonań rośnie dalej.
      Logger.log('historiaEstymacjaKontynuacja: WZNOWIENIE po twardym zabiciu wykonania '
        + '(bezpiecznik czasu). To wykonanie nr ' + stan.wykonania + ' w tym łańcuchu, '
        + 'numeracja ogniw startuje od 1. Poprzednie wykonanie zużyło ~' + zuzyteSek + ' s.');
    }
  }
  if (!stan) {
    Logger.log('historiaEstymacjaKontynuacja: brak stanu łańcucha — nic do zrobienia.');
    return;
  }

  // Kolizja z drugą stroną klastra: odraczamy ogniwo o jeden odstęp triggera, bez zużywania próby.
  // Pytamy tylko o znacznik „w toku" (nie o stan łańcucha), żeby dwa łańcuchy nie blokowały się nawzajem.
  if (_czyHistoriaZbiorczaWToku()) {
    const odroczenia = (stan.odroczenia || 0) + 1;
    if (odroczenia > HISTORIA_KOLIZJA_MAX_ODROCZEN) {
      Logger.log('historiaEstymacjaKontynuacja: zakładka ' + shHistoria + ' jest przepisywana od '
        + HISTORIA_KOLIZJA_MAX_ODROCZEN + ' odroczeń — przerywam łańcuch, żeby nie zszyć wyniku '
        + 'z dwóch wersji arkusza.');
      // Ten sam ślad co przy wygaszonym łańcuchu — panel ostrzeże użytkownika przy otwarciu.
      PropertiesService.getScriptProperties().setProperty(
        HISTORIA_LANCUCH_WYGASL, String(stan.rozpoczeto || ''));
      _skasujKontynuacje();
      _skasujBezpiecznikOgniwo1_();
      return;
    }
    Logger.log('historiaEstymacjaKontynuacja: trwa praca na zakładce ' + shHistoria
      + ' — odraczam ogniwo ' + stan.ogniwo + ' o ~1 min (odroczenie ' + odroczenia + ' z '
      + HISTORIA_KOLIZJA_MAX_ODROCZEN + ').');
    // `rozpoczeto` odświeżamy, bo łańcuch żyje — inaczej odroczenia zbliżałyby go do progu wygaśnięcia.
    if (zBezpiecznika) {
      _zapiszBezpiecznikOgniwo1_(stan.opcje, stan.proba, odroczenia, stan);
    } else {
      _zapiszKontynuacje(Object.assign({}, stan, { odroczenia: odroczenia, rozpoczeto: Date.now() }));
    }
    scheduleOneTimeTrigger_(HISTORIA_KONTYNUACJA_HANDLER, new Date(Date.now() + HISTORIA_TRIGGER_ZA_MS));
    return;
  }

  // Bezpiecznik przed nieskończoną pętlą prób — poddajemy się po HISTORIA_MAX_PROB_BEZPIECZNIKA
  // awaryjnych padach z rzędu (osobna stała od liczby ogniw — patrz jej komentarz).
  const proba = (stan.proba || 0) + 1;
  if (proba > HISTORIA_MAX_PROB_BEZPIECZNIKA) {
    Logger.log('historiaEstymacjaKontynuacja: ogniwo ' + stan.ogniwo + ' padło awaryjnie ' + (proba - 1)
      + ' raz(y) z rzędu (bezpiecznik czasu) — przerywam łańcuch.');
    _skasujKontynuacje();
    _skasujBezpiecznikOgniwo1_();
    return;
  }
  if (zBezpiecznika) {
    _zapiszBezpiecznikOgniwo1_(stan.opcje, proba, 0, stan);
  } else {
    _zapiszKontynuacje(Object.assign({}, stan, { proba: proba }));
  }
  // Ten sam bezpiecznik co na starcie ogniwa 1, wyłącznie dla zakresu 'pelny'.
  const pelnyZakres = !stan.opcje.zakres || stan.opcje.zakres.typ === 'pelny';
  if (pelnyZakres) _uzbrojBezpiecznikCzasu_();

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getUserProperties();
  // Blokada panelu na czas ogniwa (tak jak przy uruchomieniu z panelu).
  props.setProperty(HISTORIA_PANEL_PROP_START, String(Date.now()));

  let raport = null;
  try {
    ss.toast('Dokańczanie w tle - przebieg ' + stan.ogniwo + ' z maks. '
      + HISTORIA_MAX_OGNIW + '…', 'Historia estymacja', 8);
    raport = generujHistorieEstymacja(stan.opcje);
  } catch (e) {
    Logger.log('historiaEstymacjaKontynuacja: ogniwo ' + stan.ogniwo + ' rzuciło wyjątek: ' + e);
    _skasujKontynuacje();
    _skasujBezpiecznikOgniwo1_();
    props.deleteProperty(HISTORIA_PANEL_PROP_START);
    ss.toast('Dokańczanie w tle przerwane błędem - uruchom estymowanie ponownie.',
      'Historia estymacja', 12);
    return;
  }
  props.deleteProperty(HISTORIA_PANEL_PROP_START);
  if (zBezpiecznika) _skasujBezpiecznikOgniwo1_();

  // Czas całego łańcucha - trwały raport jest nadpisywany po każdym ogniwie, więc niesie sumę.
  const czasPrzedOgniwemSek = Number(stan.czasLacznieSek) || 0;
  if (raport && czasPrzedOgniwemSek > 0) {
    raport = Object.assign({}, raport, {
      _czasLacznieSek: czasPrzedOgniwemSek
        + ((typeof raport.czasSek === 'number') ? raport.czasSek : 0),
      // Liczba przebiegów obok sumy czasu - licznik wykonań, bo wznowienie resetuje numerację ogniw.
      _ogniwLacznie: stan.wykonania || stan.ogniwo
    });
  }
  // Identyfikator przebiegu z panelu - okno podsumowania rozpoznaje po nim raport swojego łańcucha.
  if (raport && stan.opcje && stan.opcje.idPrzebiegu) {
    raport = Object.assign({}, raport, { _idPrzebiegu: stan.opcje.idPrzebiegu });
  }

  // Trwały raport odświeżamy po KAŻDYM ogniwie, żeby menu pokazywało najświeższy stan.
  if (raport && (raport.status === 'zapisano' || raport.status === 'wstrzymano'
      || raport.status === 'bez-zmian' || raport.status === 'za-duzo'
      || raport.status === 'brak-czasu' || raport.status === 'blad-danych'
      || raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone')) {
    _zapiszOstatniRaport(raport);
  }

  const plan = _zaplanujKontynuacjeJesliTrzeba(raport, stan.opcje, stan.ogniwo, stan.tickeryPokryte,
    czasPrzedOgniwemSek, stan.wykonania || stan.ogniwo);

  if (plan.zaplanowano) {
    Logger.log('historiaEstymacjaKontynuacja: ogniwo ' + stan.ogniwo
      + ' gotowe, zaplanowano ogniwo ' + plan.ogniwo + '.');
    return;
  }

  // Łańcuch skończył się na ogniwie pobierającym - trwały raport musi to nieść, żeby okno
  // „ostatnie podsumowanie" nie pokazywało stanu „w toku".
  if (raport && (raport.status === 'pobrano' || raport.status === 'liczenie-niedokonczone')) {
    raport = Object.assign({}, raport, {
      _lancuchPrzerwany: { powod: plan.powodStop || 'nieznany', ogniw: stan.ogniwo }
    });
    _zapiszOstatniRaport(raport);
  }

  // Koniec łańcucha — toast dopasowany do powodu.
  let msg;
  if (raport && raport.status === 'wstrzymano') {
    msg = 'Dokańczanie w tle wstrzymane - jakość danych spadła. Arkusz bez zmian; '
        + 'szczegóły w menu → „Historia estymacja - ostatnie podsumowanie".';
  } else if (raport && raport.status === 'za-duzo') {
    msg = 'Dokańczanie w tle wstrzymane - plik za duży. Arkusz bez zmian; '
        + 'szczegóły w menu → „Historia estymacja - ostatnie podsumowanie".';
  } else if (raport && raport.status === 'brak-czasu') {
    msg = 'Dokańczanie w tle wstrzymane - za mało czasu na bezpieczne zapisanie arkusza. '
        + 'Arkusz bez zmian; uruchom estymowanie ponownie.';
  } else if (raport && raport.status === 'blad-danych') {
    // Błąd danych jest trwały — ponowne uruchomienie bez poprawki w Transakcje da to samo,
    // więc kierujemy użytkownika do podsumowania, a nie do „spróbuj jeszcze raz".
    msg = 'Dokańczanie w tle zatrzymane - dane jednej z transakcji nie pozwalają odtworzyć '
        + 'portfela' + (raport.dzienBledu ? ' (dzień ' + raport.dzienBledu + ')' : '') + '. '
        + 'Arkusz bez zmian; szczegóły w menu → „Historia estymacja - ostatnie podsumowanie".';
  } else if (raport && raport.status === 'liczenie-niedokonczone') {
    msg = 'Przeliczenie historii nie zmieściło się w czasie w ' + (stan.wykonania || stan.ogniwo) + ' przebiegach, '
        + 'więc arkusz celowo NIE został zapisany. Ceny są zachowane - uruchom estymowanie ponownie.';
  } else if (plan.powodStop === 'limit-ogniw') {
    msg = 'Dokańczanie w tle zatrzymane po ' + HISTORIA_MAX_OGNIW + ' przebiegach - '
        + 'część cen może wciąż być szacowana. Uruchom estymowanie ponownie, by dokończyć.';
  } else if (plan.powodStop === 'pobieranie-niedokonczone') {
    // Arkusz świadomie niezapisany - komunikat mówi, że to stan do powtórzenia, a nie wynik.
    msg = 'Pobieranie cen nie zostało dokończone w ' + (HISTORIA_MAX_OGNIW - HISTORIA_OGNIW_NA_ZAPIS)
        + ' przebiegach, więc arkusz celowo NIE został zapisany. Pobrane dotąd ceny są zachowane - '
        + 'uruchom estymowanie ponownie, żeby dokończyć od tego miejsca.';
  } else if (plan.powodStop === 'brak-postepu') {
    msg = 'Dokańczanie w tle zatrzymane - kolejny przebieg nie przyniósł nowych cen. '
        + 'Sprawdź podsumowanie w menu → „Historia estymacja - ostatnie podsumowanie".';
  } else if (raport && raport.status === 'zapisano') {
    msg = 'Historia estymacja: dokończono w tle (po ' + (stan.wykonania || stan.ogniwo) + ' przebiegach). '
        + 'Podsumowanie w menu → „Historia estymacja - ostatnie podsumowanie".';
  } else {
    // Nietypowe zakończenie (np. 'blad'/'pusty' z przebiegu w tle) — nie udawaj sukcesu.
    msg = 'Historia estymacja: dokańczanie w tle zakończone (status: '
        + (raport && raport.status ? raport.status : 'nieznany')
        + '). Sprawdź menu → „Historia estymacja - ostatnie podsumowanie" i Uruchomienia.';
  }
  ss.toast(msg, 'Historia estymacja', 12);
}

/**
 * Buduje i pokazuje okno modalne z podsumowaniem przebiegu — wspólne dla wywołania po przebiegu i na
 * żądanie z menu. Gdy raport ma pole `_zapisano`, dokłada `_zapisanoTekst` wg strefy czasowej PLIKU.
 */
function _pokazOknoPodsumowania(raport) {
  if (raport && raport._zapisano) {
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    raport = Object.assign({}, raport, {
      _zapisanoTekst: Utilities.formatDate(new Date(raport._zapisano), tz, 'yyyy-MM-dd HH:mm')
    });
  }

  const szablon = HtmlService.createTemplateFromFile('Historia_estymacja_podsumowanie_FE');
  szablon.raportJson = JSON.stringify(raport);
  SpreadsheetApp.getUi().showModalDialog(
    // Wysokość 650 - komplet sekcji (kafelki, pigułki, ocena, „Co dalej", stopka) bez przewijania.
    szablon.evaluate().setWidth(580).setHeight(650),
    'Historia estymacja - wynik'
  );
}
