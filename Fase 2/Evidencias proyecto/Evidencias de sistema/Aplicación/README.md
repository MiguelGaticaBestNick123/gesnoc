# GesNoc

Gestión nocturna para locales con varios ambientes: turnos del personal, pedidos y su preparación
en barra y cocina, cobros, cierre de caja, control de la puerta, sorteo de cada noche y carta digital
por código QR.

Proyecto APT, Capstone de Ingeniería en Informática, Duoc UC.

## Tecnologías

Next.js 16 (App Router, TypeScript estricto), Mantine 9, Drizzle ORM sobre PostgreSQL 17,
migraciones SQL con dbmate, Vitest y Playwright. Docker Compose para el ambiente local.

## Requisitos

- Node.js 24
- Docker Desktop (para la base de datos local)

## Primeros pasos

```bash
npm install
cp .env.example .env          # completar las claves
docker compose up -d db migrar  # PostgreSQL 17, roles y migraciones
npm run db:semilla            # local de demostración
npm run dev                   # http://localhost:3000
```

Las cuentas de demostración son `admin`, `garzon` (Salón), `garzon2` (Terraza), `barra` (Salón),
`barra2` (Terraza), `cocina`, `guardia`, `sinturno` y `apoyo` (las dos últimas sin turno), todas
`@gesnoc.test`, con la contraseña definida en `CLAVE_DEMO`. Las noches quedan programadas: para que
cada persona opere su rol, la administración debe abrir la noche.

`GET /api/salud` responde `{"estado":"ok"}` cuando la aplicación llega a la base.

## Comandos

| Comando                                                   | Para qué                                                                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                             | Servidor de desarrollo                                                                                                |
| `npm run build`                                           | Build de producción                                                                                                   |
| `npm run local`                                           | Compilar y servir como en producción (más rápido que `dev` en un disco lento; el teléfono entra con la IP del equipo) |
| `npm run lint` / `npm run typecheck`                      | ESLint / tipos de TypeScript                                                                                          |
| `npm run format`                                          | Formatear con Prettier                                                                                                |
| `npm test`                                                | Pruebas unitarias y de integración (usan la base `gesnoc_pruebas`)                                                    |
| `npm run test:unit`                                       | Solo unitarias                                                                                                        |
| `npx vitest run tests/unit/dinero.test.ts -t "decimales"` | Un archivo o una sola prueba                                                                                          |
| `npm run test:e2e`                                        | Playwright (levanta el servidor en :3100 contra `gesnoc_pruebas`)                                                     |
| `npm run carga`                                           | Prueba de carga de una noche: 40 dispositivos contra la compilación de producción (después de `npm run build`)        |
| `npm run db:migrar`                                       | Aplicar migraciones pendientes                                                                                        |
| `npm run db:nueva -- nombre`                              | Crear una migración nueva en `db/migrations/`                                                                         |
| `npm run db:semilla`                                      | Cargar el local de demostración si la base no tiene personal                                                          |
| `npm run db:reiniciar`                                    | Dejar la base local como recién sembrada (borra todo; solo en local)                                                  |
| `npm run personal:local`                                  | Dejar en la base local el personal del local con su rol habitual y desactivar las demás cuentas                       |
| `npm run host:preparar`                                   | Preparar la base del ambiente publicado desde `.env.host` (ver abajo)                                                 |
| `npm run host:migrar`                                     | Aplicar las migraciones nuevas al ambiente publicado                                                                  |
| `npm run host:personal`                                   | El personal del local en el ambiente publicado (cuentas nuevas con la contraseña de `CLAVE_DEMO`)                     |
| `npm run db:esquema`                                      | Regenerar los tipos de Drizzle desde la base migrada                                                                  |

## Base de datos

- Todo el modelo vive en el esquema `gesnoc`. Dos roles: `gesnoc_migrador` (dueño del esquema,
  aplica migraciones) y `gesnoc_app` (la aplicación, solo datos y sin borrar la historia de dinero
  ni de la puerta). Los crea `db/roles.sql`.
- El SQL de `db/migrations/` es la fuente de verdad. Una migración ya fusionada en `main` no se
  edita: cada cambio es una migración nueva.
- `src/shared/db/esquema/` se genera con `npm run db:esquema`; no se edita a mano.
- Las pruebas crean y vacían su propia base, `gesnoc_pruebas`, y se niegan a correr contra un host
  que no sea local. Necesitan `CLAVE_POSTGRES` para crearla la primera vez.

## Acceso y roles

No hay registro público: las cuentas las crea la administración. Al entrar, cada persona llega a la
pantalla del rol que tiene en la noche abierta (RF-04): `/garzon`, `/barra`, `/cocina` o `/guardia`.
Sin turno solo ve su calendario en `/personal` (RN-05) y la administración (`/admin`) accede a todo.
La carta del cliente (`/carta/[token]`) es pública.

Los permisos se deciden en un solo lugar, `src/shared/autorizacion/`: cada servicio llama a `exigir`
y cada página a `exigirVista`. Los menús están en `src/modules/acceso/roles.ts`; las secciones que
aún no se construyen se muestran en construcción. Garzón y barra trabajan en un ambiente; cocina y
guardia, para todo el local: la cocina es una estación sin ambiente que recibe la comida de todos.

## Ambiente publicado

La base es un PostgreSQL 17 administrado (Supabase, solo como servidor de base de datos) y la
aplicación corre como imagen Docker en otro servicio, en la misma región.

1. Crear `.env.host` en esta carpeta (no se sube) con una sola línea: `HOST_URL_ADMIN=` y la cadena de
   conexión del usuario administrador en el pooler en modo sesión.
2. `npm run host:preparar`: genera las claves que falten, crea los roles, aplica las migraciones,
   carga el local de demostración y deja `HOST_DATABASE_URL` en el mismo archivo. No muestra claves.
3. En el servicio de la aplicación, definir `DATABASE_URL` con el valor de `HOST_DATABASE_URL`.
4. Cada vez que haya una migración nueva, `npm run host:migrar` **antes** de subir el código que la
   usa: si no, la versión publicada consultaría columnas que su base todavía no tiene.

## Operación de la noche

Las pantallas de la noche se actualizan solas cada 3 segundos (`src/shared/puertos/tiempo-real.ts`,
ADR-007). Quien trabaja la noche y la administración tienen arriba a la derecha el chat del personal
(`src/modules/chat/`): un canal general y uno por rol, con mensajes de la noche abierta que no se
duplican al reintentar. Garzón, barra, cocina y administración ven el historial de comandas de la
noche, con su hora, su mesa, quién las tomó y en qué va cada una. Pedidos y cuentas se envían por rutas JSON (`src/app/api/`): un 4xx significa que no se
registró nada; ante un corte de red el teléfono reintenta con la misma clave de envío y el servidor
devuelve lo ya registrado (RN-13).

Toda operación de la noche corre dentro de `enLaNoche` (`src/modules/noche/servicios/noches.ts`),
que bloquea la noche en modo compartido y verifica que siga abierta: el cierre de la noche espera a
las operaciones en curso y las que llegan después se rechazan (RN-26).

Barra y cocina ven su cola en `/barra` y `/cocina`, con aviso sonoro al entrar una comanda (se
activa con el primer toque) y la pantalla siempre encendida, que requiere HTTPS.

El cobro (`/garzon/cuenta/[numero]/cobrar`, HU-24 y HU-25) registra cada pago con su clave de envío,
igual que el pedido. Bloquea la cuenta, así que ningún pago supera el saldo (RN-18), y el pago que
lo cubre cierra la cuenta y libera la mesa. La división en partes está en
`src/modules/venta/cobro.ts`: cada parte sale del saldo y de las personas que faltan, y la última
calza exacto. El efectivo queda pendiente hasta que la administración lo confirme (RN-17); cada
garzón lo ve en `/garzon/efectivo`.

La puerta (`/guardia`, HU-30 a HU-33) busca a cada persona por su documento, normalizado con
`src/shared/utilidades/rut.ts` (RN-21), y registra su entrada como EF (efectivo), RC (tarjeta), PN
(pendiente: la paga después a la administración) o gratis. Solo las pagadas reciben ticket, y los
ingresos de la noche se serializan con un bloqueo, así que nadie entra dos veces y los tickets no se
repiten ni saltan (RN-22). Quien viene en una lista o invitado ya trae su nombre. El guardia ve
quién entró, pero no lo recaudado. Cada lista tiene su vigencia: una noche (un cumpleaños), varias
(los bailarines de una temporada) o sin término (los clientes frecuentes). Se administran en
`/admin/listas` y se ven en la página de cada noche en que valen; la entrada guarda con qué lista se
reconoció a la persona, así sacarla después de la lista no borra cómo entró. Los invitados, los
eventos y el premio del sorteo se preparan en la página de cada noche (`/admin/calendario/[fecha]`).
En un teléfono con lector de códigos en el navegador (Chrome de Android), «Escanear cédula» abre la
cámara y lee el RUN del QR de la cédula nueva o del código PDF417 de la antigua (HU-31,
`src/modules/porteria/cedula.ts`); si el teléfono no lo tiene, el botón no aparece y se digita.

La caja (`src/modules/caja/`, HU-26 a HU-29 y HU-12) confirma el efectivo de cada garzón, cierra
cuentas con saldo, calcula el esperado con una sola función (RN-19) y exige una nota si el conteo no
cuadra (RN-20). El cierre de la noche corre en una transacción con la noche bloqueada: si queda
algo pendiente no cambia nada; si no, anonimiza a los clientes sin visitas en 12 meses (RN-25) y
desde ahí la noche no admite operaciones (RN-26).

El plano de mesas es un SVG (`src/modules/local/PlanoMesas.tsx`, ADR-013) que comparten el mapa del
garzón y el editor de la administración (`/admin/mapa`, HU-05). Se ajusta al ancho del teléfono, se
acerca y se abre a pantalla completa. Desde su mapa, el garzón entra a «Ordenar mesas»
(`/garzon/plano`), el mismo editor limitado al ambiente de su turno. Ahí mueve las mesas y les
cambia el número, las sillas, la forma, el tamaño y el giro. Agregar o retirar mesas queda en la
administración, porque cambia los códigos QR impresos. La portada de la administración (`/admin`) muestra las cifras
reales de la noche, al día cada 3 segundos.

La carta de cada mesa (`/carta/[token]`, HU-07 y HU-38 a HU-41) muestra los productos activos, con
buscador, las promociones de la noche abierta (solo las promociones de su nota, nunca la nota libre
del equipo) y permite llamar al garzón. El llamado aparece en todas sus pantallas y en el mapa hasta
que lo atiende. En la puerta, el guardia puede reportar a un cliente (HU-35, RN-30). Su historial
aparece en cada búsqueda, por documento o por nombre (HU-36, RN-25).

La administración tiene dos vistas de la noche:

- «Indicadores» (`/admin/indicadores`): ventas por hora, por garzón y por categoría, tiempos de
  preparación, llamados y entradas.
- «Bitácora» (`/admin/bitacora`): cada evento con su autor y su hora.

Ninguna guarda datos propios: las dos se calculan de lo registrado (ADR-011).

## Pruebas

- `tests/unit/`: la lógica pura (cobro, colas, RUT, ruteo, indicadores…).
- `tests/integracion/`: los servicios reales contra PostgreSQL 17, con una prueba por cada regla que
  citan las historias. `restricciones.test.ts` escribe directo con el rol de la aplicación y
  comprueba que la base rechaza por sí sola lo que viola una regla (RNF-03).
  `cuatro-noches.test.ts` simula cuatro noches completas, de la programación al cierre, con las
  sesiones de cada persona:
  - un jueves tranquilo;
  - un viernes con 300 pedidos y 400 ingresos, cortes de red y una diferencia de caja;
  - un sábado con imprevistos de personal y de configuración;
  - un domingo que intenta romper el sistema: operaciones simultáneas sobre la misma mesa, el mismo
    saldo y la misma persona en la puerta, textos con inyección de SQL, montos fuera de rango,
    accesos indebidos y un precio absurdo.

  Al cerrar cada noche compara lo registrado con un libro de control: los indicadores de OE1 a OE4
  y el arqueo.

- `tests/e2e/`: los recorridos de cada rol en un teléfono de 360 px (RNF-09).
- `npm run carga` (EV-07): 40 dispositivos durante una noche completa contra dos instancias del
  servidor. Mide el p95 de pedidos, pagos e ingresos (RNF-04) y cuánto tarda un cambio en verse en
  otro teléfono (RNF-05).

## Estructura

```
db/migrations/      migraciones SQL (dbmate)
db/seeds/           local de demostración con datos ficticios
src/app/            rutas por rol y la carta pública
src/modules/        un módulo por área: servicios (reglas) y repositorios (SQL)
src/shared/         base de datos, sesión, autorización y utilidades comunes
tests/              unit/, integracion/ (contra PostgreSQL 17) y e2e/ (Playwright)
```

## Forma de trabajo

- Una historia a la vez, en commits pequeños con Conventional Commits en español: `feat: ...`,
  `fix: ...`, `test: ...`.
- Cada push a `main` pasa por la integración continua; si falla, se corrige antes de seguir.
