import { datosSugerencia } from '@/modules/porteria/esquemas';
import { sugerirClientes } from '@/modules/porteria/servicios/clientes';
import { leerJson, operar } from '@/shared/rutas';

// Los clientes conocidos cuyo documento empieza como lo que escribe el guardia. Va por POST, como
// la búsqueda por documento, para que el RUT no quede en la dirección (RN-25).
export async function POST(peticion: Request) {
  return operar(async (actor) =>
    sugerirClientes(actor, datosSugerencia.parse(await leerJson(peticion))),
  );
}
