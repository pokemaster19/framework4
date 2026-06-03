import client from "prom-client";

export function createMetrics() {
  const register = new client.Registry();

  client.collectDefaultMetrics({ register });

  const transitions = new client.Counter({
    name: "state_machine_transitions_total",
    help: "Total number of state machine transitions",
    labelNames: ["from", "to", "status"],
    registers: [register],
  });

  const retries = new client.Counter({
    name: "state_machine_retries_total",
    help: "Total number of retried (idempotent) events",
    labelNames: ["process_key", "idempotency_key"],
    registers: [register],
  });

  const compensations = new client.Counter({
    name: "state_machine_compensations_total",
    help: "Total number of compensations",
    labelNames: ["process_key", "state"],
    registers: [register],
  });

  const latency = new client.Histogram({
    name: "state_machine_step_latency_seconds",
    help: "Latency of each state machine step",
    labelNames: ["step"],
    registers: [register],
  });

  return {
    register,
    metrics: {
      transitions,
      retries,
      compensations,
      latency,
    },
  };
}
