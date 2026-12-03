import { describe, expect, it } from 'vitest';
import { leerCedula } from '@/modules/porteria/cedula';
import { digitoVerificador } from '@/shared/utilidades/rut';

const qr = (run: string, host = 'portal.sidiv.registrocivil.cl') =>
  `https://${host}/docstatus?RUN=${run}&type=CEDULA&serial=A123456789&mrz=A123456789`;

describe('HU-31: el RUN del código de la cédula', () => {
  it('lee el QR de la cédula nueva y normaliza el RUT (RN-21)', () => {
    expect(leerCedula(qr('15678234-3'))).toBe('15678234-3');
    expect(leerCedula(qr('15.678.234-3'))).toBe('15678234-3');
    expect(leerCedula(qr('5126663-3'))).toBe('5126663-3');
    // El verificador K, aunque venga en minúscula, queda en mayúscula.
    const conK = Array.from({ length: 100 }, (_, i) => String(20_000_000 + i)).find(
      (cuerpo) => digitoVerificador(cuerpo) === 'K',
    )!;
    expect(leerCedula(qr(`${conK}-k`))).toBe(`${conK}-K`);
    expect(leerCedula(`  ${qr('15678234-3')}  `)).toBe('15678234-3');
  });

  it('lee el código PDF417 de la cédula antigua', () => {
    expect(leerCedula('156782343PEREZ    ROJAS     0123456789')).toBe('15678234-3');
    expect(leerCedula('051266633SOTO')).toBe('5126663-3');
  });

  it('no acepta un dígito verificador que no cuadra', () => {
    expect(leerCedula(qr('15678234-4'))).toBeNull();
    expect(leerCedula('156782344PEREZ')).toBeNull();
  });

  it('no acepta códigos que no son de una cédula', () => {
    expect(leerCedula(qr('15678234-3', 'registrocivil.cl.estafa.com'))).toBeNull();
    expect(leerCedula('https://gesnoc.cl/carta/abc')).toBeNull();
    expect(leerCedula('https://portal.sidiv.registrocivil.cl/docstatus?type=CEDULA')).toBeNull();
    expect(leerCedula('Hola')).toBeNull();
    expect(leerCedula('')).toBeNull();
    expect(leerCedula('javascript:alert(1)')).toBeNull();
    expect(leerCedula(`https://portal.sidiv.registrocivil.cl/?RUN=${'1'.repeat(3000)}`)).toBeNull();
  });
});
