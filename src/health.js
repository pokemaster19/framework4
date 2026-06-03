// Флаг для имитации критической деградации
let isDegraded = false;

export function createHealthChecker() {
  function setDegraded(value) {
    isDegraded = !!value;
  }

  function getLiveness() {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }

  function getReadiness() {
    if (isDegraded) {
      return {
        status: "degraded",
        timestamp: new Date().toISOString(),
        reason: "Критическая деградация службы",
      };
    }
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }

  return {
    setDegraded,
    getLiveness,
    getReadiness,
  };
}
