#!/usr/bin/env bash
# Aplica el esquema completo en una base vacía y corre las pruebas de permisos.
# Usa las variables PG* (PGHOST, PGUSER...) para elegir el servidor.
set -euo pipefail
cd "$(dirname "$0")/.."
db="ibc_test_$$"
createdb "$db"
trap 'dropdb --force "$db"; psql -q -d postgres -c "drop role if exists anonymous" -c "drop role if exists authenticated" >/dev/null' EXIT
run() { psql -q -X -v ON_ERROR_STOP=1 -d "$db" "$@" >/dev/null; }
run -f tests/stub.sql
for f in schema.sql 002_panel.sql 003_seguridad.sql 004_borrado.sql 005_endurecimiento.sql; do run -f "$f"; done
run -f 005_endurecimiento.sql   # debe poder repetirse
psql -q -X -d "$db" -f tests/rls.sql | grep -E "PASARON|FALLA"
