/*
 * Fontes públicas sobre movimento e estacionamento. Anotadas à mão.
 *
 * REFERENCIAS  contagens que embasam a curva de época do ano em js/acesso.js.
 * AVISOS       notícias com data: aparecem nas praias citadas por `dias` e não mudam a nota.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});
  BS.REFERENCIAS = [
    { nome: "PMRv, fim de dezembro de 2024", url: "https://www.imagemdailha.com.br/blog/sc-401-registra-fluxo-recorde-de-veiculos.html" },
    { nome: "PMRv, janeiro de 2025", url: "https://ndmais.com.br/transito/trafego-na-sc-401-dispara-38-chega-a-quase-100-mil-veiculos-dia-e-supera-janeiro-de-2024/" },
  ];
  BS.AVISOS = [
    {
      data: "2026-12-27", dias: 21, praias: ["mole", "barra-da-lagoa", "lagoa-do-peri"],
      texto: "A Polícia Militar Rodoviária flagrou carros parados no acostamento da SC-406 neste acesso. Dá multa e pode ter remoção.",
      fonte: "SCC10", url: "https://scc10.com.br/cotidiano/seguranca/cpmrv-intensifica-blitz-nos-acessos-as-praias-de-florianopolis/",
    },
  ];
})(typeof globalThis !== "undefined" ? globalThis : window);
