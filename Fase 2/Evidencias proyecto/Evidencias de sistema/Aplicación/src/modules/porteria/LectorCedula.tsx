'use client';

import { Alert, Box, Button, Modal, Stack, Text } from '@mantine/core';
import { IconCamera, IconId } from '@tabler/icons-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FORMATOS_DE_CEDULA, leerCedula } from './cedula';

// HU-31: leer la cédula con la cámara del teléfono de la puerta. Usa el lector de códigos que trae
// el navegador (BarcodeDetector, disponible en Chrome de Android), así que no agrega dependencias:
// si el teléfono no lo tiene, el botón no aparece y el RUT se digita como siempre.

interface CodigoLeido {
  rawValue: string;
}
interface Detector {
  detect(fuente: HTMLVideoElement): Promise<CodigoLeido[]>;
}
type ConstructorDetector = new (opciones: { formats: string[] }) => Detector;

const detectorDelNavegador = () =>
  (globalThis as { BarcodeDetector?: ConstructorDetector }).BarcodeDetector;

/** Cada cuánto se mira el cuadro de la cámara: rápido para la fila, liviano para el teléfono. */
const INTERVALO_MS = 250;

function Camara({ alLeer }: Readonly<{ alLeer: (rut: string) => void }>) {
  const video = useRef<HTMLVideoElement>(null);
  const avisar = useRef(alLeer);
  const [error, setError] = useState<string | null>(null);
  const [otroCodigo, setOtroCodigo] = useState(false);

  useEffect(() => {
    avisar.current = alLeer;
  }, [alLeer]);

  useEffect(() => {
    const Lector = detectorDelNavegador();
    if (!Lector) return;
    const detector = new Lector({ formats: [...FORMATOS_DE_CEDULA] });
    let activo = true;
    let flujo: MediaStream | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;

    async function mirar() {
      if (!activo || !video.current) return;
      try {
        for (const codigo of await detector.detect(video.current)) {
          const rut = leerCedula(codigo.rawValue);
          if (rut) {
            activo = false;
            avisar.current(rut);
            return;
          }
          setOtroCodigo(true);
        }
      } catch {
        // Un cuadro que todavía no se puede leer: se intenta con el siguiente.
      }
      espera = setTimeout(() => void mirar(), INTERVALO_MS);
    }

    void (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!activo || !video.current) {
          flujo.getTracks().forEach((pista) => pista.stop());
          return;
        }
        video.current.srcObject = flujo;
        // No se espera a que el video parta: si la cámara tarda en dar el primer cuadro, el lector
        // igual sigue mirando, y un cuadro que todavía no se puede leer solo se reintenta.
        video.current.play().catch(() => {});
        void mirar();
      } catch {
        setError(
          'No se pudo abrir la cámara. Revisa que el navegador tenga permiso o digita el RUT.',
        );
      }
    })();

    return () => {
      activo = false;
      clearTimeout(espera);
      flujo?.getTracks().forEach((pista) => pista.stop());
    };
  }, []);

  return (
    <Stack gap="sm">
      {error ? (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      ) : (
        <>
          <Box
            pos="relative"
            style={{
              borderRadius: 12,
              overflow: 'hidden',
              background: '#000',
              aspectRatio: '4 / 3',
            }}
          >
            <video
              ref={video}
              muted
              playsInline
              aria-label="Cámara para leer la cédula"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </Box>
          <Text size="sm" c="dimmed">
            Apunta al código de la parte de atrás de la cédula: el QR en la cédula nueva o el código
            de barras en la antigua.
          </Text>
          {otroCodigo && (
            <Alert color="yellow" variant="light">
              Ese código no es de una cédula chilena.
            </Alert>
          )}
        </>
      )}
    </Stack>
  );
}

/** La capacidad del teléfono no cambia mientras la pantalla está abierta: no hay a qué suscribirse. */
const sinSuscripcion = () => () => {};
const puedeLeerCedula = () =>
  Boolean(detectorDelNavegador()) && Boolean(navigator.mediaDevices?.getUserMedia);

/** El botón de la puerta que abre la cámara y entrega el RUT leído, ya normalizado. */
export function LectorCedula({ alLeer }: Readonly<{ alLeer: (rut: string) => void }>) {
  // Se decide en el navegador: el servidor no sabe qué teléfono tiene el guardia, y responde que no.
  const disponible = useSyncExternalStore(sinSuscripcion, puedeLeerCedula, () => false);
  const [abierto, setAbierto] = useState(false);

  if (!disponible) return null;
  return (
    <>
      <Button
        variant="light"
        size="lg"
        fullWidth
        mih={44}
        leftSection={<IconId size={20} />}
        onClick={() => setAbierto(true)}
      >
        Escanear cédula
      </Button>
      <Modal
        opened={abierto}
        onClose={() => setAbierto(false)}
        title={
          <Text fw={700} component="span">
            <IconCamera size={18} style={{ verticalAlign: -3, marginRight: 6 }} />
            Escanear cédula
          </Text>
        }
      >
        {abierto && (
          <Camara
            alLeer={(rut) => {
              setAbierto(false);
              alLeer(rut);
            }}
          />
        )}
      </Modal>
    </>
  );
}
