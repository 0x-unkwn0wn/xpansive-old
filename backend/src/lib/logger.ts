export type LogLevel = "info" | "warn" | "error";

export interface LogFields {
  event: string;
  [key: string]: unknown;
}

/**
 * Un JSON por linea: legible en local y directamente ingerible por cualquier
 * colector. Quien llama decide los campos; aqui solo se fijan reloj y nivel.
 */
export function log(level: LogLevel, fields: LogFields): void {
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    ...fields,
  });
  if (level === "error") console.error(entry);
  else console.log(entry);
}

export function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { error: String(error) };
  return {
    errorName: error.name,
    errorMessage: error.message,
    ...(error.stack !== undefined ? { errorStack: error.stack } : {}),
    ...(error.cause !== undefined ? { errorCause: String(error.cause) } : {}),
  };
}
