/*
 * Relato de quem está na ilha: quanto o movimento foge do normal para a época.
 * 1 = normal, 0.5 = metade, 1.2 = 20% acima. O efeito diminui dia a dia e some depois de `dias`.
 * Para atualizar, troque a data, o texto e os números. Os números traduzem o relato, não são medição.
 */
(function (raiz) {
  (raiz.BeachScore = raiz.BeachScore || {}).MOVIMENTO = {
    data: "2026-12-27",
    dias: 7,
    texto: "Ilha mais vazia que o normal. Norte e Barra da Lagoa mais cheios que o Sul e o Campeche.",
    regioes: { Norte: 0.85, Leste: 0.75, Sul: 0.55, "Baías": 0.7 },
    praias: { "barra-da-lagoa": 0.9 },
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
