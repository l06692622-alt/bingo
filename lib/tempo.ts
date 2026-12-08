export function tempoRestante(prazo:number|null,agora:number){
  return prazo===null?0:Math.max(0,Math.ceil((prazo-agora)/1000));
}
