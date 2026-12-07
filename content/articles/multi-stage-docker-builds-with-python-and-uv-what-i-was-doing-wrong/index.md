---
title: "Multi-Stage Docker Builds with Python and uv: What I Was Doing Wrong"
date: 2025-12-26
summary: "Why I stopped moving my Django virtual environment between paths, and how I got uv and Docker to reuse different parts of a build."
tags: [python, docker, uv, django]
draft: true
---

Containers and Python's `uv` package manager should be a perfect match. Fast builds, efficient dependency management, small images… what's not to love? Except when your production containers mysteriously can't import Django, rebuilds take forever despite unchanged dependencies, or development and production behave completely differently.

I was doing multi-stage builds, separating concerns, following best practices. But I was still hitting these issues. Ruff, my linter and formatter, had no business in production. I had the right idea about *what* to leave behind. It was *what I took with me* that needed work.

## What I was doing wrong

Here's the part of my old Dockerfile that looked reasonable at first glance:

```dockerfile
FROM python:3.12-slim-bookworm AS builder
RUN pip install uv==0.8.15
WORKDIR /build
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-cache --no-dev

FROM python:3.12-slim-bookworm AS production
WORKDIR /app
COPY --from=builder /build/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH"
COPY . .
```

**I moved the environment.** A script like `django-admin` installed in `/build/.venv/bin` can start with `#!/build/.venv/bin/python`. Putting `/app/.venv/bin` on `PATH` helps the shell find the script, but doesn't rewrite that first line. Calling `python` directly might still work, which made this easy to miss. My import errors were a symptom, not proof that uv had symlinked Django to a missing cache directory.

Development made things more confusing. I kept the copied venv at `/build/.venv`, put its `bin` on `PATH`, then ran `uv sync --group dev` from `/app`. By default, uv syncs the *project's* environment, `/app/.venv` in this case. I could install Ruff in one environment and look for it in the other.

**I blamed the wrong cache.** Copying `pyproject.toml` and `uv.lock` before the source was one thing I'd got right. On a Docker layer-cache hit, the entire `RUN uv sync` step is reused; nothing gets downloaded. But change the lockfile and Docker has to run that step again. `--no-cache` was an instruction to *uv*, not Docker: I was giving up the chance to reuse packages precisely when the layer couldn't help me.

## One path, two targets

Here's the setup I'd use for a single Django project. It assumes `manage.py` at the project root, a committed `uv.lock`, and a `dev` dependency group for tools like Ruff. Django **and Gunicorn** must be locked runtime dependencies, not dev tools. The production command assumes `config/wsgi.py` exports `application`; replace `config.wsgi` with your project's import path.

First, my `.dockerignore`. Without it, `COPY . .` can mix a laptop's `.venv` into the Linux environment I just built. I also don't want local secrets baked into an image.

```text
.venv/
.git/
.env
.env.*
**/__pycache__/
```

Then the Dockerfile, with production last so it's the default target:

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.12-slim-bookworm AS base
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH"

FROM base AS deps
COPY --from=ghcr.io/astral-sh/uv:0.8.15 /uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-install-project --no-dev

FROM deps AS development
COPY . .
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --group dev
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]

FROM deps AS builder
COPY . .
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev

FROM base AS production
RUN useradd --system --create-home appuser
COPY --from=builder /app /app
USER appuser
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "config.wsgi:application"]
```

No path kung-fu this time. The venv starts and ends at `/app/.venv`. Both stages inherit the **same Python base** and must target the same architecture. `UV_PYTHON_DOWNLOADS=never` keeps uv from fetching a separate interpreter that wouldn't be in the runtime image. If a Python extension needs a shared system library, that library still has to exist at runtime. Copying a venv doesn't make it portable.

Installing uv with pip wasn't inherently wrong. Copying the versioned binary just means I don't have to install it twice, and the final stage doesn't inherit it at all. `UV_LINK_MODE=copy` tells uv to copy package files from its cache rather than trying to link across the cache mount and the image filesystem. It doesn't fix interpreter paths.

The first sync skips installing the project itself, so an edit to `views.py` doesn't invalidate the dependency layer. The second sync sees the source and installs the project if it's packaged. Both syncs can reuse downloads and built wheels in the BuildKit cache mount **on the same builder**, even after a layer miss. A fresh CI builder without that cache won't get the same timings.

With BuildKit enabled, I can pick the environment by name:

```bash
docker build --target development -t django-app:dev .
docker build --target production -t django-app:prod .
```

`runserver` is just for development. Before starting Gunicorn, I supply the settings my WSGI module expects (including a secret key, allowed hosts and database configuration), turn off `DEBUG`, and run migrations as a separate release step. If the app serves static assets, I also need a `collectstatic` and serving strategy; switching servers doesn't provide one.

## The results

These were my before-and-after observations for this project, not a benchmark of uv or a promise about what this Dockerfile will do for another app:

| Metric | Before | After |
| --- | --- | --- |
| First build | ~5 minutes | ~4 minutes |
| Rebuild (dependency change) | 3–5 minutes | 10–20 seconds |
| Rebuild (code change) | 2–3 minutes | 5–10 seconds |
| Production image | ~300 MB | ~150 MB |
| Import errors | Frequent | None observed |

The number I felt most was the code-only rebuild. I could change a view and try it again in seconds, without wondering which copy of Django I'd just run. That's what I wanted out of multi-stage builds in the first place: predictability and efficiency.
