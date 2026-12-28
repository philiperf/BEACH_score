# Beach Score

Notas de 0 a 10 para as praias da Ilha de Florianópolis, agora e nos próximos dias, em intervalos de x em x horas.

- Ranking e mapa do horário escolhido, com a explicação de cada nota.
- Mapa com relevo e camadas de notas, vento (direção, velocidade e fluxo animado), temperatura do ar e da água. No site, também com ruas.
- Grade com todas as praias por horário.
- Quatro notas por praia (clima, mar e areia, atrações, acesso e lotação), com pesos ajustáveis.
- Foco de cada praia, atrações bem avaliadas, restaurantes próximos e rota no Waze ou Google Maps.
- Três perfis: banho e areia, família com crianças e surf.

## Como abrir

Não precisa instalar nada nem ter chave de API.

- **No computador:** `npm start` e abra <http://localhost:8080>. Abrir o `index.html` com dois cliques também funciona, mas o mapa de ruas pode não carregar.
- **Na internet, de graça:** no GitHub, em *Settings → Pages*, escolha *Deploy from a branch*, a branch principal e a pasta `/ (root)`.

- **Onde a página não pode acessar a internet** (artefatos do Claude, por exemplo): `node scripts/artefato.mjs` gera `dist/`, com a previsão gravada. Ela vale por até 7 dias e não se atualiza sozinha.

## De onde vêm os dados

| Dado | Fonte | Atualização |
|---|---|---|
| Temperatura, sensação, chuva, nuvens, vento, pressão, UV | [Open-Meteo](https://open-meteo.com/) | Ao abrir a página (cache de 15 min) |
| Ondas, maré e temperatura da água | [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) | Ao abrir a página (cache de 15 min) |
| Relevo do mapa | [Copernicus DEM](https://spacedata.copernicus.eu/), [ESA WorldCover](https://esa-worldcover.org/) e [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Imagem pronta em `img/`, refeita com `scripts/relevo.py` |
| Balneabilidade | [IMA/SC](https://balneabilidade.ima.sc.gov.br/) | GitHub Action diária, que atualiza `data/balneabilidade.js` |
| Restaurantes | Lista escolhida a dedo | À mão, em `data/restaurantes.js` |
| Atrações bem avaliadas | Votos do Google e Tripadvisor, via Wanderlog | À mão, em `data/atracoes.js` |
| Foco, passeios, estrutura e faixa de areia | Avaliação editorial | À mão, em `js/atracoes.js` |
| Procura, vagas e chegada de cada praia | Avaliação editorial | À mão, em `js/acesso.js` |
| Movimento fora do normal | Relato de quem está na ilha | À mão, em `data/movimento.js`; perde efeito em 7 dias |

O uso gratuito da Open-Meteo é para fins não comerciais.

A Action só roda depois que o workflow estiver na branch principal. Para atualizar à mão: `npm run balneabilidade`.

## Como a nota é calculada

1. Cada fator recebe uma subnota de 0 a 100 por uma curva.
2. Os fatores formam quatro notas: **clima**, **mar e areia**, **atrações** e **acesso e lotação**. Em clima e mar, a nota é 70% a média ponderada e 30% o pior fator importante.
3. A **nota final** é a média ponderada das quatro, mas nunca passa de 1,5 ponto acima da pior entre clima e mar.
4. Riscos limitam o máximo: trovoada 1,5; chuva forte ou rajadas acima de 60 km/h 3; mar agitado ou água toda imprópria 4; praia de baía sem coleta do IMA 6,5; chuva moderada ou mais de 20 mm nas 24 h anteriores 5.

| Categoria | Banho e areia | Família | Surf | Fatores |
|---|---|---|---|---|
| Clima | 36 | 34 | 19 | Sensação térmica, chuva, nuvens, UV, tendência da pressão |
| Mar e areia | 40 | 40 | 70 | Ondas, vento, faixa de areia e fundo, temperatura da água, balneabilidade, chuva anterior, maré |
| Atrações | 12 | 13 | 4 | Restaurantes próximos, passeios, estrutura |
| Acesso e lotação | 12 | 13 | 7 | Lotação, trânsito, estacionamento, chegada à areia |

Pesos, curvas e limites ficam no início de `js/score.js`. As praias ficam em `js/praias.js`.

Restaurantes contam pela proximidade (valem metade a cada 2,5 km, até 8 km). A distância usa o centro do bairro, em linha reta.

### Acesso e lotação

É uma estimativa, não uma medição. Combina a procura da praia com época do ano, feriados, Carnaval, dia da semana, hora e tempo (dia feio esvazia a praia). O acesso nunca fica mais de 1,5 ponto acima da pior entre clima e mar: praia vazia porque chove não é vantagem.

### Filtro de pega-turista

- **Atrações:** 500 votos ou mais no Google, e nota mínima de 4,65 depois de somar 500 votos fictícios de nota 4,6. Assim, poucos votos não bastam.
- **Restaurantes:** entram os da lista original. Os de fora precisam de dois sinais independentes, e um deles tem de ser a indicação de um chef. Nota do público e prêmio, sozinhos, não bastam.

## Limitações

- O modelo de ondas tem células de vários quilômetros. A onda em cada praia é estimada pela direção da ondulação, pela direção para a qual a praia olha e por um fator de exposição (`exposicao`) definido à mão, ainda não calibrado com observações.
- O tempo também vem de poucas células para a ilha toda, então praias vizinhas costumam ter o mesmo tempo. O que mais as diferencia é onda, vento, qualidade da água e atrações.
- Só há um restaurante no norte da ilha (Rocca, em Jurerê), o que baixa a nota de atrações de lá.
- Trânsito em tempo real exigiria uma chave paga ou com cota (Google Routes, TomTom) e um servidor para não expor a chave.
- Não há previsão gratuita de pólen para o Brasil.
- Não há dados de correntes de retorno, águas-vivas, nem medição de lotação ou trânsito. Siga as bandeiras dos guarda-vidas.

## Desenvolvimento

`npm test` roda os testes do cálculo. O site é HTML, CSS e JavaScript puros, com o [Leaflet](https://leafletjs.com/) incluído em `vendor/`.
