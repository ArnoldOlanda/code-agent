import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';

export const RAIZ = await realpath(process.cwd());
const CARPETAS_OCULTAS = new Set(['node_modules', '.git']);
// Secretos y datos personales: su contenido nunca debe llegar al modelo
const PRIVADOS = /^(\.env.*|\.npmrc|(historial|memoria)(\..*)?\.json(\.tmp)?|.*\.(pem|key))$/i;
const MAX_BYTES = 200_000;

export function bloqueada(relativa: string): boolean {
  const partes = relativa.split(path.sep);
  return partes.some((p) => CARPETAS_OCULTAS.has(p.toLowerCase()) || PRIVADOS.test(p));
}

// Devuelve la ruta real solo si está dentro del proyecto y no es privada
async function resolver(ruta: string): Promise<string> {
  const real = await realpath(path.resolve(RAIZ, ruta)); // sigue enlaces simbólicos
  const relativa = path.relative(RAIZ, real);
  const fuera = relativa === '..' || relativa.startsWith(`..${path.sep}`) || path.isAbsolute(relativa);
  if (fuera) throw new Error('La ruta está fuera del proyecto');
  if (bloqueada(relativa)) throw new Error('Ese archivo es privado y no se puede leer');
  return real;
}

async function recorrer(carpeta = RAIZ, salida: string[] = []): Promise<string[]> {
  for (const entrada of await readdir(carpeta, { withFileTypes: true })) {
    if (salida.length >= 500) break;
    const completa = path.join(carpeta, entrada.name);
    const relativa = path.relative(RAIZ, completa);
    if (bloqueada(relativa)) continue;
    if (entrada.isDirectory()) await recorrer(completa, salida);
    else if (entrada.isFile()) salida.push(relativa.split(path.sep).join('/')); // ignora enlaces
  }
  return salida;
}

async function leerTexto(archivo: string): Promise<string> {
  const info = await stat(archivo);
  if (!info.isFile()) throw new Error('No es un archivo');
  if (info.size > MAX_BYTES) throw new Error('El archivo es demasiado grande');
  const texto = await readFile(archivo, 'utf8');
  if (texto.includes('\0')) throw new Error('Es un archivo binario');
  return texto;
}

const mensaje = (e: unknown) =>
  (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'El archivo no existe' : (e as Error).message;

export const listarArchivos = tool({
  description: 'Lista los archivos del proyecto (rutas relativas). Úsala primero para conocer la estructura.',
  inputSchema: z.object({}),
  execute: async () => ({ archivos: await recorrer() }),
});

export const buscarEnCodigo = tool({
  description: 'Busca un texto literal en los archivos del proyecto y devuelve archivo, línea y contenido.',
  inputSchema: z.object({
    texto: z.string().min(2).max(100).describe('Texto a buscar, sin expresiones regulares'),
  }),
  execute: async ({ texto }) => {
    const buscado = texto.toLowerCase();
    const coincidencias: { ruta: string; linea: number; contenido: string }[] = [];
    for (const ruta of await recorrer()) {
      let contenido: string;
      try {
        contenido = await leerTexto(await resolver(ruta));
      } catch {
        continue; // binarios o demasiado grandes
      }
      for (const [i, linea] of contenido.split(/\r?\n/).entries()) {
        if (!linea.toLowerCase().includes(buscado)) continue;
        coincidencias.push({ ruta, linea: i + 1, contenido: linea.trim().slice(0, 200) });
        if (coincidencias.length >= 50) return { coincidencias, truncado: true };
      }
    }
    return { coincidencias, truncado: false };
  },
});

export const leerArchivo = tool({
  description: 'Lee un archivo de texto del proyecto con números de línea, hasta 200 líneas por llamada.',
  inputSchema: z.object({
    ruta: z.string().min(1).describe('Ruta relativa al proyecto, por ejemplo tools/notas.ts'),
    desde: z.number().int().min(1).optional().describe('Línea inicial (por defecto 1)'),
  }),
  execute: async ({ ruta, desde = 1 }) => {
    try {
      const lineas = (await leerTexto(await resolver(ruta))).split(/\r?\n/);
      const tramo = lineas.slice(desde - 1, desde - 1 + 200);
      return {
        ruta,
        totalLineas: lineas.length,
        contenido: tramo.map((l, i) => `${desde + i}: ${l}`).join('\n'),
        hayMas: desde - 1 + tramo.length < lineas.length,
      };
    } catch (e) {
      return { error: mensaje(e) };
    }
  },
});