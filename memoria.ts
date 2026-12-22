import { randomUUID } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';

const ARCHIVO = 'memoria.json';
const MAX_RECUERDOS = 500;

export type Recuerdo = { id: string; texto: string; creado: string };

// Palabras demasiado comunes para servir de pista al buscar
const VACIAS = new Set([
  'que', 'los', 'las', 'una', 'uno', 'del', 'con', 'por', 'para', 'mis', 'sus', 'como', 'este', 'esta',
  'ese', 'esa', 'tengo', 'soy', 'mas', 'pero', 'muy', 'cual', 'quien', 'donde', 'cuando', 'sobre',
]);

// "Café, Niño!" -> ['cafe', 'nino']: minúsculas, sin tildes, solo palabras útiles
function palabras(texto: string): string[] {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p.length >= 3 && !VACIAS.has(p));
}

// "perro" coincide con "perros" (una empieza con la otra), pero no con "per"
function coincide(a: string, b: string): boolean {
  return a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
}

export async function listar(): Promise<Recuerdo[]> {
  let contenido: string;
  try {
    contenido = await readFile(ARCHIVO, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  try {
    const datos: unknown = JSON.parse(contenido);
    const valido =
      Array.isArray(datos) &&
      datos.every((r) => r && typeof r.id === 'string' && typeof r.texto === 'string' && typeof r.creado === 'string');
    if (!valido) throw new Error('formato inesperado');
    return datos as Recuerdo[];
  } catch {
    // La memoria es valiosa: nunca la sobrescribimos, la apartamos para revisarla
    await rename(ARCHIVO, 'memoria.corrupta.json');
    console.warn(`\nAviso: ${ARCHIVO} estaba dañado; lo guardé como memoria.corrupta.json y empiezo una memoria vacía.`);
    return [];
  }
}

async function escribir(recuerdos: Recuerdo[]): Promise<void> {
  const temporal = `${ARCHIVO}.tmp`; // escribir y renombrar: nunca queda un JSON a medias
  await writeFile(temporal, JSON.stringify(recuerdos, null, 2), 'utf8');
  await rename(temporal, ARCHIVO);
}

export async function guardarRecuerdo(texto: string) {
  const recuerdos = await listar();
  const clave = palabras(texto).join(' ');

  const repetido = recuerdos.find((r) => palabras(r.texto).join(' ') === clave);
  if (repetido) return { guardado: false, motivo: 'ya existía', id: repetido.id };
  if (recuerdos.length >= MAX_RECUERDOS) return { guardado: false, motivo: 'memoria llena' };

  const nuevo: Recuerdo = { id: randomUUID().slice(0, 8), texto: texto.trim(), creado: new Date().toISOString() };
  await escribir([...recuerdos, nuevo]);
  return { guardado: true, id: nuevo.id };
}

export async function buscar(consulta: string, limite = 5): Promise<Recuerdo[]> {
  const pistas = [...new Set(palabras(consulta))];
  if (pistas.length === 0) return [];

  return (await listar())
    .map((r) => {
      const suyas = palabras(r.texto);
      const puntos = pistas.filter((p) => suyas.some((s) => coincide(p, s))).length;
      return { r, puntos };
    })
    .filter((x) => x.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || b.r.creado.localeCompare(a.r.creado)) // más pistas, luego más reciente
    .slice(0, limite)
    .map((x) => x.r);
}

export async function olvidarRecuerdo(id: string): Promise<boolean> {
  const recuerdos = await listar();
  const resto = recuerdos.filter((r) => r.id !== id);
  if (resto.length === recuerdos.length) return false;
  await escribir(resto);
  return true;
}