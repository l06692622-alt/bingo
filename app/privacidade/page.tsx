import type {Metadata} from 'next';

export const metadata:Metadata={title:'Privacidade e LGPD'};
export const dynamic='force-dynamic';

export default function Privacidade(){
  const controlador=process.env.CONTROLADOR_NOME?.trim()||'Operador do Bingo da Sorte';
  const contato=process.env.CONTATO_PRIVACIDADE?.trim();
  return <article className="stack">
    <h1>Privacidade e LGPD</h1>
    <p className="muted">Última atualização: 6 de dezembro de 2026.</p>

    <section className="panel stack">
      <h2>Quem trata seus dados</h2>
      <p>O controlador dos dados é <strong>{controlador}</strong>. Esta página resume como o Bingo da Sorte
        coleta, usa, compartilha e retém dados pessoais, nos termos da Lei Geral de Proteção de Dados
        (Lei nº 13.709/2018).</p>
      {contato
        ?<p>Canal de privacidade: <a href={'mailto:'+contato}>{contato}</a>.</p>
        :<p>O canal de privacidade deve ser informado pelo operador em <code>CONTATO_PRIVACIDADE</code>.
          Enquanto não configurado, use o canal de atendimento divulgado na página da rodada.</p>}
    </section>

    <section className="panel stack">
      <h2>Dados tratados</h2>
      <ul>
        <li><strong>Identificação e contato:</strong> nome, e-mail declarado e, quando necessário para premiação,
          WhatsApp e chave Pix.</li>
        <li><strong>Conta e sessão:</strong> identificador da conta do navegador, identificador verificado do Neon
          Auth, cookie de sessão e data de expiração.</li>
        <li><strong>Participação:</strong> salas, cotas, cartelas, pedidos, reservas, créditos, prêmios,
          depoimentos e referências de pagamento.</li>
        <li><strong>Segurança:</strong> endereço IP usado apenas para limitar tentativas, convertido em hash;
          registros técnicos e de auditoria sem conteúdo de cartão ou credenciais do provedor.</li>
      </ul>
      <p>Não solicitamos dados sensíveis, não usamos os dados para publicidade de terceiros e não vendemos
        dados pessoais.</p>
    </section>

    <section className="panel stack">
      <h2>Finalidades e bases legais</h2>
      <ul>
        <li><strong>Executar o contrato:</strong> criar a conta, reservar cartelas, confirmar pagamentos,
          apurar prêmios e pagar premiações.</li>
        <li><strong>Cumprir obrigações legais:</strong> guarda de registros fiscais, financeiros e de
          prevenção a fraudes.</li>
        <li><strong>Segurança e prevenção a abusos:</strong> limitação de tentativas, auditoria de operações
          e proteção do serviço, com base no legítimo interesse e nas salvaguardas descritas nesta página.</li>
        <li><strong>Exercer direitos:</strong> atender solicitações de titulares e defesa em processos.</li>
      </ul>
      <p>Quando uma finalidade depender de consentimento, ele será solicitado de forma separada e poderá ser
        revogado. O consentimento não é condição para participar das rodadas gratuitas.</p>
    </section>

    <section className="panel stack">
      <h2>Compartilhamento</h2>
      <p>Usamos operadores que tratam dados apenas para prestar o serviço:</p>
      <ul>
        <li><strong>Neon</strong> para banco PostgreSQL, autenticação e tempo real;</li>
        <li><strong>Vercel</strong> para hospedagem da aplicação e execução dos fluxos;</li>
        <li><strong>InfinitePay</strong> para geração do checkout e confirmação do pagamento Pix.</li>
      </ul>
      <p>Esses fornecedores podem tratar dados em outras regiões. O operador deve manter os contratos e
        salvaguardas de transferência internacional aplicáveis e revisar os suboperadores antes de publicar
        esta política.</p>
    </section>

    <section className="panel stack">
      <h2>Retenção</h2>
      <p>Mantemos os dados pelo tempo necessário às finalidades acima. A rotina diária remove reservas
        expiradas, pagamentos tardios já conciliados e agendamentos concluídos conforme os prazos configurados.
        Registros financeiros e de auditoria podem ser conservados por prazo legal ou para exercício regular
        de direitos. O detalhamento operacional está em <code>docs/LGPD.md</code> no repositório.</p>
    </section>

    <section className="panel stack">
      <h2>Seus direitos</h2>
      <p>Você pode solicitar confirmação de tratamento, acesso, correção, portabilidade, anonimização,
        bloqueio ou eliminação de dados desnecessários, informação sobre compartilhamento e revogação de
        consentimento. Para proteger sua conta, podemos pedir verificação de identidade antes de atender.</p>
      <p>Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>
    </section>

    <section className="panel stack">
      <h2>Cookies e segurança</h2>
      <p>Usamos apenas cookies essenciais: sessão do jogador e sessão administrativa, ambos HttpOnly e com
        escopo restrito. Não usamos cookies de publicidade. A aplicação adota TLS, controle de acesso ao banco,
        RLS, limitação de tentativas, segredos independentes e registro de auditoria.</p>
      <p>O serviço é destinado a maiores de 18 anos. Em caso de incidente de segurança relevante, o operador
        comunicará a ANPD e os titulares afetados nos prazos legais.</p>
    </section>

    <p className="muted">Este texto é um modelo operacional e deve ser revisado pelo responsável jurídico e
      pelo encarregado de dados do operador antes da publicação.</p>
  </article>;
}
