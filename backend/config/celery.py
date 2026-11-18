"""
backend/config/celery.py

Celery application entrypoint. Imported via config/__init__.py so
`@shared_task`-decorated functions in core/tasks.py bind to this app
instance, and so `celery -A config worker` / `celery -A config beat`
resolve correctly.
"""

import os
import ssl

from celery import Celery
from celery.signals import worker_ready

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

app = Celery("watchtracker")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Only set when the URL actually opts into TLS (`rediss://`, e.g. Upstash
# in production) — celery-redis raises E_REDIS_SSL_PARAMS_AND_SCHEME_MISMATCH
# if these are set against a plain `redis://` URL, which broke every local
# Docker Compose worker/beat process (they use `redis://redis:6379/0`).
if app.conf.broker_url and app.conf.broker_url.startswith("rediss://"):
    app.conf.broker_use_ssl = {
        "ssl_cert_reqs": ssl.CERT_NONE,
    }

if app.conf.result_backend and app.conf.result_backend.startswith("rediss://"):
    app.conf.redis_backend_use_ssl = {
        "ssl_cert_reqs": ssl.CERT_NONE,
    }


@worker_ready.connect
def _sync_shows_on_boot(sender, **kwargs):
    # Render's free container sleeps when idle and beat starts with a fresh
    # schedule on every wake, so the 00/06/12/18 UTC sync-active-shows ticks
    # that fall inside a sleep are simply lost — new episodes then never get
    # cached. Catch up once per boot; refresh_show_cache's TTLs keep it cheap.
    sender.app.send_task("core.tasks.sync_active_shows")
