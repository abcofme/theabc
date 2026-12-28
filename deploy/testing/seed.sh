#!/usr/bin/env bash
# Однократная инициализация пустой тестовой базы на сервере приложения.
set -euo pipefail

stand=(docker compose --env-file /etc/theabc-test/stand.env -p theabc-test -f /opt/theabc-test/compose.yaml)
test_sql() {
    "${stand[@]}" exec -T test-db psql -X -U tester -d theabc_test -v ON_ERROR_STOP=1 "$@"
}
if [ "$(test_sql -Atc 'SELECT count(*) FROM tests')" != 0 ]; then
    echo "На стенде уже есть тесты. Импорт отменён." >&2
    exit 1
fi

# Только справочники. results — шкалы интерпретации, ответы людей хранятся в progresses.
(
    cd /opt/theabc
    docker compose exec -T db sh -ec '
        PGOPTIONS="-c default_transaction_read_only=on" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
            -a --no-owner --no-acl -t public.categories -t public.tests -t public.questions \
            -t public.answers -t public.results
    ' || exit 1
    for table in categories tests questions answers results; do
        echo "SELECT setval(pg_get_serial_sequence('$table', 'id'), max(id)) FROM $table;"
    done
    echo "COMMIT;"
) | { echo 'BEGIN;'; cat; } | test_sql -q

"${stand[@]}" exec -T test-api python - <<'PY'
import asyncio
from datetime import datetime, timedelta

from backend.database import async_session
from backend.database.models import User
from deploy.testing.app import accounts


async def seed():
    async with async_session.begin() as s:
        for name, account in accounts.items():
            premium = name == "tester1"
            s.add(User(id=account["id"], tg_first_name="Тест · " + name,
                       premium_until=datetime.utcnow() + timedelta(days=365) if premium else None,
                       balance=0 if premium else 300, diary_reminders=False, admin=False))


asyncio.run(seed())
PY
