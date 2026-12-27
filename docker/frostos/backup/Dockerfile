# Encrypted backups of the FrostOS stack (docs/architecture/frostos-stack.md).
# Ubuntu, as the app's image: its PostgreSQL 16 client matches the server.
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends \
        age ca-certificates postgresql-client-16 python3 rclone tini \
    && rm -rf /var/lib/apt/lists/* \
    && userdel --remove ubuntu \
    && useradd --uid 1000 --no-create-home --shell /usr/sbin/nologin frostos \
    && mkdir /data /backups /keys && chown frostos:frostos /data /backups /keys
WORKDIR /app
COPY frostos_backup/ frostos_backup/
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER frostos
# Unhealthy means a copy is overdue; `status` says which.
HEALTHCHECK --interval=5m --start-period=2m --timeout=10s \
    CMD ["python3", "-m", "frostos_backup", "status"]
ENTRYPOINT ["tini", "--", "python3", "-m", "frostos_backup"]
CMD ["run"]
