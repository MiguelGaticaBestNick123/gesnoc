import { expect, test, type Page } from '@playwright/test';
import { aceptarPregunta, entrarComo } from './apoyo';

// La puerta como la pidió el Product Owner (12 nov): EF, RC, PN o gratis; el ticket solo para las
// pagadas; quien viene en una lista no se escribe y el guardia no ve lo recaudado.

const documento = (page: Page) => page.getByRole('textbox', { name: 'Documento' });

async function buscar(page: Page, rut: string) {
  await documento(page).fill(rut);
  await page.getByRole('button', { name: 'Buscar' }).click();
}

test.describe.configure({ mode: 'serial' });

test('HU-30 y HU-33: la lista trae el nombre, la entrada pagada recibe ticket y la gratis no', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await expect(page.getByRole('heading', { name: 'Entrada', exact: true })).toBeVisible();

  await buscar(page, '15.678.234-3');
  await expect(page.getByText('Paga su entrada')).toBeVisible();
  await expect(
    page.getByText('Viene en la lista «Cumpleaños de Camila», de Camila Rojas.'),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Camila');
  await page.getByRole('button', { name: 'EF Efectivo $5.000' }).click();
  await expect(page.getByLabel('Ticket 1', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Siguiente persona' }).click();
  await buscar(page, '19876543-0');
  await expect(page.getByText('Entra gratis')).toBeVisible();
  await page.getByRole('button', { name: 'Gratis Sin ticket' }).click();
  await expect(page.getByText('Entrada gratis')).toBeVisible();

  // Una persona nueva: se escribe su nombre y queda pendiente (PN), con ticket.
  await page.getByRole('button', { name: 'Siguiente persona' }).click();
  await buscar(page, '13579246-2');
  await expect(page.getByText('Persona nueva')).toBeVisible();
  await page.getByRole('textbox', { name: 'Nombre' }).fill('Tomás');
  await page.getByRole('textbox', { name: 'Apellido' }).fill('Ruiz');
  await page.getByRole('button', { name: 'PN Pendiente $5.000' }).click();
  await expect(page.getByLabel('Ticket 2', { exact: true })).toBeVisible();

  const ingresos = page.getByRole('list', { name: 'Ingresos de esta noche' });
  await expect(ingresos.getByRole('listitem')).toHaveCount(3);
  await expect(ingresos.getByRole('listitem', { name: 'Tomás Ruiz, PN, ticket 2' })).toBeVisible();
  // El guardia no ve lo recaudado.
  await expect(page.getByText(/recaudado/i)).toHaveCount(0);
});

test('HU-33: un cliente frecuente viene en la lista sin término y entra gratis', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await buscar(page, '12.765.432-8');
  await expect(page.getByText('Entra gratis')).toBeVisible();
  await expect(
    page.getByText('Viene en la lista «Clientes frecuentes», de Carla Muñoz.'),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Andrés');
});

test('HU-30 CA2 (RN-21): quien ya entró no entra de nuevo y se ve con qué ticket', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await buscar(page, '156782343');
  await expect(page.getByText('Ya entró esta noche')).toBeVisible();
  await expect(page.getByText(/con el ticket 1 \(EF\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^EF Efectivo/ })).toHaveCount(0);
});

test('al escribir el RUT aparecen los clientes conocidos y se elige uno con un toque', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await documento(page).fill('13.579');
  const tomas = page.getByRole('option', { name: /Tomás Ruiz/ });
  await expect(tomas).toContainText('13.579.246-2');
  await expect(tomas).toContainText('Ya entró');
  await tomas.click();
  await expect(documento(page)).toHaveValue('13.579.246-2');
  await expect(page.getByText('Ya entró esta noche')).toBeVisible();
  await expect(page.getByText(/con el ticket 2 \(PN\)/)).toBeVisible();
});

test('un RUT mal escrito no se busca', async ({ page }) => {
  await entrarComo(page, 'guardia');
  await buscar(page, '15.678.234-9');
  await expect(page.getByText(/RUT no válido/)).toBeVisible();
});

test('HU-32: el estado de la puerta lista quién entró, sin lo recaudado', async ({ page }) => {
  await entrarComo(page, 'guardia');
  await page.goto('/guardia/puerta');
  await expect(page.getByRole('heading', { name: 'Estado de la puerta' })).toBeVisible();
  await expect(page.getByText('3 personas')).toBeVisible();
  await page.getByRole('textbox', { name: 'Buscar entre los ingresos' }).fill('Javiera');
  const ingresos = page.getByRole('list', { name: 'Ingresos de esta noche' });
  await expect(ingresos.getByRole('listitem')).toHaveCount(1);
  await expect(ingresos.getByRole('listitem', { name: 'Javiera Soto, Gratis' })).toBeVisible();

  // HU-35: con un toque en la lista se abre su historial y se la reporta, sin escribir el RUT.
  await ingresos.getByRole('button', { name: 'Historial y reportes de Javiera Soto' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Historial y reportes' });
  await expect(dialogo.getByRole('heading', { name: 'Javiera Soto' })).toBeVisible();
  await dialogo.getByRole('textbox', { name: 'Qué pasó' }).fill('Discutió en la fila de la barra');
  await dialogo.getByRole('button', { name: 'Guardar reporte' }).click();
  await expect(dialogo.getByText('Reporte guardado.')).toBeVisible();
  await expect(dialogo.getByRole('article', { name: 'Reporte 1: Advertencia' })).toBeVisible();
});

test('HU-37: el guardia sortea el premio del Salón; si el ganador no está, sortea de nuevo', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await page.goto('/guardia/sorteo');
  await expect(page.getByText('Participan 2 tickets')).toBeVisible();
  await expect(page.getByText('1 × Botella de ron añejo')).toBeVisible();
  await page.getByRole('button', { name: 'Sortear el premio de Salón' }).click();
  await aceptarPregunta(page);
  const espectaculo = page.getByRole('dialog', { name: 'Sorteo de Salón' });
  const numero = espectaculo.getByLabel(/^Número ganador [12]$/);
  await expect(numero).toBeVisible({ timeout: 10_000 });
  const primero = await numero.textContent();
  await espectaculo.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByText('Compara el nombre con la cédula')).toBeVisible();

  // No estaba: queda ausente y el premio sale para el otro ticket.
  await page.getByRole('button', { name: 'Sortear de nuevo el premio de Salón' }).click();
  await aceptarPregunta(page);
  await expect(numero).toBeVisible({ timeout: 10_000 });
  await expect(numero).not.toHaveText(primero!);
  await espectaculo.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByText(`Ticket ${primero} ·`)).toContainText('no estaba');

  // Estaba: se confirma, y el sorteo del Salón ya no se repite.
  await page.getByRole('button', { name: 'Confirmar al ganador de Salón' }).click();
  await aceptarPregunta(page);
  await expect(page.getByText(/^Premio entregado a las/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Premio entregado a las/)).toBeVisible();
  for (const boton of [
    'Sortear el premio de Salón',
    'Confirmar al ganador de Salón',
    'Sortear de nuevo el premio de Salón',
  ]) {
    await expect(page.getByRole('button', { name: boton })).toHaveCount(0);
  }
});

test('HU-31: con la cámara, el RUN de la cédula se lee solo y se busca a la persona', async ({
  page,
}) => {
  // El teléfono de la puerta: su cámara es un lienzo y su lector de códigos ve el QR de una cédula.
  await page.addInitScript(() => {
    const qr =
      'https://portal.sidiv.registrocivil.cl/docstatus?RUN=17654329-9&type=CEDULA&serial=A1234567';
    const lienzo = document.createElement('canvas');
    lienzo.width = 320;
    lienzo.height = 240;
    // Una cámara entrega cuadros: el lienzo se repinta para que el video tenga qué mostrar.
    const pincel = lienzo.getContext('2d')!;
    setInterval(() => {
      pincel.fillStyle = `hsl(${Date.now() % 360} 50% 50%)`;
      pincel.fillRect(0, 0, 320, 240);
    }, 100);
    Object.assign(window, {
      BarcodeDetector: class {
        async detect() {
          return [{ rawValue: qr }];
        }
      },
    });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => lienzo.captureStream(5),
    });
  });
  await entrarComo(page, 'guardia');
  await page.getByRole('button', { name: 'Escanear cédula' }).click();
  await expect(page.getByText('Persona nueva')).toBeVisible();
  await expect(page.getByText('17.654.329-9')).toBeVisible();
});

test('HU-31: sin lector de códigos en el teléfono, el botón no aparece y se digita', async ({
  page,
}) => {
  await entrarComo(page, 'guardia');
  await expect(page.getByRole('textbox', { name: 'Documento' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escanear cédula' })).toHaveCount(0);
});
