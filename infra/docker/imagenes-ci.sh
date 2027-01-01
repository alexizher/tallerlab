#!/usr/bin/env bash
# Descarga las imágenes base del CI. El registro de Amazon limita las descargas de los runners:
# si no responde, se bajan del espejo de Google y quedan con el nombre que esperan los Dockerfile.
set -euo pipefail

ORIGEN=public.ecr.aws/docker/library
ESPEJO=mirror.gcr.io/library

for imagen in "$@"; do
  if ! docker pull --quiet "$ORIGEN/$imagen"; then
    docker pull --quiet "$ESPEJO/$imagen"
    docker tag "$ESPEJO/$imagen" "$ORIGEN/$imagen"
  fi
done
