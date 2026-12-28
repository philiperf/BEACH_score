# Beach Score

Notas de 0 a 10 para as praias da Ilha de Florianópolis, agora e nos próximos dias, em intervalos de x em x horas.

- Ranking e mapa do horário escolhido, com a explicação de cada nota.
- Grade com todas as praias por horário.
- Três notas por praia (clima, mar e areia, atrações), com pesos ajustáveis.
- Foco de cada praia, passeios e restaurantes próximos.
- Três perfis: banho e areia, família com crianças e surf.

## Como abrir

Não precisa instalar nada nem ter chave de API.

- **No computador:** `npm start` e abra <http://localhost:8080>. Abrir o `index.html` com dois cliques também funciona, mas o fundo do mapa pode não carregar.
- **Na internet, de graça:** no GitHub, em *Settings → Pages*, escolha *Deploy from a branch*, a branch principal e a pasta `/ (root)`.

## De onde vêm os dados

| Dado | Fonte | Atualização |
|---|---|---|
| Temperatura, sensação, chuva, nuvens, vento, pressão, UV | [Open-Meteo](https://open-meteo.com/) | Ao abrir a página (cache de 15 min) |
| Ondas, maré e temperatura da água | [Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api) | Ao abrir a página (cache de 15 min) |
| Balneabilidade | [IMA/SC](https://balneabilidade.ima.sc.gov.br/) | GitHub Action diária, que atualiza `data/balneabilidade.js` |
| Restaurantes | Lista escolhida a dedo | À mão, em `data/restaurantes.js` |
| Foco, passeios e estrutura | Avaliação editorial | À mão, em `js/atracoes.js` |

O uso gratuito da Open-Meteo é para fins não comerciais.

A Action só roda depois que o workflow estiver na branch principal. Para atualizar à mão: `npm run balneabilidade`.

## Como a nota é calculada

1. Cada fator recebe uma subnota de 0 a 100 por uma curva.
2. Os fatores formam três notas: **clima**, **mar e areia** e **atrações**. Em clima e mar, a nota é 70% a média ponderada e 30% o pior fator importante.
3. A **nota final** é a média ponderada das três, mas nunca passa de 1,5 ponto acima da pior entre clima e mar.
4. Riscos limitam o máximo: trovoada 1,5; chuva forte ou rajadas acima de 60 km/h 3; mar agitado ou água toda imprópria 4; chuva moderada ou mais de 20 mm nas 24 h anteriores 5.

| Categoria | Banho e areia | Família | Surf | Fatores |
|---|---|---|---|---|
| Clima | 40 | 38 | 20 | Sensação térmica, chuva, nuvens, UV, tendência da pressão |
| Mar e areia | 45 | 44 | 75 | Ondas, vento, temperatura da água, balneabilidade, chuva anterior, maré |
| Atrações | 15 | 18 | 5 | Restaurantes próximos, passeios, estrutura |

Pesos, curvas e limites ficam no início de `js/score.js`. As praias ficam em `js/praias.js`.

Restaurantes contam pela proximidade (valem metade a cada 2,5 km, até 8 km). A distância usa o centro do bairro, em linha reta.

## Limitações

- O modelo de ondas tem células de vários quilômetros. A onda em cada praia é estimada pela direção da ondulação, pela direção para a qual a praia olha e por um fator de exposição (`exposicao`) definido à mão, ainda não calibrado com observações.
- O tempo também vem de poucas células para a ilha toda, então praias vizinhas costumam ter o mesmo tempo. O que mais as diferencia é onda, vento, qualidade da água e atrações.
- A lista de restaurantes não tem nenhum lugar no norte da ilha, o que baixa a nota de atrações de lá.
- Não há previsão gratuita de pólen para o Brasil.
- Não há dados de correntes de retorno, águas-vivas, lotação ou trânsito. Siga as bandeiras dos guarda-vidas.

## Desenvolvimento

`npm test` roda os testes do cálculo. O site é HTML, CSS e JavaScript puros, com o [Leaflet](https://leafletjs.com/) incluído em `vendor/`.
