FROM python:3.12-slim

# Prevent Python from writing .pyc files and enable unbuffered output for real-time logging
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    PORT=8000 \
    HOST=0.0.0.0

WORKDIR /app

# Install curl for container health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install existing Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy backend application source, helper scripts, and database
COPY app/ ./app/
COPY scripts/ ./scripts/
COPY seed_demo_accounts.py ./seed_demo_accounts.py
COPY arg_erp.db ./arg_erp.db

# Create runtime directories for file uploads
RUN mkdir -p /app/private_cash_uploads /app/private_buying_uploads

# Expose backend port (standard FastAPI port 8000)
EXPOSE 8000

# Health check against the existing /api/health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

# Start FastAPI after idempotent PostgreSQL schema & initial data bootstrap
CMD ["sh", "-c", "python /app/scripts/bootstrap_postgres.py && exec uvicorn app.main:app --host ${HOST:-0.0.0.0} --port ${PORT:-8000}"]

