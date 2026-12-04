import { z } from 'zod';
import { fecha } from '@/shared/esquemas';
import {
  MENSAJE_DOCUMENTO,
  normalizarDocumento,
  prefijoDeDocumento,
} from '@/shared/utilidades/rut';
import { FORMAS_DE_ENTRADA } from './formas';
import { TIPOS_DE_REPORTE } from './reportes';

const tipoDocumento = z.enum(['rut', 'extranjero'], 'Elige el tipo de documento');

const nombrePropio = (falta: string) =>
  z.string().trim().min(1, falta).max(60, 'Admite hasta 60 caracteres');

/** HU-30 CA1: el documento se valida y se normaliza antes de buscar (RN-21). */
export const datosBusqueda = z
  .object({ tipoDocumento, documento: z.string().max(40) })
  .transform(({ tipoDocumento: tipo, documento }, contexto) => {
    const normalizado = normalizarDocumento(tipo, documento);
    if (!normalizado) {
      contexto.addIssue({ code: 'custom', message: MENSAJE_DOCUMENTO[tipo] });
      return z.NEVER;
    }
    return { documento: normalizado };
  });

/**
 * Una entrada: el documento, el nombre si la persona es nueva, la forma (EF, RC, PN o gratis) y el
 * monto que mostró el teléfono, para no cobrar un precio que cambió mientras el guardia miraba.
 */
export const datosEntrada = z
  .object({
    tipoDocumento,
    documento: z.string().max(40),
    nombre: nombrePropio('Escribe el nombre').optional(),
    apellido: nombrePropio('Escribe el apellido').optional(),
    forma: z.enum(FORMAS_DE_ENTRADA, 'Elige cómo entra: EF, RC, PN o gratis'),
    monto: z.number().int().min(0),
  })
  .transform(({ tipoDocumento: tipo, documento, ...datos }, contexto) => {
    const normalizado = normalizarDocumento(tipo, documento);
    if (!normalizado) {
      contexto.addIssue({ code: 'custom', message: MENSAJE_DOCUMENTO[tipo] });
      return z.NEVER;
    }
    return {
      ...datos,
      documento: normalizado,
      nombre: datos.nombre ?? null,
      apellido: datos.apellido ?? null,
    };
  });
export type DatosEntrada = z.output<typeof datosEntrada>;

/**
 * HU-35: un reporte de un cliente, por su documento. CA1: el tipo y una descripción (autor, noche y
 * hora los pone el servidor).
 */
export const datosReporte = z
  .object({
    tipoDocumento,
    documento: z.string().max(40),
    tipo: z.enum(TIPOS_DE_REPORTE, 'Elige el tipo de reporte'),
    descripcion: z
      .string()
      .trim()
      .min(2, 'Describe lo que pasó')
      .max(1000, 'La descripción admite hasta 1000 caracteres'),
  })
  .transform(({ tipoDocumento: tipo, documento, ...datos }, contexto) => {
    const normalizado = normalizarDocumento(tipo, documento);
    if (!normalizado) {
      contexto.addIssue({ code: 'custom', message: MENSAJE_DOCUMENTO[tipo] });
      return z.NEVER;
    }
    return { ...datos, documento: normalizado };
  });
export type DatosReporte = z.output<typeof datosReporte>;

/** Buscar clientes por nombre o apellido, por ejemplo cuando el guardia no tiene el documento. */
export const datosBusquedaNombre = z.object({
  texto: z
    .string()
    .trim()
    .min(2, 'Escribe al menos 2 letras del nombre o el apellido')
    .max(60, 'Admite hasta 60 caracteres'),
});

/** Lo que lleva escrito el guardia en el campo del documento, para sugerirle clientes conocidos. */
export const datosSugerencia = z
  .object({ tipoDocumento, texto: z.string().max(40) })
  .transform(({ tipoDocumento: tipo, texto }) => ({
    tipo,
    prefijo: prefijoDeDocumento(tipo, texto),
  }));
export type DatosSugerencia = z.output<typeof datosSugerencia>;

/** Corregir el nombre de la ficha de un cliente (la administración). */
export const datosFicha = z
  .object({
    tipoDocumento,
    documento: z.string().max(40),
    nombre: nombrePropio('Escribe el nombre'),
    apellido: nombrePropio('Escribe el apellido'),
  })
  .transform(({ tipoDocumento: tipo, documento, ...datos }, contexto) => {
    const normalizado = normalizarDocumento(tipo, documento);
    if (!normalizado) {
      contexto.addIssue({ code: 'custom', message: MENSAJE_DOCUMENTO[tipo] });
      return z.NEVER;
    }
    return { ...datos, documento: normalizado };
  });
export type DatosFicha = z.output<typeof datosFicha>;

/** Clientes por noche: la página de noches que sigue a `antesDe` (la primera, sin `antesDe`). */
export const datosNochesDeClientes = z.object({ antesDe: fecha.nullable().default(null) });
export type DatosNochesDeClientes = z.output<typeof datosNochesDeClientes>;

/** Quiénes entraron en una noche. */
export const datosNocheDeClientes = z.object({ fecha });
