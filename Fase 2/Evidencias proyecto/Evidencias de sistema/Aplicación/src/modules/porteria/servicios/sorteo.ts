import 'server-only';
import { randomInt } from 'node:crypto';
import { fechaAbierta } from '@/modules/noche/repositorios/noches';
import { enLaNoche } from '@/modules/noche/servicios/noches';
import { exigir, type Actor } from '@/shared/autorizacion';
import { bloquearCorrelativo, db, type Transaccion } from '@/shared/db/cliente';
import { ErrorDeNegocio, traducir } from '@/shared/errores';
import { elegirGanador, type Azar } from '../ganador';
import * as repositorio from '../repositorios/sorteo';

// HU-37: el sorteo del premio de cada ambiente, entre los tickets de la noche que aún no salen
// (RN-23). El premio es el que la administración eligió del catálogo. Desde el 4 de diciembre (pedido
// del Product Owner) el guardia confirma al ganador si está, o lo marca ausente y se sortea otra vez:
// cada sorteo es un intento, y un ambiente tiene un solo ganador vigente por noche.

/** Cada ambiente con su premio y, si ya sorteó, el ganador; y cuántos tickets participan. */
export async function pantallaSorteo(actor: Actor) {
  exigir(actor, 'guardia');
  const fecha = await fechaAbierta();
  if (!fecha) return { noche: null, participantes: 0, ultimoTicket: 0, ambientes: [] };
  const [ambientes, participantes] = await Promise.all([
    repositorio.ambientesActivos(),
    repositorio.ticketsQueParticipan(db(), fecha),
  ]);
  return {
    noche: fecha,
    participantes: participantes.length,
    ultimoTicket: participantes.at(-1) ?? 0,
    ambientes: await Promise.all(
      ambientes.map(async (ambiente) => ({
        ...ambiente,
        premio: await repositorio.premioEnPalabras(db(), fecha, ambiente.id),
        ganador: (await repositorio.sorteoDe(db(), fecha, ambiente.id)) ?? null,
      })),
    ),
  };
}

export type PantallaSorteo = Awaited<ReturnType<typeof pantallaSorteo>>;

/**
 * Sortea en el servidor, con los sorteos de la noche bloqueados: si el ambiente ya tiene ganador
 * (por ejemplo, un reintento tras un corte), devuelve ese mismo y no saca otro. El azar viene de
 * `crypto.randomInt`; las pruebas pasan una fuente fija.
 */
export async function sortear(actor: Actor, ambienteId: number, azar: Azar = randomInt) {
  exigir(actor, 'guardia');
  return enLaNoche(async (tx, fecha) => {
    await bloquearCorrelativo(tx, 'sorteo', fecha);
    const previo = await repositorio.sorteoDe(tx, fecha, ambienteId);
    if (previo) return { ...previo, repetido: true };

    const premio = await repositorio.premioEnPalabras(tx, fecha, ambienteId);
    if (!premio) {
      throw new ErrorDeNegocio(
        'Este ambiente no tiene premio: la administración lo elige en el calendario',
      );
    }
    return sacarGanador(tx, actor, fecha, ambienteId, premio, azar, 'No hay tickets para sortear');
  });
}

export type Ganador = Awaited<ReturnType<typeof sortear>>;

async function sacarGanador(
  tx: Transaccion,
  actor: Actor,
  fecha: string,
  ambienteId: number,
  premio: string,
  azar: Azar,
  sinTickets: string,
) {
  const tickets = await repositorio.ticketsQueParticipan(tx, fecha);
  if (tickets.length === 0) throw new ErrorDeNegocio(sinTickets);
  const ticket = elegirGanador(tickets, azar);
  await traducir(
    repositorio.insertarSorteo(tx, { fecha, ambienteId, premio, ticket, realizadoPor: actor.id }),
    { '23503': 'Ese ambiente no existe' },
  );
  return { ...(await repositorio.sorteoDe(tx, fecha, ambienteId))!, repetido: false };
}

/** El ganador vigente del intento indicado, o el error que corresponde si ya no lo es. */
async function vigenteDe(tx: Transaccion, fecha: string, ambienteId: number, intento: number) {
  const vigente = await repositorio.sorteoDe(tx, fecha, ambienteId);
  if (vigente?.intento === intento) return vigente;
  if ((await repositorio.resultadoDe(tx, fecha, ambienteId, intento)) === 'ausente') {
    throw new ErrorDeNegocio('Ese ticket ya quedó ausente y el premio se sorteó de nuevo');
  }
  throw new ErrorDeNegocio('Ese sorteo no existe');
}

/**
 * El ganador estaba: el guardia lo confirma (compara el nombre con la cédula) y le entrega el
 * premio. Desde entonces el sorteo de ese ambiente no se repite. Confirmar dos veces (un reintento)
 * devuelve lo mismo.
 */
export async function confirmar(actor: Actor, ambienteId: number, intento: number) {
  exigir(actor, 'guardia');
  return enLaNoche(async (tx, fecha) => {
    await bloquearCorrelativo(tx, 'sorteo', fecha);
    const vigente = await vigenteDe(tx, fecha, ambienteId, intento);
    if (vigente.confirmadoEn) return vigente;
    await repositorio.resolver(tx, {
      fecha,
      ambienteId,
      intento,
      resultado: 'confirmado',
      resueltoPor: actor.id,
    });
    return (await repositorio.sorteoDe(tx, fecha, ambienteId))!;
  });
}

/**
 * El ganador no estaba (o ya se fue): queda ausente y el mismo premio se sortea otra vez entre los
 * tickets que quedan; el ausente ya no participa (RN-23). Va en una sola transacción: si no quedan
 * tickets, nada cambia. Un reintento del mismo intento devuelve el ganador que salió.
 */
export async function sortearDeNuevo(
  actor: Actor,
  ambienteId: number,
  intento: number,
  azar: Azar = randomInt,
) {
  exigir(actor, 'guardia');
  return enLaNoche(async (tx, fecha) => {
    await bloquearCorrelativo(tx, 'sorteo', fecha);
    const actual = await repositorio.sorteoDe(tx, fecha, ambienteId);
    if (actual && actual.intento > intento) return { ...actual, repetido: true };
    const vigente = await vigenteDe(tx, fecha, ambienteId, intento);
    if (vigente.confirmadoEn) {
      throw new ErrorDeNegocio('El ganador ya se confirmó: el sorteo no se repite');
    }
    await repositorio.resolver(tx, {
      fecha,
      ambienteId,
      intento,
      resultado: 'ausente',
      resueltoPor: actor.id,
    });
    return sacarGanador(
      tx,
      actor,
      fecha,
      ambienteId,
      vigente.premio,
      azar,
      'No quedan tickets para sortear de nuevo',
    );
  });
}
