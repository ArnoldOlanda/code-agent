import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';

const CARPETA = path.resolve('notas');
const RESERVADOS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i; // nombres especiales de Windows

export const guardarNota = tool({
  description: 'Guarda una nota de texto en la carpeta notas/ como <nombre>.txt. ' +
    'El nombre solo admite letras, números, espacios, guiones y guiones bajos (sin rutas ni extensión).',
  inputSchema: z.object({
    nombre: z
      .string()
      .min(2)
      .max(100)
      .regex(/^[\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)*$/u, 'Solo letras, números, espacios, - y _')
      .refine((n) => !RESERVADOS.test(n), 'Nombre reservado'),
    texto: z.string().min(1).describe('Contenido de la nota'),
  }),
  execute: async ({ nombre, texto }) => {
    const archivo = path.join(CARPETA, `${nombre}.txt`);
    // Defensa extra: el archivo final debe quedar dentro de la carpeta de notas
    if (path.relative(CARPETA, archivo).startsWith('..')) {
      return { error: 'Nombre no permitido' };
    }
    await mkdir(CARPETA, { recursive: true });
    await appendFile(archivo, `${new Date().toISOString()} - ${texto}\n`, 'utf8');
    return { guardada: true, archivo: `notas/${nombre}.txt` };
  },
});