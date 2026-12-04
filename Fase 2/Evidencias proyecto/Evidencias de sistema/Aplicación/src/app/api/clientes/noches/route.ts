import { datosNochesDeClientes } from '@/modules/porteria/esquemas';
import { nochesConClientes } from '@/modules/porteria/servicios/clientes';
import { leerJson, operar } from '@/shared/rutas';

// Clientes por noche: las noches que se abrieron, con cuántas personas entraron y cuántos reportes
// hubo. Va por POST, como las demás consultas de clientes (RN-25).
export async function POST(peticion: Request) {
  return operar(async (actor) =>
    nochesConClientes(actor, datosNochesDeClientes.parse(await leerJson(peticion))),
  );
}
