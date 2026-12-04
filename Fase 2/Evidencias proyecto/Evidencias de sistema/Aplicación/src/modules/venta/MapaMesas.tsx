'use client';

import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CloseButton,
  Drawer,
  Group,
  Loader,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import {
  IconArmchair,
  IconArrowsMove,
  IconChevronRight,
  IconHandFinger,
  IconUserPlus,
} from '@tabler/icons-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LeyendaPlano,
  PlanoMesas,
  VisorPlano,
  type MesaDibujada,
} from '@/modules/local/PlanoMesas';
import { useTiempoReal } from '@/shared/puertos/tiempo-real';
import { enviarJson } from '@/shared/red';
import { AvisoConexion } from '@/shared/ui/AvisoConexion';
import { EncabezadoPagina } from '@/shared/ui/EncabezadoPagina';
import { hojaInferior } from '@/shared/ui/hoja';
import { formatearPesos } from '@/shared/utilidades/dinero';
import { duracion, formatearHora } from '@/shared/utilidades/fechas';
import { NuevaCuentaDePie } from './NuevaCuentaDePie';
import type { DetalleCuenta, Mapa } from './servicios/cuentas';
import { plural } from '@/shared/utilidades/texto';
import { SinNocheAbierta } from '@/shared/ui/SinNocheAbierta';

type Mesa = Mapa['mesas'][number];

/** HU-17 CA2: pasados 10 minutos, lo que aún se prepara cuenta como atrasado. */
const ESPERA_ATRASADA = 10 * 60;

const rutaDeCuenta = (numero: number) => `/garzon/cuenta/${numero}`;

const estadoDe = (mesa: Pick<Mesa, 'cuenta' | 'listas'>) =>
  mesa.cuenta === null ? 'libre' : mesa.listas > 0 ? 'lista' : 'ocupada';

// HU-13: el plano del ambiente con cada mesa libre u ocupada, al día cada pocos segundos.
export function MapaMesas({ inicial }: Readonly<{ inicial: Mapa }>) {
  const router = useRouter();
  const [ambienteId, setAmbienteId] = useState(inicial.ambiente.id);
  const { datos, sinConexion } = useTiempoReal(`/api/vivo/mesas?ambiente=${ambienteId}`, inicial);
  const [mesaId, setMesaId] = useState<number | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dePieAbierto, dePie] = useDisclosure(false);
  const ancha = useMediaQuery('(min-width: 62em)');

  const { ambiente, mesas } = datos;
  const seleccionada = mesas.find((mesa) => mesa.id === mesaId);
  const ocupadas = mesas.filter((mesa) => mesa.cuenta !== null).length;
  const llamando = mesas.filter((mesa) => mesa.llamando).length;

  const dibujadas: MesaDibujada[] = mesas.map((mesa) => {
    const estado = estadoDe(mesa);
    return {
      ...mesa,
      estado,
      atrasada: mesa.esperaMaxima > ESPERA_ATRASADA,
      etiqueta: `Mesa ${mesa.numero}, ${estado === 'libre' ? 'libre' : 'ocupada'}${
        estado === 'lista' ? ', con comandas listas' : ''
      }${mesa.llamando ? ', llama al garzón' : ''}`,
    };
  });

  const elegir = (id: number | null) => {
    setMesaId(id);
    setError(null);
  };

  async function abrirCuenta(mesa: Mesa) {
    setAbriendo(true);
    setError(null);
    const respuesta = await enviarJson<{ numero: number }>('/api/cuentas', { mesaId: mesa.id });
    setAbriendo(false);
    if (respuesta.ok) router.push(rutaDeCuenta(respuesta.datos.numero));
    else setError(respuesta.error);
  }

  const visor = (
    <VisorPlano ancho={ambiente.planoAncho} alto={ambiente.planoAlto} pie={<LeyendaPlano />}>
      {(escala) => (
        <PlanoMesas
          ancho={ambiente.planoAncho}
          alto={ambiente.planoAlto}
          mesas={dibujadas}
          escala={escala}
          seleccionada={mesaId}
          alElegir={elegir}
        />
      )}
    </VisorPlano>
  );

  return (
    <Stack gap="md">
      <EncabezadoPagina
        icono={IconArmchair}
        titulo="Mesas"
        descripcion={`${ambiente.nombre} · ${plural(ocupadas, 'ocupada', 'ocupadas')} · ${plural(mesas.length - ocupadas, 'libre', 'libres')} · ${datos.dePie.length} de pie${llamando > 0 ? ` · ${plural(llamando, 'llama', 'llaman')}` : ''}`}
      >
        <Group gap="xs">
          {/* Pedido del 19 nov: el garzón ordena las mesas de su ambiente al empezar el turno. */}
          <Button
            component={Link}
            href={`/garzon/plano?ambiente=${ambiente.id}`}
            size="sm"
            mih={44}
            variant="default"
            leftSection={<IconArrowsMove size={18} />}
          >
            Ordenar mesas
          </Button>
          <Button
            size="sm"
            mih={44}
            variant="light"
            leftSection={<IconUserPlus size={18} />}
            onClick={dePie.open}
            disabled={!datos.noche}
          >
            Cliente de pie
          </Button>
        </Group>
      </EncabezadoPagina>

      {datos.ambientes.length > 1 && (
        <SegmentedControl
          value={String(ambienteId)}
          onChange={(valor) => {
            setAmbienteId(Number(valor));
            elegir(null);
          }}
          data={datos.ambientes.map((a) => ({ value: String(a.id), label: a.nombre }))}
        />
      )}

      <AvisoConexion sinConexion={sinConexion} />
      {!datos.noche && <SinNocheAbierta detalle="Sin noche abierta no se pueden abrir cuentas." />}

      {ancha ? (
        // En escritorio, como la referencia de diseño: el plano y al lado el resumen de la mesa.
        <Group align="flex-start" wrap="nowrap" gap="md">
          <Box style={{ flex: 1, minWidth: 0 }}>{visor}</Box>
          <Card
            withBorder
            padding="lg"
            w={380}
            className={seleccionada ? 'gn-destacada' : undefined}
            style={{ flex: 'none', position: 'sticky', top: 72 }}
          >
            {seleccionada ? (
              <Stack gap="md">
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <Group gap="sm">
                    <Title order={2} size="h2" className="gn-cifra">
                      Mesa {seleccionada.numero}
                    </Title>
                    <EstadoMesa mesa={seleccionada} />
                  </Group>
                  <CloseButton onClick={() => elegir(null)} aria-label="Cerrar" />
                </Group>
                <PanelMesa
                  mesa={seleccionada}
                  hayNoche={Boolean(datos.noche)}
                  abriendo={abriendo}
                  error={error}
                  alAbrir={() => void abrirCuenta(seleccionada)}
                />
              </Stack>
            ) : (
              <Stack gap="sm" align="center" py="xl" ta="center">
                <ThemeIcon size={56} radius="xl" variant="light" className="gn-medalla">
                  <IconHandFinger size={28} stroke={1.6} />
                </ThemeIcon>
                <Text fw={600}>Elige una mesa</Text>
                <Text size="sm" c="dimmed">
                  Toca una mesa del plano para abrir su cuenta o ver lo pedido y el total.
                </Text>
              </Stack>
            )}
          </Card>
        </Group>
      ) : (
        visor
      )}

      {datos.dePie.length > 0 && (
        <Stack gap="xs">
          <Text fw={700}>Clientes de pie</Text>
          {datos.dePie.map((cuenta) => (
            <Card
              key={cuenta.numero}
              component={Link}
              href={rutaDeCuenta(cuenta.numero)}
              padding="sm"
              withBorder
            >
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Text fw={600} truncate>
                    {cuenta.referencia}
                  </Text>
                  <Text size="xs" c="dimmed">
                    Cuenta {cuenta.numero} · {cuenta.garzon} · desde{' '}
                    {cuenta.abiertaEn && formatearHora(cuenta.abiertaEn)}
                  </Text>
                </div>
                <Group gap="xs" wrap="nowrap">
                  {cuenta.listas > 0 && <Badge color="green">Lista</Badge>}
                  <Text fw={700}>{formatearPesos(cuenta.total)}</Text>
                  <IconChevronRight size={18} color="var(--mantine-color-dimmed)" />
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      {/* En el teléfono, la mesa elegida se abre en una hoja que sube solo lo que necesita. */}
      <Drawer
        opened={!ancha && seleccionada !== undefined}
        onClose={() => elegir(null)}
        position="bottom"
        size="85%"
        zIndex={400}
        radius="lg"
        styles={hojaInferior}
        title={
          seleccionada && (
            <Group gap="sm">
              <Text fw={700} size="xl">
                Mesa {seleccionada.numero}
              </Text>
              <EstadoMesa mesa={seleccionada} />
            </Group>
          )
        }
      >
        {seleccionada && (
          <PanelMesa
            mesa={seleccionada}
            hayNoche={Boolean(datos.noche)}
            abriendo={abriendo}
            error={error}
            alAbrir={() => void abrirCuenta(seleccionada)}
          />
        )}
      </Drawer>

      <NuevaCuentaDePie ambienteId={ambiente.id} abierto={dePieAbierto} alCerrar={dePie.close} />
    </Stack>
  );
}

function EstadoMesa({ mesa }: Readonly<{ mesa: Mesa }>) {
  const estado = estadoDe(mesa);
  const llama = mesa.llamando && <Badge color="orange">Llama al garzón</Badge>;
  if (estado === 'libre')
    return (
      <>
        <Badge color="gray">Libre</Badge>
        {llama}
      </>
    );
  if (estado === 'lista')
    return (
      <>
        <Badge color="green">Lista para retirar</Badge>
        {llama}
      </>
    );
  return (
    <>
      <Badge color="violeta">Ocupada</Badge>
      {llama}
    </>
  );
}

/** Lo que muestra la mesa elegida: abrir cuenta, o su resumen con lo pedido y el total. */
function PanelMesa({
  mesa,
  hayNoche,
  abriendo,
  error,
  alAbrir,
}: Readonly<{
  mesa: Mesa;
  hayNoche: boolean;
  abriendo: boolean;
  error: string | null;
  alAbrir: () => void;
}>) {
  if (mesa.cuenta === null) {
    return (
      <Stack gap="sm">
        {error && (
          <Alert color="red" variant="light" role="alert">
            {error}
          </Alert>
        )}
        <Text c="dimmed">Mesa libre. Al abrir la cuenta pasas a tomar el pedido.</Text>
        <Button onClick={alAbrir} loading={abriendo} disabled={!hayNoche} fullWidth>
          Abrir cuenta
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="sm">
      <SimpleGrid cols={2} spacing="xs">
        <Dato etiqueta="Abierta" valor={mesa.abiertaEn ? formatearHora(mesa.abiertaEn) : '—'} />
        <Dato etiqueta="Tiempo" valor={duracion(mesa.abiertaHace ?? 0)} />
        <Dato etiqueta="Cuenta" valor={String(mesa.cuenta)} />
        <Dato etiqueta="Garzón" valor={mesa.garzon ?? '—'} />
      </SimpleGrid>
      {mesa.listas > 0 && (
        <Alert color="green" variant="light">
          {mesa.listas === 1
            ? 'Hay una comanda lista para retirar.'
            : `Hay ${mesa.listas} comandas listas para retirar.`}
        </Alert>
      )}
      <LoPedido cuenta={mesa.cuenta} />
      <Group justify="space-between">
        <Text fw={600}>Total mesa</Text>
        <Text fw={700} fz={28} c="violeta.3" className="gn-cifra">
          {formatearPesos(mesa.total)}
        </Text>
      </Group>
      {mesa.pagado > 0 && (
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            Pagado {formatearPesos(mesa.pagado)}
          </Text>
          <Text fw={700} c="yellow.4">
            Saldo {formatearPesos(mesa.total - mesa.pagado)}
          </Text>
        </Group>
      )}
      {/* Tres acciones en una hoja de 360 px: con el tamaño grande «Cuenta» y «Cobrar» no cabían. */}
      <SimpleGrid cols={3} spacing="xs">
        <Button
          component={Link}
          href={`${rutaDeCuenta(mesa.cuenta)}/detalle`}
          variant="default"
          size="md"
          px="xs"
          mih={48}
        >
          Cuenta
        </Button>
        <Button
          component={Link}
          href={`${rutaDeCuenta(mesa.cuenta)}/cobrar`}
          variant="light"
          size="md"
          px="xs"
          mih={48}
          disabled={mesa.total === 0}
        >
          Cobrar
        </Button>
        <Button component={Link} href={rutaDeCuenta(mesa.cuenta)} size="md" px="xs" mih={48}>
          Pedir
        </Button>
      </SimpleGrid>
    </Stack>
  );
}

function Dato({ etiqueta, valor }: Readonly<{ etiqueta: string; valor: string }>) {
  return (
    <Paper
      withBorder
      p="xs"
      radius="md"
      style={{ background: 'rgb(255 255 255 / 0.03)', borderColor: 'var(--gn-borde-neutro)' }}
    >
      <Text size="xs" c="dimmed">
        {etiqueta}
      </Text>
      <Text fw={700} size="lg" truncate className="gn-cifra">
        {valor}
      </Text>
    </Paper>
  );
}

/** Pedidos realizados de la cuenta, con su precio: se consultan al abrir la mesa. */
function LoPedido({ cuenta }: Readonly<{ cuenta: number }>) {
  const [detalle, setDetalle] = useState<DetalleCuenta | null>(null);
  const [consultada, setConsultada] = useState<number | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    fetch(`/api/vivo/cuenta?numero=${cuenta}`, { cache: 'no-store' })
      .then((respuesta) => {
        if (!respuesta.ok) throw new Error(`Respuesta ${respuesta.status}`);
        return respuesta.json() as Promise<DetalleCuenta>;
      })
      .then((datos) => {
        if (!vigente) return;
        setDetalle(datos);
        setFallo(false);
        setConsultada(cuenta);
      })
      .catch(() => {
        if (!vigente) return;
        setFallo(true);
        setConsultada(cuenta);
      });
    return () => {
      vigente = false;
    };
  }, [cuenta, intento]);

  if (consultada !== cuenta) return <Loader size="sm" />;
  if (fallo) {
    return (
      <Group gap="xs">
        <Text size="sm" c="red.4">
          No se pudo cargar lo pedido.
        </Text>
        <Button size="sm" mih={44} variant="subtle" onClick={() => setIntento((n) => n + 1)}>
          Reintentar
        </Button>
      </Group>
    );
  }
  const lineas = (detalle?.pedidos ?? []).flatMap((p) => p.lineas).filter((l) => !l.anulada);
  if (lineas.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        Todavía no hay pedidos.
      </Text>
    );
  }
  return (
    <Stack gap={4}>
      <Text fw={600} size="sm">
        Pedidos realizados
      </Text>
      {lineas.map((linea, i) => (
        <Group key={i} justify="space-between" wrap="nowrap">
          <Text size="sm" truncate>
            {linea.cantidad} × {linea.producto}
          </Text>
          <Text size="sm">{formatearPesos(linea.cantidad * linea.precioUnitario)}</Text>
        </Group>
      ))}
    </Stack>
  );
}
