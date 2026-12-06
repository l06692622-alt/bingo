import {createHash, randomBytes, randomInt} from 'node:crypto';

export type Grade = (number | null)[][];
export type Modo = 'CARTELA_CHEIA' | 'LINHA_OU_CHEIA';

export function assinatura(grade: Grade) {
  return createHash('sha256').update(JSON.stringify(grade)).digest('hex');
}

export function gerarCartela() {
  const colunas = Array.from({length: 5}, (_, coluna) => {
    const numeros = Array.from({length: 15}, (_, i) => 15 * coluna + i + 1);
    return Array.from({length: 5}, () => numeros.splice(randomInt(numeros.length), 1)[0]);
  });
  const grade: Grade = Array.from({length: 5}, (_, linha) =>
    colunas.map((coluna, i) => linha === 2 && i === 2 ? null : coluna[linha])
  );
  const selo = randomBytes(8).toString('hex').toUpperCase();
  return {grade, hash: assinatura(grade), carimbo: 'BDS-' + selo.slice(0,8) + '-' + selo.slice(8)};
}

export function sortear(pedras: number[]) {
  const usadas = new Set(pedras);
  const restantes = Array.from({length:75}, (_, i) => i + 1).filter(n => !usadas.has(n));
  return restantes.length ? restantes[randomInt(restantes.length)] : null;
}
