const processes = new Map();
const idempotencyKeys = new Map();

const State = {
  New: "Новый",
  RequestAccepted: "ЗаявкаПринята",
  ResourceBooked: "РесурсЗабронирован",
  AccessGranted: "ДоступВыдан",
  Completed: "Завершён",
  CompensationPerformed: "КомпенсацияВыполнена",
  Error: "Ошибка",
};

const Event = {
  AcceptRequest: "ПринятьЗаявку",
  BookResource: "Забронировать",
  GrantAccess: "ВыдатьДоступ",
  Complete: "Завершить",
};

// Имитация шага, который может завершиться сбоем
async function grantAccessStep(processKey, logger) {
  // Для демонстрации, каждый второй процесс на этом шаге будет сбоить
  const shouldFail = (parseInt(processKey.slice(-1), 16) || 0) % 2 === 0;

  await new Promise(resolve => setTimeout(resolve, 100)); // имитация работы

  if (shouldFail) {
    logger.warn("Имитация сбоя на шаге 'ВыдатьДоступ'", { processKey });
    throw new Error("Сбой при выдаче доступа");
  }
  
  return { success: true };
}

async function transition(process, event, { logger, metrics }) {
  const endLatency = metrics.latency.startTimer({ step: event.type });
  const fromState = process.state;

  try {
    switch (fromState) {
      case State.New:
        if (event.type === Event.AcceptRequest) {
          process.state = State.RequestAccepted;
        }
        break;
      case State.RequestAccepted:
        if (event.type === Event.BookResource) {
          process.state = State.ResourceBooked;
        }
        break;
      case State.ResourceBooked:
        if (event.type === Event.GrantAccess) {
          await grantAccessStep(process.key, logger);
          process.state = State.AccessGranted;
        }
        break;
      case State.AccessGranted:
        if (event.type === Event.Complete) {
          process.state = State.Completed;
        }
        break;
    }

    if (process.state !== fromState) {
      metrics.transitions.inc({ from: fromState, to: process.state, status: 'success' });
      logger.info("Переход в новое состояние", { processKey: process.key, from: fromState, to: process.state });
    }
  } catch (error) {
    const toState = State.Error;
    metrics.transitions.inc({ from: fromState, to: toState, status: 'error' });
    logger.error("Ошибка перехода состояния", { processKey: process.key, from: fromState, error: error.message });

    // Компенсация
    if (fromState === State.ResourceBooked && event.type === Event.GrantAccess) {
      process.state = State.CompensationPerformed;
      metrics.compensations.inc({ process_key: process.key, state: fromState });
      logger.info("Выполнена компенсация", { processKey: process.key, from: fromState, to: process.state });
    } else {
      process.state = toState;
    }
  } finally {
    endLatency();
  }

  return process;
}

export function createStateMachine({ logger, metrics }) {
  function getProcessState(processKey) {
    return processes.get(processKey) ?? { key: processKey, state: State.New };
  }

  async function handleEvent(event) {
    const { processKey, idempotencyKey, type } = event;

    const process = getProcessState(processKey);
    processes.set(processKey, process);

    let idemKeysForProcess = idempotencyKeys.get(processKey);
    if (!idemKeysForProcess) {
      idemKeysForProcess = new Set();
      idempotencyKeys.set(processKey, idemKeysForProcess);
    }

    if (idemKeysForProcess.has(idempotencyKey)) {
      logger.info("Обнаружен повторный запрос (идемпотентность)", { processKey, idempotencyKey });
      metrics.retries.inc({ process_key: processKey, idempotency_key: idempotencyKey });
      return { ...process, status: "already_processed" };
    }

    idemKeysForProcess.add(idempotencyKey);

    const updatedProcess = await transition(process, event, { logger, metrics });
    return { ...updatedProcess, status: "processed" };
  }
  
  return {
    handleEvent,
    getProcessState,
  }
}
