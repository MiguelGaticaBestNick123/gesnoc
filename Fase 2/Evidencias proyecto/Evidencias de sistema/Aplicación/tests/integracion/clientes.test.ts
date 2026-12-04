import { beforeEach, describe, expect, it } from 'vitest';
import {
  datosEntrada,
  datosFicha,
  datosNochesDeClientes,
  datosReporte,
  datosSugerencia,
  type DatosReporte,
} from '@/modules/porteria/esquemas';
import {
  buscarClientes,
  clientesDeLaNoche,
  corregirFicha,
  historial,
  nochesConClientes,
  reportar,
  sugerirClientes,
} from '@/modules/porteria/servicios/clientes';
import { buscar, ingresosDeLaNoche, registrar } from '@/modules/porteria/servicios/puerta';
import { NoAutorizado } from '@/shared/errores';
import { administracion, conBaseVacia, consultar } from './apoyo';
import { fecha, prepararNoche, total, type Local } from './noche-abierta';

conBaseVacia();

const RUT = '12345678-5';

const reporte = (tipo: DatosReporte['tipo'], descripcion: string, documento = RUT) =>
  datosReporte.parse({ tipoDocumento: 'rut', documento, tipo, descripcion });

describe('HU-35 y HU-36 con la noche abierta', () => {
  let local: Local;
  const guardia = () => local.persona('guardia');

  beforeEach(async () => {
    local = await prepararNoche();
    await registrar(
      guardia(),
      datosEntrada.parse({
        tipoDocumento: 'rut',
        documento: RUT,
        nombre: 'Iván',
        apellido: 'Mora',
        forma: 'gratis',
        monto: 0,
      }),
    );
  });

  it('HU-35 CA1 (RN-30): el reporte guarda tipo, descripción, autor, noche y hora', async () => {
    expect(await reportar(guardia(), reporte('advertencia', 'Discutió con el barman'))).toEqual({
      numero: 1,
    });
    const [fila] = await consultar<
      { numero: number; fecha: string; tipo: string; descripcion: string; registrado_por: number }[]
    >`select numero, fecha::text as fecha, tipo, descripcion, registrado_por from gesnoc.reporte`;
    expect(fila).toEqual({
      numero: 1,
      fecha,
      tipo: 'advertencia',
      descripcion: 'Discutió con el barman',
      registrado_por: guardia().id,
    });
  });

  it('el número es correlativo por cliente, también con dos reportes a la vez', async () => {
    await Promise.all([
      reportar(guardia(), reporte('observacion', 'Llegó con un grupo grande')),
      reportar(local.persona('admin'), reporte('advertencia', 'Volvió a discutir')),
    ]);
    await reportar(guardia(), reporte('expulsion', 'Comenzó a buscar pelea'));
    const numeros = await consultar<{ numero: number }[]>`
      select numero from gesnoc.reporte order by numero`;
    expect(numeros.map((f) => f.numero)).toEqual([1, 2, 3]);
  });

  it('HU-36 CA1: el historial trae las visitas y los reportes, del más reciente al más antiguo', async () => {
    await reportar(guardia(), reporte('advertencia', 'Primera vez'));
    await reportar(guardia(), reporte('expulsion', 'Segunda vez'));
    const datos = await historial(guardia(), RUT);

    expect(datos.cliente).toEqual({ nombre: 'Iván', apellido: 'Mora' });
    expect(datos.nocheAbierta).toBe(true);
    expect(datos.visitas).toEqual([
      expect.objectContaining({ fecha, ticket: null, forma: 'gratis' }),
    ]);
    expect(datos.reportes.map((r) => [r.numero, r.tipo, r.autor])).toEqual([
      [2, 'expulsion', 'Bruno Pérez'],
      [1, 'advertencia', 'Bruno Pérez'],
    ]);
  });

  it('HU-36 CA2: al buscarlo en la puerta aparece el resumen de sus reportes', async () => {
    expect((await buscar(guardia(), RUT)).cliente?.reportes).toEqual({
      total: 0,
      ultimo: null,
      expulsado: false,
    });
    await reportar(guardia(), reporte('expulsion', 'Comenzó a buscar pelea'));
    await reportar(guardia(), reporte('observacion', 'Pidió hablar con la administración'));

    const resumen = (await buscar(guardia(), RUT)).cliente?.reportes;
    expect(resumen).toMatchObject({ total: 2, expulsado: true });
    expect(resumen?.ultimo).toMatchObject({ tipo: 'observacion', numero: 2 });
  });

  it('un documento sin registro tiene historial vacío y no se puede reportar', async () => {
    const otro = '11111111-1';
    expect(await historial(guardia(), otro)).toMatchObject({ cliente: null, reportes: [] });
    await expect(reportar(guardia(), reporte('advertencia', 'Sin registro', otro))).rejects.toThrow(
      'solo se reporta a quien pasó por la puerta',
    );
    expect(await total('reporte')).toBe(0);
  });

  it('HU-35 CA3 (RN-25): solo el guardia y la administración ven o crean reportes', async () => {
    for (const persona of ['garzon', 'barra', 'cocina']) {
      await expect(historial(local.persona(persona), RUT)).rejects.toThrow(NoAutorizado);
      await expect(
        reportar(local.persona(persona), reporte('advertencia', 'No debería quedar')),
      ).rejects.toThrow(NoAutorizado);
    }
    expect((await historial(administracion, RUT)).cliente).not.toBeNull();
    expect(await total('reporte')).toBe(0);
  });

  it('busca por nombre o apellido sin importar tildes ni mayúsculas, y sin anonimizados', async () => {
    await reportar(guardia(), reporte('expulsion', 'Comenzó a buscar pelea'));
    const encontrados = await buscarClientes(guardia(), 'ivan');
    expect(encontrados).toEqual([
      expect.objectContaining({
        documento: RUT,
        nombre: 'Iván',
        apellido: 'Mora',
        visitas: 1,
        reportes: 1,
        expulsado: true,
        ultimaVisita: fecha,
      }),
    ]);
    expect(await buscarClientes(guardia(), 'MORA')).toHaveLength(1);
    // Los comodines de LIKE se buscan como letras.
    expect(await buscarClientes(guardia(), 'i%')).toEqual([]);
    await consultar`update gesnoc.cliente set documento = 'ANON' || id, nombre = 'Anónimo'`;
    expect(await buscarClientes(guardia(), 'mora')).toEqual([]);
  });

  it('mientras se escribe el documento sugiere a los clientes conocidos que empiezan así', async () => {
    // Una clienta con un RUT que empieza igual pero que nunca entró, y un extranjero.
    await consultar`
      insert into gesnoc.cliente (documento, nombre, apellido)
      values ('12398765-K', 'Ana', 'Lagos'), ('P1234567', 'Lucas', 'Moreira')`;
    const sugerir = (tipoDocumento: 'rut' | 'extranjero', texto: string) =>
      sugerirClientes(guardia(), datosSugerencia.parse({ tipoDocumento, texto }));
    const documentos = async (tipoDocumento: 'rut' | 'extranjero', texto: string) =>
      (await sugerir(tipoDocumento, texto)).map((cliente) => cliente.documento);

    // Con menos de 3 caracteres calzan demasiados: no sugiere nada.
    expect(await sugerir('rut', '12')).toEqual([]);
    // Primero quien vino hace menos; cada uno con su nombre, sus visitas y si ya entró esta noche.
    expect(await sugerir('rut', '12.3')).toEqual([
      expect.objectContaining({ documento: RUT, nombre: 'Iván', visitas: 1, adentro: true }),
      expect.objectContaining({
        documento: '12398765-K',
        nombre: 'Ana',
        visitas: 0,
        adentro: false,
      }),
    ]);
    // Sin puntos ni guion, y también con el dígito verificador ya escrito.
    expect(await documentos('rut', '1234')).toEqual([RUT]);
    expect(await documentos('rut', '12.345.678-5')).toEqual([RUT]);
    expect(await documentos('rut', '123456785')).toEqual([RUT]);
    // Un RUT no sugiere pasaportes, ni un pasaporte sugiere RUT.
    expect(await documentos('extranjero', 'p123')).toEqual(['P1234567']);
    expect(await documentos('extranjero', '1234')).toEqual([]);

    // RN-25: los anonimizados no aparecen, y los datos de los clientes son del guardia y la
    // administración.
    await consultar`update gesnoc.cliente set documento = 'ANON' || id where documento = 'P1234567'`;
    expect(await sugerir('extranjero', 'ANON')).toEqual([]);
    expect(
      await sugerirClientes(
        local.persona('admin'),
        datosSugerencia.parse({ tipoDocumento: 'rut', texto: '1234' }),
      ),
    ).toHaveLength(1);
    await expect(
      sugerirClientes(
        local.persona('garzon'),
        datosSugerencia.parse({ tipoDocumento: 'rut', texto: '1234' }),
      ),
    ).rejects.toThrow(NoAutorizado);
  });

  it('los clientes por noche: cada noche abierta con sus personas y reportes, y quién entró', async () => {
    await reportar(guardia(), reporte('expulsion', 'Comenzó a buscar pelea'));
    await registrar(
      guardia(),
      datosEntrada.parse({
        tipoDocumento: 'rut',
        documento: '9876543-3',
        nombre: 'Ana',
        apellido: 'Lagos',
        forma: 'gratis',
        monto: 0,
      }),
    );
    const noches = (antesDe?: string) =>
      nochesConClientes(guardia(), datosNochesDeClientes.parse({ antesDe }));

    // La semilla deja cuatro noches cerradas y dos planificadas sin abrir, que no aparecen.
    expect(await noches()).toEqual({
      noches: [
        { fecha, abierta: true, personas: 2, reportes: 1 },
        { fecha: '2026-11-01', abierta: false, personas: 0, reportes: 0 },
        { fecha: '2026-10-31', abierta: false, personas: 0, reportes: 0 },
        { fecha: '2026-10-25', abierta: false, personas: 0, reportes: 0 },
        { fecha: '2026-10-24', abierta: false, personas: 0, reportes: 0 },
      ],
      hayMas: false,
    });

    // De a 10 noches: con seis más de septiembre, la segunda página sigue desde la décima.
    await consultar`
      insert into gesnoc.noche (fecha, precio_entrada, abierta_en, cerrada_en)
      select d::date, 0, d + interval '22 hours', d + interval '29 hours'
      from generate_series('2026-09-01'::timestamptz, '2026-09-06'::timestamptz, interval '1 day') d`;
    const primera = await noches();
    expect(primera.noches).toHaveLength(10);
    expect(primera.hayMas).toBe(true);
    expect(await noches(primera.noches.at(-1)!.fecha)).toEqual({
      noches: [{ fecha: '2026-09-01', abierta: false, personas: 0, reportes: 0 }],
      hayMas: false,
    });

    // Quiénes entraron, del más reciente al más antiguo, con sus reportes y sin montos.
    const ingresos = await clientesDeLaNoche(guardia(), fecha);
    expect(ingresos).toEqual([
      expect.objectContaining({ nombre: 'Ana', forma: 'gratis', reportes: 0, expulsado: false }),
      expect.objectContaining({ nombre: 'Iván', forma: 'gratis', reportes: 1, expulsado: true }),
    ]);
    expect(ingresos[0]).not.toHaveProperty('monto');
    expect(await clientesDeLaNoche(guardia(), '2026-10-31')).toEqual([]);
    // La puerta ve las mismas marcas en los ingresos de esta noche.
    expect((await ingresosDeLaNoche(guardia())).ingresos[1]).toMatchObject({
      reportes: 1,
      expulsado: true,
    });

    // RN-25: solo el guardia y la administración.
    expect(await clientesDeLaNoche(local.persona('admin'), fecha)).toHaveLength(2);
    await expect(
      nochesConClientes(local.persona('garzon'), datosNochesDeClientes.parse({})),
    ).rejects.toThrow(NoAutorizado);
    await expect(clientesDeLaNoche(local.persona('barra'), fecha)).rejects.toThrow(NoAutorizado);
  });

  it('la administración corrige el nombre de la ficha; el guardia no', async () => {
    const ficha = datosFicha.parse({
      tipoDocumento: 'rut',
      documento: RUT,
      nombre: 'Iván Andrés',
      apellido: 'Mora',
    });
    await expect(corregirFicha(guardia(), ficha)).rejects.toThrow(NoAutorizado);
    expect(await corregirFicha(local.persona('admin'), ficha)).toEqual({ corregida: true });
    expect((await historial(guardia(), RUT)).cliente).toEqual({
      nombre: 'Iván Andrés',
      apellido: 'Mora',
    });
    await expect(
      corregirFicha(
        local.persona('admin'),
        datosFicha.parse({ ...ficha, documento: '11111111-1', tipoDocumento: 'rut' }),
      ),
    ).rejects.toThrow('no tiene una ficha');
  });

  it('la descripción es obligatoria y tiene un largo máximo', () => {
    expect(() => reporte('advertencia', ' ')).toThrow('Describe lo que pasó');
    expect(() => reporte('advertencia', 'x'.repeat(1001))).toThrow('hasta 1000 caracteres');
    expect(() => reporte('nada' as DatosReporte['tipo'], 'Algo')).toThrow(
      'Elige el tipo de reporte',
    );
  });
});

describe('sin noche abierta', () => {
  beforeEach(async () => {
    await prepararNoche({ abrirNoche: false });
    await consultar`
      insert into gesnoc.cliente (documento, nombre, apellido) values (${RUT}, 'Iván', 'Mora')`;
  });

  it('el historial se consulta, pero un reporte no se registra fuera de una noche', async () => {
    expect(await historial(administracion, RUT)).toMatchObject({
      cliente: { nombre: 'Iván' },
      nocheAbierta: false,
    });
    await expect(
      reportar(administracion, reporte('advertencia', 'Fuera de la noche')),
    ).rejects.toThrow('No hay una noche abierta');
    expect(await total('reporte')).toBe(0);
  });
});
