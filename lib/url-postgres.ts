function tirarAspas(valor:string) {
  const pares=[['"', '"'],["'", "'"],['“','”'],['‘','’']];
  return pares.some(([inicio,fim])=>valor.startsWith(inicio)&&valor.endsWith(fim))
    ? valor.slice(1,-1).trim()
    : valor;
}

export function valorEnv(valor:string,nome:RegExp) {
  return tirarAspas(tirarAspas(valor.trim()).replace(nome,'').trim());
}

export function urlPostgres(valor:string) {
  const url=URL.parse(valorEnv(valor,/^(?:export\s+)?DATABASE_URL(?:_POOLED)?\s*=\s*/));
  if(!url?.hostname||!['postgresql:','postgres:'].includes(url.protocol)) return null;
  return url;
}
