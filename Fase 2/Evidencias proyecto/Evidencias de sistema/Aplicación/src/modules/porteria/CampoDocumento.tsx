'use client';

import {
  Badge,
  Combobox,
  Group,
  Text,
  TextInput,
  useCombobox,
  type TextInputProps,
} from '@mantine/core';
import { useEffect, useState, type Ref } from 'react';
import { enviarJson } from '@/shared/red';
import {
  formatearDocumento,
  MINIMO_PARA_SUGERIR,
  prefijoDeDocumento,
  type TipoDocumento,
} from '@/shared/utilidades/rut';
import { plural } from '@/shared/utilidades/texto';
import { MarcaReportes } from './MarcaReportes';
import type { Sugerencia } from './servicios/clientes';

/** Una sugerencia del documento: nombre, RUT, visitas y, si corresponde, sus reportes o que ya entró. */
function OpcionCliente({ cliente }: Readonly<{ cliente: Sugerencia }>) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="xs" mih={36}>
      <div style={{ minWidth: 0 }}>
        <Text fw={600} truncate>
          {cliente.nombre} {cliente.apellido}
        </Text>
        <Text size="xs" c="dimmed" truncate>
          {formatearDocumento(cliente.documento)} ·{' '}
          {cliente.visitas === 0 ? 'sin visitas' : plural(cliente.visitas, 'visita', 'visitas')}
        </Text>
      </div>
      <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
        <MarcaReportes reportes={cliente.reportes} expulsado={cliente.expulsado} />
        {cliente.adentro && (
          <Badge color="gray" variant="light" tt="none">
            Ya entró
          </Badge>
        )}
      </Group>
    </Group>
  );
}

type Props = Omit<TextInputProps, 'value' | 'onChange' | 'onFocus' | 'onBlur' | 'onKeyDown'> & {
  tipoDocumento: TipoDocumento;
  valor: string;
  alCambiar: (valor: string) => void;
  /** El documento guardado del cliente elegido, por ejemplo «12345678-5». */
  alElegir: (documento: string) => void;
  /** Si se piden sugerencias: la puerta las apaga mientras muestra a la persona ya buscada. */
  sugerir?: boolean;
  ref?: Ref<HTMLInputElement>;
};

/**
 * El campo del documento con los clientes conocidos (pedido del Product Owner, 4 de diciembre):
 * mientras el guardia escribe aparecen los que empiezan así, con su nombre, y a uno habitual se lo
 * elige con un toque o con las flechas y Enter. Lo usan la puerta y la pantalla de Clientes.
 */
export function CampoDocumento({
  tipoDocumento,
  valor,
  alCambiar,
  alElegir,
  sugerir = true,
  ref,
  ...props
}: Props) {
  // Las sugerencias, con el comienzo y el tipo que se pidieron: solo se muestran mientras el campo
  // siga diciendo eso.
  const [sugeridas, setSugeridas] = useState<{
    tipo: TipoDocumento;
    prefijo: string;
    clientes: Sugerencia[];
  } | null>(null);
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });
  const prefijo = prefijoDeDocumento(tipoDocumento, valor);
  const sugerencias =
    sugerir && sugeridas?.tipo === tipoDocumento && sugeridas.prefijo === prefijo
      ? sugeridas.clientes
      : [];

  // Se pide cuando deja de escribir un momento; una respuesta de un texto que ya cambió no se muestra.
  useEffect(() => {
    if (!sugerir || prefijo.length < MINIMO_PARA_SUGERIR) return;
    let vigente = true;
    const espera = setTimeout(async () => {
      const respuesta = await enviarJson<Sugerencia[]>('/api/clientes/sugerir', {
        tipoDocumento,
        texto: prefijo,
      });
      if (vigente && respuesta.ok) {
        setSugeridas({ tipo: tipoDocumento, prefijo, clientes: respuesta.datos });
      }
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [prefijo, tipoDocumento, sugerir]);

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(elegido) => {
        combobox.closeDropdown();
        alElegir(elegido);
      }}
    >
      <Combobox.Target>
        <TextInput
          ref={ref}
          {...props}
          value={valor}
          onChange={(evento) => {
            alCambiar(evento.currentTarget.value);
            combobox.openDropdown();
            combobox.resetSelectedOption();
          }}
          onFocus={() => combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
          // Enter sin una sugerencia marcada busca lo escrito: la lista se cierra.
          onKeyDown={(evento) => {
            if (evento.key === 'Enter' && combobox.getSelectedOptionIndex() === -1) {
              combobox.closeDropdown();
            }
          }}
          autoComplete="off"
        />
      </Combobox.Target>
      <Combobox.Dropdown hidden={sugerencias.length === 0}>
        <Combobox.Options aria-label="Clientes conocidos">
          {sugerencias.map((cliente) => (
            <Combobox.Option key={cliente.documento} value={cliente.documento}>
              <OpcionCliente cliente={cliente} />
            </Combobox.Option>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
