import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

application = get_wsgi_application()

# Em ambiente Vercel serverless, garante aplicacao idempotente das migracoes no cold start
if os.environ.get("VERCEL"):
    try:
        from django.core.management import call_command

        call_command("migrate", interactive=False, verbosity=0)
    except Exception:
        # Nao derruba o boot caso outra instancia ja esteja migrando concorrentemente
        pass

app = application
