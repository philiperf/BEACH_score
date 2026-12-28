/*
 * Foco, passeios e estrutura de cada praia, e a nota de atrações (parte que não depende do tempo).
 *
 * focos      para que a praia é mais procurada (chaves de FOCOS)
 * passeios   o que dá para fazer ali ou bem perto
 * estrutura  0 = nenhuma, 1 = pouca, 2 = boa, 3 = completa (quiosques, banheiro, comércio, serviços)
 * areia      0 = quase sem faixa ou com lodo, 1 = estreita, 2 = média, 3 = larga (entra na nota de mar e areia)
 * Focos, estrutura e areia são avaliação editorial: ajuste conforme a sua experiência.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  BS.FOCOS = {
    familia: "Família", surf: "Surf", natureza: "Natureza e trilha", gastronomia: "Gastronomia",
    agito: "Agito", sossego: "Sossego", historia: "História",
  };

  const E = {
    "daniela": [["familia", "sossego"], ["Mar raso e calmo"], 1, 2],
    "forte": [["historia", "familia"], ["Fortaleza de São José da Ponta Grossa"], 1, 2],
    "jurere-internacional": [["agito", "familia"], ["Beach clubs", "Open Shopping"], 3, 3],
    "jurere": [["familia"], ["Passeios de barco", "Caminhada até a Praia do Forte"], 3, 2],
    "canajure": [["sossego", "familia"], [], 1, 1],
    "canasvieiras": [["familia", "agito"], ["Passeio de escuna", "Comércio e trapiche"], 3, 3],
    "cachoeira": [["familia", "sossego"], [], 2, 2],
    "ponta-das-canas": [["sossego", "familia"], ["Vila de pescadores"], 1, 1],
    "lagoinha": [["familia"], ["Mar calmo entre dois morros"], 2, 2],
    "brava": [["surf", "agito"], ["Mirante na descida da praia"], 2, 3],
    "ingleses": [["familia"], ["Dunas com sandboard", "Trilha até o Santinho"], 3, 3],
    "santinho": [["surf", "natureza", "historia"], ["Inscrições rupestres", "Dunas", "Trilha até os Ingleses"], 2, 3],
    "mocambique": [["surf", "natureza", "sossego"], ["Parque Estadual do Rio Vermelho", "A praia mais longa da ilha"], 0, 3],
    "barra-da-lagoa": [["familia", "surf", "gastronomia"], ["Projeto Tamar", "Piscinas naturais", "Escolas de surf"], 3, 3],
    "galheta": [["natureza", "surf"], ["Trilha com vista para a Mole"], 0, 3],
    "mole": [["surf", "agito"], ["Voo de parapente", "Trilha até a Galheta"], 2, 3],
    "joaquina": [["surf"], ["Dunas com sandboard", "Costão de pedras"], 2, 3],
    "campeche": [["surf", "agito", "gastronomia"], ["Barco para a Ilha do Campeche", "Kitesurf"], 2, 3],
    "ilha-do-campeche": [["natureza", "historia"], ["Mergulho livre", "Inscrições rupestres", "Trilhas guiadas"], 1, 3],
    "morro-das-pedras": [["surf", "sossego"], ["Mirante do Morro das Pedras", "Lagoa do Peri"], 1, 1],
    "armacao": [["familia", "historia"], ["Barco para a Ilha do Campeche", "Ponta das Campanhas", "Igreja de Sant'Ana"], 2, 2],
    "matadeiro": [["surf", "natureza"], ["Trilha até a Lagoinha do Leste"], 1, 3],
    "lagoinha-do-leste": [["natureza", "surf"], ["Trilha pela mata", "Mirante do Morro da Coroa", "Lagoa atrás da praia"], 0, 3],
    "pantano-do-sul": [["gastronomia", "familia"], ["Vila de pescadores", "Trilha até a Lagoinha do Leste"], 2, 2],
    "acores": [["surf", "sossego"], [], 1, 3],
    "solidao": [["natureza", "sossego"], ["Cachoeira perto da praia", "Trilha até o Saquinho"], 1, 3],
    "naufragados": [["natureza", "sossego"], ["Trilha pela mata", "Farol de Naufragados"], 0, 3],
    "sambaqui": [["gastronomia", "sossego"], ["Pôr do sol na Ponta do Sambaqui"], 1, 1],
    "santo-antonio": [["gastronomia", "historia"], ["Centro histórico açoriano", "Pôr do sol na baía"], 2, 1],
    "cacupe": [["sossego"], ["Pôr do sol na baía"], 1, 0],
    "tapera": [["sossego"], ["Pôr do sol na baía"], 1, 1],
    "garcia": [["sossego"], ["Vista para a Ilha Maria Francisca"], 0, 0],
    "ribeirao": [["gastronomia", "historia"], ["Freguesia açoriana", "Fazendas de ostras"], 1, 1],
    "costeira-do-ribeirao": [["gastronomia", "sossego"], ["Pôr do sol na baía"], 1, 0],
    "caiacanga": [["sossego", "natureza"], ["Ponta da Caiacanga"], 1, 1],
    "tapera-do-ribeirao": [["sossego"], ["Pôr do sol na baía"], 0, 1],
    "caieira": [["sossego", "natureza"], ["Início da trilha para Naufragados"], 0, 1],
    "lagoa-da-conceicao": [["gastronomia", "agito", "familia"], ["Stand-up paddle, caiaque e windsurfe", "Barco para a Costa da Lagoa"], 3, 1],
    "canto-da-lagoa": [["sossego", "familia"], ["Stand-up paddle e caiaque"], 1, 1],
    "lagoa-do-peri": [["natureza", "familia"], ["Trilhas no parque", "Caiaque e stand-up paddle"], 2, 2],
  };
  for (const p of BS.PRAIAS) {
    const [focos, passeios, estrutura, areia] = E[p.id];
    Object.assign(p, { focos, passeios, estrutura, areia });
  }

  // Filtro das atrações com voto. Poucos votos puxam a nota para a média do Google, então
  // 5,0 com 20 avaliações perde para 4,8 com 8 mil.
  const MEDIA_GOOGLE = 4.6;
  const VOTOS_PRIOR = 500;
  const VOTOS_MINIMOS = 500;
  const NOTA_MINIMA = 4.65;
  BS.notaAjustada = ([nota, votos]) => (nota * votos + MEDIA_GOOGLE * VOTOS_PRIOR) / (votos + VOTOS_PRIOR);
  BS.passaNoFiltro = (a) => a.google[1] >= VOTOS_MINIMOS && BS.notaAjustada(a.google) >= NOTA_MINIMA;

  const RAIO_KM = 8; // além disso, o restaurante não entra na lista da praia
  const MEIA_VIDA_KM = 2.5; // a cada 2,5 km o restaurante vale metade

  BS.distanciaKm = distanciaKm;
  function distanciaKm(aLat, aLon, bLat, bLon) {
    const rad = Math.PI / 180;
    const x = (bLon - aLon) * rad * Math.cos(((aLat + bLat) / 2) * rad);
    return 6371 * Math.hypot(x, (bLat - aLat) * rad);
  }

  /** Subnotas (0 a 100) de restaurantes, passeios e estrutura, e os restaurantes e atrações próximos. */
  const memoria = new Map();
  BS.entorno = function (praia) {
    if (memoria.has(praia.id)) return memoria.get(praia.id);
    const perto = (BS.RESTAURANTES || [])
      .map((r) => Object.assign({ km: distanciaKm(praia.lat, praia.lon, ...BS.BAIRROS[r.bairro]) }, r))
      .filter((r) => r.km <= RAIO_KM)
      .sort((a, b) => a.km - b.km || b.valor - a.valor);
    // Praia de trilha ou barco: o restaurante fica para depois do passeio, vale menos.
    const alcance = praia.acesso === "facil" ? 1 : 0.5;
    const soma = alcance * perto.reduce((s, r) => s + r.valor * 0.5 ** (r.km / MEIA_VIDA_KM), 0);
    const atracoes = (BS.ATRACOES || []).filter(BS.passaNoFiltro)
      .map((a) => Object.assign({ km: distanciaKm(praia.lat, praia.lon, a.lat, a.lon) }, a))
      .filter((a) => a.km <= RAIO_KM && a.nome !== praia.nome).sort((a, b) => a.km - b.km);
    const votadas = atracoes.reduce((s, a) => s + 0.5 ** (a.km / MEIA_VIDA_KM), 0);
    const e = {
      perto,
      atracoes,
      restaurantes: 20 + 80 * (1 - Math.exp(-soma / 2)), // piso 20: não ter indicação não prova que não há onde comer
      passeios: 25 + 75 * (1 - Math.exp(-(0.5 * praia.passeios.length + votadas) / 1.2)),
      estrutura: [10, 45, 75, 100][praia.estrutura],
    };
    memoria.set(praia.id, e);
    return e;
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
