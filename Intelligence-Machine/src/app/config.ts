export interface Config { port: number; dbPath: string; anthropicKey: string | null; model: string; operatorKey: string | null; baseUrl: string }
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8787),
    dbPath: env.APTLY_DB_PATH || "data/aptly.db",
    anthropicKey: env.ANTHROPIC_API_KEY?.trim() || null,
    model: env.APTLY_MODEL || "claude-sonnet-5-5",
    operatorKey: env.APTLY_OPERATOR_KEY?.trim() || null,
    baseUrl: (env.APTLY_BASE_URL || `http://localhost:${env.PORT ?? 8787}`).replace(/\/$/, ""),
  };
}
