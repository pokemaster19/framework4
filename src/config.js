import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const res = {};
  for (const a of argv) {
    if (!a.startsWith("--")) continue;
    const s = a.slice(2);
    const i = s.indexOf("=");
    if (i < 0) continue;
    const k = s.slice(0, i);
    const v = s.slice(i + 1);
    res[k] = v;
  }
  return res;
}

function readFileConfig(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (e) {
    console.warn(`Не удалось прочитать файл конфигурации ${filePath}, используется конфигурация по-умолчанию`);
    return {};
  }
}

function buildConfig({ fileCfg, env, args }) {
  const c = structuredClone(fileCfg ?? {});
  const app = c.app ?? {};
  c.app = app;

  if (env.APP_PORT) app.port = Number(env.APP_PORT);
  if (env.APP_LOG_LEVEL) app.logLevel = env.APP_LOG_LEVEL;

  if (args.port) app.port = Number(args.port);
  if (args.logLevel) app.logLevel = args.logLevel;

  return c;
}

export function validateConfig(cfg) {
  const errors = [];
  const app = cfg.app ?? {};

  const port = Number(app.port);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    errors.push("Порт задан неверно, значение должно быть целым числом от 1 до 65535");
  }

  return errors;
}

export function resolveConfigFromThreeSources({ configPath, env, argv }) {
  const fileCfg = readFileConfig(configPath);
  const args = parseArgs(argv);
  const cfg = buildConfig({ fileCfg, env, args });
  return cfg;
}

export function defaultConfigPath() {
  return path.resolve(process.cwd(), "config", "appsettings.json");
}

export function getConfig(cfg) {
  return {
    port: Number(cfg.app?.port ?? 3000),
    logLevel: String(cfg.app?.logLevel ?? "info"),
  };
}
