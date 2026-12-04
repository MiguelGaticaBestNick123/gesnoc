import { datosNocheDeClientes } from '@/modules/porteria/esquemas';
import { clientesDeLaNoche } from '@/modules/porteria/servicios/clientes';
import { leerJson, operar } from '@/shared/rutas';

// Quiénes entraron en una noche, con sus reportes y sin montos. Va por POST, como las demás
// consultas de clientes (RN-25).
export async function POST(peticion: Request) {
  return operar(async (actor) => {
    const { fecha } = datosNocheDeClientes.parse(await leerJson(peticion));
    return clientesDeLaNoche(actor, fecha);
  });
}
