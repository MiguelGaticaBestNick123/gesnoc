import 'server-only';
import { sql } from 'drizzle-orm';
import { db, type Conexion, type Transaccion } from '@/shared/db/cliente';

type ResultadoSorteo = 'confirmado' | 'ausente';

/**
 * El sorteo de un ambiente en la noche: el intento vigente (el que no quedó ausente), con el nombre
 * del ganador para compararlo con su cédula, y los tickets que salieron antes y no estaban. Sin
 * ningún intento devuelve `undefined`.
 */
export async function sorteoDe(conexion: Conexion, fecha: string, ambienteId: number) {
  const filas = await conexion.execute<{
    intento: number;
    premio: string;
    ticket: number;
    realizado_en: string;
    resultado: ResultadoSorteo | null;
    resuelto_en: string | null;
    nombre: string;
    apellido: string;
    documento: string;
  }>(sql`
    select s.intento, s.premio, s.ticket_ganador as ticket, s.realizado_en::text as realizado_en,
           s.resultado, s.resuelto_en::text as resuelto_en, c.nombre, c.apellido, c.documento
    from gesnoc.sorteo s
    join gesnoc.entrada e on e.fecha = s.fecha and e.ticket = s.ticket_ganador
    join gesnoc.cliente c on c.id = e.cliente_id
    where s.fecha = ${fecha} and s.ambiente_id = ${ambienteId}
    order by s.intento`);
  const vigente = filas.find((f) => f.resultado !== 'ausente');
  if (!vigente) return undefined;
  return {
    intento: vigente.intento,
    premio: vigente.premio,
    ticket: vigente.ticket,
    realizadoEn: vigente.realizado_en,
    nombre: vigente.nombre,
    apellido: vigente.apellido,
    documento: vigente.documento,
    /** Cuándo el guardia confirmó que el ganador estaba; `null` mientras lo busca. */
    confirmadoEn: vigente.resultado === 'confirmado' ? vigente.resuelto_en : null,
    ausentes: filas
      .filter((f) => f.resultado === 'ausente')
      .map((f) => ({ ticket: f.ticket, nombre: f.nombre, apellido: f.apellido })),
  };
}

/** Cómo terminó un intento ya sorteado, si terminó: para reconocer un reintento. */
export async function resultadoDe(
  conexion: Conexion,
  fecha: string,
  ambienteId: number,
  intento: number,
): Promise<ResultadoSorteo | null | undefined> {
  const [fila] = await conexion.execute<{ resultado: ResultadoSorteo | null }>(sql`
    select resultado from gesnoc.sorteo
    where fecha = ${fecha} and ambiente_id = ${ambienteId} and intento = ${intento}`);
  return fila ? fila.resultado : undefined;
}

/**
 * Registra cómo terminó un intento: el ganador estaba (`confirmado`) o no (`ausente`). Solo si aún
 * no terminó; devuelve si lo registró.
 */
export async function resolver(
  tx: Transaccion,
  datos: {
    fecha: string;
    ambienteId: number;
    intento: number;
    resultado: ResultadoSorteo;
    resueltoPor: number;
  },
) {
  const filas = await tx.execute<{ intento: number }>(sql`
    update gesnoc.sorteo
    set resultado = ${datos.resultado}, resuelto_por = ${datos.resueltoPor}, resuelto_en = now()
    where fecha = ${datos.fecha} and ambiente_id = ${datos.ambienteId}
      and intento = ${datos.intento} and resultado is null
    returning intento`);
  return filas.length > 0;
}

/**
 * RN-23: participan los tickets de la noche que todavía no salen en un sorteo (ni ganaron ni
 * quedaron ausentes); las entradas gratis no tienen.
 */
export async function ticketsQueParticipan(conexion: Conexion, fecha: string): Promise<number[]> {
  const filas = await conexion.execute<{ ticket: number }>(sql`
    select e.ticket from gesnoc.entrada e
    where e.fecha = ${fecha} and e.ticket is not null
      and not exists (select 1 from gesnoc.sorteo s
                      where s.fecha = e.fecha and s.ticket_ganador = e.ticket)
    order by e.ticket`);
  return filas.map((f) => f.ticket);
}

/** El premio de un ambiente en palabras («1 × Botella de ron añejo»), como queda en el sorteo. */
export async function premioEnPalabras(
  conexion: Conexion,
  fecha: string,
  ambienteId: number,
): Promise<string | null> {
  const filas = await conexion.execute<{ texto: string }>(sql`
    select p.cantidad || ' × ' || pr.nombre as texto
    from gesnoc.premio p join gesnoc.producto pr on pr.id = p.producto_id
    where p.fecha = ${fecha} and p.ambiente_id = ${ambienteId}
    order by pr.nombre`);
  if (filas.length === 0) return null;
  const texto = filas.map((f) => f.texto).join(' + ');
  // sorteo.premio admite hasta 80 caracteres: un premio muy largo se acorta al guardarlo.
  return texto.length <= 80 ? texto : `${texto.slice(0, 79)}…`;
}

/** Un intento nuevo: el siguiente número de ese ambiente y esa noche (el primero es 1). */
export const insertarSorteo = (
  tx: Transaccion,
  datos: {
    fecha: string;
    ambienteId: number;
    premio: string;
    ticket: number;
    realizadoPor: number;
  },
) =>
  tx.execute(sql`
    insert into gesnoc.sorteo (fecha, ambiente_id, intento, premio, ticket_ganador, realizado_por)
    select ${datos.fecha}, ${datos.ambienteId}, coalesce(max(intento), 0) + 1, ${datos.premio},
           ${datos.ticket}, ${datos.realizadoPor}
    from gesnoc.sorteo where fecha = ${datos.fecha} and ambiente_id = ${datos.ambienteId}`);

export async function ambientesActivos() {
  const filas = await db().execute<{ id: number; nombre: string }>(sql`
    select id, nombre from gesnoc.ambiente where activo order by nombre`);
  return filas.map((f) => ({ id: f.id, nombre: f.nombre }));
}
