import http from "node:http";
import { randomUUID } from "node:crypto";
import { resolveConfigFromThreeSources, defaultConfigPath, validateConfig, getConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createMetrics } from "./metrics.js";
import { createHealthChecker } from "./health.js";
import { createStateMachine } from "./state.js";

// --- Инициализация ---

const rawConfig = resolveConfigFromThreeSources({
  configPath: defaultConfigPath(),
  env: process.env,
  argv: process.argv.slice(2)
});

const configErrors = validateConfig(rawConfig);
if (configErrors.length > 0) {
  console.error("Запуск остановлен из-за некорректных настроек:");
  for (const e of configErrors) console.error("- " + e);
  process.exit(1);
}

const config = getConfig(rawConfig);
const { register, metrics } = createMetrics();
const health = createHealthChecker();
const mainLogger = createLogger({ level: config.logLevel, correlationId: "SYSTEM" });

// --- Сервер ---

const server = http.createServer(async (req, res) => {
  const correlationId = req.headers["x-correlation-id"] || randomUUID();
  const logger = createLogger({ level: config.logLevel, correlationId });
  
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

  try {
    if (req.method === "GET" && url.pathname === "/healthz") {
      const report = health.getLiveness();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(report));
      return;
    }

    if (req.method === "GET" && url.pathname === "/readyz") {
      const report = health.getReadiness();
      res.statusCode = report.status === "ok" ? 200 : 503;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(report));
      return;
    }

    if (req.method === "GET" && url.pathname === "/metrics") {
      res.statusCode = 200;
      res.setHeader("Content-Type", register.contentType);
      res.end(await register.metrics());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/events") {
      const idempotencyKey = req.headers["x-idempotency-key"];
      if (!idempotencyKey) {
        throw new Error("Заголовок 'X-Idempotency-Key' является обязательным");
      }

      const body = await readJson(req);
      const { processKey, type, payload } = body;
      if (!processKey || !type) {
        throw new Error("Поля 'processKey' и 'type' являются обязательными в теле запроса");
      }
      
      const stateMachine = createStateMachine({ logger, metrics });
      const result = await stateMachine.handleEvent({ processKey, idempotencyKey, type, payload });
      
      res.setHeader("X-Correlation-ID", correlationId);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(result));
      return;
    }

    res.statusCode = 404;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Маршрут не найден");

  } catch (e) {
    const isClientError = e.message.includes("обязательным");
    res.statusCode = isClientError ? 400 : 500;
    res.setHeader("Content-Type", "application/json");
    
    const errorResponse = {
      correlationId,
      message: e.message,
    };
    logger.error("Ошибка обработки запроса", { path: url.pathname, error: e.message });
    res.end(JSON.stringify(errorResponse));
  }
});

server.listen(config.port, () => {
  mainLogger.info(`Служба запущена на порту ${config.port}`);
});

// --- Вспомогательные функции ---

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", chunk => data += chunk);
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(new Error("Тело запроса не является корректным JSON"));
      }
    });
    req.on("error", reject);
  });
}
