/* Nascer e pôr do sol por fórmula (NOAA), sem rede. Erro típico de 1 a 2 minutos, com horizonte livre. */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});
  const R = Math.PI / 180;

  /** t em epoch s. Devolve {nasce, poe} em epoch s, para o dia de t na ilha (UTC-3), e o azimute do pôr do sol em graus. */
  BS.sol = function (lat, lon, t) {
    const meiaNoite = Math.floor((t - 3 * 3600) / 86400) * 86400; // 0h UTC da mesma data
    const d = (meiaNoite + 15 * 3600) / 86400 - 10957.5; // dias desde J2000, perto do meio-dia da ilha
    const M = (357.529 + 0.98560028 * d) * R;
    const L = (280.459 + 0.98564736 * d) % 360;
    const lambda = (L + 1.915 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * R;
    const e = 23.439 * R;
    const decl = Math.asin(Math.sin(e) * Math.sin(lambda));
    const ra = Math.atan2(Math.cos(e) * Math.sin(lambda), Math.cos(lambda)) / R;
    const eqTempo = ((((L - ra + 180) % 360) + 360) % 360 - 180) * 4; // minutos
    const meioDia = meiaNoite + (720 - 4 * lon - eqTempo) * 60;
    const arco = Math.acos((Math.sin(-0.833 * R) - Math.sin(lat * R) * Math.sin(decl)) / (Math.cos(lat * R) * Math.cos(decl))) / R;
    const azimute = 360 - Math.acos(Math.sin(decl) / Math.cos(lat * R)) / R;
    return { nasce: meioDia - arco * 240, poe: meioDia + arco * 240, azimute };
  };

  /**
   * Praias de onde se vê o sol se pôr sobre a água, da melhor para a pior.
   * horasDe(i) = horas previstas da praia i. Conta o quanto a praia olha para o sol, as nuvens e a chuva da hora.
   */
  BS.porDoSol = function (praias, horasDe, t) {
    return praias.map((praia, i) => {
      const s = BS.sol(praia.lat, praia.lon, t);
      const hora = horasDe(i).find((h) => h.t <= s.poe && s.poe < h.t + 3600);
      const frente = Math.cos((s.azimute - praia.frente) * R);
      if (!hora || frente < 0.6 || typeof hora.nuvens !== "number") return null;
      const ceu = 100 - hora.nuvens - 0.5 * (hora.chuvaProb || 0);
      const fama = praia.passeios && praia.passeios.some((x) => /pôr do sol/i.test(x)) ? 12 : 0;
      return { praia, poe: s.poe, nuvens: hora.nuvens, chuva: hora.chuvaProb, valor: ceu + 30 * frente + fama + 4 * (praia.estrutura || 0) };
    }).filter(Boolean).sort((a, b) => b.valor - a.valor);
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
