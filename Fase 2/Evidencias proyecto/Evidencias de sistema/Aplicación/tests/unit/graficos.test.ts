import { describe, expect, it } from 'vitest';
import {
  COLOR_OTRAS,
  COLORES_CATEGORIA,
  indiceMasCercano,
  pesosCortos,
  porcionesPorCategoria,
  sectoresDeDona,
  techoRedondo,
  trazosDeArea,
} from '@/modules/venta/graficos';

const fila = (categoria: string, posicion: number, vendido: number, unidades = 1) => ({
  categoria,
  posicion,
  vendido,
  unidades,
});

describe('las porciones de la dona de categorías', () => {
  it('el color sigue a la categoría y no a cuánto vendió', () => {
    const noche1 = porcionesPorCategoria([fila('Tragos', 2, 90_000), fila('Cervezas', 1, 10_000)]);
    const noche2 = porcionesPorCategoria([fila('Cervezas', 1, 80_000), fila('Tragos', 2, 5000)]);
    const color = (porciones: typeof noche1, nombre: string) =>
      porciones.find((p) => p.etiqueta === nombre)!.color;
    expect(color(noche1, 'Tragos')).toBe(COLORES_CATEGORIA[1]);
    expect(color(noche2, 'Tragos')).toBe(COLORES_CATEGORIA[1]);
    expect(color(noche1, 'Cervezas')).toBe(color(noche2, 'Cervezas'));
  });

  it('van en el orden del catálogo, sin las que no vendieron, y suman el total', () => {
    const porciones = porcionesPorCategoria([
      fila('Comida', 6, 30_000),
      fila('Cervezas', 1, 10_000),
      fila('Vinos', 3, 0),
      fila('Tragos', 2, 60_000),
    ]);
    expect(porciones.map((p) => p.etiqueta)).toEqual(['Cervezas', 'Tragos', 'Comida']);
    expect(porciones.map((p) => p.parte)).toEqual([0.1, 0.6, 0.3]);
  });

  it('de la séptima categoría en adelante van juntas en «Otras», en gris', () => {
    const filas = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => fila(`Categoría ${n}`, n, 1000, 2));
    const porciones = porcionesPorCategoria(filas);
    expect(porciones).toHaveLength(7);
    expect(porciones.at(-1)).toMatchObject({
      etiqueta: 'Otras (2)',
      vendido: 2000,
      unidades: 4,
      color: COLOR_OTRAS,
    });
    expect(new Set(porciones.slice(0, 6).map((p) => p.color)).size).toBe(6);
  });

  it('una sola categoría de más conserva su nombre', () => {
    const filas = [1, 2, 3, 4, 5, 6, 7].map((n) => fila(`Categoría ${n}`, n, 1000));
    expect(porcionesPorCategoria(filas).at(-1)!.etiqueta).toBe('Categoría 7');
  });

  it('sin ventas no hay porciones', () => {
    expect(porcionesPorCategoria([])).toEqual([]);
    expect(porcionesPorCategoria([fila('Tragos', 2, 0)])).toEqual([]);
  });
});

describe('los sectores de la dona', () => {
  it('un sector por porción, y una porción única es el anillo entero', () => {
    const sectores = sectoresDeDona([0.5, 0.25, 0.25], { tamano: 100, grosor: 20 });
    expect(sectores).toHaveLength(3);
    expect(sectores.every((d) => d.startsWith('M ') && d.endsWith(' Z'))).toBe(true);
    // El sector de la mitad no usa el arco grande; uno de más de media vuelta, sí.
    expect(sectoresDeDona([0.7, 0.3], { tamano: 100, grosor: 20 })[0]).toContain(' 0 1 1 ');
    const anillo = sectoresDeDona([1], { tamano: 100, grosor: 20 })[0]!;
    expect(anillo.match(/M /g)).toHaveLength(2); // el borde de afuera y el hueco
  });

  it('empieza arriba y avanza en el sentido del reloj', () => {
    const [primero] = sectoresDeDona([0.25, 0.75], { tamano: 100, grosor: 20, separacion: 0 });
    // Arriba al centro (50, 0) y, un cuarto de vuelta después, a la derecha (100, 50).
    expect(primero).toMatch(/^M 50 0 A 50 50 0 0 1 100 50 /);
  });
});

describe('el área de ventas por hora', () => {
  it('el techo es una cifra redonda no menor que el máximo', () => {
    expect(techoRedondo(0)).toBe(1);
    expect(techoRedondo(87_000)).toBe(100_000);
    expect(techoRedondo(107_000)).toBe(120_000);
    expect(techoRedondo(140_000)).toBe(150_000);
    expect(techoRedondo(180_000)).toBe(200_000);
    expect(techoRedondo(230_000)).toBe(250_000);
    expect(techoRedondo(410_000)).toBe(500_000);
    expect(techoRedondo(500_000)).toBe(500_000);
    expect(techoRedondo(7_100_000)).toBe(8_000_000);
  });

  it('las cifras del eje van abreviadas', () => {
    expect(pesosCortos(0)).toBe('$0');
    expect(pesosCortos(50_000)).toBe('$50 mil');
    expect(pesosCortos(125_000)).toBe('$125 mil');
    expect(pesosCortos(1_250_000)).toBe('$1,3 M');
  });

  it('la curva no baja de cero ni sube del máximo entre una hora vacía y una llena', () => {
    const { puntos, linea, area } = trazosDeArea([0, 100, 0, 0, 100], {
      ancho: 400,
      alto: 100,
      techo: 100,
    });
    expect(puntos.map((p) => p.x)).toEqual([0, 100, 200, 300, 400]);
    expect(puntos.map((p) => p.y)).toEqual([100, 0, 100, 100, 0]);
    // Toda coordenada vertical de la curva (incluidos los puntos de control) queda en [0, alto].
    const numeros = linea.replace(/[MC]/g, ' ').trim().split(/\s+/).map(Number);
    const verticales = numeros.filter((_, i) => i % 2 === 1);
    expect(Math.min(...verticales)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...verticales)).toBeLessThanOrEqual(100);
    expect(area.startsWith(linea)).toBe(true);
    expect(area.endsWith('L 400 100 L 0 100 Z')).toBe(true);
  });

  it('con una sola hora queda el punto al centro, sin línea', () => {
    expect(trazosDeArea([5000], { ancho: 300, alto: 100, techo: 10_000 })).toEqual({
      puntos: [{ x: 150, y: 50 }],
      linea: '',
      area: '',
    });
  });

  it('la guía va a la hora más cercana al dedo', () => {
    expect(indiceMasCercano(0, 5, 400)).toBe(0);
    expect(indiceMasCercano(140, 5, 400)).toBe(1);
    expect(indiceMasCercano(160, 5, 400)).toBe(2);
    expect(indiceMasCercano(999, 5, 400)).toBe(4);
    expect(indiceMasCercano(-20, 5, 400)).toBe(0);
    expect(indiceMasCercano(50, 1, 400)).toBe(0);
  });
});
