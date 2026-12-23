/**
 * Reparte un importe en euros entre `n` partes sin perder ni añadir céntimos.
 * Las partes se diferencian como mucho en 1 céntimo; las primeras son las que
 * llevan el céntimo de más. La suma siempre coincide con el total.
 */
export const repartir = (total: number, n: number): number[] => {
  const centimos = Math.round(total * 100);
  if (!Number.isInteger(n) || n <= 0) return [];
  if (!Number.isFinite(centimos) || centimos <= 0) return [];
  const base = Math.floor(centimos / n);
  const resto = centimos % n;
  return Array.from({ length: n }, (_, i) => (base + (i < resto ? 1 : 0)) / 100);
};

/**
 * Lo que debe cada amigo. Si quien paga también cuenta en el reparto, su parte
 * es la primera, así que el primer céntimo suelto lo asume él.
 */
export const cuotasAmigos = (
  total: number,
  amigos: number,
  incluirme: boolean,
): number[] =>
  amigos <= 0
    ? []
    : incluirme
      ? repartir(total, amigos + 1).slice(1)
      : repartir(total, amigos);
