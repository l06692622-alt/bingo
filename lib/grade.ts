import type {Grade, Modo} from './bingo';

export function faltam(grade: Grade, pedras: number[], modo: Modo) {
  const marcadas = new Set(pedras);
  const contar = (linha: (number | null)[]) =>
    linha.filter(n => n !== null && !marcadas.has(n)).length;
  if (modo === 'CARTELA_CHEIA') return contar(grade.flat());
  const colunas = grade[0].map((_, i) => grade.map(linha => linha[i]));
  const diagonais = [grade.map((linha, i) => linha[i]), grade.map((linha, i) => linha[4-i])];
  return Math.min(...[...grade, ...colunas, ...diagonais].map(contar));
}

export function venceu(grade: Grade, pedras: number[], modo: Modo) {
  return faltam(grade, pedras, modo) === 0;
}
