/*
 * Catálogo das praias da Ilha de Santa Catarina.
 *
 * frente    direção (graus, 0 = norte, 90 = leste) para a qual a praia olha, da areia para o mar.
 * exposicao 0 a 1: quanto da ondulação de alto-mar chega à arrebentação quando vem de frente.
 *           1 = mar aberto; ~0,3 = enseada protegida. São estimativas, ajuste à vontade.
 * mar       ponto de PONTOS_MAR usado para ondas e temperatura da água.
 * baia      true nas praias das baías Norte/Sul: a ondulação oceânica não entra, então a
 *           onda é estimada pelo vento local (ver js/score.js).
 * lagoa     true nas lagoas: sem ondulação, maré nem temperatura da água na previsão.
 * pista     metros de água à frente para o vento local formar onda, quando foge do padrão (js/score.js).
 * grao      tipo de areia: "fina", "media" ou "grossa", só onde estudos da UFSC e afins sustentam (ver README).
 *           Sem dado, o app diz isso e conta como média.
 * via       caminho saindo do Centro, quando foge do padrão da região (js/acesso.js).
 * ima       números dos pontos de coleta do IMA/SC (balneabilidade) nesta praia. Vazio = sem coleta.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  // Pontos em mar aberto: o modelo de ondas tem células de vários km e não resolve cada praia.
  BS.PONTOS_MAR = {
    norte: { lat: -27.36, lon: -48.45 },
    nordeste: { lat: -27.42, lon: -48.33 },
    leste: { lat: -27.58, lon: -48.36 },
    sudeste: { lat: -27.74, lon: -48.42 },
    sul: { lat: -27.88, lon: -48.52 },
  };

  const p = (id, nome, regiao, lat, lon, frente, exposicao, mar, extra) =>
    Object.assign({ id, nome, regiao, lat, lon, frente, exposicao, mar, acesso: "facil", baia: false, lagoa: false, ima: [] }, extra);

  BS.PRAIAS = [
    // Norte
    p("daniela", "Daniela", "Norte", -27.446, -48.53, 340, 0.15, "norte", { ima: [16, 84] }),
    p("forte", "Praia do Forte", "Norte", -27.4343, -48.5197, 285, 0.2, "norte", { ima: [17] }),
    p("jurere-internacional", "Jurerê Internacional", "Norte", -27.4368, -48.502, 10, 0.35, "norte", { grao: "fina", ima: [53, 76, 85] }),
    p("jurere", "Jurerê", "Norte", -27.438, -48.488, 350, 0.3, "norte", { grao: "fina", ima: [18, 19, 54] }),
    p("canajure", "Canajurê", "Norte", -27.4317, -48.4789, 280, 0.2, "norte", { grao: "fina", ima: [68] }),
    p("canasvieiras", "Canasvieiras", "Norte", -27.4275, -48.461, 0, 0.35, "norte", { grao: "fina", ima: [20, 21, 22, 55, 59, 60, 81, 82] }),
    p("cachoeira", "Cachoeira do Bom Jesus", "Norte", -27.4222, -48.438, 345, 0.3, "norte", { grao: "fina", ima: [56, 80] }),
    p("ponta-das-canas", "Ponta das Canas", "Norte", -27.408, -48.4287, 275, 0.2, "norte", { grao: "fina", ima: [23, 70] }),
    p("lagoinha", "Lagoinha do Norte", "Norte", -27.3893, -48.4247, 340, 0.35, "norte", { grao: "fina", ima: [26, 86] }),
    p("brava", "Praia Brava", "Norte", -27.3977, -48.4143, 70, 0.9, "nordeste", { grao: "media", ima: [24, 25, 69, 79] }),
    p("ingleses", "Ingleses", "Norte", -27.4337, -48.3932, 45, 0.65, "nordeste", { grao: "fina", ima: [27, 28, 29, 57, 58, 77, 78, 98] }),
    p("santinho", "Santinho", "Norte", -27.463, -48.3769, 90, 0.95, "nordeste", { grao: "media", ima: [31] }),
    // Leste
    p("mocambique", "Moçambique", "Leste", -27.523, -48.416, 110, 1, "leste", { grao: "media", ima: [87] }),
    p("barra-da-lagoa", "Barra da Lagoa", "Leste", -27.5728, -48.4255, 60, 0.65, "leste", { grao: "fina", ima: [32, 88] }),
    p("galheta", "Galheta", "Leste", -27.593, -48.4265, 130, 1, "leste", { grao: "fina", acesso: "trilha", nota: "Trilha curta. Naturismo permitido." }),
    p("mole", "Praia Mole", "Leste", -27.6021, -48.4328, 120, 1, "leste", { grao: "media", nota: "Tombo: fica funda logo na entrada.", ima: [71] }),
    p("joaquina", "Joaquina", "Leste", -27.6286, -48.4483, 140, 1, "leste", { grao: "fina", ima: [33] }),
    // Sul
    p("campeche", "Campeche", "Sul", -27.6862, -48.4809, 110, 0.9, "sudeste", { grao: "media", ima: [35, 75, 89, 90] }),
    p("ilha-do-campeche", "Ilha do Campeche", "Sul", -27.696, -48.467, 280, 0.3, "sudeste", { grao: "media", pista: 1500, acesso: "barco", nota: "Só de barco e com limite diário de visitantes." }),
    p("morro-das-pedras", "Morro das Pedras", "Sul", -27.7178, -48.5038, 115, 1, "sudeste", { grao: "grossa", nota: "Praia de tombo, com correntes fortes.", ima: [91] }),
    p("armacao", "Armação", "Sul", -27.7485, -48.5035, 80, 0.6, "sudeste", { grao: "grossa", ima: [44, 64, 92] }),
    p("matadeiro", "Matadeiro", "Sul", -27.756, -48.499, 65, 0.8, "sudeste", { acesso: "trilha", nota: "Trilha curta a partir da Armação." }),
    p("lagoinha-do-leste", "Lagoinha do Leste", "Sul", -27.774, -48.487, 125, 1, "sudeste", { acesso: "trilha", nota: "Trilha de cerca de 1 h." }),
    p("pantano-do-sul", "Pântano do Sul", "Sul", -27.782, -48.5081, 195, 0.45, "sul", { grao: "fina", ima: [45] }),
    p("acores", "Açores", "Sul", -27.7847, -48.5255, 150, 0.75, "sul", { ima: [93] }),
    p("solidao", "Solidão", "Sul", -27.7949, -48.5347, 130, 0.85, "sul", { ima: [65] }),
    p("naufragados", "Naufragados", "Sul", -27.834, -48.565, 200, 0.85, "sul", { acesso: "trilha", nota: "Trilha de cerca de 1 h ou barco." }),
    // Oeste (baías Norte e Sul)
    p("sambaqui", "Sambaqui", "Oeste", -27.4944, -48.5253, 230, 0, "norte", { grao: "grossa", baia: true, ima: [14, 15] }),
    p("santo-antonio", "Santo Antônio de Lisboa", "Oeste", -27.5064, -48.5213, 250, 0, "norte", { grao: "grossa", baia: true, ima: [12, 13] }),
    p("cacupe", "Cacupé", "Oeste", -27.5326, -48.5252, 280, 0, "norte", { grao: "grossa", baia: true, ima: [9, 10] }),
    p("tapera", "Tapera", "Oeste", -27.6886, -48.5683, 215, 0, "sul", { baia: true, ima: [48] }),
    p("garcia", "Garcia", "Oeste", -27.6945, -48.5665, 235, 0, "sul", { baia: true }),
    p("ribeirao", "Ribeirão da Ilha", "Oeste", -27.7194, -48.5642, 280, 0, "sul", { baia: true, ima: [47] }),
    p("costeira-do-ribeirao", "Costeira do Ribeirão", "Oeste", -27.7415, -48.5597, 270, 0, "sul", { baia: true }),
    p("caiacanga", "Caiacanga", "Oeste", -27.7602, -48.5728, 345, 0, "sul", { baia: true, ima: [63] }),
    p("tapera-do-ribeirao", "Tapera do Ribeirão", "Oeste", -27.7885, -48.563, 225, 0, "sul", { baia: true }),
    p("caieira", "Caieira da Barra do Sul", "Oeste", -27.813, -48.5595, 280, 0, "sul", { baia: true }),
    // Lagoas
    p("lagoa-da-conceicao", "Lagoa da Conceição", "Lagoas", -27.6091, -48.4487, 350, 0, "leste", { lagoa: true, ima: [37, 39, 61] }),
    p("canto-da-lagoa", "Canto da Lagoa", "Lagoas", -27.6159, -48.484, 90, 0, "leste", { lagoa: true, ima: [41, 72] }),
    p("lagoa-do-peri", "Lagoa do Peri", "Lagoas", -27.7265, -48.509, 270, 0, "leste", { lagoa: true, via: "SC-405 e SC-406", ima: [74] }),
  ];
})(typeof globalThis !== "undefined" ? globalThis : window);
