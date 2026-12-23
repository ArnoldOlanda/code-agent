# Agente de código con herramientas

Asistente conversacional escrito en TypeScript que usa el SDK `ai` (Vercel AI SDK) con el modelo DeepSeek. El agente puede leer y escribir archivos del proyecto, buscar en el código, ejecutar `tsc`, hacer commits con git, guardar notas y mantener memoria a largo plazo sobre el usuario.

Hay tres formas de usarlo:

| Punto de entrada | Descripción |
| --- | --- |
| `tui.ts` | Interfaz de terminal (TUI) con el agente completo. Es la forma recomendada. |
| `chat.ts` | Chat por consola (readline) con historial persistente y aprobación manual de herramientas. |
| `main.ts` | Script de ejemplo que hace una sola consulta y termina. |

## Requisitos

- Node.js ≥ 22 (usa `--env-file` y ejecución nativa de TypeScript).
- Una clave de API de DeepSeek en un archivo `.env`:

```
DEEPSEEK_API_KEY=tu_clave
```

`.env`, `historial.json`, `memoria.json` y la carpeta `notas/` están en `.gitignore`.

## Instalación y uso

```bash
npm install

# TUI (agente completo)
npm run tui

# Chat por consola
node --env-file=.env chat.ts

# Consulta única de ejemplo
node --env-file=.env main.ts

# Comprobar tipos
npx tsc --noEmit
```

## Estructura del proyecto

```
tui.ts              TUI: agente completo con todas las herramientas
chat.ts             Chat por consola con historial y aprobaciones
main.ts             Ejemplo de uso de ToolLoopAgent
historial.ts        Carga/guarda historial.json (escritura atómica)
memoria.ts          Almacén de memoria a largo plazo (memoria.json)
vista.ts            Formatea cambios para mostrarlos en la terminal
utils/fecha.ts      Utilidad de formato de fecha (dd/mm/aaaa)
tools/
  code.ts           listarArchivos, buscarEnCodigo, leerArchivo
  write.ts          crearCarpeta, crearArchivo, editarArchivo, borrarArchivo
  commands.ts       revisarTipos, consultarGit, hacerCommit
  notes.ts          guardarNota
  memory.ts         recordar, buscarMemoria
  wheater.ts        climaActual (Open-Meteo)
notas/              Notas de texto generadas por el agente (ignorada por git)
```

## Herramientas del agente

### Lectura (`tools/code.ts`)

- **`listarArchivos`** — lista las rutas relativas del proyecto (hasta 500).
- **`buscarEnCodigo`** — búsqueda literal (sin expresiones regulares) en el contenido; devuelve archivo, línea y texto, hasta 50 coincidencias.
- **`leerArchivo`** — lee un archivo con números de línea, hasta 200 líneas por llamada (parámetro `desde`).

### Escritura (`tools/write.ts`) — requieren aprobación del usuario

- **`crearCarpeta`** — crea una carpeta y las intermedias.
- **`crearArchivo`** — crea un archivo nuevo; falla si ya existe (no sobrescribe).
- **`editarArchivo`** — sustituye un fragmento exacto que debe aparecer una sola vez; conserva los saltos de línea CRLF.
- **`borrarArchivo`** — borra solo archivos; se niega con carpetas y enlaces simbólicos.

### Comandos (`tools/commands.ts`)

- **`revisarTipos`** — ejecuta `tsc --noEmit --pretty false`. No hace commit.
- **`consultarGit`** — `estado`, `diff` o `log`.
- **`hacerCommit`** (requiere aprobación) — añade y confirma solo los archivos indicados; rechaza rutas fuera del proyecto y carpetas.

### Notas y memoria

- **`guardarNota`** (requiere aprobación) — añade una línea con marca de tiempo a `notas/<nombre>.txt`.
- **`recordar`** — guarda un dato duradero sobre el usuario en `memoria.json`.
- **`buscarMemoria`** — busca recuerdos por palabras clave (sin tildes ni mayúsculas, tolera plurales).
- **`climaActual`** — clima actual de una ciudad usando geocodificación + pronóstico de Open-Meteo.

## Seguridad

Las herramientas están diseñadas con restricciones explícitas:

- **Todo queda dentro del proyecto.** Las rutas se resuelven con `realpath`, de modo que los enlaces simbólicos no permiten salir de la raíz.
- **Archivos privados bloqueados.** `.env*`, `.npmrc`, `historial*.json*`, `memoria*.json*`, `*.pem` y `*.key` no se pueden leer, modificar ni incluir en un commit, y nunca aparecen en el `diff`. Tampoco se listan `node_modules/` ni `.git/`.
- **Nombres sospechosos.** En escritura se rechazan rutas con `:` o que terminen en punto o espacio (trucos de Windows para apuntar a otro archivo).
- **Sin shell.** Los comandos se lanzan con `execFile` y argumentos separados, así que no se puede encadenar otro comando. Para git se desactivan `core.hooksPath` y `core.fsmonitor`.
- **Aprobación explícita.** En TUI y en `chat.ts`, las herramientas que escriben piden confirmación al usuario (`toolApproval: 'user-approval'`).
- **Datos corruptos que no se pierden.** Si `historial.json` o `memoria.json` están dañados, se renombran a `*.corrupto.json` en lugar de sobrescribirlos, y las escrituras usan archivo temporal + `rename`.

## Comandos del chat (`chat.ts`)

| Entrada | Efecto |
| --- | --- |
| `salir` | Termina el programa |
| `/nuevo` | Reinicia la conversación y borra el historial guardado |
| `/memoria` | Lista los recuerdos con su id |
| `/olvidar <id>` | Elimina un recuerdo |

## Memoria a largo plazo

`memoria.ts` guarda como máximo 500 recuerdos con `id`, `texto` y fecha de creación. Antes de insertar evita duplicados comparando las palabras normalizadas (minúsculas, sin tildes y sin palabras vacías). En la búsqueda puntúa coincidencias exactas y por prefijo, ordena por número de coincidencias y luego por recencia, y devuelve hasta 5 resultados.

## Notas sobre el estado actual

- `tools/wheater.ts` conserva ese nombre con errata; se importa como `./tools/wheater.ts`.
- `vista.ts` y `utils/fecha.ts` no se usan actualmente en `tui.ts` ni en `chat.ts`.
- `climaActual` está importado en `main.ts` y `chat.ts`, pero está comentado en `tui.ts`, por lo que la TUI no ofrece hoy la herramienta del clima.
- `npm test` no ejecuta pruebas reales: el proyecto no tiene tests todavía, solo la comprobación de tipos con `revisarTipos` / `tsc --noEmit`.
