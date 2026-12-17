#!/usr/bin/env bash
# Starts a throwaway Postgres for development and loads the CareerDesk migrations.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PG_BIN:-/usr/lib/postgresql/16/bin}; DATA=${PG_DATA:-/tmp/careerdesk-pg}; PORT=${PG_PORT:-54329}
RUN=(); [ "$(id -u)" = 0 ] && RUN=(runuser -u postgres --)
if [ ! -d "$DATA" ]; then
  mkdir -p "$DATA"; [ "$(id -u)" = 0 ] && chown postgres "$DATA"
  "${RUN[@]}" "$BIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
fi
"${RUN[@]}" "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1 || \
  "${RUN[@]}" "$BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/log" -w start >/dev/null
P=(psql -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -c 'drop database if exists careerdesk with (force)' -c 'create database careerdesk'
cat local/bootstrap.sql supabase/migrations/*.sql | "${P[@]}" -d careerdesk
echo "Database ready: postgresql://postgres@127.0.0.1:$PORT/careerdesk"
