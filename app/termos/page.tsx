import type {Metadata} from 'next';

export const metadata:Metadata={title:'Termos de uso'};
export const dynamic='force-dynamic';

export default function Termos(){
  const controlador=process.env.CONTROLADOR_NOME?.trim()||'Operador do Bingo da Sorte';
  const contato=process.env.CONTATO_PRIVACIDADE?.trim();
  return <article className="stack">
    <h1>Termos de uso</h1>
    <p className="muted">Última atualização: 6 de dezembro de 2026.</p>

    <section className="panel stack">
      <h2>1. Serviço</h2>
      <p>O Bingo da Sorte é operado por <strong>{controlador}</strong> e oferece rodadas de bingo recreativas,
        incluindo salas gratuitas de demonstração e salas com cartelas pagas. Ao usar o serviço, você concorda
        com estes termos e com a <a href="/privacidade">política de privacidade</a>.</p>
      <p>O serviço é destinado a pessoas maiores de 18 anos. É proibido usar dados falsos, contas de terceiros
        ou qualquer artifício para obter vantagem indevida.</p>
    </section>

    <section className="panel stack">
      <h2>2. Conta e sessão</h2>
      <p>A entrada por nome e e-mail cria uma sessão no navegador. Essa sessão não recupera cartelas ou
        créditos em outro dispositivo. Para maior segurança, o jogador pode entrar com uma conta verificada do
        Neon Auth e vincular a conta do navegador de forma explícita. O vínculo é irreversível e transfere
        cartelas, pedidos, créditos, prêmios, giros e sessões para a conta verificada.</p>
      <p>Você é responsável por manter o acesso ao seu e-mail e dispositivo. O operador pode bloquear contas
        ou transações que indiquem fraude, abuso, chargeback ou violação destes termos.</p>
    </section>

    <section className="panel stack">
      <h2>3. Reservas, pagamentos e preços</h2>
      <p>O preço de cada cartela, a capacidade, os prêmios e os tempos de contagem e de reserva são exibidos na
        sala. A reserva paga é temporária e pode ser cancelada automaticamente após o prazo configurado. O
        pagamento é processado pela InfinitePay; o Bingo da Sorte não armazena dados completos de cartão.</p>
      <p>A confirmação depende da validação do valor e do meio de pagamento junto ao provedor. Pagamentos
        tardios, pagamentos de rodadas encerradas e meios diferentes do Pix podem ser encaminhados para
        conciliação e devolução, conforme o caso.</p>
      <p>Créditos de cartela são um benefício operacional, não moeda eletrônica, não rendem juros e não podem
        ser convertidos em dinheiro. O uso segue a ordem e as regras exibidas no momento da reserva.</p>
    </section>

    <section className="panel stack">
      <h2>4. Sorteio e premiação</h2>
      <p>As pedras são sorteadas a partir de um compromisso criptográfico publicado antes da rodada. Ao final,
        o segredo é revelado para que qualquer pessoa confira a sequência. Salas iniciadas antes desse mecanismo
        são identificadas como legado e usam o sorteio anterior. O procedimento de verificação está em
        <code> docs/SORTEIO_VERIFICAVEL.md</code>.</p>
      <p>O prêmio é atribuído à cartela que completar o padrão da sala, respeitando a ordem de posições e o
        limite de prêmios. Em empate simultâneo, vale a ordem da cota. O resultado publicado na sala e no mural
        prevalece após a conferência operacional.</p>
      <p>Para receber prêmio em dinheiro, o jogador deve informar chave Pix válida e, se solicitado, comprovante
        ou depoimento. O pagamento é feito após a conferência e pode depender de dados cadastrais completos.</p>
    </section>

    <section className="panel stack">
      <h2>5. Cancelamento e reembolso</h2>
      <p>Reservas não pagas dentro do prazo são canceladas e liberam a cota. Se o operador encerrar manualmente
        uma rodada, reservas pendentes são canceladas, créditos utilizados são devolvidos e entradas pagas são
        encaminhadas para reembolso. O prazo e a forma do estorno dependem do provedor de pagamento.</p>
      <p>Não há reembolso por desistência após o início da rodada, salvo previsão legal ou falha imputável ao
        serviço. Solicitações devem ser feitas pelo canal de atendimento.</p>
    </section>

    <section className="panel stack">
      <h2>6. Condutas proibidas</h2>
      <p>É proibido fraudar pagamentos, explorar falhas, automatizar acessos de forma abusiva, interferir no
        funcionamento do serviço, assediar outros jogadores ou publicar conteúdo ilícito no mural. O operador
        pode remover conteúdo, cancelar reservas e suspender contas para proteger o serviço e os participantes.</p>
    </section>

    <section className="panel stack">
      <h2>7. Disponibilidade e responsabilidade</h2>
      <p>O serviço pode passar por manutenção, atualizações e indisponibilidades de provedores. O operador não
        se responsabiliza por falhas de conexão do jogador, mas adota medidas razoáveis para preservar reservas,
        resultados e valores já confirmados. Nada nestes termos limita direitos irrenunciáveis do consumidor.</p>
    </section>

    <section className="panel stack">
      <h2>8. Contato e foro</h2>
      <p>Dúvidas, solicitações e reclamações devem ser enviadas pelo canal de atendimento do operador
        {contato?<> (<a href={'mailto:'+contato}>{contato}</a>)</>:' divulgado na página da rodada'}.
        Aplica-se a legislação brasileira, respeitado o foro do consumidor quando aplicável.</p>
    </section>

    <p className="muted">Este texto é um modelo operacional e deve ser revisado pelo responsável jurídico do
      operador antes da publicação.</p>
  </article>;
}
