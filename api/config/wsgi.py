import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

application = get_wsgi_application()

# Em ambiente Vercel serverless, garante aplicacao idempotente das migracoes no cold start
if os.environ.get("VERCEL"):
    try:
        from django.core.management import call_command

        call_command("migrate", interactive=False, verbosity=0)
    except Exception as exc:
        os.environ["ABBA_MIGRATE_ERROR"] = f"{type(exc).__name__}: {exc}"[:300]

app = application
