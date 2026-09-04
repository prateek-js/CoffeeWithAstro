# Pinned to a GCC-13-era snapshot: pyswisseph's legacy C sources fail to
# compile under GCC 14 (implicit-function-declaration warnings became errors).
FROM python:3.12.4-slim-bookworm

WORKDIR /app

# Install system dependencies required for building pyswisseph (C extension)
# and for download_ephe.sh (curl).
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Fetch Swiss Ephemeris data files (sepl_18.se1, semo_18.se1) at build time so
# they are present at ./ephe — the path pyswisseph is pointed at via
# EPHE_PATH (default ./ephe, see app/config.py and app/main.py lifespan).
# To use pre-downloaded files instead, comment out the RUN below and
# uncomment the COPY: the .se1 files are large binary data and are
# intentionally not committed to the repository (backend/ephe/.gitkeep).
COPY download_ephe.sh ./
RUN chmod +x download_ephe.sh && ./download_ephe.sh ./ephe
# COPY ephe/ ./ephe/

COPY app/ ./app/

EXPOSE 8000

CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
