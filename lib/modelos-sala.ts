const valores = [
  {codigo_modelo:'demo',titulo:'Sala Demonstração',codigo_grupo:'DEMO',valor:0,premios:[{valor:0,bonus:1}]},
  {codigo_modelo:'basica',titulo:'Sala Básica',codigo_grupo:'BASICA',valor:700,premios:[6000,1500,1500,1500,1500].map(valor=>({valor,bonus:0}))},
  {codigo_modelo:'media',titulo:'Sala Média',codigo_grupo:'MEDIA',valor:1999,premios:[20000,2500,2500,2500,2500].map(valor=>({valor,bonus:0}))},
  {codigo_modelo:'premium',titulo:'Sala Premium',codigo_grupo:'PREMIUM',valor:3999,premios:[50000,5000,5000,5000,5000].map(valor=>({valor,bonus:0}))},
  {codigo_modelo:'elite',titulo:'Sala Elite',codigo_grupo:'ELITE',valor:6999,premios:[100000,5000,5000,5000,5000,5000].map(valor=>({valor,bonus:0}))},
];
export const modelosSala=valores.map(({valor,premios,...modelo})=>({
  ...modelo,capacidade:25,valor_cartela_centavos:valor,teto_premio_centavos:premios.reduce((s,p)=>s+p.valor,0),
  modo_vitoria:'CARTELA_CHEIA' as const,intervalo_pedra_ms:4500,contagem_segundos:120,reserva_segundos:120,premios_json:premios,
}));
