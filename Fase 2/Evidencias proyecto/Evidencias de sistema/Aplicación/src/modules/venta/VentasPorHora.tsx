'use client';

import { Box, Table, Text } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { useId, useState } from 'react';
import type { PuntoPorHora } from '@/modules/caja/indicadores';
import { formatearPesos } from '@/shared/utilidades/dinero';
import { indiceMasCercano, pesosCortos, techoRedondo, trazosDeArea } from './graficos';

const ALTO = 170;
const MARGEN = { arriba: 22, abajo: 28, izquierda: 56, derecha: 14 };
// Violeta de la marca sobre la tarjeta: la línea en violeta.3 (6:1) y el relleno, un degradado suave.
const LINEA = 'var(--mantine-color-violeta-3)';
const RELLENO = '#8462ff';

/**
 * Lo vendido en cada hora de la noche, como un área: se lee la forma de la noche (cuándo sube y
 * cuándo baja) mejor que con columnas. Es una sola serie: el título la nombra y no lleva leyenda.
 * Solo la hora más alta lleva su cifra; las demás se leen al tocar o pasar el mouse (o con las
 * flechas del teclado), y la misma información está en la tabla para quien no ve el gráfico.
 *
 * La altura es fija: el ancho del gráfico no cambia el alto de la página (el plano de mesas, que sí
 * lo hacía, tiritaba con la barra de desplazamiento).
 */
export function VentasPorHora({ puntos }: Readonly<{ puntos: PuntoPorHora[] }>) {
  const { ref, width } = useElementSize();
  const [activo, setActivo] = useState<number | null>(null);
  const degradado = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-area`;

  if (puntos.every((p) => p.total === 0)) {
    return (
      <Text size="sm" c="dimmed">
        Todavía no hay ventas esta noche.
      </Text>
    );
  }

  const maximo = Math.max(...puntos.map((p) => p.total));
  const mayor = puntos.findIndex((p) => p.total === maximo);
  const techo = techoRedondo(maximo);
  const ancho = Math.max(0, width - MARGEN.izquierda - MARGEN.derecha);
  const {
    puntos: xy,
    linea,
    area,
  } = trazosDeArea(
    puntos.map((p) => p.total),
    { ancho, alto: ALTO, techo },
  );
  // Una etiqueta de hora cada tantas, para que no se monten en un teléfono angosto.
  const salto = Math.max(1, Math.ceil((puntos.length * 44) / Math.max(ancho, 1)));
  const resumen = `Ventas por hora: la hora más fuerte fue ${puntos[mayor]!.etiqueta}, con ${formatearPesos(maximo)}.`;

  const mover = (evento: React.PointerEvent<SVGRectElement>) => {
    const caja = evento.currentTarget.getBoundingClientRect();
    setActivo(indiceMasCercano(evento.clientX - caja.left, puntos.length, caja.width));
  };
  const teclas = (evento: React.KeyboardEvent) => {
    const actual = activo ?? mayor;
    if (evento.key === 'ArrowRight') setActivo(Math.min(puntos.length - 1, actual + 1));
    else if (evento.key === 'ArrowLeft') setActivo(Math.max(0, actual - 1));
    else if (evento.key === 'Home') setActivo(0);
    else if (evento.key === 'End') setActivo(puntos.length - 1);
    else return;
    evento.preventDefault();
  };

  const punto = activo === null ? null : { ...puntos[activo]!, ...xy[activo]! };

  return (
    <div>
      <Box
        ref={ref}
        pos="relative"
        h={ALTO + MARGEN.arriba + MARGEN.abajo}
        tabIndex={0}
        role="group"
        aria-label={`${resumen} Usa las flechas para recorrer las horas.`}
        onKeyDown={teclas}
        onFocus={() => setActivo((a) => a ?? mayor)}
        onBlur={() => setActivo(null)}
        style={{ outlineOffset: 4, borderRadius: 8 }}
      >
        {width > 0 && (
          <svg width={width} height={ALTO + MARGEN.arriba + MARGEN.abajo} aria-hidden>
            <defs>
              <linearGradient id={degradado} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={RELLENO} stopOpacity={0.5} />
                <stop offset="1" stopColor={RELLENO} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <g transform={`translate(${MARGEN.izquierda} ${MARGEN.arriba})`}>
              {/* Guías discretas en cero, la mitad y el techo. */}
              {[0, 0.5, 1].map((f) => (
                <g key={f}>
                  <line
                    x1={0}
                    x2={ancho}
                    y1={ALTO - f * ALTO}
                    y2={ALTO - f * ALTO}
                    stroke={f === 0 ? 'var(--mantine-color-dark-3)' : 'var(--mantine-color-dark-4)'}
                    strokeWidth={1}
                    strokeDasharray={f === 0 ? undefined : '3 5'}
                  />
                  <text
                    x={-10}
                    y={ALTO - f * ALTO}
                    dy="0.32em"
                    textAnchor="end"
                    fontSize={11}
                    fill="var(--mantine-color-dimmed)"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {pesosCortos(f * techo)}
                  </text>
                </g>
              ))}

              <path d={area} fill={`url(#${degradado})`} />
              <path
                d={linea}
                fill="none"
                stroke={LINEA}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* La hora más fuerte, con su cifra. */}
              <circle
                cx={xy[mayor]!.x}
                cy={xy[mayor]!.y}
                r={4.5}
                fill={LINEA}
                stroke="var(--gn-superficie)"
                strokeWidth={2}
              />
              <text
                x={Math.min(Math.max(xy[mayor]!.x, 30), ancho - 30)}
                y={xy[mayor]!.y - 10}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill="var(--mantine-color-text)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatearPesos(maximo)}
              </text>

              {puntos.map((p, i) =>
                i % salto === 0 ? (
                  <text
                    key={p.hora}
                    x={xy[i]!.x}
                    y={ALTO + 18}
                    textAnchor={
                      puntos.length === 1
                        ? 'middle'
                        : i === 0
                          ? 'start'
                          : i === puntos.length - 1
                            ? 'end'
                            : 'middle'
                    }
                    fontSize={11}
                    fill="var(--mantine-color-dimmed)"
                  >
                    {p.etiqueta}
                  </text>
                ) : null,
              )}

              {punto && (
                <g pointerEvents="none">
                  <line
                    x1={punto.x}
                    x2={punto.x}
                    y1={0}
                    y2={ALTO}
                    stroke="var(--mantine-color-dark-2)"
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                  <circle
                    cx={punto.x}
                    cy={punto.y}
                    r={5.5}
                    fill={LINEA}
                    stroke="var(--gn-superficie)"
                    strokeWidth={2}
                  />
                </g>
              )}

              {/* La zona que responde es todo el gráfico, no solo la línea. */}
              <rect
                x={-8}
                y={-MARGEN.arriba}
                width={ancho + 16}
                height={ALTO + MARGEN.arriba}
                fill="transparent"
                onPointerMove={mover}
                onPointerDown={mover}
                // Con el dedo, el puntero «sale» apenas se levanta: el globo queda hasta tocar
                // fuera del gráfico.
                onPointerLeave={(evento) => evento.pointerType === 'mouse' && setActivo(null)}
                // Deslizar de lado recorre las horas; de arriba abajo sigue moviendo la página.
                style={{ touchAction: 'pan-y' }}
              />
            </g>
          </svg>
        )}

        {punto && (
          <Box
            aria-live="polite"
            style={{
              position: 'absolute',
              left: Math.min(
                Math.max(MARGEN.izquierda + punto.x, MARGEN.izquierda + 50),
                MARGEN.izquierda + ancho - 50,
              ),
              top: MARGEN.arriba + punto.y - 14,
              transform: 'translate(-50%, -100%)',
              pointerEvents: 'none',
              background: 'var(--gn-superficie-alta)',
              border: '1px solid var(--gn-borde-luz)',
              boxShadow: 'var(--gn-sombra)',
              borderRadius: 10,
              padding: '6px 10px',
              whiteSpace: 'nowrap',
            }}
          >
            <Text size="xs" c="dimmed" lh={1.2}>
              {punto.etiqueta}
            </Text>
            <Text fw={700} lh={1.2} className="gn-cifra">
              {formatearPesos(punto.total)}
            </Text>
          </Box>
        )}
      </Box>

      <details style={{ marginTop: 4 }}>
        <summary>
          <Text component="span" size="sm" c="dimmed">
            Ver como tabla
          </Text>
        </summary>
        <Table mt="xs" striped withTableBorder>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Hora</Table.Th>
              <Table.Th ta="right">Vendido</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {puntos.map((p) => (
              <Table.Tr key={p.hora}>
                <Table.Td>{p.etiqueta}</Table.Td>
                <Table.Td ta="right" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatearPesos(p.total)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </details>
    </div>
  );
}
