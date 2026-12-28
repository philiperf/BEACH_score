/*
 * Atrações com muitas avaliações na internet. Notas e votos anotados à mão em 27/12/2026, a partir
 * das páginas do Wanderlog, que republica Google e Tripadvisor. Os números são aproximados e envelhecem.
 *
 * google / tripadvisor  [nota, número de avaliações]
 * lat/lon são aproximadas: só servem para a distância até a praia.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});
  const W = "https://wanderlog.com/";

  BS.ATRACOES = [
    { nome: "Projeto Tamar", lat: -27.5765, lon: -48.4265, google: [4.7, 22195], tripadvisor: [4.4, 2273], url: W + "place/details/238918", ressalva: "Uma minoria critica o tratamento dos animais" },
    { nome: "Mirante do Morro da Lagoa", lat: -27.5955, lon: -48.4845, google: [4.8, 18661], tripadvisor: [4.6, 991], url: W + "place/details/32705", ressalva: "Difícil de estacionar" },
    { nome: "Fortaleza de São José da Ponta Grossa", lat: -27.4297, lon: -48.5185, google: [4.7, 12383], tripadvisor: [4.5, 1481], url: W + "place/details/238905", ressalva: "Visitantes relatam entrada só em dinheiro" },
    { nome: "Lagoa do Peri", lat: -27.7285, lon: -48.5085, google: [4.8, 8478], url: W + "list/geoCategory/105969", ressalva: "Cheia nos fins de semana" },
    { nome: "Mirante do Morro da Cruz", lat: -27.5885, lon: -48.532, google: [4.7, 6900], url: W + "list/geoCategory/754036" },
    { nome: "Caminho da Costa da Lagoa", lat: -27.577, lon: -48.458, google: [4.9, 3613], url: W + "list/geoCategory/847584", ressalva: "Trilha fácil, cerca de 2 h" },
    { nome: "Trilha da Lagoinha do Leste", lat: -27.781, lon: -48.499, google: [4.9, 3000], url: W + "list/geoCategory/847584", ressalva: "Subidas fortes" },
    { nome: "Dunas da Joaquina", lat: -27.6285, lon: -48.46, google: [4.8, 2500], url: W + "list/geoCategory/105969", ressalva: "Costuma ter muita gente" },
    { nome: "Trilha do Morro das Aranhas", lat: -27.4685, lon: -48.379, google: [4.9, 2400], url: W + "place/details/2145168", ressalva: "Escorrega depois de chuva" },
    { nome: "Trilha da Boa Vista e Galheta", lat: -27.585, lon: -48.424, google: [4.8, 661], url: W + "list/geoCategory/847584" },
    // Poucos votos: fica registrada, mas não passa no filtro de BS.notaAjustada.
    { nome: "Trilha do Morro da Coroa", lat: -27.7755, lon: -48.48, google: [4.8, 135], url: W + "place/details/1586445" },
  ];

  /** Nota do público para a própria praia: [nota, avaliações, fonte]. Só informativa, não entra na conta. */
  BS.VOTOS_PRAIA = {
    "jurere-internacional": [4.3, 9715, "Tripadvisor"],
    "joaquina": [4.4, 7074, "Tripadvisor"],
    "mole": [4.5, 4276, "Tripadvisor"],
    "barra-da-lagoa": [4.4, 3538, "Tripadvisor"],
    "daniela": [4.4, 2631, "Tripadvisor"],
    "lagoinha-do-leste": [4.7, 2612, "Tripadvisor"],
    "santinho": [4.4, 2531, "Tripadvisor"],
    "campeche": [4.3, 1912, "Tripadvisor"],
    "matadeiro": [4.7, 1900, "Tripadvisor"],
    "galheta": [4.8, 1183, "Google"],
    "naufragados": [4.9, 1078, "Google"],
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
