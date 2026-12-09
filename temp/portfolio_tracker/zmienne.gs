//Nazwy arkuszy w pliku
var shHistoria = 'Historia'
var shPortfolio = 'Portfolio'
var shTechniczny = 'Arkusz techniczny'
var shDashboard = 'Dashboard'
var shInflacja = 'Inflacja'
var shObligacje = 'Obligacje'
var shTransakcje = 'Transakcje'
var shMultiasset = 'Multi-asset'
var shSellSummary = 'Sprzedaż Podsumowanie'
var shBencharki = "Benchmarki"
var shBencharkiObliczenia = "Benchmarki Obliczenia"
var shBencharkiDane = "Benchmarki Dane"
var shHistoriaEstymacja = 'Historia - estymacja';
var shHistoriaCeny = 'Historia - ceny';
var shHistoriaPodsumowanie = 'Historia - podsumowanie';

// Metoda liczenia kolumny „Drawdown portfela" w zakładce Historia
// 'TWR' - spadek od szczytu stopy zwrotu ważonej czasem, niezależny od wpłat i wypłat;
// 'WARTOSC_KONTA' - spadek wartości konta od jej dotychczasowego szczytu.
var DRAWDOWN_METODA = 'TWR';

// Okres agregacji zakładki „Historia - podsumowanie" i wykresu „Udział aktywów w czasie", w miesiącach:
// 1 - miesięcznie, 3 - kwartalnie, 6 - półrocznie, 12 - rocznie. Inna wartość lub brak zmiennej - 1.
var HISTORIA_PODSUMOWANIE_AGREGACJA = 3;

//Nazwa klas aktywów użyte w funkcjach
var kl_AkcjePL = 'Akcje polskie'
var kl_OblPL = 'Obligacje skarbowe polskie'
var kl_KorpoPL = 'Obligacje korporacyjne polskie'
var kl_Krypto = 'Kryptowaluty'
var kl_MultiAsset = 'Multi-asset'
var kl_MetaleSurowce = "Metale i surowce"
var kl_AkcjeZagr = "Akcje zagraniczne"
var kl_OblZagr = 'Obligacje skarbowe zagraniczne'
var kl_KorpoZagr = 'Obligacje korporacyjne zagraniczne'
var kl_Inne = 'Inne'
var kl_Waluty = 'Waluty'
var kl_Gotowka = 'Gotówka'
