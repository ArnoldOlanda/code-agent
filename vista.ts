export function describirCambio(herramienta: string, input: unknown): string {
  const i = input as Record<string, string>;
  // Quita caracteres de control para que el texto no pueda engañar a la terminal
  const limpio = (t = '') => t.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '');
  const marcar = (t: string | undefined, signo: string) =>
    limpio(t).split('\n').map((l) => `  ${signo} ${l}`).join('\n');

  if (herramienta === 'editarArchivo') {
    return `Editar ${limpio(i.ruta)}\n${marcar(i.textoViejo, '-')}\n${marcar(i.textoNuevo, '+')}`;
  }
  if (herramienta === 'crearArchivo') return `Crear ${limpio(i.ruta)}\n${marcar(i.contenido, '+')}`;
  return `${herramienta}(${limpio(JSON.stringify(input))})`;
}