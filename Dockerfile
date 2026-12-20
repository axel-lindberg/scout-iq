# The API as deployed on Cloud Run: serves a prediction snapshot, never trains (see snapshot.py).
#   docker build -t scout-iq-api .
#   docker run -p 8080:8080 -v "$PWD/snapshot:/snapshot/latest:ro" scout-iq-api
# On Cloud Run the snapshot bucket is mounted at /snapshot, so /snapshot/latest is its latest/ folder.
FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/app/src \
    SCOUT_AI=off \
    SCOUT_SNAPSHOT=/snapshot/latest \
    PORT=8080

WORKDIR /app
COPY requirements-serve.txt .
RUN pip install -r requirements-serve.txt
COPY src/ src/

RUN useradd --system --uid 10001 app
USER app

# --factory: uvicorn calls build_default_app(), which loads the snapshot once at startup.
CMD exec uvicorn scout_iq.api:build_default_app --factory --host 0.0.0.0 --port "$PORT" \
    --proxy-headers --forwarded-allow-ips='*' --no-access-log
