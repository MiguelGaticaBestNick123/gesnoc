# Informe de pruebas

Al 1 de diciembre de 2026, GesNoc tiene 630 pruebas automáticas, y todas pasan. Ese día se hizo una
auditoría completa: una cuarta noche simulada que intenta romper el sistema, una nueva prueba de
carga y una revisión del código. Encontró tres errores, que quedaron corregidos y con su prueba (al
final de este informe), y se terminaron las dos funciones que faltaban: leer la cédula con la cámara
(HU-31) y ver las promociones en la carta (HU-41).

| Tipo | Cantidad | Qué prueban | Herramienta |
|-|-|-|-|
| Unitarias y de integración | 563, en 56 archivos (32 unitarios y 24 de integración) | La lógica pura (dinero, ruta de cada ítem a su estación, plano de mesas, vigencia de las listas) y los servicios reales contra PostgreSQL 17: reglas del negocio, permisos, transacciones y restricciones de la base | Vitest |
| De extremo a extremo | 67, en 18 archivos | Un navegador automático usa el sistema como el garzón, la barra, la cocina, el guardia y la administración, en una pantalla de teléfono de 360 px | Playwright |

Desde la carpeta [Aplicación](<Aplicación/>): `npm test` (unitarias e integración),
`npm run test:e2e` (extremo a extremo) y `npm run carga` (prueba de carga).

## Objetivos: cómo funciona hoy el local, la meta y el resultado

Las líneas base las entregó el propio local. Los resultados son de la simulación en el local de
demostración, con las pruebas que se describen más abajo.

| Objetivo | Hoy | Meta | Resultado en la simulación |
|-|-|-|-|
| OE1. Atender más rápido y sin errores | De 3 a 5 minutos para que un pedido de la terraza llegue a la barra 1; de 0 a 1 comanda perdida, repetida o en la barra equivocada por noche | Menos de 5 segundos y cero errores | 1,23 s en 95 de cada 100 pedidos, en la prueba de carga con 40 teléfonos; en las cuatro noches, el 100 % de los ítems llegó a su estación y 33 cortes de red no duplicaron nada |
| OE2. Cerrar la caja más rápido | De 30 a 60 minutos | Menos de 10 minutos, con cada diferencia explicada | Lo esperado se calcula solo y coincidió con el cálculo de control en los cuatro cierres; al cierre queda contar el efectivo |
| OE3. Agilizar la puerta | De 30 a 60 segundos por persona | Menos de 15 segundos por cliente habitual | Se busca por el RUT, digitado o leído de la cédula con la cámara, con los datos guardados y los reportes anteriores; 44 ms en el servidor y 402 ingresos sin duplicados |
| OE4. Saber quién hizo qué | En papeles sueltos y en WhatsApp | El 100 % registrado | Cada pedido, pago e ingreso guarda quién lo hizo y a qué hora; se rechazaron las 79 acciones fuera del turno o del rol |

Los tiempos de la caja y de la puerta con el personal real se medirán en la primera noche en el
local, con el panel de indicadores.

## Cuatro noches simuladas

Una prueba de integración (`cuatro-noches.test.ts`) simula cuatro noches completas, de la apertura
al cierre:

| Noche | Qué pasa | Pedidos | Ingresos | Cortes de red | Caja | Acciones fuera de turno rechazadas |
|-|-|-|-|-|-|-|
| Jueves | Noche tranquila, solo en el Salón: lista que paga, invitado del DJ, pedido mixto, anulación, llamado, sorteo y cierre que cuadra | 27 | 25 | 1 | Cuadra exacto | 6 de 6 |
| Viernes | Noche llena en dos ambientes, con dos teléfonos en la puerta a la vez: cortes de red, producto agotado, cambio de precio, pelea y expulsión, cobros simultáneos, cliente que se va sin pagar y diferencia de caja con nota | 306 | 402 | 28 | −$2.000 con nota | 34 de 34 |
| Sábado | 12 personas de turno, ambiente nuevo, mesa retirada y renumerada, cuenta desactivada a mitad de noche, sesión vencida, bloqueo por intentos fallidos y anonimización de quien cumplió 12 meses sin venir | 24 | 60 | 1 | +$1.000 con nota | 28 de 28 |
| Domingo | La noche de los errores: dos aperturas a la vez, dos garzones abriendo la misma mesa, ocho cobros del mismo saldo, cuatro teléfonos registrando a la misma persona, veinte llamados seguidos, dos anulaciones y dos cierres a la vez, textos con inyección de SQL y etiquetas, montos fuera de rango, sesiones falsas, accesos indebidos, un precio absurdo y las promociones en la carta | 34 | 61 | 3 | −$500 con nota | 11 de 11 |

En el domingo, cada carrera deja un solo ganador: una cuenta por mesa, un cobro del saldo, una
entrada y un ticket por persona, un llamado pendiente y una noche cerrada. Los textos hostiles se
guardan y se muestran tal cual, sin ejecutarse, y los datos fuera de rango no pasan los esquemas.

En cada noche se comprueba:

- **OE1:** el 100 % de los ítems llegó a la estación correcta, cada comanda lista avisó solo al
  garzón que tomó el pedido y cada llamado llegó solo a los garzones de su ambiente.
- **OE2:** el esperado de la caja es igual al cálculo de control y la diferencia queda con su nota.
  Ningún pago se registró dos veces ni superó el consumo.
- **OE3:** no hay ingresos duplicados ni tickets repetidos o salteados, y cada sorteo premió un
  ticket de esa noche.
- **OE4:** el 100 % de las acciones fuera del turno o del rol se rechazó.
- **Cierre:** después de cerrar la noche no se registra nada más y el personal pierde su turno.

## Prueba de carga (40 teléfonos)

`npm run carga` corrió el 1 de diciembre contra la compilación de producción y PostgreSQL 17 en
Docker, con 40 dispositivos (16 garzones, 6 tablets de barra, 4 de cocina, 8 teléfonos en la
puerta, 2 de la administración y 4 clientes con la carta) y dos instancias del servidor. Simuló una
noche completa, con 300 pedidos y 400 ingresos, comprimida en 255 segundos (7.344 peticiones, 29 por
segundo): unas cien veces el ritmo de una noche real. Si una conexión se corta, el dispositivo
reintenta como lo hace un teléfono; en esta corrida no hubo cortes.

| Medida | Meta | Mediana | 95 de cada 100 | 99 de cada 100 | Errores |
|-|-|-|-|-|-|
| Enviar un pedido (300) | ≤ 800 ms | 41 ms | **63 ms** | 152 ms | 0 |
| Registrar un pago (143) | ≤ 800 ms | 27 ms | **34 ms** | 36 ms | 0 |
| Registrar un ingreso (400) | ≤ 800 ms | 31 ms | **44 ms** | 59 ms | 0 |
| Pedido nuevo visible en su estación (300) | ≤ 5 s | 0,56 s | **1,78 s** | 1,97 s | — |
| Comanda lista visible para el garzón (390) | ≤ 5 s | 0,35 s | **0,59 s** | 0,61 s | — |

El 17 de noviembre la misma prueba dio 1,23 s hasta la estación: la diferencia es el momento en que
cada pantalla hace su consulta, cada 3 segundos. Lo más lento fue abrir una cuenta: 352 ms en 95 de
cada 100, por las primeras peticiones con el servidor recién iniciado.

**Integridad al terminar:** los 300 pedidos, 143 pagos y 400 ingresos son exactamente los que los
teléfonos recibieron como hechos, sin duplicados; los tickets son únicos y sin saltos, y ninguna
cuenta cobró más que su consumo. Es el tiempo del servidor en una máquina local: en el sistema
publicado se suma la red entre el teléfono, Railway y Supabase.

## Escenarios de evaluación

| Escenario | Estado | Evidencia |
|-|-|-|
| EV-01 Pedidos | Cumplido | Cuatro noches (306 pedidos el viernes, en dos ambientes) y carga |
| EV-02 Caja | Cumplido | Cuatro cierres, tres con diferencia a propósito, y dos cierres a la vez |
| EV-03 Puerta y sorteo | Cumplido | 402 ingresos con dos teléfonos a la vez; sorteo en los dos ambientes |
| EV-04 Turnos | Cumplido | Sábado con 12 personas de turno |
| EV-05 Reintentos | Cumplido | 33 cortes de red sin duplicados; envíos colgados que se cortan a los 15 s; extremo a extremo |
| EV-06 Permisos | Cumplido | Acciones fuera del turno rechazadas; extremo a extremo |
| EV-07 Carga | Cumplido | Prueba de carga con 40 teléfonos |
| EV-08 Portabilidad | Cumplido | La misma imagen de Docker corre en local y en Railway; desde el 19 de noviembre la integración continua también la construye |
| EV-09 Uso y compatibilidad | Parcial | Probado en Chrome de Android y de escritorio; falta Safari en iPhone y una medición de usabilidad con personas reales |
| EV-10 Carta y llamados | Cumplido | 10 mesas, llamado repetido, veinte llamados seguidos, intervalo de 60 s, código regenerado y promociones de la noche (HU-41); extremo a extremo |
| EV-11 Seguridad en la puerta | Cumplido | Invitados, reportes y permisos; desde el 1 de diciembre, la cámara lee el RUN de la cédula (HU-31) |

## Accesibilidad y diseño

Un recorrido de 13 pantallas, en teléfono (360 px) y en escritorio, se revisó con axe-core según las
pautas WCAG 2.2 nivel AA: sin fallas ni desborde horizontal. Los botones y campos miden al menos
44 px, para usarlos con el dedo.

## Errores encontrados al final y su prueba nueva

| Error | Causa | Lo que lo detecta ahora |
|-|-|-|
| La publicación en Railway falló durante un día | La imagen de Docker dejaba fuera la carpeta de pruebas, y una de ellas la necesitaba para revisar los tipos. En la integración continua la carpeta estaba, así que pasaba | La integración continua construye la misma imagen de Docker que se publica |
| En el teléfono, arrastrar una mesa con el dedo desplazaba la página | `touch-action` no rige dentro del SVG del plano | Una prueba de extremo a extremo arrastra con eventos táctiles reales de Chrome |
| Un pedido con un precio absurdo, pero válido (99 unidades de $100.000.000), dejaba la cuenta en $9.900 millones: más de lo que cabe en un entero de la base, así que el mapa, el cobro, el arqueo y el cierre de toda la noche fallaban | Ninguna regla limitaba el total de una cuenta, aunque sí cada precio y cada pago | Ninguna cuenta pasa de $100.000.000, el mismo tope de un precio o un pago; el pedido que lo supera se rechaza con un mensaje. Lo prueba el domingo de la simulación |
| Con mala señal, un envío (pedido, cobro, búsqueda en la puerta) podía quedar colgado sin terminar ni fallar, y su botón quedaba esperando para siempre | Las consultas en vivo tenían un límite de 8 s, pero los envíos no | Pasados 15 s, el envío se corta y cuenta como un corte de red; reintentar es seguro por la clave de envío. Prueba unitaria con una red que nunca responde |
| Al cambiar de ambiente o de estación, una consulta en vivo de la pantalla anterior que llegaba tarde podía mostrar sus datos hasta la siguiente consulta | La respuesta no se comparaba con la pantalla vigente | La respuesta de otra dirección se descarta |

