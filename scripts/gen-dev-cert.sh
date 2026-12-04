#!/bin/sh
# Genera un certificado autofirmado SOLO para desarrollo en ./certs (ignorado por git).
set -e
mkdir -p certs
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout certs/dev.key -out certs/dev.crt \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
echo "Certificado generado en certs/dev.crt y certs/dev.key"
