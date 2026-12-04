'use client';

import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
} from '@mantine/core';
import {
  IconCheck,
  IconConfetti,
  IconRefresh,
  IconTicket,
  IconTrophy,
  IconUserOff,
} from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { enviarJson, type Respuesta } from '@/shared/red';
import { useConfirmar } from '@/shared/ui/Confirmacion';
import { EncabezadoPagina } from '@/shared/ui/EncabezadoPagina';
import { formatearHora, tituloDeFecha } from '@/shared/utilidades/fechas';
import { formatearDocumento } from '@/shared/utilidades/rut';
import { plural } from '@/shared/utilidades/texto';
import { Espectaculo, type FaseSorteo } from './Espectaculo';
import type { Ganador, PantallaSorteo } from './servicios/sorteo';
import { SinNocheAbierta } from '@/shared/ui/SinNocheAbierta';

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

/** El giro frena de a poco: cada número dura un poco más que el anterior (~1,6 s en total). */
const PAUSAS_DEL_GIRO = [50, 50, 55, 60, 65, 75, 85, 100, 120, 145, 175, 210, 250, 300];

/** Un número cualquiera para el giro; el ganador real lo elige el servidor. */
const numeroDelGiro = (tope: number) => 1 + Math.floor(Math.random() * tope);

type Resultado = NonNullable<PantallaSorteo['ambientes'][number]['ganador']>;

/**
 * El ganador vigente de un ambiente. Mientras no se confirme, el guardia lo busca: si está, confirma
 * y le entrega el premio; si no está, queda ausente y se sortea otra vez (pedido del Product Owner,
 * 4 de diciembre).
 */
function Ganadora({
  ambiente,
  ganador,
  quedan,
  ocupado,
  alConfirmar,
  alRepetir,
}: Readonly<{
  ambiente: string;
  ganador: Resultado;
  quedan: number;
  ocupado: boolean;
  alConfirmar: () => void;
  alRepetir: () => void;
}>) {
  return (
    <Stack gap="sm">
      <Stack gap={4} align="center" ta="center" role="status" aria-live="polite">
        <Group gap={6} c="dimmed">
          <IconTicket size={18} />
          <Text size="sm" fw={600} tt="uppercase">
            Ticket ganador
          </Text>
        </Group>
        <Text fw={800} fz={64} lh={1} c="yellow.4" aria-label={`Ticket ganador ${ganador.ticket}`}>
          {ganador.ticket}
        </Text>
        <Text fw={700} size="lg">
          {ganador.nombre} {ganador.apellido}
        </Text>
        <Text size="sm" c="dimmed">
          {formatearDocumento(ganador.documento)} · sorteado a las{' '}
          {formatearHora(ganador.realizadoEn)}
        </Text>
        {ganador.confirmadoEn ? (
          <Badge
            color="green"
            variant="light"
            size="lg"
            tt="none"
            mt={4}
            leftSection={<IconCheck size={16} />}
          >
            Premio entregado a las {formatearHora(ganador.confirmadoEn)}
          </Badge>
        ) : (
          <Text size="xs" c="dimmed">
            Compara el nombre con la cédula antes de entregar el premio.
          </Text>
        )}
      </Stack>

      {!ganador.confirmadoEn && (
        <Stack gap="xs">
          <Button
            color="green"
            size="md"
            leftSection={<IconCheck size={18} />}
            disabled={ocupado}
            onClick={alConfirmar}
            aria-label={`Confirmar al ganador de ${ambiente}`}
          >
            Está: confirmar y entregar
          </Button>
          <Button
            variant="light"
            color="orange"
            size="md"
            leftSection={<IconRefresh size={18} />}
            disabled={ocupado || quedan === 0}
            onClick={alRepetir}
            aria-label={`Sortear de nuevo el premio de ${ambiente}`}
          >
            {quedan === 0 ? 'No quedan tickets para sortear' : 'No está: sortear de nuevo'}
          </Button>
        </Stack>
      )}

      {ganador.ausentes.length > 0 && (
        <Stack gap={2} aria-label={`No estaban en el sorteo de ${ambiente}`}>
          {ganador.ausentes.map((ausente) => (
            <Group key={ausente.ticket} gap={6} c="dimmed" wrap="nowrap">
              <IconUserOff size={14} aria-hidden />
              <Text size="xs">
                Ticket {ausente.ticket} · {ausente.nombre} {ausente.apellido}: no estaba
              </Text>
            </Group>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

// HU-37: el guardia sortea el premio de cada ambiente. El ganador lo elige el servidor; mientras
// tanto, una pantalla completa hace la cuenta regresiva y gira el número, para proyectarlo en el local.
// Si el ganador no está, se sortea de nuevo con el mismo espectáculo.
export function Sorteo({ inicial }: Readonly<{ inicial: PantallaSorteo }>) {
  const router = useRouter();
  const preguntar = useConfirmar();
  const [rodando, setRodando] = useState<number | null>(null);
  const [resultados, setResultados] = useState<Record<number, Resultado>>({});
  const [error, setError] = useState<string | null>(null);
  const [espectaculo, setEspectaculo] = useState<{
    ambiente: string;
    participantes: number;
    fase: FaseSorteo;
  } | null>(null);
  const cerrarEspectaculo = useCallback(() => setEspectaculo(null), []);

  if (!inicial.noche) {
    return (
      <Stack gap="md">
        <EncabezadoPagina icono={IconTrophy} titulo="Sorteo" />
        <SinNocheAbierta />
      </Stack>
    );
  }

  /** Cuenta regresiva y giro mientras el servidor elige; después, el ganador en grande. */
  async function revelar(
    ambienteId: number,
    nombre: string,
    pedido: Promise<Respuesta<Ganador>>,
    siNoSeSabe: string,
  ) {
    // Los que participan: al refrescar, el ganador ya no cuenta entre los que pueden ganar.
    const participantes = inicial.participantes;
    const mostrar = (fase: FaseSorteo) => setEspectaculo({ ambiente: nombre, participantes, fase });
    setError(null);
    setRodando(ambienteId);
    for (const valor of [3, 2, 1]) {
      mostrar({ tipo: 'cuenta', valor });
      await esperar(700);
    }
    const tope = Math.max(9, inicial.ultimoTicket);
    for (const pausa of PAUSAS_DEL_GIRO) {
      mostrar({ tipo: 'giro', valor: numeroDelGiro(tope) });
      await esperar(pausa);
    }
    const respuesta = await pedido;
    setRodando(null);
    if (!respuesta.ok) {
      setEspectaculo(null);
      setError(respuesta.incierto ? `${respuesta.error} ${siNoSeSabe}` : respuesta.error);
      return;
    }
    setResultados((anteriores) => ({ ...anteriores, [ambienteId]: respuesta.datos }));
    mostrar({ tipo: 'ganador', ganador: respuesta.datos });
    router.refresh();
  }

  async function sortear(ambienteId: number, nombre: string) {
    // Un toque accidental no debe revelar al ganador antes de tiempo.
    const confirmado = await preguntar({
      mensaje: `¿Sortear el premio de ${nombre} entre ${plural(inicial.participantes, 'ticket', 'tickets')}?`,
      aceptar: 'Sortear',
    });
    if (!confirmado) return;
    await revelar(
      ambienteId,
      nombre,
      enviarJson<Ganador>('/api/puerta/sorteo', { ambienteId }),
      'Volver a sortear es seguro: si ya salió un ganador, se muestra el mismo.',
    );
  }

  async function repetir(ambienteId: number, nombre: string, ganador: Resultado) {
    const confirmado = await preguntar({
      mensaje: `¿${ganador.nombre} ${ganador.apellido} (ticket ${ganador.ticket}) no está? Queda ausente y el premio de ${nombre} se sortea de nuevo entre ${plural(inicial.participantes, 'ticket', 'tickets')}.`,
      aceptar: 'Sortear de nuevo',
    });
    if (!confirmado) return;
    await revelar(
      ambienteId,
      nombre,
      enviarJson<Ganador>('/api/puerta/sorteo/repetir', {
        ambienteId,
        intento: ganador.intento,
      }),
      'Reintentar es seguro: si ya salió otro ganador, se muestra el mismo.',
    );
  }

  async function confirmar(ambienteId: number, nombre: string, ganador: Resultado) {
    const confirmado = await preguntar({
      mensaje: `¿${ganador.nombre} ${ganador.apellido} (ticket ${ganador.ticket}) está y recibe ${ganador.premio}? Después el premio de ${nombre} ya no se sortea de nuevo.`,
      aceptar: 'Confirmar',
    });
    if (!confirmado) return;
    setError(null);
    setRodando(ambienteId);
    const respuesta = await enviarJson<Resultado>('/api/puerta/sorteo/confirmar', {
      ambienteId,
      intento: ganador.intento,
    });
    setRodando(null);
    if (!respuesta.ok) {
      setError(
        respuesta.incierto
          ? `${respuesta.error} Confirmar de nuevo es seguro: queda una sola vez.`
          : respuesta.error,
      );
      return;
    }
    setResultados((anteriores) => ({ ...anteriores, [ambienteId]: respuesta.datos }));
    router.refresh();
  }

  return (
    <Stack gap="md" maw={900}>
      <EncabezadoPagina
        icono={IconTrophy}
        titulo="Sorteo"
        descripcion={`${tituloDeFecha(inicial.noche)} · un ganador por ambiente entre los tickets de la noche`}
      >
        <Badge size="lg" variant="light" tt="none">
          {inicial.participantes === 1
            ? 'Participa 1 ticket'
            : `Participan ${inicial.participantes} tickets`}
        </Badge>
      </EncabezadoPagina>
      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {inicial.ambientes.map((ambiente) => {
          // Lo que respondió el servidor manda hasta que el refresco traiga algo más nuevo.
          const propio = resultados[ambiente.id];
          const ganador =
            propio &&
            (!ambiente.ganador ||
              propio.intento > ambiente.ganador.intento ||
              (propio.intento === ambiente.ganador.intento && !ambiente.ganador.confirmadoEn))
              ? propio
              : ambiente.ganador;
          return (
            <Card key={ambiente.id} withBorder padding="lg">
              <Stack gap="md">
                <Group gap="sm" wrap="nowrap">
                  <ThemeIcon variant="light" color="yellow" size={44} radius="md">
                    <IconTrophy size={24} />
                  </ThemeIcon>
                  <div style={{ minWidth: 0 }}>
                    <Text fw={700} size="lg">
                      {ambiente.nombre}
                    </Text>
                    <Text size="sm" c={ambiente.premio ? undefined : 'dimmed'}>
                      {ganador?.premio ??
                        ambiente.premio ??
                        'Sin premio: la administración lo elige en el calendario'}
                    </Text>
                  </div>
                </Group>
                {rodando === ambiente.id && !espectaculo ? (
                  <Text ta="center" c="dimmed">
                    Guardando…
                  </Text>
                ) : ganador ? (
                  <Ganadora
                    ambiente={ambiente.nombre}
                    ganador={ganador}
                    quedan={inicial.participantes}
                    ocupado={rodando !== null}
                    alConfirmar={() => void confirmar(ambiente.id, ambiente.nombre, ganador)}
                    alRepetir={() => void repetir(ambiente.id, ambiente.nombre, ganador)}
                  />
                ) : rodando === ambiente.id ? (
                  <Text ta="center" c="dimmed">
                    Sorteando…
                  </Text>
                ) : (
                  <Button
                    size="lg"
                    color="yellow"
                    leftSection={<IconConfetti size={20} />}
                    disabled={!ambiente.premio || inicial.participantes === 0 || rodando !== null}
                    onClick={() => void sortear(ambiente.id, ambiente.nombre)}
                    aria-label={`Sortear el premio de ${ambiente.nombre}`}
                  >
                    Sortear
                  </Button>
                )}
              </Stack>
            </Card>
          );
        })}
      </SimpleGrid>
      {espectaculo && (
        <Espectaculo
          ambiente={espectaculo.ambiente}
          participantes={espectaculo.participantes}
          fase={espectaculo.fase}
          alCerrar={cerrarEspectaculo}
        />
      )}
    </Stack>
  );
}
