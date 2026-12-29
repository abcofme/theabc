#!/usr/bin/env bash
# Один раз после миграций. Источник и назначение находятся в PostgreSQL полигона.
set -euo pipefail

stand=(docker compose --env-file /etc/theabc-test/stand.env -p theabc-test -f "${STAND_COMPOSE:-/opt/theabc-test/compose.yaml}")
test_sql() {
    "${stand[@]}" exec -T test-db psql -X -U tester -d theabc_preview -v ON_ERROR_STOP=1 "$@"
}
if [ "$(test_sql -Atc 'SELECT (SELECT count(*) FROM tests) + (SELECT count(*) FROM users) + (SELECT count(*) FROM categories)' </dev/null)" != 0 ]; then
    echo "Импорт возможен только в пустую базу полигона." >&2
    exit 1
fi

# Только справочники. results содержит интерпретации шкал. Ввод пользователей не копируем.
(
    "${stand[@]}" exec -T test-db pg_dump -U tester -d theabc_test \
        --data-only --no-owner --no-acl -t public.categories -t public.tests \
        -t public.questions -t public.answers -t public.results </dev/null || exit 1
    echo "COMMIT;"
) | { echo 'BEGIN;'; cat; } | test_sql -q
