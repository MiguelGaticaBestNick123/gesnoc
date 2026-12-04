import 'server-only';
import { sql } from 'drizzle-orm';
import { db, type Transaccion } from '@/shared/db/cliente';
import type { TipoDocumento } from '@/shared/utilidades/rut';
import type { TipoReporte } from '../reportes';

/** HU-36 CA1: las noches en que entró, de la más reciente a la más antigua. */
export async function visitasDe(clienteId: number) {
  const filas = await db().execute<{
    fecha: string;
    ticket: number | null;
    medio: string | null;
    registrada_en: string;
  }>(sql`
    select fecha::text as fecha, ticket, medio_pago as medio, registrada_en::text as registrada_en
    from gesnoc.entrada
    where cliente_id = ${clienteId}
    order by fecha desc`);
  return filas.map((f) => ({
    fecha: f.fecha,
    ticket: f.ticket,
    medio: f.medio,
    registradaEn: f.registrada_en,
  }));
}

/** HU-36 CA1: los reportes del cliente, del más reciente al más antiguo, con quién los hizo. */
export async function reportesDe(clienteId: number) {
  const filas = await db().execute<{
    numero: number;
    fecha: string;
    tipo: TipoReporte;
    descripcion: string;
    autor: string;
    registrado_en: string;
  }>(sql`
    select r.numero, r.fecha::text as fecha, r.tipo, r.descripcion, u.nombre as autor,
           r.registrado_en::text as registrado_en
    from gesnoc.reporte r
    join gesnoc.usuario u on u.id = r.registrado_por
    where r.cliente_id = ${clienteId}
    order by r.registrado_en desc, r.numero desc`);
  return filas.map((f) => ({
    numero: f.numero,
    fecha: f.fecha,
    tipo: f.tipo,
    descripcion: f.descripcion,
    autor: f.autor,
    registradoEn: f.registrado_en,
  }));
}

/**
 * Bloquea al cliente hasta el fin de la transacción: dos reportes simultáneos del mismo cliente no
 * toman el mismo número (el correlativo es por cliente, RN-30).
 */
export async function bloquearCliente(tx: Transaccion, clienteId: number) {
  await tx.execute(sql`select id from gesnoc.cliente where id = ${clienteId} for update`);
}

/** HU-35 CA1 (RN-30): el reporte con autor, noche y hora; la base exige los tres. */
export async function insertarReporte(
  tx: Transaccion,
  datos: {
    clienteId: number;
    fecha: string;
    tipo: TipoReporte;
    descripcion: string;
    registradoPor: number;
  },
) {
  const [fila] = await tx.execute<{ numero: number }>(sql`
    insert into gesnoc.reporte (cliente_id, numero, fecha, tipo, descripcion, registrado_por)
    select ${datos.clienteId}, coalesce(max(numero), 0) + 1, ${datos.fecha}, ${datos.tipo},
           ${datos.descripcion}, ${datos.registradoPor}
    from gesnoc.reporte where cliente_id = ${datos.clienteId}
    returning numero`);
  return fila!.numero;
}

/** «contiene el texto», con los comodines de LIKE (% y _) tomados como letras. */
const patron = (texto: string) => `%${texto.replace(/[!%_]/g, '!$&')}%`;

// Nombre y apellido en minúsculas y sin tildes, para buscar como lo escribe el guardia.
const nombreSinTildes = sql`translate(lower(c.nombre || ' ' || c.apellido),
  'áéíóúüñ', 'aeiouun')`;

type FilaFicha = {
  documento: string;
  nombre: string;
  apellido: string;
  visitas: number;
  reportes: number;
  expulsado: boolean;
  ultima_visita: string | null;
};

// La ficha de un cliente en una lista: sus visitas, sus reportes y si alguna vez fue expulsado.
const columnasDeFicha = sql`c.documento, c.nombre, c.apellido,
  (select count(*)::int from gesnoc.entrada e where e.cliente_id = c.id) as visitas,
  (select count(*)::int from gesnoc.reporte r where r.cliente_id = c.id) as reportes,
  exists (select 1 from gesnoc.reporte r
          where r.cliente_id = c.id and r.tipo = 'expulsion') as expulsado,
  (select max(e.fecha)::text from gesnoc.entrada e where e.cliente_id = c.id) as ultima_visita`;

const aFicha = (f: FilaFicha) => ({
  documento: f.documento,
  nombre: f.nombre,
  apellido: f.apellido,
  visitas: f.visitas,
  reportes: f.reportes,
  expulsado: f.expulsado,
  ultimaVisita: f.ultima_visita,
});

/**
 * Clientes cuyo nombre o apellido contiene el texto (ya normalizado: minúsculas y sin tildes), con
 * sus visitas y reportes. No incluye a los anonimizados (RN-25).
 */
export async function buscarPorNombre(texto: string) {
  const filas = await db().execute<FilaFicha>(sql`
    select ${columnasDeFicha}
    from gesnoc.cliente c
    where c.documento not like 'ANON%'
      and ${nombreSinTildes} like ${patron(texto)} escape '!'
    order by ultima_visita desc nulls last, c.apellido, c.nombre
    limit 20`);
  return filas.map(aFicha);
}

/**
 * Los clientes cuyo documento empieza con lo que lleva escrito el guardia (solo letras y números,
 * sin puntos ni guion), primero los que vinieron hace menos. Un RUT se compara sin el guion, así
 * que también calza si ya escribió el dígito verificador. `adentro`: si ya entró en la noche
 * abierta. No incluye a los anonimizados (RN-25).
 */
export async function sugerirPorDocumento(
  tipo: TipoDocumento,
  prefijo: string,
  noche: string | null,
) {
  const filas = await db().execute<FilaFicha & { adentro: boolean }>(sql`
    select ${columnasDeFicha},
           exists (select 1 from gesnoc.entrada e
                   where e.cliente_id = c.id and e.fecha = ${noche}) as adentro
    from gesnoc.cliente c
    where c.documento not like 'ANON%'
      and ${
        tipo === 'rut'
          ? sql`c.documento like '%-%' and replace(c.documento, '-', '') like ${`${prefijo}%`}`
          : sql`c.documento not like '%-%' and c.documento like ${`${prefijo}%`}`
      }
    order by ultima_visita desc nulls last, visitas desc, c.documento
    limit 6`);
  return filas.map((f) => ({ ...aFicha(f), adentro: f.adentro }));
}

/**
 * Las noches que se abrieron, de la más reciente a la más antigua, con cuántas personas entraron y
 * cuántos reportes se hicieron en cada una. `antesDe`: para seguir con las anteriores a esa fecha.
 */
export async function nochesConIngresos(antesDe: string | null, limite: number) {
  const filas = await db().execute<{
    fecha: string;
    abierta: boolean;
    personas: number;
    reportes: number;
  }>(sql`
    select n.fecha::text as fecha, n.cerrada_en is null as abierta,
           (select count(*)::int from gesnoc.entrada e where e.fecha = n.fecha) as personas,
           (select count(*)::int from gesnoc.reporte r where r.fecha = n.fecha) as reportes
    from gesnoc.noche n
    where n.abierta_en is not null ${antesDe ? sql`and n.fecha < ${antesDe}` : sql``}
    order by n.fecha desc
    limit ${limite}`);
  return filas.map((f) => ({
    fecha: f.fecha,
    abierta: f.abierta,
    personas: f.personas,
    reportes: f.reportes,
  }));
}

/** Corrige el nombre de una ficha; una anonimizada no se toca (RN-25). */
export async function corregirNombre(documento: string, nombre: string, apellido: string) {
  const filas = await db().execute<{ documento: string }>(sql`
    update gesnoc.cliente set nombre = ${nombre}, apellido = ${apellido}
    where documento = ${documento} and documento not like 'ANON%'
    returning documento`);
  return filas.length > 0;
}
