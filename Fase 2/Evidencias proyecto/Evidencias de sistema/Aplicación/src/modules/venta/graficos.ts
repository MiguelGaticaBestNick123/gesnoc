// Lógica pura de los gráficos del resumen de la noche: el color de cada categoría y la geometría del
// área de ventas por hora y de la dona de categorías, sin React ni base de datos.

/**
 * Color de cada categoría según su posición en el catálogo (el orden en que se crearon), no según
 * cuánto vendió: así cada categoría conserva su color toda la noche y de una noche a otra. El orden
 * está elegido para la dona: dos vecinas se distinguen también con protanopía, deuteranopía y
 * tritanopía (ΔE OKLab ≥ 12) y todas entre sí con visión normal (≥ 16), con contraste ≥ 5,9:1 sobre
 * la tarjeta. De la séptima en adelante van juntas en «Otras», en gris: un color inventado más ya no
 * se distinguiría. La leyenda siempre dice el nombre, porque el color solo no basta.
 */
export const COLORES_CATEGORIA = [
  '#ffa94d', // naranja
  '#9d84ff', // violeta
  '#f06595', // rosa
  '#a9e34b', // lima
  '#12b886', // verde azulado
  '#66d9e8', // celeste
] as const;
export const COLOR_OTRAS = '#9090a8';

export interface VentaDeCategoria {
  categoria: string;
  /** Lugar de la categoría en el catálogo, desde 1. */
  posicion: number;
  unidades: number;
  vendido: number;
}

export interface Porcion {
  clave: string;
  etiqueta: string;
  vendido: number;
  unidades: number;
  /** Parte del total, de 0 a 1. */
  parte: number;
  color: string;
}

/**
 * Las porciones de la dona, en el orden del catálogo (así las vecinas son las que se validaron) y con
 * «Otras» al final. Las categorías sin ventas no aparecen.
 */
export function porcionesPorCategoria(filas: readonly VentaDeCategoria[]): Porcion[] {
  const conVentas = filas.filter((f) => f.vendido > 0).toSorted((a, b) => a.posicion - b.posicion);
  const total = conVentas.reduce((suma, f) => suma + f.vendido, 0);
  if (total === 0) return [];
  const propias = conVentas.filter((f) => f.posicion <= COLORES_CATEGORIA.length);
  const resto = conVentas.filter((f) => f.posicion > COLORES_CATEGORIA.length);
  const porciones: Porcion[] = propias.map((f) => ({
    clave: f.categoria,
    etiqueta: f.categoria,
    vendido: f.vendido,
    unidades: f.unidades,
    parte: f.vendido / total,
    color: COLORES_CATEGORIA[f.posicion - 1]!,
  }));
  if (resto.length > 0) {
    const vendido = resto.reduce((suma, f) => suma + f.vendido, 0);
    porciones.push({
      clave: '__otras',
      etiqueta: resto.length === 1 ? resto[0]!.categoria : `Otras (${resto.length})`,
      vendido,
      unidades: resto.reduce((suma, f) => suma + f.unidades, 0),
      parte: vendido / total,
      color: COLOR_OTRAS,
    });
  }
  return porciones;
}

// ---------------------------------------------------------------------------------------------
// Dona

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Un punto del círculo: el ángulo 0 es arriba y crece en el sentido del reloj. */
function punto(centro: number, radio: number, angulo: number) {
  return `${redondear(centro + radio * Math.sin(angulo))} ${redondear(centro - radio * Math.cos(angulo))}`;
}

/**
 * Los trazos de una dona de `tamano` px de lado: un sector anular por porción, en el sentido del
 * reloj desde arriba, con `separacion` px de fondo entre vecinos (el mismo ancho en el borde de
 * afuera y en el de adentro). Una porción única es el anillo entero.
 */
export function sectoresDeDona(
  partes: readonly number[],
  { tamano, grosor, separacion = 2 }: { tamano: number; grosor: number; separacion?: number },
): string[] {
  const c = tamano / 2;
  const afuera = c;
  const adentro = c - grosor;
  const vivas = partes.filter((p) => p > 0).length;
  if (vivas === 1) {
    return partes.map((p) =>
      p > 0
        ? `M ${punto(c, afuera, 0)} A ${afuera} ${afuera} 0 1 1 ${punto(c, afuera, Math.PI)} ` +
          `A ${afuera} ${afuera} 0 1 1 ${punto(c, afuera, 0)} Z ` +
          `M ${punto(c, adentro, 0)} A ${adentro} ${adentro} 0 1 0 ${punto(c, adentro, Math.PI)} ` +
          `A ${adentro} ${adentro} 0 1 0 ${punto(c, adentro, 0)} Z`
        : '',
    );
  }
  const vuelta = 2 * Math.PI;
  let desde = 0;
  return partes.map((p) => {
    const inicio = desde;
    const fin = desde + p * vuelta;
    desde = fin;
    if (p <= 0) return '';
    // Media separación a cada lado, medida en el arco de cada borde.
    const margenAfuera = Math.min(separacion / 2 / afuera, (fin - inicio) / 2);
    const margenAdentro = Math.min(separacion / 2 / adentro, (fin - inicio) / 2);
    const a0 = inicio + margenAfuera;
    const a1 = fin - margenAfuera;
    const i0 = inicio + margenAdentro;
    const i1 = fin - margenAdentro;
    const grande = a1 - a0 > Math.PI ? 1 : 0;
    const grandeAdentro = i1 - i0 > Math.PI ? 1 : 0;
    return (
      `M ${punto(c, afuera, a0)} A ${afuera} ${afuera} 0 ${grande} 1 ${punto(c, afuera, a1)} ` +
      `L ${punto(c, adentro, i1)} ` +
      `A ${adentro} ${adentro} 0 ${grandeAdentro} 0 ${punto(c, adentro, i0)} Z`
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Área por hora

/**
 * El techo del eje: el primer número «redondo» (1; 1,2; 1,5; 2; 2,5; 3; 4; 5; 6 u 8 por una potencia
 * de diez) que no es menor que el máximo. Las líneas guía caen en cifras que se leen de un vistazo y
 * el área usa casi todo el alto: con $107.000 el techo es $120 mil, no $200 mil.
 */
export function techoRedondo(maximo: number): number {
  if (maximo <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  const paso = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((f) => f * potencia >= maximo)!;
  return Math.round(paso * potencia);
}

/** Pesos abreviados para el eje: «$0», «$50 mil», «$1,2 M». */
export function pesosCortos(valor: number): string {
  if (valor >= 1_000_000) {
    return `$${(valor / 1_000_000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} M`;
  }
  if (valor >= 1000) {
    return `$${(valor / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} mil`;
  }
  return `$${valor}`;
}

export interface TrazosDeArea {
  /** Coordenadas de cada punto, en px dentro del área de dibujo. */
  puntos: { x: number; y: number }[];
  linea: string;
  area: string;
}

/**
 * La línea y el área de una serie por hora, en una curva suave que nunca pasa por debajo de cero ni
 * por encima de los datos (cúbica monótona de Fritsch y Carlson): una curva común inventaría ventas
 * negativas entre una hora vacía y una llena.
 */
export function trazosDeArea(
  totales: readonly number[],
  { ancho, alto, techo }: { ancho: number; alto: number; techo: number },
): TrazosDeArea {
  const n = totales.length;
  const puntos = totales.map((t, i) => ({
    x: n === 1 ? ancho / 2 : (i / (n - 1)) * ancho,
    y: alto - (Math.max(0, t) / techo) * alto,
  }));
  if (n < 2) return { puntos, linea: '', area: '' };

  const pendientes = puntos.slice(0, -1).map((p, i) => {
    const q = puntos[i + 1]!;
    return (q.y - p.y) / (q.x - p.x);
  });
  const tangentes = puntos.map((_, i) => {
    if (i === 0) return pendientes[0]!;
    if (i === n - 1) return pendientes[n - 2]!;
    const a = pendientes[i - 1]!;
    const b = pendientes[i]!;
    return a * b <= 0 ? 0 : (a + b) / 2;
  });
  for (let i = 0; i < n - 1; i++) {
    const d = pendientes[i]!;
    if (d === 0) {
      tangentes[i] = 0;
      tangentes[i + 1] = 0;
      continue;
    }
    const a = tangentes[i]! / d;
    const b = tangentes[i + 1]! / d;
    const suma = a * a + b * b;
    if (suma > 9) {
      const t = 3 / Math.sqrt(suma);
      tangentes[i] = t * a * d;
      tangentes[i + 1] = t * b * d;
    }
  }

  const r = redondear;
  let linea = `M ${r(puntos[0]!.x)} ${r(puntos[0]!.y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p = puntos[i]!;
    const q = puntos[i + 1]!;
    const h = (q.x - p.x) / 3;
    linea +=
      ` C ${r(p.x + h)} ${r(p.y + tangentes[i]! * h)}` +
      ` ${r(q.x - h)} ${r(q.y - tangentes[i + 1]! * h)} ${r(q.x)} ${r(q.y)}`;
  }
  const area = `${linea} L ${r(puntos[n - 1]!.x)} ${alto} L ${r(puntos[0]!.x)} ${alto} Z`;
  return { puntos, linea, area };
}

/** El punto más cercano a una posición horizontal, para la guía que sigue al dedo o al mouse. */
export function indiceMasCercano(x: number, cantidad: number, ancho: number): number {
  if (cantidad <= 1) return 0;
  const i = Math.round((x / ancho) * (cantidad - 1));
  return Math.min(cantidad - 1, Math.max(0, i));
}
