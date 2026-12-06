const valores = [
  {titulo:'Inauguração Grátis', valor:0, premios:[0], teto:0},
  {titulo:'Entrada', valor:700, premios:[8000,1500,1500,1500], teto:12500},
  {titulo:'Intermediária', valor:1999, premios:[25000,3000,3000,3000,3000], teto:37000},
  {titulo:'Padrão', valor:3999, premios:[60000,5000,5000,5000,5000,5000], teto:85000},
  {titulo:'Premium', valor:6999, premios:[100000,10000,10000,10000,10000,10000], teto:150000},
];

export const modelosSala=valores.map(({titulo,valor,premios,teto})=>({
  titulo,capacidade:25,valor_cartela_centavos:valor,teto_premio_centavos:teto,
  modo_vitoria:'CARTELA_CHEIA' as const,intervalo_pedra_ms:4500,contagem_segundos:10,reserva_segundos:600,
  premios_json:premios.map(valor=>({valor,bonus:0})),
}));
