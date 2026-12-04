// Local de demostración, con personas y datos ficticios. Las contraseñas no están acá: se reciben
// como parámetro. Deja las noches programadas, sin abrir, para recorrer el flujo completo desde la
// administración.
import { randomBytes } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { hashearClave } from '../../src/shared/sesion/clave.ts';

const personas = [
  { clave: 'admin', nombre: 'Carla Muñoz', admin: true },
  { clave: 'garzon', nombre: 'Diego Soto' },
  { clave: 'garzon2', nombre: 'Paula Vera' },
  { clave: 'barra', nombre: 'Tomás Reyes' },
  { clave: 'barra2', nombre: 'Matías Fuentes' },
  { clave: 'cocina', nombre: 'Inés Castro' },
  { clave: 'guardia', nombre: 'Bruno Pérez' },
  { clave: 'sinturno', nombre: 'Lucía Díaz' },
  { clave: 'apoyo', nombre: 'Rocío Paredes' },
];

export const correoDe = (clave: string) => `${clave}@gesnoc.test`;

type Forma = 'rectangular' | 'redonda';
type Mesa = [numero: number, forma: Forma, x: number, y: number, ancho: number, alto: number];

const ambientes: { nombre: string; ancho: number; alto: number; mesas: Mesa[] }[] = [
  {
    nombre: 'Salón',
    ancho: 900,
    alto: 440,
    mesas: [
      [1, 'rectangular', 40, 40, 110, 80],
      [2, 'rectangular', 200, 40, 110, 80],
      [3, 'rectangular', 360, 40, 110, 80],
      [4, 'rectangular', 520, 40, 110, 80],
      [5, 'rectangular', 680, 40, 110, 80],
      [6, 'rectangular', 40, 180, 180, 90],
      [7, 'redonda', 300, 170, 110, 110],
      [8, 'rectangular', 480, 180, 150, 90],
      [9, 'rectangular', 700, 180, 110, 80],
      [10, 'rectangular', 40, 320, 110, 80],
      [11, 'rectangular', 260, 320, 180, 80],
      [12, 'rectangular', 620, 320, 110, 80],
    ],
  },
  {
    nombre: 'Terraza',
    ancho: 900,
    alto: 300,
    mesas: [
      [1, 'redonda', 60, 50, 100, 100],
      [2, 'redonda', 260, 50, 100, 100],
      [3, 'redonda', 460, 50, 100, 100],
    ],
  },
];

/**
 * Dónde se prepara cada categoría (RN-10), como trabaja un local con dos barras. La coctelería (los
 * tragos que llevan jugo, pulpa, menta u otras hierbas, o varios licores medidos) va siempre a la
 * barra principal, la del Salón, que tiene al barman de coctelería. Los tragos simples (un destilado
 * con bebida, tónica, energética o leche, y los shots), las cervezas, las bebidas, los vinos y las
 * botellas los sirve la barra del ambiente de la cuenta, y la comida, la cocina. Así lo corrigió el
 * Product Owner: el 3 de diciembre un trago de la Terraza le llegaba a la barra 2, que no prepara
 * coctelería; el 4, las botellas y luego los tragos simples (un ron con bebida) llegaban al Salón.
 */
type Destino = 'principal' | 'ambiente' | 'cocina';

/** Carta del local de demostración, armada a partir de la carta real de un local de salsa. */
const catalogo: {
  categoria: string;
  destino: Destino;
  productos: [nombre: string, precio: number][];
}[] = [
  {
    categoria: 'Cervezas',
    destino: 'ambiente',
    productos: [
      ['Schop', 3500],
      ['Cerveza en botella', 4000],
      ['Corona 330 cc', 4000],
      ['Heineken 330 cc', 4000],
      ['Kunstmann Torobayo 500 cc', 5000],
      ['Kunstmann Miel 500 cc', 4500],
      ['Dolbek Maqui 500 cc', 5000],
      ['Cusqueña 620 cc', 4500],
      ['Chelada', 5000],
      ['Michelada', 5000],
    ],
  },
  {
    categoria: 'Coctelería',
    destino: 'principal',
    productos: [
      ['Mojito', 6500],
      ['Pisco sour', 5500],
      ['Mango sour', 4500],
      ['Whisky sour', 6000],
      ['Amaretto sour', 5000],
      ['Mojito de manzana', 5000],
      ['Mojito Jäger', 6000],
      ['Caipiriña', 6000],
      ['Caipiroska', 6000],
      ['Cosmopolitan', 6000],
      ['Laguna azul', 6000],
      ['Ruso blanco', 6500],
      ['Ruso negro', 6500],
      ['Vodka naranja', 5500],
      ['Piña colada', 5000],
      ['Margarita', 6500],
      ['Tequila sunrise', 6500],
      ['Negroni', 6500],
      ['Martini', 6000],
      ['Tom Collins', 6000],
      ['Tropical gin', 8500],
      ['Aperol spritz', 7500],
      ['Mango spritz', 6000],
      ['Manhattan', 6000],
      ['Godfather', 6500],
      ['Clavo oxidado', 10000],
      ['Kir royal', 4000],
      ['Primavera', 4000],
      ['Vaina', 4000],
      ['Campari con naranja', 7000],
    ],
  },
  {
    categoria: 'Tragos',
    destino: 'ambiente',
    productos: [
      ['Piscola', 6000],
      ['Ron con bebida', 6000],
      ['Ron añejo con bebida', 7000],
      ['Whisky 6 años con bebida', 6500],
      ['Whisky 12 años con bebida', 10000],
      ["Jack Daniel's con bebida", 10000],
      ['Vodka con bebida', 6500],
      ['Fernet con bebida', 6000],
      ['Gin tonic', 7500],
      ['Jäger con Red Bull', 8500],
      ['Jägermeister (2 shots)', 6000],
      ['Tequila al crudo (3 shots)', 6500],
      ['Baileys', 9000],
      ['Kahlúa con leche', 8500],
    ],
  },
  {
    categoria: 'Vinos y espumantes',
    destino: 'ambiente',
    productos: [
      ['Copa de vino', 4500],
      ['Late harvest', 8000],
      ['Vino varietal 750 cc', 9000],
      ['Vino reserva 750 cc', 14000],
      ['Espumante 375 cc', 8000],
      ['Espumante reserva 750 cc', 22000],
    ],
  },
  {
    categoria: 'Bebidas',
    destino: 'ambiente',
    productos: [
      ['Bebida', 2500],
      ['Agua mineral', 2000],
      ['Jugo de maracuyá', 3000],
      ['Jugo natural', 4500],
      ['Jugo de naranja', 5500],
      ['Limonada', 4500],
      ['Limonada menta jengibre', 5000],
      ['Smoothie', 4500],
      ['Red Bull', 4000],
      ['Monster', 4000],
    ],
  },
  {
    categoria: 'Botellas',
    destino: 'ambiente',
    productos: [
      ['Botella de pisco 35°', 28000],
      ['Botella de ron añejo', 32000],
      ['Botella de vodka', 30000],
      ['Botella de espumante', 25000],
      ['Botella de pisco 40° y 4 bebidas', 36000],
      ['Botella de Absolut y 4 bebidas', 55000],
      ['Botella de gin y 4 bebidas', 40000],
      ['Botella de Bacardi y 4 bebidas', 40000],
      ['Botella de aguardiente y 4 bebidas', 35000],
      ['Botella de Jägermeister y 4 bebidas', 50000],
      ['Botella de whisky 6 años y 4 bebidas', 50000],
      ['Botella de tequila y limón', 55000],
      ['Botella premium 12 años, bebidas y picoteo', 70000],
    ],
  },
  {
    categoria: 'Comida',
    destino: 'cocina',
    productos: [
      ['Papas fritas', 6500],
      ['Tabla mixta', 14900],
      ['Tabla tradicional', 25000],
      ['Tabla de picoteo', 20000],
      ['Ceviche de salmón', 15000],
      ['Empanadas de queso (2)', 3500],
      ['Empanadas de queso y choclo (2)', 4000],
      ['Empanadas de queso y champiñón (2)', 4500],
      ['Empanadas de pino (2)', 7000],
      ['Empanadas de queso y machas (2)', 6500],
      ['Empanadas de queso y camarón (2)', 8500],
      ['Caldillo de mariscos', 4000],
      ['Papas con vienesas', 5000],
      ['Porción de maní', 2000],
    ],
  },
];

export function hoyEnChile(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}

function sumarDias(fecha: string, dias: number): string {
  const resultado = new Date(`${fecha}T00:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

async function crearAmbiente(tx: TransactionSql, ambiente: (typeof ambientes)[number]) {
  const [fila] = await tx<{ id: number }[]>`
    insert into gesnoc.ambiente (nombre, plano_ancho, plano_alto)
    values (${ambiente.nombre}, ${ambiente.ancho}, ${ambiente.alto}) returning id`;
  for (const [numero, forma, x, y, ancho, alto] of ambiente.mesas) {
    await tx`
      insert into gesnoc.mesa (ambiente_id, numero, forma, pos_x, pos_y, ancho, alto, token_qr)
      values (${fila!.id}, ${numero}, ${forma}, ${x}, ${y}, ${ancho}, ${alto},
              ${randomBytes(16).toString('base64url')})`;
  }
  return fila!.id;
}

// La barra es de un ambiente; la cocina, de todo el local (sin ambiente).
async function crearEstacion(
  tx: TransactionSql,
  ambiente: number | null,
  nombre: string,
  tipo: 'barra' | 'cocina',
) {
  const [fila] = await tx<{ id: number }[]>`
    insert into gesnoc.estacion (ambiente_id, nombre, tipo)
    values (${ambiente}, ${nombre}, ${tipo}) returning id`;
  return fila!.id;
}

async function crearCatalogo(
  tx: TransactionSql,
  estaciones: { principal: number; cocina: number },
) {
  for (const { categoria, destino, productos } of catalogo) {
    const estacion = destino === 'ambiente' ? null : estaciones[destino];
    const regla = estacion ? 'fija' : 'barra_ambiente';
    const [fila] = await tx<{ id: number }[]>`
      insert into gesnoc.categoria (nombre, regla_ruteo, estacion_id)
      values (${categoria}, ${regla}, ${estacion}) returning id`;
    for (const [nombre, precio] of productos) {
      await tx`
        insert into gesnoc.producto (categoria_id, nombre, precio)
        values (${fila!.id}, ${nombre}, ${precio})`;
    }
  }
}

// Una lista con su vigencia (desde y hasta, o sin término) y sus personas.
async function crearLista(
  tx: TransactionSql,
  lista: {
    nombre: string;
    responsable: string;
    gratis: boolean;
    desde: string;
    hasta: string | null;
  },
  personas: [documento: string, nombre: string, apellido: string][],
) {
  const [fila] = await tx<{ id: number }[]>`
    insert into gesnoc.lista (nombre, responsable, gratis, desde, hasta)
    values (${lista.nombre}, ${lista.responsable}, ${lista.gratis}, ${lista.desde}, ${lista.hasta})
    returning id`;
  for (const [documento, nombre, apellido] of personas) {
    await tx`
      insert into gesnoc.integrante (lista_id, documento, nombre, apellido)
      values (${fila!.id}, ${documento}, ${nombre}, ${apellido})`;
  }
}

// Lo que la administración prepara para la noche de demostración: el premio de cada ambiente, los
// eventos, una lista de esa noche que paga (un cumpleaños), una que entra gratis (bailarines) y dos
// invitados. Los RUT son ficticios, con dígito verificador válido.
async function detallarNoche(tx: TransactionSql, fecha: string, ambientes: number[]) {
  const premios = ['Botella de ron añejo', 'Botella de pisco 35°'];
  for (const [i, ambiente] of ambientes.entries()) {
    await tx`
      insert into gesnoc.premio (fecha, ambiente_id, producto_id)
      select ${fecha}, ${ambiente}, id from gesnoc.producto where nombre = ${premios[i]!}`;
  }
  await tx`
    insert into gesnoc.evento (fecha, numero, nombre, hora)
    values (${fecha}, 1, 'Show de baile', '01:00'), (${fecha}, 2, 'Robot de shots', '02:30')`;
  const deEstaNoche = { desde: fecha, hasta: fecha };
  await crearLista(
    tx,
    { nombre: 'Cumpleaños de Camila', responsable: 'Camila Rojas', gratis: false, ...deEstaNoche },
    [
      ['15678234-3', 'Camila', 'Rojas'],
      ['17654321-3', 'Ignacio', 'Bravo'],
      ['18234567-9', 'Fernanda', 'Lagos'],
    ],
  );
  await crearLista(
    tx,
    {
      nombre: 'Bailarines',
      responsable: 'Javiera Soto, coordinadora del show',
      gratis: true,
      ...deEstaNoche,
    },
    [
      ['19876543-0', 'Javiera', 'Soto'],
      ['20123456-5', 'Martina', 'Herrera'],
    ],
  );
  const invitados: [string, string, string, string][] = [
    ['16543210-K', 'Felipe', 'Araya', 'DJ de la noche'],
    ['21345678-4', 'Marcela', 'Pinto', 'Administración'],
  ];
  for (const [documento, nombre, apellido, invitadoPor] of invitados) {
    await tx`
      insert into gesnoc.invitacion (fecha, documento, nombre, apellido, invitado_por, gratis)
      values (${fecha}, ${documento}, ${nombre}, ${apellido}, ${invitadoPor}, true)`;
  }
}

async function crearPersona(tx: TransactionSql, persona: (typeof personas)[number], hash: string) {
  const [fila] = await tx<{ id: number }[]>`
    insert into gesnoc.usuario (nombre, correo, clave_hash, es_administrador)
    values (${persona.nombre}, ${correoDe(persona.clave)}, ${hash}, ${persona.admin ?? false})
    returning id`;
  return fila!.id;
}

/**
 * Vacía todas las tablas: el vaciado se propaga por las claves foráneas. Las listas no dependen de
 * una noche, así que van aparte. Solo el dueño puede.
 */
export const vaciar = (sql: Sql) => sql`
  truncate gesnoc.usuario, gesnoc.ambiente, gesnoc.noche, gesnoc.cliente, gesnoc.lista
  restart identity cascade`;

/** Siembra una base vacía; si ya tiene personal no toca nada y devuelve false. */
export async function sembrar(sql: Sql, clave: string, hoy = hoyEnChile()): Promise<boolean> {
  const [fila] = await sql<{ total: number }[]>`
    select count(*)::int as total from gesnoc.usuario`;
  if (fila!.total > 0) return false;

  const hash = await hashearClave(clave);
  await sql.begin(async (tx) => {
    const salon = await crearAmbiente(tx, ambientes[0]!);
    const terraza = await crearAmbiente(tx, ambientes[1]!);
    const principal = await crearEstacion(tx, salon, 'Barra Salón', 'barra');
    await crearEstacion(tx, terraza, 'Barra Terraza', 'barra');
    const cocina = await crearEstacion(tx, null, 'Cocina', 'cocina');
    await crearCatalogo(tx, { principal, cocina });

    const id: Record<string, number> = {};
    for (const persona of personas) id[persona.clave] = await crearPersona(tx, persona, hash);

    const proxima = sumarDias(hoy, 7);
    await tx`
      insert into gesnoc.noche (fecha, nota, precio_entrada)
      values (${hoy}, 'Noche de demostración', 5000),
             (${sumarDias(hoy, 1)}, null, 5000),
             (${proxima}, 'Entrada gratis hasta las 00:00', 7000)`;
    await detallarNoche(tx, hoy, [salon, terraza]);
    // Los clientes frecuentes (conocidos de la administración y habituales) entran gratis todas
    // las noches: una lista sin término, que rige desde la primera noche del historial.
    await crearLista(
      tx,
      {
        nombre: 'Clientes frecuentes',
        responsable: 'Carla Muñoz',
        gratis: true,
        desde: sumarDias(hoy, -14),
        hasta: null,
      },
      [
        ['12765432-8', 'Andrés', 'Valdés'],
        ['14321987-9', 'Paz', 'Cifuentes'],
        ['17890123-0', 'Rodrigo', 'Lillo'],
      ],
    );

    const dotacion = [
      ['garzon', 'garzon', salon],
      ['garzon2', 'garzon', terraza],
      ['barra', 'barman', salon],
      ['barra2', 'barman', terraza],
      ['cocina', 'cocinero', null],
      ['guardia', 'guardia', null],
    ] as const;
    for (const [clavePersona, rol, ambiente] of dotacion) {
      const usuario = id[clavePersona]!;
      await tx`insert into gesnoc.disponibilidad (fecha, usuario_id) values (${hoy}, ${usuario})`;
      await tx`
        insert into gesnoc.asignacion (fecha, usuario_id, rol, ambiente_id)
        values (${hoy}, ${usuario}, ${rol}, ${ambiente})`;
    }
    for (const clavePersona of ['garzon', 'sinturno']) {
      await tx`
        insert into gesnoc.disponibilidad (fecha, usuario_id)
        values (${proxima}, ${id[clavePersona]!})`;
    }

    // Historial: cuatro noches pasadas y cerradas. Con ellas el calendario muestra quién trabajó y
    // la asignación reconoce el rol habitual de cada persona (el rol rota: Paula y Matías cambian).
    const pasadas = [-14, -13, -7, -6].map((dias) => sumarDias(hoy, dias));
    const historial: Record<
      string,
      ['garzon' | 'barman' | 'cocinero' | 'guardia', number | null][]
    > = {
      garzon: pasadas.map(() => ['garzon', salon]),
      garzon2: [
        ['garzon', terraza],
        ['guardia', null],
        ['garzon', terraza],
        ['garzon', terraza],
      ],
      barra: pasadas.map(() => ['barman', salon]),
      barra2: [
        ['barman', terraza],
        ['barman', terraza],
        ['garzon', terraza],
        ['barman', terraza],
      ],
      cocina: pasadas.map(() => ['cocinero', null]),
      guardia: pasadas.map(() => ['guardia', null]),
      sinturno: [
        ['guardia', null],
        ['guardia', null],
        ['garzon', salon],
        ['guardia', null],
      ],
    };
    for (const [i, fecha] of pasadas.entries()) {
      await tx`
        insert into gesnoc.noche (fecha, nota, precio_entrada, abierta_en, cerrada_en)
        values (${fecha}, null, 5000, ${`${fecha} 22:00:00-03`}, ${`${fecha} 22:00:00-03`}::timestamptz + interval '7 hours')`;
      await tx`
        insert into gesnoc.arqueo (fecha, fondo_inicial, efectivo_contado, contado_por)
        values (${fecha}, 50000, 50000, ${id.admin!})`;
      for (const [clavePersona, turnos] of Object.entries(historial)) {
        const [rol, ambiente] = turnos[i]!;
        await tx`
          insert into gesnoc.asignacion (fecha, usuario_id, rol, ambiente_id)
          values (${fecha}, ${id[clavePersona]!}, ${rol}, ${ambiente})`;
      }
    }
  });
  return true;
}
