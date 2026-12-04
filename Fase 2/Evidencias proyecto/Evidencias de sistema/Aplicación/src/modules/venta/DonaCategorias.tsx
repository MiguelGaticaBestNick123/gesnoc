'use client';

import { Box, Group, Text, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import { formatearPesos } from '@/shared/utilidades/dinero';
import { porcionesPorCategoria, sectoresDeDona, type VentaDeCategoria } from './graficos';

const TAMANO = 164;
const GROSOR = 22;

const porcentaje = (parte: number) =>
  `${(Math.round(parte * 1000) / 10).toLocaleString('es-CL', { maximumFractionDigits: 1 })} %`;

/**
 * Lo vendido por categoría en una dona. Cada categoría tiene su color fijo (graficos.ts) y la leyenda
 * dice siempre su nombre, el monto y el porcentaje: el color solo no identifica nada. La leyenda va
 * de mayor a menor; tocar o pasar por una categoría la destaca en la dona y muestra su cifra al
 * centro.
 */
export function DonaCategorias({ filas }: Readonly<{ filas: readonly VentaDeCategoria[] }>) {
  const [activa, setActiva] = useState<string | null>(null);
  const porciones = porcionesPorCategoria(filas);
  if (porciones.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        Todavía no hay ventas esta noche.
      </Text>
    );
  }
  const sectores = sectoresDeDona(
    porciones.map((p) => p.parte),
    { tamano: TAMANO, grosor: GROSOR },
  );
  const total = porciones.reduce((suma, p) => suma + p.vendido, 0);
  const elegida = porciones.find((p) => p.clave === activa);
  const ranking = porciones.toSorted((a, b) => b.vendido - a.vendido);

  return (
    <Group gap="lg" align="center" justify="center" wrap="wrap">
      <Box pos="relative" w={TAMANO} h={TAMANO} style={{ flex: 'none' }}>
        <svg
          width={TAMANO}
          height={TAMANO}
          viewBox={`0 0 ${TAMANO} ${TAMANO}`}
          aria-hidden
          style={{ overflow: 'visible' }}
        >
          {porciones.map((p, i) => (
            <path
              key={p.clave}
              d={sectores[i]}
              fill={p.color}
              opacity={activa && activa !== p.clave ? 0.28 : 1}
              style={{
                transition: 'opacity 150ms ease',
                filter: activa === p.clave ? `drop-shadow(0 0 6px ${p.color}aa)` : undefined,
              }}
              onPointerEnter={() => setActiva(p.clave)}
              // Con el dedo, el puntero «sale» apenas se levanta: la porción queda destacada hasta
              // tocar otra cosa.
              onPointerLeave={(evento) => evento.pointerType === 'mouse' && setActiva(null)}
            />
          ))}
        </svg>
        <Box
          style={{
            position: 'absolute',
            inset: GROSOR + 6,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <Text size="xs" c="dimmed" lh={1.2} truncate maw="100%">
            {elegida ? elegida.etiqueta : 'Vendido'}
          </Text>
          <Text fw={700} fz={19} lh={1.15} className="gn-cifra">
            {formatearPesos(elegida ? elegida.vendido : total)}
          </Text>
          <Text size="xs" c="dimmed" lh={1.2}>
            {elegida
              ? porcentaje(elegida.parte)
              : `${porciones.length} ${porciones.length === 1 ? 'categoría' : 'categorías'}`}
          </Text>
        </Box>
      </Box>

      <Box component="ul" m={0} p={0} style={{ listStyle: 'none', flex: '1 1 200px', minWidth: 0 }}>
        {ranking.map((p) => (
          <li key={p.clave}>
            <UnstyledButton
              w="100%"
              mih={44}
              px={8}
              py={4}
              aria-label={`${p.etiqueta}: ${formatearPesos(p.vendido)}, ${porcentaje(p.parte)}, ${p.unidades} ${p.unidades === 1 ? 'unidad' : 'unidades'}`}
              onClick={() => setActiva(p.clave)}
              onMouseEnter={() => setActiva(p.clave)}
              onMouseLeave={() => setActiva(null)}
              onFocus={() => setActiva(p.clave)}
              onBlur={() => setActiva(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                borderRadius: 8,
                background: activa === p.clave ? 'var(--mantine-color-default-hover)' : undefined,
              }}
            >
              <Box
                w={10}
                h={10}
                style={{ flex: 'none', borderRadius: 3, background: p.color }}
                aria-hidden
              />
              <Text size="sm" fw={500} lh={1.25} lineClamp={2} style={{ flex: 1, minWidth: 0 }}>
                {p.etiqueta}
              </Text>
              <Text
                size="sm"
                fw={600}
                style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
              >
                {formatearPesos(p.vendido)}
              </Text>
              <Text
                size="xs"
                c="dimmed"
                w={44}
                ta="right"
                style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
              >
                {porcentaje(p.parte)}
              </Text>
            </UnstyledButton>
          </li>
        ))}
      </Box>
    </Group>
  );
}
