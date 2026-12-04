import '@mantine/core/styles.css';
import '@/shared/ui/marca/marca.css';

import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';
import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Semi_Condensed } from 'next/font/google';
import { ProveedorConfirmacion } from '@/shared/ui/Confirmacion';
import { tema } from '@/shared/ui/tema';

// Tipografía de la referencia de diseño: se descarga al compilar y se sirve desde el mismo dominio.
const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--fuente-gesnoc',
  display: 'swap',
});

// La misma familia, condensada, para las cifras grandes y los títulos: los montos caben en una
// tarjeta angosta del teléfono y se leen de un vistazo.
const barlowCondensada = Barlow_Semi_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--fuente-cifras',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'GesNoc',
  description: 'Gestión nocturna para locales con varios ambientes',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // El color de la barra superior, para que la del navegador del teléfono la continúe.
  themeColor: '#11111c',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es-CL"
      className={`${barlow.variable} ${barlowCondensada.variable}`}
      {...mantineHtmlProps}
    >
      <head>
        <ColorSchemeScript defaultColorScheme="dark" />
      </head>
      <body>
        <MantineProvider theme={tema} defaultColorScheme="dark">
          <ProveedorConfirmacion>{children}</ProveedorConfirmacion>
        </MantineProvider>
      </body>
    </html>
  );
}
