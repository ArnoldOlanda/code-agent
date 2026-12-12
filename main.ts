import { ToolLoopAgent, tool } from 'ai';
import { deepSeek } from '@ai-sdk/deepseek';
import { z } from 'zod';
import { climaActual } from './tools/wheater.ts';

const agente = new ToolLoopAgent({
  model: deepSeek('deepseek-flash'),
  instructions: 'Eres un asistente útil. Usa las herramientas cuando las necesites.',
  tools: {
    horaActual: tool({
      description: 'Devuelve la fecha y hora actual en una zona horaria',
      inputSchema: z.object({
        zona: z.string().describe('Zona IANA, por ejemplo America/Lima'),
      }),
      execute: async ({ zona }) =>
        new Date().toLocaleString('es-PE', { timeZone: zona }),
    }),
    climaActual,
  },
});

const resultado = await agente.generate({
  prompt: '¿Qué hora es en Madrid y qué clima hace en Arequipa?',
});

console.log(resultado.text);