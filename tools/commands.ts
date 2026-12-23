import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { RAIZ, bloqueada } from './code.ts';

const TSC = path.join(RAIZ, 'node_modules', 'typescript', 'bin', 'tsc');

// Sin shell: cada argumento llega tal cual, así no hay forma de encadenar otro comando
function ejecutar(programa: string, args: string[]) {
  return new Promise<{ ok: boolean; salida: string }>((resolve) => {
    execFile(
      programa,
      args,
      { cwd: RAIZ, timeout: 60_000, maxBuffer: 5_000_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
      (error, stdout, stderr) => {
        let salida = `${stdout}${stderr}`.trim() || (error ? error.message : '');
        if (salida.length > 20_000) salida = `${salida.slice(0, 20_000)}\n... (salida recortada)`;
        resolve({ ok: !error, salida });
      },
    );
  });
}

// Desactiva hooks y monitores: podrían ejecutar código que el agente haya escrito
const git = (...args: string[]) =>
  ejecutar('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args]);

// El diff nunca debe mostrar secretos, aunque estén versionados
const SIN_PRIVADOS = ['.env*', '.npmrc', 'historial*.json*', 'memoria*.json*', '*.pem', '*.key'].map(
  (patron) => `:(exclude,glob,icase)**/${patron}`,
);

export const revisarTipos = tool({
  description: 'Revisa los tipos del proyecto con tsc (no genera archivos). Úsala después de cambiar código.',
  inputSchema: z.object({}),
  execute: async () => ejecutar(process.execPath, [TSC, '--noEmit', '--pretty', 'false']),
});

export const consultarGit = tool({
  description:
    'Consulta el repositorio: "estado" (archivos cambiados y nuevos), "diff" (cambios aún sin commit en ' +
    'archivos ya versionados) o "log" (últimos commits).',
  inputSchema: z.object({ accion: z.enum(['estado', 'diff', 'log']) }),
  execute: async ({ accion }) => {
    if (accion === 'estado') return git('status', '--short', '--branch', '--untracked-files=all', '--', '.');
    if (accion === 'log') return git('log', '--oneline', '-15', '--no-show-signature');
    return git('diff', 'HEAD', '--no-ext-diff', '--no-textconv', '--no-color', '--', '.', ...SIN_PRIVADOS);
  },
});

export const hacerCommit = tool({
  description: 'Hace un commit solo con los archivos indicados. Revisa antes el estado y el diff.',
  inputSchema: z.object({
    archivos: z.array(z.string().min(1)).min(1).max(50).describe('Rutas relativas de archivos, no carpetas'),
    mensaje: z.string().min(5).max(200),
  }),
  execute: async ({ archivos, mensaje }) => {
    for (const archivo of archivos) {
      const relativa = path.relative(RAIZ, path.resolve(RAIZ, archivo));
      if (relativa.startsWith('..') || path.isAbsolute(relativa) || bloqueada(relativa)) {
        return { ok: false, salida: `No se permite el archivo ${archivo}` };
      }
      // Una carpeta (o ".") podría arrastrar archivos privados
      const info = await stat(path.resolve(RAIZ, relativa)).catch(() => null);
      if (info?.isDirectory() || relativa === '') return { ok: false, salida: `${archivo} es una carpeta` };
    }
    // --literal-pathspecs: "*" o ":(...)" se toman como texto, no como patrón
    const agregado = await git('--literal-pathspecs', 'add', '--', ...archivos);
    if (!agregado.ok) return agregado;
    return git('--literal-pathspecs', 'commit', '-m', mensaje, '--', ...archivos);
  },
});