import { expect, type Page } from '@playwright/test';
import { correoDe } from '../../db/seeds/demostracion';
import { CLAVE_PRUEBAS } from '../base-pruebas';

export async function ingresar(page: Page, correo: string, clave = CLAVE_PRUEBAS) {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(correo);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

/**
 * Acepta la pregunta en pantalla que abrió el último toque (las confirmaciones ya no usan el diálogo
 * del navegador). El botón que acepta es el último del diálogo, después de «Cancelar».
 */
export async function aceptarPregunta(page: Page) {
  const pregunta = page.getByRole('dialog').last();
  await expect(pregunta.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();
  await pregunta.getByRole('button').last().click();
}

/** Entra con una cuenta del local de demostración y espera salir de la pantalla de ingreso. */
export async function entrarComo(page: Page, persona: string) {
  await ingresar(page, correoDe(persona));
  await expect(page).not.toHaveURL(/\/ingresar/);
}

/** Abre una cuenta en una mesa libre del ambiente del garzón y entra a tomar el pedido. */
export async function abrirMesa(page: Page, numero: number) {
  await page.goto('/garzon');
  // El mapa responde a los toques recién cuando React termina de hidratar.
  await expect(async () => {
    await page.getByRole('button', { name: `Mesa ${numero}, libre` }).click();
    await expect(page.getByRole('button', { name: 'Abrir cuenta' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass();
  await page.getByRole('button', { name: 'Abrir cuenta' }).click();
  await expect(page).toHaveURL(/\/garzon\/cuenta\/\d+$/);
  await expect(page.getByRole('heading', { name: `Mesa ${numero}` })).toBeVisible();
}

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Toca el producto por su nombre completo. El botón se llama «Agregar Mojito $6.500» (o «Agregar
 * Mojito 2 $6.500» con la cantidad): el nombre llega hasta el precio, porque con la carta ampliada
 * «Agregar Mojito» también calzaría con «Agregar Mojito de manzana».
 */
export const agregar = (page: Page, producto: string) =>
  page
    .getByRole('button', { name: new RegExp(`^Agregar ${escapar(producto)}\\s+(\\d+\\s+)?\\$`) })
    .click();

export const enviar = (page: Page) => page.getByRole('button', { name: /^Enviar ·/ }).click();
