function tirarAspas(valor:string) {
  const pares=[['"', '"'],["'", "'"],['“','”'],['‘','’']];
  return pares.some(([inicio,fim])=>valor.startsWith(inicio)&&valor.endsWith(fim))
    ? valor.slice(1,-1).trim()
    : valor;
}

export function urlPostgres(valor:string) {
  const semAtribuicao=tirarAspas(valor.trim()).replace(/^(?:export\s+)?DATABASE_URL(?:_POOLED)?\s*=\s*/,'');
  const url=URL.parse(tirarAspas(semAtribuicao.trim()));
  if(!url?.hostname||!['postgresql:','postgres:'].includes(url.protocol)) return null;
  return url;
}
