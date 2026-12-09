function zbudujCacheObligacji(tickeryObligacji) {
  const MAX_LAT = { TOS: 3, COI: 4, ROS: 6, EDO: 10, ROD: 12 };
  const daneMF = pobierzISparsujPlikMF();
  const cache = {};

  tickeryObligacji.forEach(function(ticker) {
    const seriaMF = _tickerNaSerieDoWyceny(ticker);
    const typ = seriaMF.substring(0, 3).toUpperCase();
    const maxLat = MAX_LAT[typ];

    cache[ticker] = {
      ticker: ticker,
      seriaMF: seriaMF,
      typ: typ,
      maxLat: maxLat,
      lata: wyciagnijWszystkieOkresyZDanych(daneMF, seriaMF, maxLat).lata
    };
  });

  return cache;
}

function zbierzTickeryObligacjiZHistorii(wyniki) {
  const TYPY = ['EDO', 'COI', 'ROS', 'ROD', 'TOS'];
  const setTickerow = new Set();

  wyniki.forEach(function(row) {
    const ticker = (row[2] || '').toString().trim().toUpperCase();
    if (!ticker || ticker === 'Ticker') return;

    const prefix = ticker.substring(0, 3);
    if (TYPY.includes(prefix)) {
      setTickerow.add(ticker);
    }
  });

  return Array.from(setTickerow);
}

function wyliczWartoscObligacjiCore(ticker, liczbaSztuk, dataWycenyInput, daneSerii) {
  const MAX_LAT = { TOS: 3, COI: 4, ROS: 6, EDO: 10, ROD: 12 };

  const dataWyceny = _parseDateInput(dataWycenyInput);
  if (!dataWyceny || isNaN(dataWyceny.getTime())) {
    throw new Error('Nieprawidłowa data wyceny.');
  }

  const liczba = Number(liczbaSztuk);
  if (!liczba || liczba <= 0) {
    throw new Error('Liczba sztuk musi być większa od zera.');
  }

  const seriaMF = _tickerNaSerieDoWyceny(ticker);
  const typ = seriaMF.substring(0, 3).toUpperCase();
  const maxLat = MAX_LAT[typ];
  if (!maxLat) {
    throw new Error('Nieobsługiwany typ obligacji: ' + typ);
  }

  const dataWykupu = _dataKoncaZTickera(ticker);
  const dataZakupu = _dataZakupuZTickera(ticker, typ);
  const dataEfektywnejWyceny = dataWyceny > dataWykupu ? dataWykupu : dataWyceny;

  let wynikSilnika;
  if (typ === 'TOS') {
    wynikSilnika = _wyliczWartoscTOS(dataZakupu, dataEfektywnejWyceny, daneSerii.lata[0]);
  } else {
    wynikSilnika = _wyliczWartoscIndeksowana(typ, dataZakupu, dataEfektywnejWyceny, daneSerii.lata);
  }

  const wartoscJednej = wynikSilnika.wartoscJednej;
  const obecnaWartoscAF = wartoscJednej * liczba;
  const cenaJednostkowa = _round2(obecnaWartoscAF / liczba);
  const wartoscKoncowa = _round2(cenaJednostkowa * liczba);

  return {
    ticker: ticker,
    seriaMF: seriaMF,
    typ: typ,
    dataZakupu: dataZakupu,
    dataWykupu: dataWykupu,
    dataWyceny: dataEfektywnejWyceny,
    liczbaSztuk: liczba,
    oprocentowanieLata: daneSerii.lata,
    wartoscJednej: wartoscJednej,
    cenaJednostkowa: cenaJednostkowa,
    wartoscKoncowa: wartoscKoncowa
  };
}

function wyliczWartoscObligacjiNaDzien(ticker, liczbaSztuk, cenaZakupu, dataWycenyInput) {
  const MAX_LAT = { TOS: 3, COI: 4, ROS: 6, EDO: 10, ROD: 12 };

  const seriaMF = _tickerNaSerieDoWyceny(ticker);
  const typ = seriaMF.substring(0, 3).toUpperCase();
  const maxLat = MAX_LAT[typ];

  const daneMF = pobierzISparsujPlikMF();
  const daneSerii = wyciagnijWszystkieOkresyZDanych(daneMF, seriaMF, maxLat);

  const wynik = wyliczWartoscObligacjiCore(
    ticker,
    liczbaSztuk,
    dataWycenyInput,
    daneSerii
  );

  let lataDoLogu;
  if (typ === 'TOS') {
    const dataZakupu = wynik.dataZakupu;
    const dataWyceny = wynik.dataWyceny;
    const koniecRok1 = _addYearsSafe(dataZakupu, 1);
    const koniecRok2 = _addYearsSafe(dataZakupu, 2);

    if (dataWyceny.getTime() < koniecRok1.getTime()) {
      lataDoLogu = [daneSerii.lata[0], null, null];
    } else if (dataWyceny.getTime() < koniecRok2.getTime()) {
      lataDoLogu = [daneSerii.lata[0], daneSerii.lata[0], null];
    } else {
      lataDoLogu = [daneSerii.lata[0], daneSerii.lata[0], daneSerii.lata[0]];
    }
  } else {
    lataDoLogu = daneSerii.lata;
  }

  Logger.log('=== WYCENA OBLIGACJI ===');
  Logger.log('Ticker / seria MF: ' + ticker + ' / ' + wynik.seriaMF);
  Logger.log('Data zakupu / wykupu: ' + _fmtDate(wynik.dataZakupu) + ' / ' + _fmtDate(wynik.dataWykupu));
  Logger.log('Data wyceny: ' + _fmtDate(wynik.dataWyceny));
  Logger.log('Liczba sztuk: ' + wynik.liczbaSztuk);
  Logger.log('Oprocentowanie w latach: ' + _formatRatesAsPercent(lataDoLogu));
  Logger.log('Wartość końcowa (rachunek): ' + wynik.wartoscKoncowa.toFixed(2));

  return wynik.wartoscKoncowa;
}

/**
 * EDO/COI/ROS/ROD – model zbliżony do generateValueFormula.
 * Dla danego dnia zwraca wartość jednej sztuki.
 */
function _wyliczWartoscIndeksowana(typ, dataZakupu, dataWyceny, lata) {
  const zamknieteLata = [];
  const wartosciLat = [];

  for (let yearNumber = 1; yearNumber <= lata.length; yearNumber++) {
    const stopa = Number(lata[yearNumber - 1] || 0);
    if (!isFinite(stopa)) continue;

    const startDate = _addYearsSafe(dataZakupu, yearNumber - 1);
    const endDate = _addYearsSafe(dataZakupu, yearNumber);

    const isFutureDate = startDate.getTime() > dataWyceny.getTime();

    let baseValue;
    if (yearNumber === 1) {
      baseValue = 100;
    } else {
      baseValue = (typ !== 'COI') ? wartosciLat[yearNumber - 2] : 100;
    }

    const totalDays = _datedifDays(startDate, endDate);
    const rawDaysPassed = _datedifDays(startDate, dataWyceny);
    const daysPassed = isFutureDate ? 0 : Math.min(rawDaysPassed, totalDays);
    const timeRatio = isFutureDate ? 0 : Math.min(daysPassed / totalDays, 1);

    const currentValue = baseValue * (1 + timeRatio * stopa);
    const endOfYearValue = baseValue * (1 + stopa);

    // Rok całkowicie zamknięty – zapamiętujemy wartość końca roku
    if (dataWyceny.getTime() >= endDate.getTime()) {
      wartosciLat.push(endOfYearValue);
      zamknieteLata.push({
        rok: yearNumber,
        wartosc: endOfYearValue
      });
      continue;
    }

    // Bieżący rok odsetkowy
    return {
      wartoscJednej: currentValue,
      zamknieteLata: zamknieteLata
    };
  }

  const lastValue = wartosciLat.length ? wartosciLat[wartosciLat.length - 1] : 100;

  return {
    wartoscJednej: lastValue,
    zamknieteLata: zamknieteLata
  };
}


/**
 * TOS – odpowiednik formuły LET dla TOS z zakładki Obligacje.
 */
function _wyliczWartoscTOS(dataZakupu, dataWyceny, stopa) {
  const nominal = 100;

  const koniecRok1 = _addYearsSafe(dataZakupu, 1);
  const koniecRok2 = _addYearsSafe(dataZakupu, 2);
  const koniecRok3 = _addYearsSafe(dataZakupu, 3);

  const wartoscPoRok1 = nominal * (1 + stopa);
  const wartoscPoRok2 = nominal * Math.pow(1 + stopa, 2);

  if (dataWyceny.getTime() < koniecRok1.getTime()) {
    const dniOdZakupu = _datedifDays(dataZakupu, dataWyceny);
    const dniWRok1 = _datedifDays(dataZakupu, koniecRok1);
    const wynik = nominal * (1 + (stopa * dniOdZakupu) / dniWRok1);

    return {
      wartoscJednej: wynik,
      zamknieteLata: [],
      stopyLat: [stopa, null, null]
    };
  }

  if (dataWyceny.getTime() < koniecRok2.getTime()) {
    const dniOdRok1 = _datedifDays(koniecRok1, dataWyceny);
    const dniWRok2 = _datedifDays(koniecRok1, koniecRok2);
    const wynik = wartoscPoRok1 * (1 + (stopa * dniOdRok1) / dniWRok2);

    return {
      wartoscJednej: wynik,
      zamknieteLata: [{ rok: 1, wartosc: wartoscPoRok1 }],
      stopyLat: [stopa, stopa, null]
    };
  }

  const dniOdRok2 = _datedifDays(koniecRok2, dataWyceny);
  const dniWRok3 = _datedifDays(koniecRok2, koniecRok3);
  const wynik = wartoscPoRok2 * (1 + (stopa * dniOdRok2) / dniWRok3);

  return {
    wartoscJednej: wynik,
    zamknieteLata: [
      { rok: 1, wartosc: wartoscPoRok1 },
      { rok: 2, wartoscPoRok2 }
    ],
    stopyLat: [stopa, stopa, stopa]
  };
}


/**
 * Czysty odpowiednik DATA.RÓŻNICA(start; koniec; "D") – bez DST (UTC).
 */
function _datedifDays(startDate, endDate) {
  const sUTC = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const eUTC = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;
  const diff = (eUTC - sUTC) / msPerDay;
  return diff < 0 ? 0 : diff; // diff powinno być już całkowite
}


/**
 * Data końca (wykupu) z tickera: TYP-DDMMYY_end.
 */
function _dataKoncaZTickera(ticker) {
  const clean = String(ticker).trim().toUpperCase();
  const parts = clean.split('-');
  if (parts.length !== 2) throw new Error('Nieprawidłowy ticker: ' + ticker);

  const suffix = parts[1]; // np. '140335'
  if (suffix.length < 6) throw new Error('Nieprawidłowy format tickera: ' + ticker);

  const dd = Number(suffix.substring(0, 2));
  const mm = Number(suffix.substring(2, 4));
  const yy = Number(suffix.substring(4, 6));

  const year = 2000 + yy;
  const monthIndex = mm - 1;

  const endDate = new Date(year, monthIndex, dd);
  if (isNaN(endDate.getTime())) {
    throw new Error('Nie można odczytać daty końca z tickera: ' + ticker);
  }
  return endDate;
}


/**
 * Data zakupu = data końca - długość serii (w latach).
 */
function _dataZakupuZTickera(ticker, typ) {
  const lengthMap = { TOS: 3, COI: 4, EDO: 10, ROS: 6, ROD: 12 };
  const years = lengthMap[typ] || 0;

  const endDate = _dataKoncaZTickera(ticker);
  const startDate = new Date(
    endDate.getFullYear() - years,
    endDate.getMonth(),
    endDate.getDate()
  );
  return startDate;
}


/**
 * Zamiana tickera na serię MF (np. 'EDO-140335' -> 'EDO0335').
 */
function _tickerNaSerieDoWyceny(ticker) {
  const clean = String(ticker).trim().toUpperCase();
  if (!clean.includes('-')) return clean;

  const parts = clean.split('-');
  const typ = parts[0];
  const suffix = parts[1];

  if (!typ || !suffix || suffix.length < 6) {
    throw new Error('Nieprawidłowy ticker: ' + ticker);
  }

  const mm = suffix.substring(2, 4);
  const yy = suffix.substring(4, 6);

  return typ + mm + yy;
}


function _formatRatesAsPercent(lata) {
  return '[' + lata.map(function (v) {
    if (v === null || v === undefined || v === '') return 'null';
    return (Number(v) * 100).toFixed(2) + '%';
  }).join(', ') + ']';
}


function _parseDateInput(input) {
  if (Object.prototype.toString.call(input) === '[object Date]') {
    return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  }

  const str = String(input).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const p = str.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  if (/^\d{2}\.\d{2}\.\d{4}$/.test(str)) {
    const p = str.split('.');
    return new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
  }

  const d = new Date(str);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}


function _addYearsSafe(date, years) {
  const d = new Date(date);
  const originalDay = d.getDate();

  d.setFullYear(d.getFullYear() + years);

  if (d.getDate() !== originalDay) {
    d.setDate(0);
  }

  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}


function _round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}


function _fmtDate(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}