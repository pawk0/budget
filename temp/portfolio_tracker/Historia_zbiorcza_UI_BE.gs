// ============================================================
// Uzupełnij Historia — panel rekoncyliacji (UI) + wejście backendu
// ============================================================
// Formularz wyboru trybu generujHistorieZbiorcza(): „Uzupełnij tylko brakujące dni" (nieniszczący,
// tryb 'luki') albo „Przepisz całość od nowa" (tryb 'pelna'), z opcjonalnym podglądem (tryb 'podglad').
// Przeliczenie nie robi zapytań HTTP, ale przy długiej historii czytanie i zapis trwają minuty, więc
// „Przepisz całość" ma budżet czasu i dokańczanie łańcuchem jednorazowych triggerów, jak Historia estymacja.

// Stan łańcucha dokańczania (ScriptProperties) — JSON
// { ogniwo, tryb, kontynuacja, rozpoczeto, proba, odroczenia }.
// Klucz istnieje tylko wtedy, gdy łańcuch jest w toku.
const HISTORIA_ZBIORCZA_KONTYNUACJA = 'historia_zbiorcza_kontynuacja';
const HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER = 'historiaZbiorczaKontynuacja';

// „Dead man's switch" — zapasowy punkt startu dla ogniwa 1 (uruchomienia z panelu), na wypadek
// twardego zabicia wykonania przed zapisaniem stanu łańcucha. Tylko dla trybu „Przepisz całość".
const HISTORIA_ZBIORCZA_BEZPIECZNIK = 'historia_zbiorcza_bezpiecznik_ogniwo1';

// Ile razy z rzędu ogniwo może paść awaryjnie (wznowienie bezpiecznikiem), zanim łańcuch się podda.
// Niezależne od liczby ogniw: ogniwo to normalny etap pracy, a twarde zabicie zawsze oznacza defekt.
const HISTORIA_ZBIORCZA_MAX_PROB_BEZPIECZNIKA = 5;

// Ślad po wygaszonym łańcuchu — panel pokazuje ostrzeżenie raz i kasuje klucz.
// Próg wygaśnięcia wspólny z panelem Historia estymacja (HISTORIA_KONTYNUACJA_MAX_MIN).
const HISTORIA_ZBIORCZA_LANCUCH_WYGASL = 'historia_zbiorcza_lancuch_wygasl';

// Znacznik trwającego przebiegu tego panelu (UserProperties) - odpowiednik HISTORIA_PANEL_PROP_START;
// chroni przed drugim „Przepisz całość" z innej karty i pokazuje panelowi estymacji, że ta strona
// pracuje. Próg martwego znacznika wspólny z tamtym panelem (HISTORIA_PANEL_TRWA_MIN).
const HISTORIA_ZBIORCZA_PANEL_PROP_START = 'historia_zbiorcza_panel_start';

/**
 * Czy trwa przebieg uruchomiony z tego panelu (albo ogniwo jego łańcucha).
 * Samoczyszcząca się: zbyt stary znacznik jest kasowany i traktowany jak „nie trwa", więc
 * przebieg zabity twardo nie blokuje panelu na zawsze.
 */
function _czyHistoriaZbiorczaWToku() {
  const props = PropertiesService.getUserProperties();
  const start = props.getProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
  if (!start) return false;

  const minutyOd = (Date.now() - Number(start)) / 60000;
  if (minutyOd > HISTORIA_PANEL_TRWA_MIN) {
    props.deleteProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
    return false;
  }
  return true;
}

/**
 * Czy druga strona klastra (panel „Historia estymacja") właśnie pracuje — i dlaczego to nas blokuje.
 * Lustrzany odpowiednik _blokadaOdHistoriiZbiorczej(); pełne uzasadnienie blokady jest tam.
 * W skrócie: to przeliczenie czyta „Historia - estymacja" porcjami przez kilkadziesiąt sekund,
 * a estymacja przepisuje ją jednym blokiem — zapis w środku odczytu daje agregat zszyty z dwóch
 * wersji arkusza.
 *
 * @return {string} gotowy komunikat dla użytkownika albo '' gdy nic nie blokuje.
 */
function _blokadaOdHistoriiEstymacji() {
  // _wczytajKontynuacje() sama wygasza martwy stan łańcucha, więc blokada nigdy nie jest wieczna.
  const kontynuacja = _wczytajKontynuacje();
  if (kontynuacja) {
    return 'Trwa automatyczne dokańczanie przeliczania zakładki „' + shHistoriaEstymacja + '" w tle '
         + '(przebieg ' + kontynuacja.ogniwo + ' z maks. ' + HISTORIA_MAX_OGNIW + '). '
         + 'Ta zakładka jest źródłem dla „' + shHistoria + '", więc oba przeliczenia nie mogą '
         + 'działać naraz. Odczekaj kilka minut i spróbuj ponownie.';
  }

  if (_czyPrzeliczenieHistoriiWToku()) {
    return 'Trwa przeliczanie zakładki „' + shHistoriaEstymacja + '" uruchomione z panelu '
         + '„Historia estymacja". Ta zakładka jest źródłem dla „' + shHistoria + '", więc oba '
         + 'przeliczenia nie mogą działać naraz. Odczekaj, aż się zakończy, i spróbuj ponownie.';
  }

  return '';
}

/**
 * Otwiera panel „Uzupełnij Historia" jako okno modalne.
 * Wywoływana z menu (📊 Inwestycje) i z przycisku-mostka w oknie podsumowania
 * Historia estymacja (Historia_estymacja_podsumowanie_FE.html) — ten sam punkt
 * wejścia w obu przypadkach; wywołanie server-side ui.showModalDialog()
 * podmienia dowolne aktualnie otwarte okno modalne, tak samo jak przy panelu
 * Historia estymacja.
 */
function pokazHistoriaZbiorczaModal() {
  // Trwa dokańczanie w tle - nie otwieramy formularza, żeby nie wystartować drugiego przebiegu.
  const kontynuacja = _wczytajKontynuacjeZbiorczej();
  if (kontynuacja) {
    const ui = SpreadsheetApp.getUi();
    ui.alert(
      'Uzupełnij Historia',
      'Trwa automatyczne dokańczanie poprzedniego przepisania zakładki „' + shHistoria + '" w tle '
      + '(przebieg ' + kontynuacja.ogniwo + ' z maks. ' + HISTORIA_ZBIORCZA_MAX_OGNIW + ', co ~1 min). '
      + 'Gdy się zakończy, dostaniesz powiadomienie na dole arkusza.',
      ui.ButtonSet.OK
    );
    return;
  }

  // Przebieg z tego panelu wciąż trwa (inna karta) — nie otwieramy drugiego formularza.
  if (_czyHistoriaZbiorczaWToku()) {
    const ui = SpreadsheetApp.getUi();
    ui.alert(
      'Uzupełnij Historia',
      'Przepisywanie zakładki „' + shHistoria + '" uruchomione z tego panelu jeszcze trwa. '
      + 'Otwórz panel ponownie, gdy się zakończy.',
      ui.ButtonSet.OK
    );
    return;
  }

  // Pracuje druga strona klastra — patrz _blokadaOdHistoriiEstymacji().
  const blokadaEstymacji = _blokadaOdHistoriiEstymacji();
  if (blokadaEstymacji) {
    const ui = SpreadsheetApp.getUi();
    ui.alert('Uzupełnij Historia', blokadaEstymacji, ui.ButtonSet.OK);
    return;
  }

  const szablon = HtmlService.createTemplateFromFile('Historia_zbiorcza_modal_FE');
  SpreadsheetApp.getUi().showModalDialog(
    szablon.evaluate().setWidth(480).setHeight(420),
    'Uzupełnij Historia'
  );
}

/**
 * Wejście backendu dla panelu — wołane przez google.script.run z
 * Historia_zbiorcza_modal_FE.html (funkcja uruchom()).
 *
 * @param {Object} cfg { tryb: 'luki'|'pelna', podglad: boolean }
 *   `podglad` ma znaczenie tylko dla tryb='pelna' — panel ukrywa przycisk
 *   „Podgląd" przy trybie 'luki', bo ten jest nieniszczący z definicji.
 * @return {Object} raport z generujHistorieZbiorcza() (Historia_estymacja.js).
 *   Dla statusów z realnym wynikiem (zapisano/bez-zmian/podglad) ta funkcja,
 *   zanim wróci do klienta, sama podmienia okno na podsumowanie — tak samo
 *   jak uruchomHistoriaEstymacjaZPanelu() robi to dla Historia estymacja.
 *   Status 'blad'/'brak-danych' klient pokazuje sam, na miejscu w formularzu.
 */
function uruchomHistoriaZbiorczaZPanelu(cfg) {
  cfg = cfg || {};
  const trybBazowy = (cfg.tryb === 'luki') ? 'luki' : 'pelna';
  const tryb = (cfg.podglad && trybBazowy === 'pelna') ? 'podglad' : trybBazowy;

  // Nie startujemy drugiego przebiegu, gdy poprzedni jest dokańczany w tle.
  const kontynuacjaWToku = _wczytajKontynuacjeZbiorczej();
  if (kontynuacjaWToku) {
    return {
      status: 'w-toku', tryb: tryb,
      powod: 'Trwa automatyczne dokańczanie poprzedniego przepisania zakładki „' + shHistoria + '" w tle '
           + '(przebieg ' + kontynuacjaWToku.ogniwo + ' z maks. ' + HISTORIA_ZBIORCZA_MAX_OGNIW + '). '
           + 'Odczekaj kilka minut i otwórz panel ponownie.'
    };
  }

  // Drugi przebieg z tego samego panelu (dwie karty naraz).
  if (_czyHistoriaZbiorczaWToku()) {
    return {
      status: 'w-toku', tryb: tryb,
      powod: 'Przepisywanie zakładki „' + shHistoria + '" uruchomione z tego panelu już trwa '
           + '(inna karta / poprzednie okno). Odczekaj, aż się zakończy, i otwórz panel ponownie.'
    };
  }

  // Pracuje druga strona klastra — patrz _blokadaOdHistoriiEstymacji().
  const blokadaEstymacji = _blokadaOdHistoriiEstymacji();
  if (blokadaEstymacji) {
    return { status: 'w-toku', tryb: tryb, powod: blokadaEstymacji };
  }

  // Bezpiecznik na wypadek twardego zabicia wykonania — wyłącznie dla „Przepisz całość", bo tylko ten
  // tryb umie wznowić pracę od zapisanej daty. „Uzupełnij luki" i podgląd kończą się bez zapisu.
  const pelnyPrzebieg = (tryb === 'pelna');
  if (pelnyPrzebieg) {
    _zapiszBezpiecznikZbiorczaOgniwo1_(tryb, 0);
    _uzbrojBezpiecznikZbiorczej_();
  }

  const propsUzytkownika = PropertiesService.getUserProperties();
  // Znacznik „w toku" obejmuje KAŻDY tryb, także „luki" i podgląd: one też czytają
  // „Historia - estymacja" porcjami, więc estymacja nie może im pisać pod rękami.
  propsUzytkownika.setProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START, String(Date.now()));

  let raport;
  try {
    raport = generujHistorieZbiorcza(tryb);
  } finally {
    propsUzytkownika.deleteProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
    if (pelnyPrzebieg) _skasujBezpiecznikZbiorczaOgniwo1_();
  }

  // Ogniwo 1: przy braku budżetu planujemy łańcuch i dokładamy do raportu dane dla okna
  // podsumowania (pozostałe przebiegi, szacowany czas).
  const plan = _zaplanujKontynuacjeZbiorczej(raport, tryb, 1, null);
  if (plan.zaplanowano) {
    const czasOgniwaSek = (raport && typeof raport.czasSek === 'number' && raport.czasSek > 0) ? raport.czasSek : 120;
    raport = Object.assign({}, raport, {
      _kontynuacja: {
        pozostaleOgniwa: plan.pozostaleOgniwa,
        // Górne oszacowanie: każde kolejne ogniwo ~ tyle co to + ~1 min odstępu triggera.
        szacMin: Math.max(1, Math.ceil(plan.pozostaleOgniwa * (czasOgniwaSek + 60) / 60))
      }
    });
  }

  if (raport && (raport.status === 'zapisano' || raport.status === 'bez-zmian'
      || raport.status === 'podglad' || raport.status === 'przerwano')) {
    try {
      _pokazOknoPodsumowaniaZbiorcza(raport);
    } catch (e) {
      Logger.log('uruchomHistoriaZbiorczaZPanelu: nie udało się pokazać okna podsumowania (' + e + ').');
    }
  }

  return raport;
}

// ============================================================
// Dokańczanie „Przepisz całość" przez łańcuch jednorazowych triggerów
// ============================================================
// Gdy przebiegowi zabraknie budżetu czasu, generujHistorieZbiorcza() zapisuje dni policzone do tej
// pory i zwraca `niedokonczone: true` + punkt wznowienia (data, wiersz źródła, wiersz docelowy).
// Kolejne ogniwo dopisuje dalej od tego miejsca; dopiero ostatnie czyści ogon i zamraża O:Q.

function _wczytajKontynuacjeZbiorczej() {
  const zapis = PropertiesService.getScriptProperties().getProperty(HISTORIA_ZBIORCZA_KONTYNUACJA);
  if (!zapis) return null;

  let stan;
  try { stan = JSON.parse(zapis); } catch (e) { return null; }

  // Stan łańcucha bez oznak życia dłużej niż HISTORIA_KONTYNUACJA_MAX_MIN jest wygaszany (jak w
  // Historia_estymacja_UI_BE.js); brak pola `rozpoczeto` = stan wygasły.
  const minutyOd = stan.rozpoczeto ? (Date.now() - Number(stan.rozpoczeto)) / 60000 : Infinity;
  if (minutyOd > HISTORIA_KONTYNUACJA_MAX_MIN) {
    Logger.log('Historia zbiorcza: stan łańcucha bez oznak życia od '
      + (isFinite(minutyOd) ? Math.round(minutyOd) + ' min' : 'nieznanego czasu (brak pola rozpoczeto)')
      + ' — uznaję za martwy, kasuję stan i odblokowuję panel.');
    PropertiesService.getScriptProperties().setProperty(
      HISTORIA_ZBIORCZA_LANCUCH_WYGASL, String(stan.rozpoczeto || ''));
    _skasujKontynuacjeZbiorczej();   // kasuje też osierocony trigger, jeśli jeszcze istnieje
    return null;
  }

  return stan;
}

/**
 * Ostrzeżenie dla panelu „Uzupełnij Historia": czy poprzedni łańcuch został uznany za martwy.
 * Zwraca tekst do pokazania (i kasuje znacznik) albo '' — wołane raz przy otwarciu formularza.
 */
function ostrzezenieOWygaslymLancuchuZbiorczej() {
  const props = PropertiesService.getScriptProperties();
  const zapis = props.getProperty(HISTORIA_ZBIORCZA_LANCUCH_WYGASL);
  if (zapis === null) return '';
  props.deleteProperty(HISTORIA_ZBIORCZA_LANCUCH_WYGASL);

  // Godzina w strefie ARKUSZA, nie skryptu.
  let kiedy = '';
  if (zapis) {
    try {
      kiedy = ' (rozpoczęte ' + Utilities.formatDate(
        new Date(Number(zapis)),
        SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(),
        'yyyy-MM-dd HH:mm') + ')';
    } catch (e) {
      Logger.log('ostrzezenieOWygaslymLancuchuZbiorczej: nie udało się sformatować daty (' + e + ').');
    }
  }
  return 'Poprzednie automatyczne dokańczanie zakładki „' + shHistoria + '" nie zostało ukończone'
    + kiedy + ' - może w niej brakować części dni. Uruchom uzupełnianie ponownie.';
}

function _zapiszKontynuacjeZbiorczej(obj) {
  PropertiesService.getScriptProperties().setProperty(HISTORIA_ZBIORCZA_KONTYNUACJA, JSON.stringify(obj));
}

function _skasujKontynuacjeZbiorczej() {
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_ZBIORCZA_KONTYNUACJA);
  // Koniec łańcucha — żaden kolejny automatyczny przebieg nie powinien się już odpalić.
  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);
}

// `odroczenia` liczy przełożenia startu z powodu kolizji z panelem Historia estymacja — osobno od
// `proba`, która liczy awaryjne pady ogniwa.
function _zapiszBezpiecznikZbiorczaOgniwo1_(tryb, proba, odroczenia) {
  PropertiesService.getScriptProperties().setProperty(
    HISTORIA_ZBIORCZA_BEZPIECZNIK,
    JSON.stringify({ tryb: tryb, proba: proba || 0, odroczenia: odroczenia || 0 })
  );
}

function _wczytajBezpiecznikZbiorczaOgniwo1_() {
  const zapis = PropertiesService.getScriptProperties().getProperty(HISTORIA_ZBIORCZA_BEZPIECZNIK);
  if (!zapis) return null;
  try { return JSON.parse(zapis); } catch (e) { return null; }
}

function _skasujBezpiecznikZbiorczaOgniwo1_() {
  PropertiesService.getScriptProperties().deleteProperty(HISTORIA_ZBIORCZA_BEZPIECZNIK);
}

// Zbroi jednorazowy trigger „dead man's switch" na START ogniwa. Czyste zakończenie ogniwa kasuje go
// albo zastępuje triggerem kolejnego ogniwa.
function _uzbrojBezpiecznikZbiorczej_() {
  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);
  scheduleOneTimeTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER,
    new Date(Date.now() + HISTORIA_BEZPIECZNIK_ZA_MS));
}

/**
 * Decyduje, czy po zakończonym przebiegu zaplanować kolejne ogniwo. Wspólne dla ogniwa 1 (z panelu)
 * i ogniw 2..N (z triggera).
 * @param {?number} wierszDocelowyPrzed wiersz docelowy, od którego startowało to ogniwo (null dla ogniwa 1) —
 *   służy do wykrycia braku postępu.
 * @return {{zaplanowano:boolean, ogniwo?:number, pozostaleOgniwa?:number, powodStop?:string}}
 */
function _zaplanujKontynuacjeZbiorczej(raport, tryb, ogniwo, wierszDocelowyPrzed) {
  if (!raport || raport.status !== 'zapisano' || !raport.niedokonczone || !raport.kontynuacja) {
    _skasujKontynuacjeZbiorczej();
    return { zaplanowano: false };
  }

  if (ogniwo >= HISTORIA_ZBIORCZA_MAX_OGNIW) {
    _skasujKontynuacjeZbiorczej();
    Logger.log('Historia zbiorcza: łańcuch dokańczania osiągnął limit '
      + HISTORIA_ZBIORCZA_MAX_OGNIW + ' ogniw — przerywam.');
    return { zaplanowano: false, powodStop: 'limit-ogniw' };
  }

  if (wierszDocelowyPrzed != null && raport.kontynuacja.wierszDocelowy <= wierszDocelowyPrzed) {
    _skasujKontynuacjeZbiorczej();
    Logger.log('Historia zbiorcza: ogniwo ' + ogniwo + ' nie dopisało żadnego dnia — przerywam łańcuch.');
    return { zaplanowano: false, powodStop: 'brak-postepu' };
  }

  const nastepneOgniwo = ogniwo + 1;
  _zapiszKontynuacjeZbiorczej({
    ogniwo: nastepneOgniwo,
    tryb: tryb,
    kontynuacja: raport.kontynuacja,
    rozpoczeto: Date.now()
  });

  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);
  scheduleOneTimeTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER,
    new Date(Date.now() + HISTORIA_TRIGGER_ZA_MS));

  return {
    zaplanowano: true,
    ogniwo: nastepneOgniwo,
    pozostaleOgniwa: HISTORIA_ZBIORCZA_MAX_OGNIW - ogniwo
  };
}

/** Handler jednorazowego triggera dokańczającego. Bez UI. Samousuwa swój trigger na starcie. */
function historiaZbiorczaKontynuacja() {
  deleteOwnTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER);

  let stan = _wczytajKontynuacjeZbiorczej();
  let zBezpiecznika = false;
  if (!stan) {
    // Ogniwo 1 padło awaryjnie, zanim zdążyło zapisać stan łańcucha — startujemy je od nowa.
    const bezpiecznik = _wczytajBezpiecznikZbiorczaOgniwo1_();
    if (bezpiecznik) {
      stan = { ogniwo: 1, tryb: bezpiecznik.tryb, kontynuacja: null, proba: bezpiecznik.proba,
               odroczenia: bezpiecznik.odroczenia };
      zBezpiecznika = true;
    }
  }
  if (!stan) {
    Logger.log('historiaZbiorczaKontynuacja: brak stanu łańcucha — nic do zrobienia.');
    return;
  }

  // Kolizja z drugą stroną klastra (zasada jak w historiaEstymacjaKontynuacja()): odraczamy ogniwo
  // o jeden odstęp triggera, bez zużywania próby, pytając tylko o znacznik „w toku".
  if (_czyPrzeliczenieHistoriiWToku()) {
    const odroczenia = (stan.odroczenia || 0) + 1;
    if (odroczenia > HISTORIA_KOLIZJA_MAX_ODROCZEN) {
      Logger.log('historiaZbiorczaKontynuacja: zakładka ' + shHistoriaEstymacja + ' jest przeliczana od '
        + HISTORIA_KOLIZJA_MAX_ODROCZEN + ' odroczeń — przerywam łańcuch, żeby nie zagregować '
        + 'dwóch różnych wersji arkusza.');
      // Ten sam ślad co przy wygaszonym łańcuchu — panel ostrzeże użytkownika przy otwarciu.
      PropertiesService.getScriptProperties().setProperty(
        HISTORIA_ZBIORCZA_LANCUCH_WYGASL, String(stan.rozpoczeto || ''));
      _skasujKontynuacjeZbiorczej();
      _skasujBezpiecznikZbiorczaOgniwo1_();
      return;
    }
    Logger.log('historiaZbiorczaKontynuacja: trwa praca na zakładce ' + shHistoriaEstymacja
      + ' — odraczam ogniwo ' + stan.ogniwo + ' o ~1 min (odroczenie ' + odroczenia + ' z '
      + HISTORIA_KOLIZJA_MAX_ODROCZEN + ').');
    // `rozpoczeto` odświeżamy, bo łańcuch żyje — inaczej odroczenia zbliżałyby go do progu wygaśnięcia.
    if (zBezpiecznika) {
      _zapiszBezpiecznikZbiorczaOgniwo1_(stan.tryb, stan.proba, odroczenia);
    } else {
      _zapiszKontynuacjeZbiorczej(Object.assign({}, stan,
        { odroczenia: odroczenia, rozpoczeto: Date.now() }));
    }
    scheduleOneTimeTrigger_(HISTORIA_ZBIORCZA_KONTYNUACJA_HANDLER,
      new Date(Date.now() + HISTORIA_TRIGGER_ZA_MS));
    return;
  }

  // Bezpiecznik przed nieskończoną pętlą prób — poddajemy się po HISTORIA_ZBIORCZA_MAX_PROB_BEZPIECZNIKA próbach.
  const proba = (stan.proba || 0) + 1;
  if (proba > HISTORIA_ZBIORCZA_MAX_PROB_BEZPIECZNIKA) {
    Logger.log('historiaZbiorczaKontynuacja: ogniwo ' + stan.ogniwo + ' padło awaryjnie ' + (proba - 1)
      + ' raz(y) z rzędu — przerywam łańcuch.');
    _skasujKontynuacjeZbiorczej();
    _skasujBezpiecznikZbiorczaOgniwo1_();
    return;
  }
  if (zBezpiecznika) {
    _zapiszBezpiecznikZbiorczaOgniwo1_(stan.tryb, proba);
  } else {
    _zapiszKontynuacjeZbiorczej(Object.assign({}, stan, { proba: proba }));
  }
  _uzbrojBezpiecznikZbiorczej_();

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const wierszDocelowyPrzed = (stan.kontynuacja && stan.kontynuacja.wierszDocelowy) || null;
  const propsUzytkownika = PropertiesService.getUserProperties();
  // Znacznik „w toku" na czas ogniwa - panel Historia estymacja widzi, że ta strona pracuje.
  propsUzytkownika.setProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START, String(Date.now()));

  let raport = null;
  try {
    ss.toast('Dokańczanie w tle - przebieg ' + stan.ogniwo + ' z maks. '
      + HISTORIA_ZBIORCZA_MAX_OGNIW + '…', 'Uzupełnij Historia', 8);
    raport = generujHistorieZbiorcza(stan.tryb, stan.kontynuacja);
  } catch (e) {
    Logger.log('historiaZbiorczaKontynuacja: ogniwo ' + stan.ogniwo + ' rzuciło wyjątek: ' + e);
    _skasujKontynuacjeZbiorczej();
    _skasujBezpiecznikZbiorczaOgniwo1_();
    propsUzytkownika.deleteProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
    ss.toast('Dokańczanie w tle przerwane błędem - uruchom „Przepisz całość" ponownie.',
      'Uzupełnij Historia', 12);
    return;
  }
  propsUzytkownika.deleteProperty(HISTORIA_ZBIORCZA_PANEL_PROP_START);
  if (zBezpiecznika) _skasujBezpiecznikZbiorczaOgniwo1_();

  const plan = _zaplanujKontynuacjeZbiorczej(raport, stan.tryb, stan.ogniwo, wierszDocelowyPrzed);
  if (plan.zaplanowano) {
    Logger.log('historiaZbiorczaKontynuacja: ogniwo ' + stan.ogniwo
      + ' gotowe, zaplanowano ogniwo ' + plan.ogniwo + '.');
    return;
  }

  let msg;
  if (plan.powodStop === 'limit-ogniw' || plan.powodStop === 'brak-postepu') {
    msg = 'Dokańczanie zakładki „' + shHistoria + '" zatrzymane po ' + stan.ogniwo + ' przebiegach - '
        + 'część dni może być niezapisana. Uruchom „Przepisz całość" ponownie.';
  } else if (raport && raport.status === 'zapisano') {
    msg = 'Zakładka „' + shHistoria + '" przepisana do końca (po ' + stan.ogniwo + ' przebiegach): '
        + raport.dni + ' dni.';
  } else {
    msg = 'Dokańczanie zakładki „' + shHistoria + '" zakończone (status: '
        + (raport && raport.status ? raport.status : 'nieznany') + '). Sprawdź Uruchomienia.';
  }
  ss.toast(msg, 'Uzupełnij Historia', 12);
}

function _pokazOknoPodsumowaniaZbiorcza(raport) {
  const szablon = HtmlService.createTemplateFromFile('Historia_zbiorcza_podsumowanie_FE');
  szablon.raportJson = JSON.stringify(raport);
  SpreadsheetApp.getUi().showModalDialog(
    szablon.evaluate().setWidth(620).setHeight(560),
    'Uzupełnij Historia - wynik'
  );
}
