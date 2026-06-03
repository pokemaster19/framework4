const levels = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export function createLogger({ level: minLevel, correlationId }) {
  const levelNum = levels[minLevel] ?? levels.info;

  function log(level, message, data) {
    if (levels[level] < levelNum) return;

    const entry = {
      timestamp: new Date().toISOString(),
      level,
      correlationId,
      message,
      ...data,
    };
    console.log(JSON.stringify(entry));
  }

  return {
    debug: (message, data) => log("debug", message, data),
    info: (message, data) => log("info", message, data),
    warn: (message, data) => log("warn", message, data),
    error: (message, data) => log("error", message, data),
  };
}
