import { Badge, VisuallyHidden } from '@mantine/core';
import { IconAlertTriangle, IconBan } from '@tabler/icons-react';
import { plural } from '@/shared/utilidades/texto';

/** Lo que dicen los reportes de un cliente, para leerlo en voz alta: «expulsado, 2 reportes». */
export const avisoDeReportes = (reportes: number, expulsado: boolean) =>
  reportes === 0
    ? ''
    : `${expulsado ? 'expulsado, ' : ''}${plural(reportes, 'reporte', 'reportes')}`;

/**
 * El símbolo de los reportes de un cliente (pedido del Product Owner, 4 de diciembre): amarillo con
 * advertencias, rojo si alguna vez fue expulsado, con cuántos reportes tiene. Sin reportes, nada.
 */
export function MarcaReportes({
  reportes,
  expulsado,
}: Readonly<{ reportes: number; expulsado: boolean }>) {
  if (reportes === 0) return null;
  const Icono = expulsado ? IconBan : IconAlertTriangle;
  const aviso = avisoDeReportes(reportes, expulsado);
  return (
    <Badge
      color={expulsado ? 'red' : 'yellow'}
      variant="light"
      size="md"
      px={6}
      tt="none"
      leftSection={<Icono size={14} stroke={2.2} aria-hidden />}
      title={aviso}
      style={{ flexShrink: 0 }}
    >
      <span aria-hidden>{reportes}</span>
      <VisuallyHidden>{aviso}</VisuallyHidden>
    </Badge>
  );
}
