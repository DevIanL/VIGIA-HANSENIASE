FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
COPY . .
# Estaticos do admin e do DRF em /app/staticfiles, servidos pelo WhiteNoise quando
# DEBUG esta desligado (homologacao, ADR 08). No compose de desenvolvimento o bind
# mount de ./backend esconde esta pasta, e o runserver serve os estaticos direto.
RUN python manage.py collectstatic --noinput
# O entrypoint espera o banco e (so no servico `backend`) roda as migracoes.
# O CMD abaixo vale para o servidor web; celery-worker e celery-beat sobrescrevem
# o comando no compose, mas passam pelo mesmo entrypoint.
ENTRYPOINT ["/entrypoint.sh"]
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
