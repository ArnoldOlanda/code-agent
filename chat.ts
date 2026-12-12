import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from 'node:process';
import { deepSeek } from "@ai-sdk/deepseek";
import { ToolLoopAgent, type ModelMessage, type ToolApprovalResponse } from "ai";
import { climaActual } from "./tools/wheater.ts";
import { guardarNota } from "./tools/notes.ts";

const agente = new ToolLoopAgent({
  model: deepSeek('deepseek-flash'),
  instructions: 'Eres un asistente útil. Responde en español y usa las herramientas cuando las necesites.' +
    'Si el usuario no aprueba la ejecución de una herramienta, no la reintentes.',
  tools: { climaActual, guardarNota },
  toolApproval: {
    guardarNota: 'user-approval',
  }
});

const rl = readline.createInterface({ input, output });

async function turno(historial: ModelMessage[]) {
  while (true) {
    const resultado = await agente.stream({ messages: historial });
    const pendientes = [];

    for await (const parte of resultado.stream) {
      switch (parte.type) {
        case 'text-delta':
          process.stdout.write(parte.text);
          break;
        case 'tool-call':
          process.stdout.write(`\n[usando ${parte.toolName}...]\n`);
          break;
        case 'tool-approval-request':
          if (!parte.isAutomatic) pendientes.push(parte);
          break;
        case 'finish-step':
          process.stdout.write('\n');
          break;
        case 'error':
          throw parte.error instanceof Error ? parte.error : new Error(String(parte.error));
      }
    }

    historial.push(...(await resultado.responseMessages));
    if (pendientes.length === 0) return; // no hay nada que aprobar: el turno terminó

    // El agente se detuvo esperando permiso: preguntamos y lo volvemos a llamar
    const respuestas: ToolApprovalResponse[] = [];
    for (const p of pendientes) {
      const detalle = `${p.toolCall.toolName}(${JSON.stringify(p.toolCall.input)})`;
      const resp = (await rl.question(`\n¿Permitir ${detalle}? [s/N] `)).trim().toLowerCase();
      const aprobado = resp === 's' || resp === 'si' || resp === 'sí';
      respuestas.push({
        type: 'tool-approval-response',
        approvalId: p.approvalId,
        approved: aprobado,
        reason: aprobado ? 'El usuario lo aprobó' : 'El usuario no lo aprobó',
      });
    }
    historial.push({ role: 'tool', content: respuestas });
    process.stdout.write('\nAgente: ');
  }
}


const historial: ModelMessage[] = [];

console.log('Escribe tu mensaje ("salir" para terminar)\n');

try {
  while (true) {
    let texto: string;
    try {
      texto = (await rl.question('Tú: ')).trim();
    } catch {
      break; // entrada cerrada (Ctrl+D)
    }
    if (!texto) continue;
    if (texto.toLowerCase() === 'salir') break;

    const largo = historial.length;
    historial.push({ role: 'user', content: texto });
    process.stdout.write('\nAgente: ');
    try {
      await turno(historial);
      console.log();
    } catch (error) {
      historial.length = largo; // descarta el mensaje y lo que haya quedado a medias
      console.error('\nError:', error instanceof Error ? error.message : error, '\n');
    }
  }
} finally {
  rl.close();
}