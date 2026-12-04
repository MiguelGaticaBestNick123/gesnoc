'use client';

import { Accordion, Alert, Button, Card, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useCallback, useEffect, useState } from 'react';
import { enviarJson } from '@/shared/red';
import { formatearFecha, tituloDeFecha } from '@/shared/utilidades/fechas';
import { plural } from '@/shared/utilidades/texto';
import { ListaDeIngresos } from './Ingresos';
import type { clientesDeLaNoche, NochesConClientes } from './servicios/clientes';

type Noche = NochesConClientes['noches'][number];
type Ingreso = Awaited<ReturnType<typeof clientesDeLaNoche>>[number];

/**
 * El encabezado de una noche: la fecha en una línea, y debajo si sigue abierta, cuántos entraron y
 * cuántos reportes hubo (en 360 px no caben al lado de la fecha).
 */
function EncabezadoNoche({ noche }: Readonly<{ noche: Noche }>) {
  return (
    <div style={{ minWidth: 0 }}>
      <Text fw={700} truncate>
        {tituloDeFecha(noche.fecha)}
      </Text>
      <Group gap={6} wrap="nowrap">
        {noche.abierta && (
          <>
            <Text size="xs" c="green.4" fw={600}>
              Noche abierta
            </Text>
            <Text size="xs" c="dimmed" aria-hidden>
              ·
            </Text>
          </>
        )}
        <Text size="xs" c="dimmed">
          {plural(noche.personas, 'persona', 'personas')}
        </Text>
        {noche.reportes > 0 && (
          <Group gap={3} wrap="nowrap">
            <IconAlertTriangle size={14} color="var(--mantine-color-yellow-4)" aria-hidden />
            <Text size="xs" c="yellow.4" fw={600}>
              {plural(noche.reportes, 'reporte', 'reportes')}
            </Text>
          </Group>
        )}
      </Group>
    </div>
  );
}

/**
 * Los clientes por noche (pedido del Product Owner, 4 de diciembre): cada noche que se abrió, de la
 * más reciente a la más antigua, con quiénes entraron y sus reportes. Al tocar a una persona se abre
 * su historial y, con la noche abierta, el formulario para reportarla (HU-35 y HU-36).
 */
export function ClientesPorNoche() {
  const [noches, setNoches] = useState<Noche[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [ingresos, setIngresos] = useState<Record<string, Ingreso[]>>({});

  const pedirNoches = useCallback(async (antesDe: string | null) => {
    const respuesta = await enviarJson<NochesConClientes>('/api/clientes/noches', { antesDe });
    if (!respuesta.ok) setError(respuesta.error);
    return respuesta.ok ? respuesta.datos : null;
  }, []);

  const cargarIngresos = useCallback(async (fecha: string) => {
    const respuesta = await enviarJson<Ingreso[]>('/api/clientes/noche', { fecha });
    if (respuesta.ok) setIngresos((actuales) => ({ ...actuales, [fecha]: respuesta.datos }));
    else setError(respuesta.error);
  }, []);

  useEffect(() => {
    const primera = setTimeout(async () => {
      const pagina = await pedirNoches(null);
      if (pagina) {
        setNoches(pagina.noches);
        setHayMas(pagina.hayMas);
      }
    }, 0);
    return () => clearTimeout(primera);
  }, [pedirNoches]);

  async function verAnteriores() {
    const ultima = noches?.at(-1);
    if (!ultima) return;
    setCargandoMas(true);
    const pagina = await pedirNoches(ultima.fecha);
    setCargandoMas(false);
    if (pagina) {
      setNoches((actuales) => [...(actuales ?? []), ...pagina.noches]);
      setHayMas(pagina.hayMas);
    }
  }

  // Tras un reporte cambian la marca de la persona y los reportes de la noche abierta, que siempre
  // está entre las primeras: se piden de nuevo sin perder las noches anteriores ya cargadas.
  async function alReportar(fecha: string) {
    const [pagina] = await Promise.all([pedirNoches(null), cargarIngresos(fecha)]);
    if (!pagina) return;
    const nuevas = new Map(pagina.noches.map((noche) => [noche.fecha, noche]));
    setNoches((actuales) => (actuales ?? []).map((noche) => nuevas.get(noche.fecha) ?? noche));
  }

  return (
    <Card withBorder padding="md">
      <Stack gap="sm">
        <div>
          <Title order={2} size="h4">
            Por noche
          </Title>
          <Text size="sm" c="dimmed">
            Quiénes entraron cada noche, con sus reportes.
          </Text>
        </div>
        {error && (
          <Alert color="red" variant="light" role="alert">
            {error}
          </Alert>
        )}
        {noches === null && !error && (
          <Group justify="center" py="md">
            <Loader size="sm" aria-label="Cargando las noches" />
          </Group>
        )}
        {noches?.length === 0 && <Text c="dimmed">Todavía no se abre ninguna noche.</Text>}
        {noches && noches.length > 0 && (
          <Accordion
            value={abierta}
            onChange={(fecha) => {
              setAbierta(fecha);
              // Se pide cada vez que se abre: en la noche abierta siguen entrando personas.
              if (fecha) void cargarIngresos(fecha);
            }}
            variant="separated"
            chevronPosition="right"
            styles={{ content: { paddingInline: 'var(--mantine-spacing-xs)' } }}
          >
            {noches.map((noche) => (
              <Accordion.Item key={noche.fecha} value={noche.fecha}>
                <Accordion.Control mih={56}>
                  <EncabezadoNoche noche={noche} />
                </Accordion.Control>
                <Accordion.Panel>
                  {ingresos[noche.fecha] ? (
                    <ListaDeIngresos
                      ingresos={ingresos[noche.fecha]!}
                      etiqueta={`Ingresos del ${formatearFecha(noche.fecha)}`}
                      vacio={
                        noche.abierta
                          ? 'Todavía no entra nadie esta noche.'
                          : 'Nadie entró esa noche.'
                      }
                      alReportar={() => void alReportar(noche.fecha)}
                    />
                  ) : (
                    <Group justify="center" py="sm">
                      <Loader size="sm" aria-label="Cargando los ingresos" />
                    </Group>
                  )}
                </Accordion.Panel>
              </Accordion.Item>
            ))}
          </Accordion>
        )}
        {hayMas && (
          <Button variant="subtle" mih={44} loading={cargandoMas} onClick={verAnteriores}>
            Ver noches anteriores
          </Button>
        )}
      </Stack>
    </Card>
  );
}
