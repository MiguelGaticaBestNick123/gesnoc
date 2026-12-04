import { z } from 'zod';
import { confirmar } from '@/modules/porteria/servicios/sorteo';
import { leerJson, operar } from '@/shared/rutas';

const datos = z.object({
  ambienteId: z.number().int().positive('Ambiente no válido'),
  intento: z.number().int().positive('Sorteo no válido'),
});

// HU-37: el ganador estaba y recibe el premio. Confirmar otra vez (un reintento) devuelve lo mismo.
export async function POST(peticion: Request) {
  return operar(async (actor) => {
    const { ambienteId, intento } = datos.parse(await leerJson(peticion));
    return confirmar(actor, ambienteId, intento);
  });
}
