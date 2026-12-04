import { z } from 'zod';
import { sortearDeNuevo } from '@/modules/porteria/servicios/sorteo';
import { leerJson, operar } from '@/shared/rutas';

const datos = z.object({
  ambienteId: z.number().int().positive('Ambiente no válido'),
  intento: z.number().int().positive('Sorteo no válido'),
});

// HU-37: el ganador del intento no estaba; se sortea otra vez. Un reintento del mismo intento
// devuelve el ganador que ya salió, sin sacar otro.
export async function POST(peticion: Request) {
  return operar(async (actor) => {
    const { ambienteId, intento } = datos.parse(await leerJson(peticion));
    return sortearDeNuevo(actor, ambienteId, intento);
  });
}
