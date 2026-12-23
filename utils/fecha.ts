/**
 * Utilidades para formatear fechas sin depender de librerías externas.
 * Usa la zona horaria local del sistema.
 */

const dosDigitos = (n: number): string => String(n).padStart(2, '0');

/**
 * Formatea una fecha como `dd/mm/aaaa`.
 *
 * @param fecha Fecha a formatear. Si se omite se usa la fecha y hora actuales.
 * @throws RangeError si la fecha no es válida.
 */
export function formatearFecha(fecha: Date | string | number = new Date()): string {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) {
    throw new RangeError('Fecha inválida');
  }
  return `${dosDigitos(d.getDate())}/${dosDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
}
