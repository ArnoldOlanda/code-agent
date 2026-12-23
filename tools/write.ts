import { lstat, mkdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { RAIZ, bloqueada } from './code.ts';

const MAX = 100_000;

const ruta = z.string().min(1).max(300).describe('Ruta relativa al proyecto');

function comprobar(absoluta: string): void {
  const relativa = path.relative(RAIZ, absoluta);
  const fuera =
    relativa === '' || relativa === '..' || relativa.startsWith(`..${path.sep}`) || path.isAbsolute(relativa);
  if (fuera) throw new Error('La ruta está fuera del proyecto');
  // En Windows ".env." o "a.txt::$DATA" apuntan a otro archivo del que parece
  if (relativa.split(path.sep).some((p) => /[. ]$|:/.test(p))) throw new Error('Nombre de archivo no permitido');
  if (bloqueada(relativa)) throw new Error('Esa ruta es privada y no se puede modificar');
}

// Sirve también para rutas que aún no existen: resuelve la parte existente (y sus enlaces)
async function resolverDestino(ruta: string): Promise<string> {
  const pedida = path.resolve(RAIZ, ruta);
  comprobar(pedida);
  let existente = pedida;
  const resto: string[] = [];
  while (!(await lstat(existente).then(() => true, () => false))) {
    resto.unshift(path.basename(existente));
    existente = path.dirname(existente);
  }
  const real = path.join(await realpath(existente), ...resto);
  comprobar(real);
  return real;
}

function mensaje(e: unknown): string {
  const codigo = (e as NodeJS.ErrnoException).code;
  if (codigo === 'EEXIST') return 'Ya existe; para cambiar un archivo usa editarArchivo';
  if (codigo === 'ENOENT') return 'La ruta no existe';
  return (e as Error).message;
}

// Borra solo archivos: nunca carpetas ni enlaces (para no arrastrar contenido ajeno al proyecto)
export const borrarArchivo = tool({
  description: 'Borra un archivo del proyecto. No borra carpetas. La acción no se puede deshacer.',
  inputSchema: z.object({ ruta }),
  execute: async ({ ruta }) => {
    try {
      const destino = await resolverDestino(ruta);
      const info = await lstat(destino).catch(() => null);
      if (!info) return { error: 'La ruta no existe' };
      if (info.isSymbolicLink()) return { error: 'No se puede borrar un enlace' };
      if (info.isDirectory()) return { error: 'Es una carpeta; solo se pueden borrar archivos' };
      if (!info.isFile()) return { error: 'No es un archivo' };
      await rm(destino);
      return { ok: true };
    } catch (e) {
      return { error: mensaje(e) };
    }
  },
});

export const crearCarpeta = tool({
  description: 'Crea una carpeta (y las intermedias) dentro del proyecto.',
  inputSchema: z.object({ ruta }),
  execute: async ({ ruta }) => {
    try {
      await mkdir(await resolverDestino(ruta), { recursive: true });
      return { ok: true };
    } catch (e) {
      return { error: mensaje(e) };
    }
  },
});

export const crearArchivo = tool({
  description: 'Crea un archivo de texto NUEVO dentro del proyecto. Falla si ya existe.',
  inputSchema: z.object({ ruta, contenido: z.string().max(MAX) }),
  execute: async ({ ruta, contenido }) => {
    try {
      const destino = await resolverDestino(ruta);
      await mkdir(path.dirname(destino), { recursive: true });
      await writeFile(destino, contenido, { encoding: 'utf8', flag: 'wx' }); // wx: nunca sobrescribe
      return { ok: true };
    } catch (e) {
      return { error: mensaje(e) };
    }
  },
});

export const editarArchivo = tool({
  description:
    'Reemplaza un fragmento de un archivo existente. Lee antes el archivo. textoViejo debe copiarse exacto ' +
    '(sin los números de línea) y aparecer una sola vez.',
  inputSchema: z.object({
    ruta,
    textoViejo: z.string().min(1).max(MAX),
    textoNuevo: z.string().max(MAX),
  }),
  execute: async ({ ruta, textoViejo, textoNuevo }) => {
    try {
      const destino = await resolverDestino(ruta);
      const info = await stat(destino);
      if (!info.isFile() || info.size > MAX * 2) return { error: 'No es un archivo editable' };
      const actual = await readFile(destino, 'utf8');
      if (actual.includes('\0')) return { error: 'Es un archivo binario' };

      // Respeta los saltos de línea de Windows (CRLF)
      const adaptar = (t: string) =>
        actual.includes('\r\n') ? t.replace(/\r?\n/g, '\r\n') : t;
      const viejo = adaptar(textoViejo);
      const veces = actual.split(viejo).length - 1;
      if (veces === 0) return { error: 'No encontré textoViejo; vuelve a leer el archivo' };
      if (veces > 1) return { error: `textoViejo aparece ${veces} veces; incluye más contexto` };

      // Con una función, los "$" del texto nuevo no se interpretan
      await writeFile(destino, actual.replace(viejo, () => adaptar(textoNuevo)), 'utf8');
      return { ok: true };
    } catch (e) {
      return { error: mensaje(e) };
    }
  },
});