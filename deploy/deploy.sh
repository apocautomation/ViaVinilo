#!/bin/sh
# Deploy en el VPS: compila y levanta los servicios pedidos, y limpia lo que Docker deja (D-163).
# Uso: sh deploy/deploy.sh api web worker pwa
set -e
cd "$(dirname "$0")/.."
COMPOSE="docker compose -f deploy/docker-compose.prod.yml"
[ "$#" -gt 0 ] || { echo "Uso: sh deploy/deploy.sh <servicio>..." >&2; exit 1; }
# Antes del build también: con el disco lleno, el build falla y no llegaría a limpiar.
docker image prune -f
$COMPOSE build "$@"
$COMPOSE up -d "$@"
# Solo imágenes sin etiqueta (las versiones viejas que reemplazó este build) y caché de más de un día.
# No toca imágenes en uso ni volúmenes.
docker image prune -f
docker builder prune -f --filter until=24h
df -h / | tail -1
echo DEPLOY_OK
