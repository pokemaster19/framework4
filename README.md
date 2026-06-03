# Практическое задание 4: Отказоустойчивый веб-сервис

Это реализация учебной веб-службы, которая моделирует процесс из нескольких шагов, выдерживает повторную доставку событий и частичные сбои.

## Установка и запуск

1.  **Установите зависимости:**
    Откройте терминал в папке `task4_framework` и выполните:
    ```bash
    npm install
    ```

2.  **Запустите сервер:**
    ```bash
    npm start
    ```
    Сервер запустится на порту 3000 (по умолчанию) и будет готов принимать запросы.

## Как использовать

Сервис управляется через единственный API эндпоинт `POST /api/events`.

**Обязательные заголовки:**
*   `X-Idempotency-Key`: Уникальный ключ для каждого нового события (например, `uuidgen` или просто `event-1`, `event-2`). Повторная отправка события с тем же ключом не изменит состояние.
*   `X-Correlation-ID`: (Опционально) Сквозной идентификатор для трассировки запросов. Если не указан, генерируется автоматически.

**Тело запроса (JSON):**
*   `processKey`: Строка, однозначно определяющая процесс (например, `booking-123`).
*   `type`: Тип события, один из: `ПринятьЗаявку`, `Забронировать`, `ВыдатьДоступ`, `Завершить`.

### Пример сценария (успешный)

Давайте проведем процесс `booking-proc-1` по всем шагам.

1.  **Принять заявку**
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-1" 
    -d '{ "processKey": "booking-proc-1", "type": "ПринятьЗаявку" }'
    ```
    Ответ покажет, что состояние изменилось на `ЗаявкаПринята`.

2.  **Забронировать ресурс**
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-2" 
    -d '{ "processKey": "booking-proc-1", "type": "Забронировать" }'
    ```
    Ответ: `РесурсЗабронирован`.

3.  **Выдать доступ** (для этого процесса имитация сбоя не сработает)
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-3" 
    -d '{ "processKey": "booking-proc-1", "type": "ВыдатьДоступ" }'
    ```
    Ответ: `ДоступВыдан`.

4.  **Завершить**
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-4" 
    -d '{ "processKey": "booking-proc-1", "type": "Завершить" }'
    ```
    Ответ: `Завершён`.

### Пример сценария (сбой и компенсация)

Теперь используем процесс `booking-proc-2`, для которого сработает имитация сбоя.

1.  **Принять заявку**
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-5" 
    -d '{ "processKey": "booking-proc-2", "type": "ПринятьЗаявку" }'
    ```
    Ответ: `ЗаявкаПринята`.

2.  **Забронировать ресурс**
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-6" 
    -d '{ "processKey": "booking-proc-2", "type": "Забронировать" }'
    ```
    Ответ: `РесурсЗабронирован`.

3.  **Выдать доступ** (этот шаг вызовет ошибку)
    ```bash
    curl -X POST http://localhost:3000/api/events 
    -H "Content-Type: application/json" 
    -H "X-Idempotency-Key: event-7" 
    -d '{ "processKey": "booking-proc-2", "type": "ВыдатьДоступ" }'
    ```
    Ответ покажет, что состояние изменилось на `КомпенсацияВыполнена`. В логах сервера вы увидите сообщения о сбое и выполнении компенсации.

## Наблюдаемость

### 1. Логи

Все важные события (переходы, ошибки, повторы, компенсации) выводятся в консоль в формате JSON и содержат `correlationId`.

### 2. Метрики

Метрики доступны по адресу `http://localhost:3000/metrics`. Вы можете открыть этот URL в браузере или использовать с системами мониторинга типа Prometheus.

### 3. Проверки здоровья

*   **Liveness (`/healthz`):** Проверяет, что процесс сервера запущен и отвечает.
    ```bash
    curl http://localhost:3000/healthz
    ```
*   **Readiness (`/readyz`):** Проверяет, готова ли служба принимать трафик.
    ```bash
    curl http://localhost:3000/readyz
    ```
