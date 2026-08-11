import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const here = dirname(fileURLToPath(import.meta.url));

/** Raiz del monorepo (backend/src/config.ts -> ../..). */
export const repoRoot = resolve(here, "..", "..");

// `.env` conserva la compatibilidad y actua como override local no versionado.
// El fichero por entorno aporta despues los valores seguros del repositorio sin
// sobrescribir ni el entorno del proceso ni lo que el desarrollador tenga en
// `.env`. En contenedores, Compose inyecta el entorno y dotenv tampoco lo pisa.
const environmentName = process.env.NODE_ENV ?? "development";
loadDotenv({
  path: [
    resolve(repoRoot, ".env"),
    resolve(repoRoot, `.env.${environmentName}`),
  ],
  quiet: true,
});

function positiveInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  options: { allowZero?: boolean } = {},
): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  const minimum = options.allowZero === true ? 0 : 1;
  if (!Number.isInteger(value) || value < minimum) {
    throw new Error(`${name} debe ser un entero ${minimum === 0 ? "no negativo" : "positivo"}.`);
  }
  return value;
}

function url(env: NodeJS.ProcessEnv, name: string, fallback: string): string {
  const value = env[name] ?? fallback;
  try {
    return new URL(value).toString();
  } catch {
    throw new Error(`${name} debe ser una URL valida.`);
  }
}

function origin(env: NodeJS.ProcessEnv, name: string, fallback: string): string {
  const value = url(env, name, fallback);
  const parsed = new URL(value);
  if (parsed.pathname !== "/" || parsed.search !== "" || parsed.hash !== "") {
    throw new Error(`${name} debe contener solo el origen, sin ruta, query ni fragmento.`);
  }
  // URL serializa el raiz con una barra; la cabecera Origin no la lleva y CORS
  // exige una coincidencia exacta.
  return parsed.origin;
}

function database(env: NodeJS.ProcessEnv) {
  if (env.DATABASE_URL !== undefined && env.DATABASE_URL !== "") {
    return { connectionString: url(env, "DATABASE_URL", "") };
  }

  // En contenedores se pasan los campos por separado. Insertar una contrasena
  // directamente en una URL rompe con caracteres validos como @, #, : o %.
  // node-postgres acepta estos mismos datos sin ninguna codificacion especial.
  if (env.PGHOST !== undefined && env.PGHOST !== "") {
    const required = (name: "PGUSER" | "PGPASSWORD" | "PGDATABASE"): string => {
      const value = env[name];
      if (value === undefined || value === "") {
        throw new Error(`${name} es obligatorio cuando se define PGHOST.`);
      }
      return value;
    };

    return {
      host: env.PGHOST,
      port: positiveInteger(env, "PGPORT", 5432),
      user: required("PGUSER"),
      password: required("PGPASSWORD"),
      database: required("PGDATABASE"),
    };
  }

  return {
    connectionString: "postgres://phoenix:phoenix@127.0.0.1:5433/phoenix_knowledge",
  };
}

/**
 * Configuracion del pipeline de traduccion.
 *
 * `provider: "auto"` intenta Ollama local y usa Claude solo como respaldo.
 * LibreTranslate queda disponible de forma explicita para diagnostico, pero no
 * forma parte de la cadena automatica porque no admite contexto ni glosario.
 *
 * La clave NO se valida ni se registra en ningun sitio; solo se lee.
 */
function translation(env: NodeJS.ProcessEnv) {
  const provider = env.TRANSLATION_PROVIDER ?? "auto";
  if (!["auto", "ollama", "anthropic", "libretranslate"].includes(provider)) {
    throw new Error("TRANSLATION_PROVIDER debe ser auto, ollama, anthropic o libretranslate.");
  }

  const apiKey = env.ANTHROPIC_API_KEY;

  return {
    provider: provider as "auto" | "ollama" | "anthropic" | "libretranslate",
    /**
     * Modelo del proveedor con contexto. Configurable a proposito: Xpansive es un
     * proyecto pequeño y el coste importa, asi que quien despliega decide entre
     * calidad y precio sin tocar codigo. El valor por defecto es el modelo
     * general; `claude-haiku-4-5` es la alternativa barata si el gasto aprieta.
     */
    model: env.TRANSLATION_MODEL ?? "claude-opus-5",
    anthropicApiKey: apiKey === undefined || apiKey === "" ? undefined : apiKey,
    ollamaUrl: url(env, "OLLAMA_URL", "http://127.0.0.1:11434"),
    ollamaModel: env.OLLAMA_MODEL ?? "qwen3:4b-instruct",
    ollamaContextTokens: positiveInteger(env, "OLLAMA_CONTEXT_TOKENS", 8_192),
    ollamaKeepAlive: env.OLLAMA_KEEP_ALIVE ?? "10m",
    ollamaTimeoutMs: positiveInteger(env, "OLLAMA_TIMEOUT_MS", 900_000),
    url: url(env, "TRANSLATION_URL", "http://127.0.0.1:5000"),
    batchSize: positiveInteger(env, "TRANSLATION_BATCH_SIZE", 5),
    timeoutMs: positiveInteger(env, "TRANSLATION_TIMEOUT_MS", 120_000),
    /** Intentos totales de un job antes de darlo por fallido. */
    maxAttempts: positiveInteger(env, "TRANSLATION_MAX_ATTEMPTS", 5),
  } as const;
}

function boolean(env: NodeJS.ProcessEnv, name: string, fallback: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${name} debe ser "true" o "false".`);
}

function list(env: NodeJS.ProcessEnv, name: string, fallback: string[]): string[] {
  const raw = env[name];
  const values = raw === undefined || raw === "" ? fallback : raw.split(",").map((item) => item.trim()).filter(Boolean);
  if (values.length === 0) throw new Error(`${name} debe contener al menos un valor.`);
  return [...new Set(values)];
}

/**
 * Construye y valida la configuracion en un unico sitio. Se exporta para poder
 * comprobar entradas invalidas sin mutar el entorno global del proceso.
 */
export function parseConfig(env: NodeJS.ProcessEnv) {
  const nodeEnv = env.NODE_ENV ?? "development";
  if (!["development", "test", "production"].includes(nodeEnv)) {
    throw new Error("NODE_ENV debe ser development, test o production.");
  }

  const secureCookies = boolean(env, "COOKIE_SECURE", nodeEnv === "production");
  if (nodeEnv === "production" && !secureCookies) {
    throw new Error("COOKIE_SECURE no puede estar desactivado en production.");
  }

  const port = positiveInteger(env, "PORT", 3001);
  if (port > 65_535) throw new Error("PORT no puede ser mayor que 65535.");

  return {
    nodeEnv,
    database: database(env),
    port,
    migrationsDir: resolve(repoRoot, "db", "migrations"),
    /** Objetos Markdown inmutables, separados de PostgreSQL. */
    contentDir: resolve(env.CONTENT_DIR ?? resolve(repoRoot, "var", "content")),
    translation: translation(env),

    /**
     * Origen del frontend al que se le permiten peticiones con credenciales.
     * Debe ser solo esquema + host + puerto: CORS compara el origen exactamente.
     */
    frontendOrigin: origin(env, "FRONTEND_ORIGIN", "http://localhost:5173"),

    /** Marca la cookie de sesion como `Secure`; obligatoria en produccion. */
    secureCookies,

    /** Numero de proxies de confianza entre Internet y Express. Cero en local. */
    trustProxyHops: positiveInteger(env, "TRUST_PROXY_HOPS", 0, { allowZero: true }),

    loginRateLimit: {
      windowMs: positiveInteger(env, "LOGIN_RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
      maxFailuresPerIdentifier: positiveInteger(
        env,
        "LOGIN_RATE_LIMIT_IDENTIFIER_MAX",
        10,
      ),
      maxFailuresPerIp: positiveInteger(env, "LOGIN_RATE_LIMIT_IP_MAX", 50),
    },
    agentRateLimit: {
      windowMs: positiveInteger(env, "AGENT_RATE_LIMIT_WINDOW_MS", 60 * 1000),
      maxRequests: positiveInteger(env, "AGENT_RATE_LIMIT_MAX", 300),
    },
    mcp: {
      apiBaseUrl: url(env, "MCP_API_BASE_URL", `http://127.0.0.1:${port}/api`).replace(/\/$/, ""),
      allowedHosts: list(env, "MCP_ALLOWED_HOSTS", nodeEnv === "production" ? ["api.xpansive.org", "xpansive.org"] : ["127.0.0.1", "localhost"]),
      allowedOrigins: list(env, "MCP_ALLOWED_ORIGINS", [origin(env, "FRONTEND_ORIGIN", "http://localhost:5173")]),
    },
  } as const;
}

export const config = parseConfig(process.env);
