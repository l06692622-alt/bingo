import type {Grade, Modo} from './bingo';
import type {ConfigRoleta} from './premios-roleta';

export type Status = 'ABERTA' | 'CONTAGEM' | 'SORTEANDO' | 'ENCERRADA' | 'PAUSADA';
export type Premio = {valor:number; bonus:number};
export type Sala = {
  edicao:number|null; encerrada_em:string|null;
  id:string; titulo:string; codigo_grupo:string; capacidade:number;
  valor_cartela_centavos:number; modo_vitoria:Modo; intervalo_pedra_ms:number; contagem_segundos:number;
  reserva_segundos:number; teto_premio_centavos:number; premios_json:Premio[];
  pedras_sorteadas:number[]; status:Status; status_anterior:Status|null; proxima_pedra_em:string|null;
  encerramento_manual:boolean; configuracao_bloqueada:boolean;
  confirmadas:number; disponiveis:number;
};
export type Cota = {numero_cota:number; expira_em?:string|null; status_pagamento:'PENDENTE'|'PAGO'|'CORTESIA'|'EXPIRADA'};
export type Cartela = Cota & {
  id:string; sala_id:string; usuario_id:string; numeros_cartela:Grade; codigo_carimbo:string;
  assinatura_hash:string; valor_centavos:number; link_pagamento_ref:string|null; expira_em:string|null;
  pedido_id:string|null;
};
export type PedidoPendente={id:string;valor_centavos:number;expira_em:string;quantidade_paga:number};
export type Ganhador = {
  id:string; sala_id:string; cartela_id:string; numero_cota:number; posicao:number; valor_premio_centavos:number;
  cartela_bonus_ganha:number; status_pix_saida:string; video_url_ou_nota:string|null;
  video_aprovado:boolean; numeros_cartela:Grade; codigo_carimbo:string; assinatura_hash:string;
  pedra_vitoria:number; qtd_pedras_no_momento:number; comprovante_ref?:string;
};
export type Perfil = {nome:string; whatsapp:string|null; chave_pix:string|null; tipo_chave_pix:string|null; creditos_cartela:number};
export type SessaoJogador = {id:string; nome:string; tipo:'navegador'|'neon'};
export type ProximaDemo={id:string|null;edicao:number;abre_em:string|null};
export type Sorteio={compromisso:string;legado:boolean;revelado_em:string|null;segredo:string|null};
export type Detalhe = {agora:string; sala:Sala; cotas:Cota[]; cartelas:Cartela[]; pedidos:PedidoPendente[]; ganhadores:Ganhador[]; meusPremios:Ganhador[]; perfil:Perfil|null; checkoutAutomatico:boolean; proximaDemo:ProximaDemo|null; sorteio:Sorteio|null};
export type HistoricoJogador={
  creditos:number;
  cartelas:{id:string;sala_id:string;titulo:string;edicao:number|null;numero_cota:number;codigo_carimbo:string;status_pagamento:Cota['status_pagamento']}[];
  premios:{id:string;sala_id:string;titulo:string;edicao:number|null;posicao:number;valor_premio_centavos:number;cartela_bonus_ganha:number}[];
  pedidos:{id:string;sala_id:string;titulo:string;status:string;valor_centavos:number}[];
};
export type Financeiro = {id:string; bruto:number; premios:number; reembolsos:number; saldo:number};
export type Pendente = {id:string; sala_id:string; numero_cota:number|null; quantidade:number; valor_centavos:number; expira_em:string; tem_checkout:boolean};
export type PagamentoTardio = {id:string; sala_id:string; valor_centavos:number; transacao_ref:string;
  origem:'TARDIO'|'ENCERRAMENTO'; comprovante_ref:string|null; conciliado_em:string|null};
export type Admin = {salas:Sala[]; financeiro:Financeiro[]; pendentes:Pendente[]; ganhadores:(Ganhador & {chave_pix:string|null; tipo_chave_pix:string|null})[]; tardios:PagamentoTardio[]; checkoutAutomatico:boolean; roleta:ConfigRoleta};
