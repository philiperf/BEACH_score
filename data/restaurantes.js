/*
 * Restaurantes escolhidos a dedo (só entram os recomendados, sem pega-turista).
 *
 * preco  $ até R$ 50 · $$ R$ 50 a 100 · $$$ R$ 100 a 150 · $$$$ acima de R$ 150, por pessoa
 * cat    categoria (CATEGORIAS_RESTAURANTE). barco: true = só se chega de barco ou trilha
 * valor  quanto pesa na nota: 1 = indicação forte, 0.7 = boa indicação, 0.6 = vale mais pela vista
 * aval   só nos que vieram de fora da lista original: quem indicou. Entram com dois sinais independentes
 *        (chefs, prêmio, imprensa), sendo ao menos um chef. Prêmio sozinho não basta.
 * A distância até a praia usa o centro do bairro (BAIRROS), não o endereço exato.
 */
(function (raiz) {
  const BS = (raiz.BeachScore = raiz.BeachScore || {});

  BS.BAIRROS = {
    "Armação": [-27.7485, -48.5045],
    "Cacupé": [-27.5326, -48.524],
    "Campeche": [-27.682, -48.486],
    "Centro": [-27.5945, -48.548],
    "Córrego Grande": [-27.599, -48.498],
    "Costa da Lagoa": [-27.555, -48.461],
    "Itacorubi": [-27.583, -48.497],
    "Jurerê": [-27.44, -48.495],
    "Lagoa da Conceição": [-27.6045, -48.466],
    "Pântano do Sul": [-27.7815, -48.508],
    "Ribeirão da Ilha": [-27.7194, -48.5635],
    "Rio Tavares": [-27.645, -48.476],
    "Sambaqui": [-27.4915, -48.528],
    "Santa Mônica": [-27.594, -48.507],
    "Santo Antônio de Lisboa": [-27.507, -48.52],
    "Trindade": [-27.588, -48.522],
  };

  BS.CATEGORIAS_RESTAURANTE = {
    cafe: "Café e padaria", refeicao: "Refeição diferente", bocadas: "Para compartilhar", fartura: "Mesa farta",
    experiencia: "Experiência", noite: "Bar e música", vista: "Pela vista",
  };

  BS.RESTAURANTES = [
    { nome: "Bonomi", tipo: "Alta Gastronomia Custo Beneficio", bairro: "Rio Tavares", preco: "$$", cat: "bocadas", valor: 1 },
    { nome: "Por Dios", tipo: "Comida Espanhola", bairro: "Santa Mônica", preco: "$$", cat: "bocadas", valor: 1 },
    { nome: "Crunch Mama", tipo: "Padaria/Pastries", bairro: "Córrego Grande", preco: "$$", cat: "cafe", valor: 1 },
    { nome: "Foppa Gelatto & Café", tipo: "Gelatto/Café", bairro: "Centro", preco: "$$", cat: "cafe", valor: 0.7 },
    { nome: "Anómada", tipo: "Padaria/Café de dia Bar/Pizza/Pasta Noite", bairro: "Rio Tavares", preco: "$$", cat: "cafe", valor: 1 },
    { nome: "Konpaan", tipo: "Padaria Artesanal", bairro: "Córrego Grande", preco: "$$", cat: "cafe", valor: 1 },
    { nome: "Ror Café", tipo: "Café Especial", bairro: "Santa Mônica", preco: "$$", cat: "cafe", valor: 1 },
    { nome: "Taipei Coffee House", tipo: "Café", bairro: "Cacupé", preco: "$$", cat: "cafe", valor: 1 },
    { nome: "NEMA Itacorubi", tipo: "Padaria/Café", bairro: "Itacorubi", preco: "$$", cat: "cafe", valor: 0.7 },
    { nome: "Leve Cafeina", tipo: "Café Especial", bairro: "Centro", preco: "$$", cat: "cafe", valor: 0.7 },
    { nome: "Madê", tipo: "Almoço/Café/Janta Geral", bairro: "Santa Mônica", preco: "$$", cat: "refeicao", valor: 1 },
    { nome: "Eatsy", tipo: "Almoço/Café/Janta Saudável", bairro: "Santa Mônica", preco: "$", cat: "refeicao", valor: 1 },
    { nome: "Terra Restaurante", tipo: "Pasta/Brasa/Sazonal", bairro: "Campeche", preco: "$$", cat: "refeicao", valor: 1 },
    { nome: "Goma", tipo: "Café/Brunch/Restaurante", bairro: "Rio Tavares", preco: "$$", cat: "refeicao", valor: 0.7 },
    { nome: "Cumbuca", tipo: "Restaurante/Cafés Especiais", bairro: "Rio Tavares", preco: "$$", cat: "refeicao", valor: 0.7 },
    { nome: "Artesania Choripanes e Parrilla", tipo: "Gaucho/Argentino/Uruguaio", bairro: "Centro", preco: "$$", cat: "refeicao", valor: 1 },
    { nome: "Abreus Pizza Shop", tipo: "Pizza/Focaccia/Sandwich/Gelato", bairro: "Campeche", preco: "$$", cat: "refeicao", valor: 1 },
    { nome: "Nakaixa Sushi", tipo: "Omakase/La Carte", bairro: "Santa Mônica", preco: "$$", cat: "refeicao", valor: 0.7 },
    { nome: "Moochacho", tipo: "Mexicano", bairro: "Trindade", preco: "$$", cat: "refeicao", valor: 0.7 },
    { nome: "Franz Cabaret", tipo: "Bar/Gastronomia/Teatro/Música", bairro: "Centro", preco: "$$", cat: "noite", valor: 0.7 },
    { nome: "Delfino 146", tipo: "Café/Restaurante/Bar/Clube de Música", bairro: "Centro", preco: "$$", cat: "noite", valor: 0.7 },
    { nome: "Cereja Studio & Bar", tipo: "Bar/Gastronomia/Musica", bairro: "Centro", preco: "$$", cat: "noite", valor: 0.7 },
    { nome: "Berlin Floripa", tipo: "Bar/Gastronomia/Café/Arte/Musica", bairro: "Centro", preco: "$$$", cat: "noite", valor: 0.7 },
    { nome: "Armando Pasta Bar & Brasa", tipo: "Pasta/Carne/Bar", bairro: "Rio Tavares", preco: "$$$", cat: "fartura", valor: 1 },
    { nome: "Cronopio Parrilla", tipo: "Comida Argentina", bairro: "Campeche", preco: "$$$", cat: "fartura", valor: 1 },
    { nome: "El Señor", tipo: "Comida Ibérica", bairro: "Centro", preco: "$$$", cat: "fartura", valor: 1 },
    { nome: "Broddo", tipo: "Café/Brunch/Asian", bairro: "Campeche", preco: "$$$$", cat: "experiencia", valor: 1 },
    { nome: "Pisco Brasil Cocina Y Bar", tipo: "Comida Peruana", bairro: "Santa Mônica", preco: "$$$$", cat: "experiencia", valor: 0.7 },
    { nome: "NUVO", tipo: "Mar/Terra", bairro: "Centro", preco: "$$$$", cat: "experiencia", valor: 1 },
    { nome: "Restaurante Cabral", barco: true, tipo: "Mar", bairro: "Costa da Lagoa", preco: "$$$$", cat: "experiencia", valor: 1 },
    { nome: "Paraíso das Ostras Fazenda Marinha", tipo: "Mar", bairro: "Ribeirão da Ilha", preco: "$$$$", cat: "experiencia", valor: 1 },
    { nome: "Los Troncos Parrilla Uruguaya Lagoa da Conceição", tipo: "Uruguaia", bairro: "Lagoa da Conceição", preco: "$$$$", cat: "experiencia", valor: 0.7 },
    { nome: "Fiori", tipo: "Mar", bairro: "Santo Antônio de Lisboa", preco: "$$$$", cat: "experiencia", valor: 0.7 },
    { nome: "Bar e Restaurante Do Quirino", tipo: "Mar", bairro: "Pântano do Sul", preco: "$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Empório Sul Floripa", tipo: "Mediterrânea/Ostras", bairro: "Ribeirão da Ilha", preco: "$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Ostradamus", tipo: "Ostras", bairro: "Ribeirão da Ilha", preco: "$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Rancho Açoriano Ribeirão da Ilha", tipo: "Comida Ibérica", bairro: "Ribeirão da Ilha", preco: "$$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Borinelli Bar e Restaurante", tipo: "Mar", bairro: "Armação", preco: "$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Marinera Musica y Paella", tipo: "Comida Espanhola", bairro: "Sambaqui", preco: "$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Rose Sunset Bar e Restaurante", tipo: "Restaurante Geral", bairro: "Santo Antônio de Lisboa", preco: "$$$$", cat: "vista", valor: 0.6, vista: true },
    { nome: "Nacanoa Restaurante", tipo: "Mar", bairro: "Ribeirão da Ilha", preco: "$$$", cat: "vista", valor: 0.6, vista: true },
    // Fora da lista original (pesquisa de 27/12/2026).
    { nome: "Osli", tipo: "Alta gastronomia", bairro: "Centro", preco: "", cat: "experiencia", valor: 0.7, aval: "Indicação de Dani Damasceno (Ponta dos Ganchos) e 5º no Prêmio Bom Gourmet SC 2026" },
    { nome: "Artusi", tipo: "Italiano", bairro: "Centro", preco: "", cat: "experiencia", valor: 0.7, aval: "Indicação de Dani Damasceno (Ponta dos Ganchos) e melhor italiano no Prêmio Bom Gourmet SC 2026" },
    { nome: "Forneria Catarina", tipo: "Pizza", bairro: "Santa Mônica", preco: "", cat: "refeicao", valor: 0.7, aval: "Indicação de Dani Damasceno (Ponta dos Ganchos) e vencedora no Prêmio Bom Gourmet SC 2026" },
    { nome: "Rocca", tipo: "Cozinha autoral", bairro: "Jurerê", preco: "", cat: "experiencia", valor: 0.7, aval: "Indicação de Felipe Silva (Osli) e do guia de verão da CBN. Confirme se está aberto" },
  ];
})(typeof globalThis !== "undefined" ? globalThis : window);
