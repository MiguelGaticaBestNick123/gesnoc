import { beforeEach, describe, expect, it } from 'vitest';
import * as detalles from '@/modules/noche/servicios/detalles';
import { datosEntrada } from '@/modules/porteria/esquemas';
import { elegirGanador } from '@/modules/porteria/ganador';
import { registrar } from '@/modules/porteria/servicios/puerta';
import {
  confirmar,
  pantallaSorteo,
  sortear,
  sortearDeNuevo,
} from '@/modules/porteria/servicios/sorteo';
import { NoAutorizado } from '@/shared/errores';
import { administracion, conBaseVacia, consultar } from './apoyo';
import { fecha, prepararNoche, total, type Local } from './noche-abierta';

conBaseVacia();

let local: Local;
beforeEach(async () => {
  local = await prepararNoche();
});

const guardia = () => local.persona('guardia');
const primero = () => 0;

const entrar = (documento: string, forma: 'efectivo' | 'tarjeta' | 'pendiente' | 'gratis') =>
  registrar(
    guardia(),
    datosEntrada.parse({
      tipoDocumento: 'rut',
      documento,
      nombre: 'Cliente',
      apellido: documento.slice(0, 4),
      forma,
      monto: forma === 'gratis' ? 0 : 5000,
    }),
  );

describe('elegir el ganador', () => {
  it('usa la fuente de azar sobre los tickets que participan', () => {
    expect(elegirGanador([3, 5, 9], () => 2)).toBe(9);
    expect(() => elegirGanador([], () => 0)).toThrow('No hay tickets para sortear');
  });
});

describe('HU-37 sorteo del premio de cada ambiente (RN-23)', () => {
  it('participan solo los tickets de la noche y queda el premio, el ganador y el responsable', async () => {
    await entrar('15678234-3', 'efectivo');
    await entrar('19876543-0', 'gratis');
    await entrar('17654321-3', 'pendiente');
    expect((await pantallaSorteo(guardia())).participantes).toBe(2);

    const ganador = await sortear(guardia(), local.salon, () => 1);
    expect(ganador).toMatchObject({
      ticket: 2,
      premio: '1 × Botella de ron añejo',
      documento: '17654321-3',
      repetido: false,
    });
    const pantalla = await pantallaSorteo(guardia());
    expect(pantalla.participantes).toBe(1);
    expect(pantalla.ambientes.find((a) => a.id === local.salon)?.ganador?.ticket).toBe(2);
  });

  it('un reintento devuelve el mismo ganador: no se sortea dos veces', async () => {
    await entrar('15678234-3', 'efectivo');
    await entrar('17654321-3', 'tarjeta');
    const inicial = await sortear(guardia(), local.salon, primero);
    const segundo = await sortear(guardia(), local.salon, () => 1);
    expect(segundo).toMatchObject({ ticket: inicial.ticket, repetido: true });
    expect(await total('sorteo')).toBe(1);
  });

  it('un ticket no gana dos veces: el otro ambiente sortea entre los que quedan', async () => {
    await entrar('15678234-3', 'efectivo');
    await entrar('17654321-3', 'tarjeta');
    expect((await sortear(guardia(), local.salon, primero)).ticket).toBe(1);
    expect((await sortear(guardia(), local.terraza, primero)).ticket).toBe(2);
  });

  it('dos guardias que sortean a la vez el mismo ambiente ven el mismo ganador', async () => {
    for (const rut of ['15678234-3', '17654321-3', '18234567-9', '20123456-5']) {
      await entrar(rut, 'efectivo');
    }
    const resultados = await Promise.all([
      sortear(guardia(), local.salon),
      sortear(local.persona('admin'), local.salon),
    ]);
    expect(new Set(resultados.map((r) => r.ticket)).size).toBe(1);
    expect(resultados.filter((r) => r.repetido)).toHaveLength(1);
  });

  it('sin tickets o sin premio no hay sorteo', async () => {
    await expect(sortear(guardia(), local.salon)).rejects.toThrow('No hay tickets para sortear');
    await entrar('15678234-3', 'efectivo');
    await detalles.elegirPremio(administracion, { fecha, ambienteId: local.terraza, items: [] });
    await expect(sortear(guardia(), local.terraza)).rejects.toThrow(
      'Este ambiente no tiene premio',
    );
  });

  it('después de sortear, el premio de ese ambiente ya no cambia', async () => {
    await entrar('15678234-3', 'efectivo');
    await sortear(guardia(), local.salon, primero);
    await expect(
      detalles.elegirPremio(administracion, { fecha, ambienteId: local.salon, items: [] }),
    ).rejects.toThrow('Ese ambiente ya sorteó su premio esta noche');
    // La página de la noche muestra el ticket ganador en vez de ofrecer cambiar el premio.
    expect((await detalles.detalleDeNoche(administracion, fecha))!.sorteos).toEqual([
      { ambienteId: local.salon, ticket: 1 },
    ]);
  });

  it('solo el guardia y la administración sortean', async () => {
    await entrar('15678234-3', 'efectivo');
    await expect(sortear(local.persona('garzon'), local.salon)).rejects.toThrow(NoAutorizado);
    await expect(pantallaSorteo(local.persona('barra'))).rejects.toThrow(NoAutorizado);
    const { intento } = await sortear(guardia(), local.salon, primero);
    await expect(confirmar(local.persona('garzon'), local.salon, intento)).rejects.toThrow(
      NoAutorizado,
    );
    await expect(sortearDeNuevo(local.persona('barra'), local.salon, intento)).rejects.toThrow(
      NoAutorizado,
    );
  });
});

describe('HU-37 si el ganador no está, se sortea de nuevo (pedido del 4 de diciembre)', () => {
  beforeEach(async () => {
    for (const rut of ['15678234-3', '17654321-3', '18234567-9']) await entrar(rut, 'efectivo');
  });

  it('el ausente queda registrado y el mismo premio sale entre los que quedan', async () => {
    const primerGanador = await sortear(guardia(), local.salon, primero);
    expect(primerGanador).toMatchObject({
      intento: 1,
      ticket: 1,
      confirmadoEn: null,
      ausentes: [],
    });

    const otro = await sortearDeNuevo(guardia(), local.salon, 1, primero);
    expect(otro).toMatchObject({
      intento: 2,
      ticket: 2,
      premio: '1 × Botella de ron añejo',
      repetido: false,
      ausentes: [{ ticket: 1, nombre: 'Cliente', apellido: '1567' }],
    });
    // El ausente ya no participa: ni en este premio ni en el de la Terraza.
    const pantalla = await pantallaSorteo(guardia());
    expect(pantalla.participantes).toBe(1);
    expect(pantalla.ambientes.find((a) => a.id === local.salon)?.ganador?.ticket).toBe(2);
    expect((await sortear(guardia(), local.terraza, primero)).ticket).toBe(3);

    // Cada intento queda con quién lo sorteó y cómo terminó; la historia no se borra.
    const intentos = await consultar<
      { intento: number; ticket: number; resultado: string | null; resuelto_por: number | null }[]
    >`
      select intento, ticket_ganador as ticket, resultado, resuelto_por from gesnoc.sorteo
      where ambiente_id = ${local.salon} order by intento`;
    expect(intentos).toEqual([
      { intento: 1, ticket: 1, resultado: 'ausente', resuelto_por: guardia().id },
      { intento: 2, ticket: 2, resultado: null, resuelto_por: null },
    ]);
    // La página de la noche muestra al ganador vigente.
    expect((await detalles.detalleDeNoche(administracion, fecha))!.sorteos).toContainEqual({
      ambienteId: local.salon,
      ticket: 2,
    });
  });

  it('confirmado, el premio ya no se sortea de nuevo; confirmar otra vez devuelve lo mismo', async () => {
    await sortear(guardia(), local.salon, primero);
    const confirmado = await confirmar(guardia(), local.salon, 1);
    expect(confirmado).toMatchObject({ intento: 1, ticket: 1, confirmadoEn: expect.any(String) });
    expect(await confirmar(local.persona('admin'), local.salon, 1)).toEqual(confirmado);
    await expect(sortearDeNuevo(guardia(), local.salon, 1)).rejects.toThrow(
      'El ganador ya se confirmó',
    );
    // Sortear de nuevo el ambiente devuelve al ganador confirmado, sin sacar otro.
    expect(await sortear(guardia(), local.salon)).toMatchObject({ ticket: 1, repetido: true });
    expect(await total('sorteo')).toBe(1);
  });

  it('un reintento de «sortear de nuevo» devuelve al mismo ganador nuevo', async () => {
    await sortear(guardia(), local.salon, primero);
    const otro = await sortearDeNuevo(guardia(), local.salon, 1, primero);
    expect(await sortearDeNuevo(guardia(), local.salon, 1, () => 1)).toMatchObject({
      intento: 2,
      ticket: otro.ticket,
      repetido: true,
    });
    // Ya no se puede confirmar al ausente.
    await expect(confirmar(guardia(), local.salon, 1)).rejects.toThrow('ya quedó ausente');
    await expect(confirmar(guardia(), local.salon, 9)).rejects.toThrow('Ese sorteo no existe');
    expect(await total('sorteo')).toBe(2);
  });

  it('sin tickets que queden, no se marca ausente a nadie', async () => {
    await sortear(guardia(), local.salon, primero);
    await sortearDeNuevo(guardia(), local.salon, 1, primero);
    await sortearDeNuevo(guardia(), local.salon, 2, primero);
    await expect(sortearDeNuevo(guardia(), local.salon, 3, primero)).rejects.toThrow(
      'No quedan tickets para sortear de nuevo',
    );
    const vigente = (await pantallaSorteo(guardia())).ambientes.find(
      (a) => a.id === local.salon,
    )?.ganador;
    expect(vigente).toMatchObject({ intento: 3, ticket: 3, confirmadoEn: null });
    expect(vigente?.ausentes.map((a) => a.ticket)).toEqual([1, 2]);
  });
});
