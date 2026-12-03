// HU-31: el RUN que trae el código de la cédula chilena, leído con la cámara en la puerta. Lógica
// pura: recibe el texto del código y devuelve el RUT normalizado (RN-21), o `null` si no es de una
// cédula o su dígito verificador no cuadra.
//
// - La cédula nueva (desde 2013) trae un QR con una dirección del Registro Civil para verificar el
//   documento: «https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&...».
// - La cédula antigua trae un código PDF417 que empieza con el RUN sin guion: «123456785…».

import { normalizarRut } from '@/shared/utilidades/rut';

/** Los formatos de código que lleva una cédula, para el lector de la cámara. */
export const FORMATOS_DE_CEDULA = ['qr_code', 'pdf417'] as const;

function delQr(texto: string): string | null {
  let direccion: URL;
  try {
    direccion = new URL(texto.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)registrocivil\.cl$/i.test(direccion.hostname)) return null;
  const run = [...direccion.searchParams].find(([nombre]) => nombre.toUpperCase() === 'RUN')?.[1];
  return run ? normalizarRut(run) : null;
}

function delCodigoAntiguo(texto: string): string | null {
  // Los nueve primeros caracteres: el cuerpo del RUN, completado con ceros, y su verificador.
  const inicio = /^\s*(\d{8}[\dkK])/.exec(texto);
  return inicio ? normalizarRut(inicio[1]!) : null;
}

/** El RUT normalizado que trae el código de una cédula chilena, o `null`. */
export function leerCedula(texto: string): string | null {
  if (!texto || texto.length > 2000) return null;
  return /^\s*https?:\/\//i.test(texto) ? delQr(texto) : delCodigoAntiguo(texto);
}
