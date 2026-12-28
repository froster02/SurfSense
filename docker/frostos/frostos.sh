#!/usr/bin/env bash
# docker compose for the FrostOS stack, with its private folder outside the
# checkout. The first run creates that folder and the database password.
#   ./frostos.sh up -d
set -euo pipefail
cd "$(dirname "$0")"

export FROSTOS_HOME="${FROSTOS_HOME:-$HOME/.frostos}"
umask 077
mkdir -p "$FROSTOS_HOME"/{secrets,backups,keys,rclone}
if [ ! -s "$FROSTOS_HOME/secrets/postgres_password" ]; then
  password="$(openssl rand -hex 32)"
  printf '*:*:*:*:%s\n' "$password" >"$FROSTOS_HOME/secrets/pgpass"
  printf '%s' "$password" >"$FROSTOS_HOME/secrets/postgres_password"
  # On Linux the server reads it as its own user; the folder stays private.
  chmod 644 "$FROSTOS_HOME/secrets/postgres_password"
fi
# Its own ports and image name, so an installed SurfSense keeps both.
[ -f "$FROSTOS_HOME/.env" ] || sed \
  -e 's/^SURFSENSE_PORT=.*/SURFSENSE_PORT=4931/' \
  -e 's/^SURFSENSE_HTTPS_PORT=.*/SURFSENSE_HTTPS_PORT=4945/' \
  -e 's|^SURFSENSE_IMAGE=.*|SURFSENSE_IMAGE=froster02/frostos|' \
  ../surfsense/.env.example >"$FROSTOS_HOME/.env"

# The project names the volumes. Given here, a COMPOSE_PROJECT_NAME left in the
# shell cannot join this stack to an installed SurfSense.
exec docker compose --project-name "${FROSTOS_PROJECT:-frostos}" \
  --env-file "$FROSTOS_HOME/.env" \
  -f ../surfsense/docker-compose.yml -f compose.yml "$@"
