'use client';

import { ActionIcon, Box, Group, Text } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import {
  IconMaximize,
  IconMinimize,
  IconZoomIn,
  IconZoomOut,
  IconZoomReset,
} from '@tabler/icons-react';
import { useEffect, useId, useRef, useState } from 'react';
import { escalaParaAjustar, ladoDeToque, MARGEN, sillasDe, type Mesa } from './geometria';

export type EstadoDibujo = 'libre' | 'ocupada' | 'lista' | 'neutra' | 'invalida';

export interface MesaDibujada extends Mesa {
  /** Nombre accesible, por ejemplo «Mesa 4, libre»: lo leen el lector de pantalla y las pruebas. */
  etiqueta: string;
  estado: EstadoDibujo;
  /** Algo de esta mesa espera más de 10 minutos en una estación. */
  atrasada?: boolean;
  /** HU-40: el cliente llamó al garzón desde la carta y espera que lo atiendan. */
  llamando?: boolean;
}

/** El llamado de la mesa: naranja, como el aviso que le llega al garzón. */
const LLAMADO = '#fd7e14';
/** Lo que espera más de 10 minutos: ámbar, como en la leyenda. */
const ESPERA = '#f59f0b';
// La mesa que llama late y suelta un anillo que se expande, como una onda; quien pidió reducir el
// movimiento ve el brillo fijo, sin la onda.
const ANIMACIONES = `
  .mesa-llamando { animation: mesa-latido 1.2s ease-in-out infinite; }
  .mesa-onda { transform-box: fill-box; transform-origin: center; animation: mesa-onda 1.6s ease-out infinite; }
  @keyframes mesa-latido { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
  @keyframes mesa-onda { 0% { transform: scale(1); opacity: 0.9; } 100% { transform: scale(1.45); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .mesa-llamando { animation: none; }
    .mesa-onda { display: none; }
  }
`;

interface Colores {
  /** La cubierta de la mesa: degradado de `claro` (arriba) a `mesa` (abajo). */
  mesa: string;
  claro: string;
  borde: string;
  silla: string;
  texto: string;
  brillo: string | null;
}

const colores: Record<EstadoDibujo, Colores> = {
  libre: {
    mesa: '#232337',
    claro: '#30304a',
    borde: '#46466a',
    silla: '#2a2a42',
    texto: '#d6d6e6',
    brillo: null,
  },
  ocupada: {
    mesa: '#2a1f66',
    claro: '#3f2e94',
    borde: '#8462ff',
    silla: '#33287a',
    texto: '#ffffff',
    brillo: '#8462ff',
  },
  lista: {
    mesa: '#12382a',
    claro: '#1b553d',
    borde: '#2fbf71',
    silla: '#184733',
    texto: '#ffffff',
    brillo: '#2fbf71',
  },
  neutra: {
    mesa: '#26263c',
    claro: '#34344f',
    borde: '#5a5a80',
    silla: '#2e2e48',
    texto: '#e2e2ee',
    brillo: null,
  },
  invalida: {
    mesa: '#3b1c25',
    claro: '#52262f',
    borde: '#fa5252',
    silla: '#4b2431',
    texto: '#ffffff',
    brillo: '#fa5252',
  },
};

const ESTADOS = Object.keys(colores) as EstadoDibujo[];

export interface Edicion {
  alMover: (id: number, posX: number, posY: number) => void;
  alRedimensionar: (id: number, ancho: number, alto: number) => void;
}

interface PropsPlano {
  ancho: number;
  alto: number;
  mesas: MesaDibujada[];
  escala: number;
  seleccionada?: number | null;
  alElegir?: (id: number) => void;
  edicion?: Edicion;
}

interface Arrastre {
  id: number;
  tipo: 'mover' | 'tamano';
  x: number;
  y: number;
  inicial: Mesa;
  movio: boolean;
  /** Dónde va la mesa que se mueve, sin ajustar a la grilla: se guarda al soltarla. */
  ultimo?: { posX: number; posY: number };
}

const entre = (valor: number, minimo: number, maximo: number) =>
  Math.min(Math.max(valor, minimo), Math.max(minimo, maximo));

/** Más de 3 px de movimiento ya es arrastrar; menos es un toque para elegir la mesa. */
const UMBRAL_PX = 3;

/** Dibujo del plano de un ambiente con sus mesas. Escala con el espacio y no pierde nitidez. */
export function PlanoMesas({
  ancho,
  alto,
  mesas,
  escala,
  seleccionada = null,
  alElegir,
  edicion,
}: Readonly<PropsPlano>) {
  const prefijo = useId().replaceAll(':', '');
  const arrastre = useRef<Arrastre | null>(null);
  const plano = useRef<SVGSVGElement>(null);
  // La mesa que se arrastra sigue al dedo o al mouse sin saltos; recién al soltarla se ajusta a la
  // grilla. Con el salto de 10 en 10 durante el arrastre, la mesa parecía vibrar.
  const [enVivo, setEnVivo] = useState<{ id: number; posX: number; posY: number } | null>(null);
  const editable = edicion !== undefined;
  const toque = ladoDeToque(escala);
  const radioTirador = Math.max(12, toque / 2);

  // En el teléfono, el navegador toma el deslizamiento del dedo como un desplazamiento de la página
  // y corta el arrastre (pointercancel): `touch-action` no rige dentro del SVG. Si el toque empezó
  // sobre una mesa (pointerdown llega antes que touchstart), se cancela el desplazamiento de ese
  // toque; sobre el piso vacío, la página se desplaza como siempre. React escucha los toques como
  // pasivos, por eso se registran aquí.
  useEffect(() => {
    const svg = plano.current;
    if (!svg || !editable) return;
    const frenar = (evento: TouchEvent) => {
      if (arrastre.current) evento.preventDefault();
    };
    svg.addEventListener('touchstart', frenar, { passive: false });
    svg.addEventListener('touchmove', frenar, { passive: false });
    return () => {
      svg.removeEventListener('touchstart', frenar);
      svg.removeEventListener('touchmove', frenar);
    };
  }, [editable]);

  const empezar = (evento: React.PointerEvent, mesa: Mesa, tipo: Arrastre['tipo']) => {
    if (!edicion || evento.button !== 0) return;
    evento.stopPropagation();
    (evento.currentTarget as Element).setPointerCapture(evento.pointerId);
    arrastre.current = {
      id: mesa.id,
      tipo,
      x: evento.clientX,
      y: evento.clientY,
      inicial: mesa,
      movio: false,
    };
  };

  const mover = (evento: React.PointerEvent) => {
    const actual = arrastre.current;
    if (!actual || !edicion) return;
    const dx = evento.clientX - actual.x;
    const dy = evento.clientY - actual.y;
    if (!actual.movio && Math.hypot(dx, dy) < UMBRAL_PX) return;
    actual.movio = true;
    const { inicial } = actual;
    if (actual.tipo === 'mover') {
      const posX = entre(inicial.posX + dx / escala, 0, ancho - inicial.ancho);
      const posY = entre(inicial.posY + dy / escala, 0, alto - inicial.alto);
      actual.ultimo = { posX, posY };
      setEnVivo({ id: inicial.id, posX, posY });
      return;
    }
    // El tirador está en la esquina de la mesa girada: el movimiento se lleva a sus ejes.
    const angulo = (-inicial.rotacion * Math.PI) / 180;
    const localX = (dx * Math.cos(angulo) - dy * Math.sin(angulo)) / escala;
    const localY = (dx * Math.sin(angulo) + dy * Math.cos(angulo)) / escala;
    edicion.alRedimensionar(inicial.id, inicial.ancho + localX, inicial.alto + localY);
  };

  const terminar = (evento: React.PointerEvent) => {
    const actual = arrastre.current;
    arrastre.current = null;
    if (!actual) return;
    (evento.currentTarget as Element).releasePointerCapture?.(evento.pointerId);
    // Al soltarla, la mesa queda donde se dejó, ajustada a la grilla por el editor.
    if (actual.ultimo) edicion?.alMover(actual.id, actual.ultimo.posX, actual.ultimo.posY);
    setEnVivo(null);
    if (!actual.movio && actual.tipo === 'mover') alElegir?.(actual.id);
  };

  const ancho2 = ancho + 2 * MARGEN;
  const alto2 = alto + 2 * MARGEN;

  return (
    <svg
      ref={plano}
      // En píxeles enteros: con una fracción de más, el marco mostraba una barra de desplazamiento que
      // a su vez cambiaba el espacio disponible.
      width={Math.floor(ancho2 * escala)}
      height={Math.floor(alto2 * escala)}
      viewBox={`${-MARGEN} ${-MARGEN} ${ancho2} ${alto2}`}
      style={{ display: 'block', fontFamily: 'var(--fuente-gesnoc), system-ui, sans-serif' }}
      role="group"
      aria-label="Plano de mesas"
    >
      <defs>
        {/* Piso: un punteado tenue, como un plano de arquitecto, y un resplandor al centro. */}
        <pattern id={`${prefijo}-puntos`} width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r="1.3" fill="#2b2b45" />
        </pattern>
        <radialGradient id={`${prefijo}-piso`} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#1a1a2c" />
          <stop offset="100%" stopColor="#10101b" />
        </radialGradient>
        {/* Relieve: una luz de arriba que se apaga hacia abajo, sobre mesas y sillas. */}
        <linearGradient id={`${prefijo}-relieve`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        {ESTADOS.map((estado) => (
          <linearGradient
            key={estado}
            id={`${prefijo}-cubierta-${estado}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor={colores[estado].claro} />
            <stop offset="100%" stopColor={colores[estado].mesa} />
          </linearGradient>
        ))}
        <filter id={`${prefijo}-sombra`} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#000" floodOpacity="0.6" />
        </filter>
        <filter id={`${prefijo}-brillo`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <style>{ANIMACIONES}</style>
      </defs>

      {/* Piso y muros del ambiente: un muro grueso con un filo de luz por dentro. */}
      <rect x={0} y={0} width={ancho} height={alto} rx={16} fill={`url(#${prefijo}-piso)`} />
      <rect x={0} y={0} width={ancho} height={alto} rx={16} fill={`url(#${prefijo}-puntos)`} />
      <rect
        x={-5}
        y={-5}
        width={ancho + 10}
        height={alto + 10}
        rx={20}
        fill="none"
        stroke="#2a2a40"
        strokeWidth={10}
      />
      <rect
        x={-10}
        y={-10}
        width={ancho + 20}
        height={alto + 20}
        rx={24}
        fill="none"
        stroke="#3a3a58"
        strokeWidth={1.5}
      />
      <rect
        x={1}
        y={1}
        width={ancho - 2}
        height={alto - 2}
        rx={15}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={0.05}
        strokeWidth={1.5}
      />

      {mesas.map((mesa) => {
        const color = colores[mesa.estado];
        const elegida = mesa.id === seleccionada;
        const redonda = mesa.forma === 'redonda';
        const borde = elegida ? '#d8ceff' : color.borde;
        const tamanoNumero = Math.min(38, Math.max(15, Math.min(mesa.ancho, mesa.alto) * 0.46));
        const ladoX = Math.max(mesa.ancho + 44, toque);
        const ladoY = Math.max(mesa.alto + 44, toque);
        const lugar = enVivo?.id === mesa.id ? enVivo : mesa;
        const cuerpo = (props: React.SVGProps<SVGElement>, inset = 0) =>
          redonda ? (
            <circle r={mesa.ancho / 2 - inset} {...(props as React.SVGProps<SVGCircleElement>)} />
          ) : (
            <rect
              x={-mesa.ancho / 2 + inset}
              y={-mesa.alto / 2 + inset}
              width={mesa.ancho - 2 * inset}
              height={mesa.alto - 2 * inset}
              rx={Math.max(4, 11 - inset)}
              {...(props as React.SVGProps<SVGRectElement>)}
            />
          );

        return (
          <g
            key={mesa.id}
            transform={`translate(${lugar.posX + mesa.ancho / 2} ${lugar.posY + mesa.alto / 2}) rotate(${mesa.rotacion})`}
            role="button"
            tabIndex={0}
            aria-label={mesa.etiqueta}
            aria-pressed={edicion ? elegida : undefined}
            style={{
              cursor: edicion ? 'grab' : 'pointer',
              touchAction: edicion ? 'none' : 'auto',
              outline: 'none',
            }}
            onClick={edicion ? undefined : () => alElegir?.(mesa.id)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                alElegir?.(mesa.id);
              }
            }}
            onPointerDown={(evento) => empezar(evento, mesa, 'mover')}
            onPointerMove={mover}
            onPointerUp={terminar}
            onPointerCancel={terminar}
          >
            {/* Área de toque: al menos 44 px en pantalla aunque la mesa se vea chica (RNF-09). */}
            <rect x={-ladoX / 2} y={-ladoY / 2} width={ladoX} height={ladoY} fill="transparent" />
            {/* Brillo del estado (o de la mesa elegida) por detrás de todo. */}
            {(color.brillo || elegida) &&
              !mesa.llamando &&
              cuerpo({
                fill: 'none',
                stroke: elegida ? '#b39dff' : (color.brillo ?? undefined),
                strokeWidth: elegida ? 14 : 10,
                opacity: elegida ? 0.85 : 0.6,
                filter: `url(#${prefijo}-brillo)`,
              })}
            {/* La mesa que llama late en naranja y suelta una onda: se ve desde lejos. */}
            {mesa.llamando && (
              <>
                <g className="mesa-llamando">
                  {cuerpo({
                    fill: 'none',
                    stroke: LLAMADO,
                    strokeWidth: 12,
                    opacity: 0.85,
                    filter: `url(#${prefijo}-brillo)`,
                  })}
                </g>
                <g className="mesa-onda" style={{ pointerEvents: 'none' }}>
                  {cuerpo({ fill: 'none', stroke: LLAMADO, strokeWidth: 3 })}
                </g>
              </>
            )}
            {/* Sillas y cubierta con sombra hacia abajo: así se despegan del piso. */}
            <g filter={`url(#${prefijo}-sombra)`}>
              {sillasDe(mesa).map((silla, i) => {
                const giro = silla.rotacion
                  ? `rotate(${silla.rotacion} ${silla.x + silla.ancho / 2} ${silla.y + silla.alto / 2})`
                  : undefined;
                return (
                  <g key={i} transform={giro}>
                    <rect
                      x={silla.x}
                      y={silla.y}
                      width={silla.ancho}
                      height={silla.alto}
                      rx={4.5}
                      fill={color.silla}
                      stroke={elegida ? '#d8ceff' : color.borde}
                      strokeOpacity={0.6}
                      strokeWidth={1.5}
                    />
                    <rect
                      x={silla.x + 1}
                      y={silla.y + 1}
                      width={silla.ancho - 2}
                      height={silla.alto - 2}
                      rx={3.5}
                      fill={`url(#${prefijo}-relieve)`}
                    />
                  </g>
                );
              })}
              {cuerpo({
                fill: `url(#${prefijo}-cubierta-${mesa.estado})`,
                stroke: borde,
                strokeWidth: elegida ? 4 : 2.5,
              })}
            </g>
            {/* Filo de luz por dentro del borde y reflejo de arriba: la cubierta se ve con volumen. */}
            {cuerpo({ fill: `url(#${prefijo}-relieve)` }, 2)}
            {cuerpo({ fill: 'none', stroke: '#ffffff', strokeOpacity: 0.09, strokeWidth: 1.5 }, 4)}
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={tamanoNumero}
              fontWeight={700}
              fill={color.texto}
              transform={`rotate(${-mesa.rotacion})`}
              style={{
                pointerEvents: 'none',
                userSelect: 'none',
                fontFamily: 'var(--gn-fuente-cifras)',
              }}
            >
              {mesa.numero}
            </text>
            {mesa.estado === 'lista' && (
              <Insignia
                x={mesa.ancho / 2}
                y={-mesa.alto / 2}
                rotacion={mesa.rotacion}
                color={colores.lista.borde}
              >
                <path
                  d="M -5 0 L -1.5 3.5 L 5 -3.5"
                  fill="none"
                  stroke="#0b1f15"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Insignia>
            )}
            {mesa.llamando && (
              <Insignia
                x={-mesa.ancho / 2}
                y={-mesa.alto / 2}
                rotacion={mesa.rotacion}
                color={LLAMADO}
              >
                <path
                  d="M -4.5 2.5 L 4.5 2.5 L 3.2 0.5 L 3.2 -1.5 A 3.2 3.2 0 0 0 -3.2 -1.5 L -3.2 0.5 Z"
                  fill="#1b1b1b"
                />
                <circle cx={0} cy={4.3} r={1.4} fill="#1b1b1b" />
              </Insignia>
            )}
            {mesa.atrasada && mesa.estado !== 'lista' && (
              <Insignia
                x={mesa.ancho / 2}
                y={-mesa.alto / 2}
                rotacion={mesa.rotacion}
                color={ESPERA}
              >
                <circle r={5.5} fill="none" stroke="#1b1b1b" strokeWidth={1.8} />
                <path
                  d="M 0 -3 L 0 0 L 2.5 1.5"
                  fill="none"
                  stroke="#1b1b1b"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              </Insignia>
            )}
            {edicion && elegida && (
              <g
                // Fuera de la esquina, en diagonal: su área de toque (44 px) no tapa la mesa, que
                // en el teléfono se ve chica y se arrastraría el tirador en vez de la mesa.
                transform={`translate(${mesa.ancho / 2 + radioTirador * 0.75} ${mesa.alto / 2 + radioTirador * 0.75})`}
                role="button"
                aria-label={`Cambiar el tamaño de la mesa ${mesa.numero}`}
                style={{ cursor: 'nwse-resize', touchAction: 'none' }}
                onPointerDown={(evento) => empezar(evento, mesa, 'tamano')}
                onPointerMove={mover}
                onPointerUp={terminar}
                onPointerCancel={terminar}
              >
                <circle r={radioTirador} fill="transparent" />
                <line
                  x1={-radioTirador * 0.75}
                  y1={-radioTirador * 0.75}
                  x2={0}
                  y2={0}
                  stroke="#d8ceff"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
                <circle r={9} fill="#d8ceff" stroke="#141422" strokeWidth={3} />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Círculo pequeño en la esquina de la mesa, siempre derecho aunque la mesa esté girada. */
function Insignia({
  x,
  y,
  rotacion,
  color,
  children,
}: Readonly<{ x: number; y: number; rotacion: number; color: string; children: React.ReactNode }>) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${-rotacion})`} style={{ pointerEvents: 'none' }}>
      <circle r={13} fill="#0d0d17" opacity={0.6} />
      <circle r={11} fill={color} stroke="#0d0d17" strokeWidth={2.5} />
      <circle r={8.5} fill="none" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={1} />
      {children}
    </g>
  );
}

const NIVELES_DE_ZOOM = [1, 1.5, 2, 3];

interface PropsVisor {
  ancho: number;
  alto: number;
  /** Dibuja el plano con la escala que le toca. */
  children: (escala: number) => React.ReactNode;
  /** Se muestra bajo el plano, por ejemplo la leyenda de colores. */
  pie?: React.ReactNode;
}

/**
 * Marco del plano: por defecto lo ajusta al ancho de la pantalla; se puede acercar y desplazar, o
 * abrir a pantalla completa (en el teléfono, ojalá en horizontal).
 */
export function VisorPlano({ ancho, alto, children, pie }: Readonly<PropsVisor>) {
  const { ref, width, height } = useElementSize();
  const [zoom, setZoom] = useState(0);
  const [completa, setCompleta] = useState(false);

  useEffect(() => {
    if (!completa) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Si el navegador entra a pantalla completa de verdad y la persona sale con «atrás» o Esc, se
    // cierra también el modo del plano.
    const alSalir = () => {
      if (!document.fullscreenElement) setCompleta(false);
    };
    document.addEventListener('fullscreenchange', alSalir);
    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener('fullscreenchange', alSalir);
    };
  }, [completa]);

  const alternarCompleta = () => {
    if (completa) {
      screen.orientation?.unlock?.();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      setCompleta(false);
      return;
    }
    setCompleta(true);
    // iPhone no tiene pantalla completa para páginas: ahí basta el modo del plano. En Android, ya a
    // pantalla completa, un plano más ancho que alto se ve mejor con el teléfono horizontal.
    void document.documentElement
      .requestFullscreen?.()
      .then(() => {
        const orientacion = screen.orientation as ScreenOrientation & {
          lock?: (orientacion: string) => Promise<void>;
        };
        if (ancho > alto) return orientacion.lock?.('landscape');
      })
      .catch(() => {});
  };

  const base = escalaParaAjustar(
    { ancho, alto },
    { ancho: width, alto: completa ? height : undefined },
  );
  const escala = base * (NIVELES_DE_ZOOM[zoom] ?? 1);
  const vertical = height > width;

  const controles = (
    <Group gap={6} wrap="nowrap">
      <Control
        etiqueta="Alejar"
        disabled={zoom === 0}
        onClick={() => setZoom((z) => Math.max(0, z - 1))}
      >
        <IconZoomOut size={20} />
      </Control>
      <Control
        etiqueta="Acercar"
        disabled={zoom === NIVELES_DE_ZOOM.length - 1}
        onClick={() => setZoom((z) => Math.min(NIVELES_DE_ZOOM.length - 1, z + 1))}
      >
        <IconZoomIn size={20} />
      </Control>
      <Control etiqueta="Ajustar a la pantalla" disabled={zoom === 0} onClick={() => setZoom(0)}>
        <IconZoomReset size={20} />
      </Control>
      <Control
        etiqueta={completa ? 'Salir de pantalla completa' : 'Pantalla completa'}
        onClick={alternarCompleta}
      >
        {completa ? <IconMinimize size={20} /> : <IconMaximize size={20} />}
      </Control>
    </Group>
  );

  return (
    <Box
      style={
        completa
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 300,
              background: 'var(--gn-fondo)',
              display: 'flex',
              flexDirection: 'column',
              padding: 12,
              gap: 8,
            }
          : { display: 'flex', flexDirection: 'column', gap: 8 }
      }
    >
      <Group justify="space-between" wrap="nowrap">
        <Text size="xs" c="dimmed">
          {completa && vertical && ancho > alto
            ? 'Gira el teléfono para verlo más grande'
            : zoom === 0
              ? 'Plano ajustado a la pantalla'
              : `Acercado ×${NIVELES_DE_ZOOM[zoom]}`}
        </Text>
        {controles}
      </Group>
      <Box
        ref={ref}
        style={{
          flex: completa ? 1 : undefined,
          minHeight: 0,
          // Ajustado a la pantalla, el plano cabe entero y no necesita barras; acercado, se desplaza.
          overflow: zoom === 0 ? 'hidden' : 'auto',
          borderRadius: 'var(--mantine-radius-lg)',
          background: 'var(--gn-panel)',
          border: '1px solid var(--gn-borde)',
          boxShadow: 'var(--gn-sombra), inset 0 0 40px rgb(0 0 0 / 0.35)',
        }}
      >
        {width > 0 && (
          <Box style={{ width: 'max-content', margin: '0 auto' }}>{children(escala)}</Box>
        )}
      </Box>
      {pie}
    </Box>
  );
}

function Control({
  etiqueta,
  disabled,
  onClick,
  children,
}: Readonly<{
  etiqueta: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}>) {
  return (
    <ActionIcon
      size={44}
      variant="default"
      aria-label={etiqueta}
      title={etiqueta}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </ActionIcon>
  );
}

/** Leyenda de colores bajo el plano del garzón: cada estado en su píldora, con un punto que brilla. */
export function LeyendaPlano() {
  const items: [string, string][] = [
    ['Libre', '#6c6c92'],
    ['Ocupada', colores.ocupada.borde],
    ['Lista para retirar', colores.lista.borde],
    ['Espera de +10 min', ESPERA],
    ['Llama al garzón', LLAMADO],
  ];
  return (
    <Group gap={6} justify="center">
      {items.map(([texto, color]) => (
        <Group
          key={texto}
          gap={6}
          wrap="nowrap"
          px={10}
          py={4}
          style={{
            borderRadius: 999,
            background: 'var(--gn-superficie)',
            border: '1px solid var(--gn-borde-neutro)',
          }}
        >
          <Box
            w={8}
            h={8}
            style={{ borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }}
          />
          <Text size="xs" c="dimmed">
            {texto}
          </Text>
        </Group>
      ))}
    </Group>
  );
}
