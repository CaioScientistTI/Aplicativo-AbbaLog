import os
from pathlib import Path

import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me"
)
IS_VERCEL = bool(os.environ.get("VERCEL"))
DEBUG = os.environ.get("DJANGO_DEBUG", "false" if IS_VERCEL else "true").lower() == "true"

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if h.strip()
]
if IS_VERCEL:
    ALLOWED_HOSTS.extend([".vercel.app", "127.0.0.1", "localhost"])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "core",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "DJANGO_CORS_ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if o.strip()
]
if IS_VERCEL:
    CORS_ALLOWED_ORIGIN_REGEXES = [r"^https://.*\.vercel\.app$"]
CORS_ALLOW_CREDENTIALS = True

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# PostgreSQL em todos os ambientes reais (DATABASE_URL ou POSTGRES_URL do Neon/Vercel).
# Em ambiente serverless sem Postgres ainda conectado, usa /tmp para nao falhar com filesystem readonly.
_db_url = (
    os.environ.get("DATABASE_URL")
    or os.environ.get("POSTGRES_URL")
    or os.environ.get("POSTGRES_PRISMA_URL")
)
_default_sqlite = (
    "sqlite:////tmp/abbalog_ephemeral.sqlite3"
    if IS_VERCEL
    else f"sqlite:///{BASE_DIR / 'db.sqlite3'}"
)
DATABASES = {
    "default": dj_database_url.parse(
        _db_url or _default_sqlite,
        conn_max_age=0 if IS_VERCEL else 60,
        ssl_require=bool(_db_url and _db_url.startswith("postgres")),
    )
}
DATABASE_IS_EPHEMERAL = bool(IS_VERCEL and not _db_url)
REQUIRE_PERSISTENT_DB = os.environ.get("REQUIRE_PERSISTENT_DB", "false").lower() == "true"
if REQUIRE_PERSISTENT_DB and DATABASE_IS_EPHEMERAL:
    from django.core.exceptions import ImproperlyConfigured

    raise ImproperlyConfigured(
        "REQUIRE_PERSISTENT_DB=true exige DATABASE_URL ou POSTGRES_URL configurada (PostgreSQL persistente)."
    )

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# Storage privado para fotos (nunca exposto como arquivo estatico publico)
PRIVATE_MEDIA_ROOT = Path(
    os.environ.get(
        "PRIVATE_MEDIA_ROOT",
        "/tmp/abbalog_private_media" if IS_VERCEL else str(BASE_DIR / "private_media"),
    )
)
BLOB_READ_WRITE_TOKEN = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
MAX_PHOTO_BYTES = int(os.environ.get("MAX_PHOTO_BYTES", str(1_500_000)))

# Provisionamento protegido do primeiro Gestor (uso unico, fora do codigo-fonte)
GESTOR_BOOTSTRAP_CODE = os.environ.get("GESTOR_BOOTSTRAP_CODE", "").strip()

# Protecao contra forca bruta em PIN e spam de leads (persistida em banco)
LOGIN_MAX_ATTEMPTS_ACCOUNT = int(os.environ.get("LOGIN_MAX_ATTEMPTS_ACCOUNT", "5"))
LOGIN_MAX_ATTEMPTS_ORIGIN = int(os.environ.get("LOGIN_MAX_ATTEMPTS_ORIGIN", "12"))
LOGIN_WINDOW_MINUTES = int(os.environ.get("LOGIN_WINDOW_MINUTES", "15"))
LEAD_RATE_LIMIT_MAX = int(os.environ.get("LEAD_RATE_LIMIT_MAX", "8"))

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

SESSION_TTL_HOURS = int(os.environ.get("SESSION_TTL_HOURS", "12"))

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "core.authentication.EmployeeTokenAuthentication",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
}
