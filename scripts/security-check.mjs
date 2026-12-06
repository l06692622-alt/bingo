import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {parseEnv} from 'node:util';

function git(...args) {
  const result=spawnSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
  if(result.status!==0) throw new Error('Falha na inspeção Git: '+args[0]);
  return result.stdout;
}

const proibido=/(?:^|\/)(?:\.env(?!\.example$)[^/]*|\.npmrc|credentials\.json|[^/]+\.(?:pem|key|p12|pfx|jks))$/i;
const publica=/^\s*(?:export\s+)?NEXT_PUBLIC_([\w]+)\s*=/;
const sensivel=/SECRET|PASSWORD|DATABASE_URL|PRIVATE|SERVICE_ROLE|WEBHOOK|CRON|(?:API_)?TOKEN|(?:API|ACCESS)_KEY/i;
const padroes=[
  ['URL PostgreSQL com credencial',/postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@/i],
  ['senha Neon',/\bnpg_[A-Za-z0-9]{10,}\b/],
  ['token Neon',/\b(?:napi|nt_live)_[A-Za-z0-9_-]{16,}\b/],
  ['chave InfinitePay',/\binchk_[A-Za-z0-9_-]{12,}\b/],
  ['token GitHub',/\b(?:gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,})\b/],
  ['token Vercel',/\bvcp_[A-Za-z0-9_-]{20,}\b/],
  ['token JWT',/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{16,}\b/],
  ['chave privada',/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  ['chave de acesso AWS',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['valor secreto em dotenv',/^\s*(?:export\s+)?(?:ADMIN_SECRET|CRON_SECRET|NEON_AUTH_COOKIE_SECRET|NEON_REALTIME_SECRET|INFINITEPAY_API_KEY|(?:DATABASE_URL_POOLED|DATABASE_URL))\s*=\s*["']?[^"'\s#]+/],
];
let achados=0;
function registrar(origem,linha,tipo) {
  achados++;
  console.error(origem+(linha?':'+linha:'')+' ['+tipo+']');
}

function publico(linha) {
  const nome=publica.exec(linha)?.[1];
  return nome&&sensivel.test(nome);
}
function inspecionar(origem,conteudo) {
  if(conteudo.includes('\0')) return;
  conteudo.split(/\r?\n/).forEach((linha,i)=>{
    const padrao=padroes.find(([,regex])=>regex.test(linha))?.[0];
    if(padrao||publico(linha)) registrar(origem,i+1,padrao??'variável pública sensível');
    if(/\bprocess\.env\.NEXT_PUBLIC_([\w]+)/.test(linha)) {
      const nome=linha.match(/\bprocess\.env\.NEXT_PUBLIC_([\w]+)/)?.[1];
      if(nome&&sensivel.test(nome)) registrar(origem,i+1,'uso de variável pública sensível');
    }
  });
}

const arquivos=git('ls-files','-z','--cached','--others','--exclude-standard').split('\0').filter(Boolean);
for(const nome of new Set(arquivos)) {
  if(proibido.test(nome)){registrar(nome,0,'arquivo sensível rastreado ou disponível para staging');continue;}
  if(existsSync(nome)) inspecionar(nome,readFileSync(nome,'utf8'));
}

let commits=0;
const blobs=new Set();
if(!process.argv.includes('--worktree')) {
  for(const commit of git('rev-list','--all').trim().split(/\s+/).filter(Boolean)) {
    commits++;
    for(const entrada of git('ls-tree','-rz',commit).split('\0').filter(Boolean)) {
      const i=entrada.indexOf('\t');
      const [modo,tipo,sha]=entrada.slice(0,i).split(' ');
      const nome=entrada.slice(i+1);
      if(proibido.test(nome)){registrar(commit.slice(0,8)+':'+nome,0,'arquivo sensível no histórico');continue;}
      if(tipo!=='blob'||modo==='120000'||blobs.has(sha)) continue;
      blobs.add(sha);
      inspecionar(commit.slice(0,8)+':'+nome,git('cat-file','blob',sha));
    }
  }
}
for(const nome of ['.env','.env.local','.env.production.local','.env.development.local','.env.test.local']) {
  if(!existsSync(nome)) continue;
  if(git('check-ignore',nome).trim()!==nome) registrar(nome,0,'dotenv local sem exclusão no Git');
  readFileSync(nome,'utf8').split(/\r?\n/).forEach((linha,i)=>{
    if(publico(linha)) registrar(nome,i+1,'variável pública sensível');
  });
}
if(process.argv.includes('--bundle')) {
  const pasta='.next/static';
  if(!existsSync(pasta)) throw new Error('Execute npm run build antes de inspecionar o bundle.');
  const env=Object.assign({},...['.env','.env.local','.env.production','.env.production.local']
    .filter(nome=>existsSync(nome)).map(nome=>parseEnv(readFileSync(nome,'utf8'))),process.env);
  const chaves=['DATABASE_URL','DATABASE_URL_POOLED','ADMIN_SECRET','CRON_SECRET','NEON_AUTH_COOKIE_SECRET','NEON_REALTIME_SECRET','INFINITEPAY_API_KEY','NEON_AI_GATEWAY_TOKEN'];
  for(const item of readdirSync(pasta,{recursive:true,withFileTypes:true})) {
    if(!item.isFile()||!/\.(?:js|map|css)$/.test(item.name)) continue;
    const nome=join(item.parentPath,item.name);
    const codigo=readFileSync(nome,'utf8');
    for(const chave of chaves){
      const valor=env[chave];
      if(valor?.length>=12 && (codigo.includes(valor)||codigo.includes(JSON.stringify(valor).slice(1,-1))))
        registrar(nome,0,'valor de servidor no bundle: '+chave);
    }
  }
  console.log('Bundle do navegador inspecionado.');
}
console.log('Arquivos inspecionados: '+new Set(arquivos).size+' | commits: '+commits+' | achados: '+achados);
if(achados) process.exitCode=1;
