import { cuotasAmigos, repartir } from './reparto';

const centimos = (partes: number[]) =>
  partes.reduce((s, p) => s + Math.round(p * 100), 0);

describe('repartir', () => {
  it('no pide un céntimo de más: 20 € entre 3', () => {
    expect(repartir(20, 3)).toEqual([6.67, 6.67, 6.66]);
  });

  it('no pierde un céntimo: 10 € entre 3', () => {
    expect(repartir(10, 3)).toEqual([3.34, 3.33, 3.33]);
  });

  it('la suma cuadra y las partes difieren como mucho en 1 céntimo', () => {
    const fallos: string[] = [];
    for (let total = 1; total <= 10_000; total++) {
      for (let n = 1; n <= 20; n++) {
        const partes = repartir(total / 100, n);
        const max = Math.round(partes[0] * 100);
        const min = Math.round(partes[n - 1] * 100);
        if (centimos(partes) !== total || max - min > 1) {
          fallos.push(`${total}/${n}`);
        }
      }
    }
    expect(fallos).toEqual([]);
  });

  it('devuelve una lista vacía si no hay nada que repartir', () => {
    expect(repartir(NaN, 3)).toEqual([]);
    expect(repartir(0, 3)).toEqual([]);
    expect(repartir(10, 0)).toEqual([]);
  });
});

describe('cuotasAmigos', () => {
  it('si me incluyo, asumo yo el céntimo suelto', () => {
    expect(cuotasAmigos(10, 2, true)).toEqual([3.33, 3.33]);
  });

  it('si no me incluyo, los amigos suman el total', () => {
    expect(centimos(cuotasAmigos(20, 3, false))).toBe(2000);
  });

  it('sin amigos no hay cuotas', () => {
    expect(cuotasAmigos(10, 0, true)).toEqual([]);
  });
});
