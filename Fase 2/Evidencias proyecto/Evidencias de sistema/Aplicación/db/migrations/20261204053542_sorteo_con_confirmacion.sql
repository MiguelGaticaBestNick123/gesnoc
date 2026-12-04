-- migrate:up

-- Sorteo con confirmación (pedido del Product Owner, 4 de diciembre de 2026). Hasta ahora el primer
-- ticket que salía ganaba sin vuelta atrás, aunque la persona ya se hubiera ido. Ahora el guardia
-- confirma al ganador si está, o lo marca ausente y se sortea otra vez entre los tickets que quedan.
-- Cada vez que se sortea queda como un intento: la aplicación sigue sin poder borrar ni cambiar la
-- historia de la puerta, y de un intento solo registra cómo terminó.
alter table gesnoc.sorteo
  add column intento smallint not null default 1 constraint sorteo_intento_check
    check (intento > 0),
  add column resultado text constraint sorteo_resultado_check
    check (resultado in ('confirmado', 'ausente')),
  add column resuelto_por integer constraint sorteo_resuelto_por_fkey
    references gesnoc.usuario (id),
  add column resuelto_en timestamptz,
  add constraint sorteo_resolucion_ck check (
    (resultado is null) = (resuelto_por is null) and (resultado is null) = (resuelto_en is null)),
  add constraint sorteo_resolucion_orden_ck check (
    resuelto_en is null or resuelto_en >= realizado_en);

-- Los sorteos anteriores quedan como el primer intento, sin resultado (no se confirmaban).
alter table gesnoc.sorteo alter column intento drop default;

alter table gesnoc.sorteo
  drop constraint sorteo_pkey,
  add constraint sorteo_pkey primary key (fecha, ambiente_id, intento);

-- RN-23: un ambiente tiene un solo ganador vigente por noche; se vuelve a sortear solo cuando el
-- anterior no estaba. Un ticket sigue saliendo una sola vez por noche (sorteo_ganador_uq), así que
-- quien no estaba ya no participa en los sorteos que quedan.
create unique index sorteo_vigente_uq on gesnoc.sorteo (fecha, ambiente_id)
  where resultado is null or resultado = 'confirmado';

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'gesnoc_app') then
    grant update (resultado, resuelto_por, resuelto_en) on gesnoc.sorteo to gesnoc_app;
  end if;
end $$;

comment on table gesnoc.sorteo is
  'Cada vez que se sortea el premio de un ambiente en una noche; se repite si el ganador no está. [RF-32]';
comment on column gesnoc.sorteo.ambiente_id is
  'Ambiente donde se sortea; un ganador vigente por noche y ambiente. [RF-32]';
comment on column gesnoc.sorteo.intento is
  'Vez que se sortea ese premio esa noche: 1, y uno más por cada ganador ausente. [RF-32]';
comment on column gesnoc.sorteo.resultado is
  'Cómo terminó: confirmado (estaba y recibió el premio) o ausente (se sorteó otra vez); nulo mientras se busca al ganador. [RF-32]';
comment on column gesnoc.sorteo.resuelto_por is 'Quién confirmó al ganador o lo marcó ausente. [RF-32]';
comment on column gesnoc.sorteo.resuelto_en is 'Momento en que se confirmó o se marcó ausente. [RF-32]';

-- migrate:down

drop index gesnoc.sorteo_vigente_uq;

-- Sin intentos, solo queda el ganador vigente de cada ambiente.
delete from gesnoc.sorteo where resultado = 'ausente';

alter table gesnoc.sorteo
  drop constraint sorteo_pkey,
  add constraint sorteo_pkey primary key (fecha, ambiente_id);

alter table gesnoc.sorteo
  drop constraint sorteo_resolucion_orden_ck,
  drop constraint sorteo_resolucion_ck,
  drop column resuelto_en,
  drop column resuelto_por,
  drop column resultado,
  drop column intento;

comment on table gesnoc.sorteo is 'Sorteo del premio de un ambiente en una noche. [RF-32]';
comment on column gesnoc.sorteo.ambiente_id is
  'Ambiente donde se sortea; uno por noche y ambiente. [RF-32]';
