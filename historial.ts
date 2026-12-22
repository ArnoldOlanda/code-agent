import { readFile, rename, writeFile } from 'node:fs/promises';
import { modelMessageSchema, type ModelMessage } from 'ai';

const ARCHIVO = 'historial.json';

export async function cargarHistorial(): Promise<ModelMessage[]> {
  let contenido: string;
  try {
    contenido = await readFile(ARCHIVO, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; // primera vez
    throw error;
  }

  try {
    const datos: unknown = JSON.parse(contenido);
    if (!Array.isArray(datos)) throw new Error('El archivo no contiene una lista de mensajes');
    return datos.map((m) => {
      const r = modelMessageSchema.safeParse(m);
      if (!r.success) throw new Error('Hay un mensaje con formato inválido');
      return r.data;
    });
  } catch (error) {
    // No lo borramos ni lo sobrescribimos: lo apartamos para poder revisarlo
    await rename(ARCHIVO, 'historial.corrupto.json');
    console.warn(
      `Aviso: no pude leer ${ARCHIVO} (${error instanceof Error ? error.message : error}). ` +
        'Lo guardé como historial.corrupto.json y empiezo una conversación nueva.\n',
    );
    return [];
  }
}

export async function guardarHistorial(historial: ModelMessage[]): Promise<void> {
  // Escribimos a un temporal y renombramos: si el programa se cae a mitad, no queda un JSON a medias
  const temporal = `${ARCHIVO}.tmp`;
  await writeFile(temporal, JSON.stringify(historial, null, 2), 'utf8');
  await rename(temporal, ARCHIVO);
}
