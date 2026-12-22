import { tool } from 'ai';
import { z } from 'zod';
import { buscar, guardarRecuerdo } from '../memoria.ts';

export const recordar = tool({
  description:
    'Guarda en la memoria a largo plazo un dato duradero que el usuario contó sobre sí mismo ' +
    '(preferencias, datos personales, decisiones, proyectos). Escribe una frase corta y autocontenida, ' +
    'por ejemplo "Su perro se llama Max". No guardes contraseñas ni claves.',
  inputSchema: z.object({
    texto: z.string().min(5).max(300).describe('El dato a recordar, en una frase'),
  }),
  execute: async ({ texto }) => guardarRecuerdo(texto),
});

export const buscarMemoria = tool({
  description:
    'Busca en la memoria a largo plazo datos guardados antes sobre el usuario. ' +
    'Úsala cuando la pregunta pueda depender de algo que él te contó en otra conversación.',
  inputSchema: z.object({
    consulta: z.string().min(2).max(200).describe('Palabras clave del tema, por ejemplo "perro nombre"'),
  }),
  execute: async ({ consulta }) => ({
    resultados: (await buscar(consulta)).map(({ id, texto }) => ({ id, texto })),
  }),
});