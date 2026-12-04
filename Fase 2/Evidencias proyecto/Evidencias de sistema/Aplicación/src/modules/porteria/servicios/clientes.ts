import 'server-only';
import { fechaAbierta } from '@/modules/noche/repositorios/noches';
import { enLaNoche } from '@/modules/noche/servicios/noches';
import { exigir, type Actor } from '@/shared/autorizacion';
import { db } from '@/shared/db/cliente';
import { ErrorDeNegocio, traducir } from '@/shared/errores';
import { paraBuscar } from '@/shared/utilidades/buscar';
import { MINIMO_PARA_SUGERIR } from '@/shared/utilidades/rut';
import type { DatosFicha, DatosNochesDeClientes, DatosReporte, DatosSugerencia } from '../esquemas';
import { formaDe } from '../formas';
import * as clientes from '../repositorios/clientes';
import * as puerta from '../repositorios/puerta';

// Los reportes y el historial de los clientes (HU-35 y HU-36). RN-25: los datos de los clientes
// solo los ven el guardia y la administración; RN-30: un reporte no se edita ni se borra (la
// aplicación no tiene cómo: no hay servicio de edición, y la base niega DELETE a `gesnoc_app`).

/**
 * HU-36 CA1: las noches en que entró el cliente y sus reportes, del más reciente al más antiguo.
 * Un documento sin registro devuelve `cliente: null`: nunca pasó por la puerta.
 */
export async function historial(actor: Actor, documento: string) {
  exigir(actor, 'guardia');
  const [cliente, fecha] = await Promise.all([
    puerta.clientePorDocumento(db(), documento),
    fechaAbierta(),
  ]);
  const nocheAbierta = Boolean(fecha);
  if (!cliente) return { documento, cliente: null, visitas: [], reportes: [], nocheAbierta };

  const [visitas, reportes] = await Promise.all([
    clientes.visitasDe(cliente.id),
    clientes.reportesDe(cliente.id),
  ]);
  return {
    documento,
    cliente: { nombre: cliente.nombre, apellido: cliente.apellido },
    visitas: visitas.map(({ medio, ...visita }) => ({ ...visita, forma: formaDe(medio) })),
    reportes,
    nocheAbierta,
  };
}

export type Historial = Awaited<ReturnType<typeof historial>>;

/**
 * HU-35: el guardia (o la administración) reporta a un cliente, por ejemplo «comenzó a buscar
 * pelea». CA1 (RN-30): queda con tipo, descripción, autor, noche y hora. Solo durante una noche
 * abierta, porque el reporte pertenece a una noche, y solo de un cliente que ya pasó por la puerta.
 */
export async function reportar(actor: Actor, datos: DatosReporte) {
  exigir(actor, 'guardia');
  return traducir(
    enLaNoche(async (tx, fecha) => {
      const cliente = await puerta.clientePorDocumento(tx, datos.documento);
      if (!cliente) {
        throw new ErrorDeNegocio(
          'Ese documento no tiene registro: solo se reporta a quien pasó por la puerta',
        );
      }
      await clientes.bloquearCliente(tx, cliente.id);
      const numero = await clientes.insertarReporte(tx, {
        clienteId: cliente.id,
        fecha,
        tipo: datos.tipo,
        descripcion: datos.descripcion,
        registradoPor: actor.id,
      });
      return { numero };
    }),
    { reporte_numero_check: 'El cliente llegó al máximo de reportes que se pueden guardar' },
  );
}

/**
 * Buscar clientes por nombre o apellido, sin importar tildes ni mayúsculas: en la puerta no siempre
 * se tiene el documento a mano. RN-25: solo el guardia y la administración.
 */
export async function buscarClientes(actor: Actor, texto: string) {
  exigir(actor, 'guardia');
  return clientes.buscarPorNombre(paraBuscar(texto));
}

/**
 * Mientras el guardia escribe el documento, los clientes conocidos que empiezan así, con su nombre
 * (pedido del Product Owner, 4 de diciembre): a un cliente habitual se lo elige con un toque en vez
 * de escribir el RUT completo. A lo más 6; RN-25: solo el guardia y la administración.
 */
export async function sugerirClientes(actor: Actor, datos: DatosSugerencia) {
  exigir(actor, 'guardia');
  if (datos.prefijo.length < MINIMO_PARA_SUGERIR) return [];
  // La noche abierta, para marcar a quien ya entró; sin noche, nadie está adentro.
  return clientes.sugerirPorDocumento(datos.tipo, datos.prefijo, (await fechaAbierta()) ?? null);
}

export type Sugerencia = Awaited<ReturnType<typeof sugerirClientes>>[number];

/** Cuántas noches se muestran de una vez en «Clientes por noche». */
export const NOCHES_POR_PAGINA = 10;

/**
 * Los clientes por noche (pedido del Product Owner, 4 de diciembre): las noches que se abrieron, de
 * la más reciente a la más antigua, con cuántas personas entraron y cuántos reportes hubo. De a
 * `NOCHES_POR_PAGINA`; `antesDe` sigue con las anteriores. RN-25: solo el guardia y la administración.
 */
export async function nochesConClientes(actor: Actor, datos: DatosNochesDeClientes) {
  exigir(actor, 'guardia');
  const filas = await clientes.nochesConIngresos(datos.antesDe, NOCHES_POR_PAGINA + 1);
  return { noches: filas.slice(0, NOCHES_POR_PAGINA), hayMas: filas.length > NOCHES_POR_PAGINA };
}

export type NochesConClientes = Awaited<ReturnType<typeof nochesConClientes>>;

/**
 * Quiénes entraron en una noche, abierta o ya cerrada, como los ve la puerta (HU-32): hora, ticket,
 * nombre, documento, forma de entrada y sus reportes. Sin montos.
 */
export async function clientesDeLaNoche(actor: Actor, fecha: string) {
  exigir(actor, 'guardia');
  const ingresos = await puerta.ingresosDe(fecha);
  return ingresos.map(({ medio, ...ingreso }) => ({ ...ingreso, forma: formaDe(medio) }));
}

/**
 * La administración corrige el nombre de una ficha (por ejemplo, un error al escribirlo en la
 * puerta). El documento no cambia: es la identidad del cliente (RN-21).
 */
export async function corregirFicha(actor: Actor, datos: DatosFicha) {
  exigir(actor, 'admin');
  if (!(await clientes.corregirNombre(datos.documento, datos.nombre, datos.apellido))) {
    throw new ErrorDeNegocio('Ese documento no tiene una ficha que se pueda corregir');
  }
  return { corregida: true as const };
}
