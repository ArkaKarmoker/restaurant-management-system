#!/bin/sh
set -e

echo "Waiting for PostgreSQL and applying migrations..."
attempt=1
max_attempts=20
until python manage.py migrate --noinput; do
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "Database migration failed after ${max_attempts} attempts."
    exit 1
  fi
  echo "Database not ready yet (attempt ${attempt}/${max_attempts}). Retrying in 3s..."
  attempt=$((attempt + 1))
  sleep 3
done

echo "Ensuring demo catalog, images, and settings are seeded..."
python manage.py seed_demo_data

exec gunicorn config.wsgi:application \
  --workers 2 \
  --threads 2 \
  --bind "0.0.0.0:${PORT:-8000}" \
  --timeout 120
