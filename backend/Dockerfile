# Built from the repo root (see compose.yaml): the youth app, the API, migrations and Cypher files.

# 1) Build the youth app (frontend/) in live mode, served by the API at /app
FROM node:22.12-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN VITE_API_URL=/ npm run build

# 2) The API
FROM python:3.12.8-slim
WORKDIR /srv/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/data ./data
COPY database /srv/database
COPY --from=web /web/dist /srv/frontend/dist
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
