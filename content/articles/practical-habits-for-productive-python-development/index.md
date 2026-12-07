---
title: "Practical Habits for Productive Python Development"
date: 2025-12-23
tags: [python, uv, bash]
summary: "Three habits that save me time on Python projects: managing dependencies with uv, keeping Bash aliases handy, and scripting the jobs I don’t want to do by hand."
draft: false
---

99.99% efficiency sounds great on paper. In practice you’re usually one better tool or one small habit away from not wasting an hour on installs, CI runs, or repetitive terminal typing. Here are three practical changes I use that save time every day.

## 1) Use `uv` instead of raw `pip`/`venv`

`uv` is a modern, Rust-powered package & project manager that combines `virtualenv`, `pip`, and `pipx`, and it’s really fast. On projects with many dependencies, you’ll see massive wins with it.

On one of my projects, installing from `requirements.txt` took about 150 seconds with `pip` and about a second with `uv`. That’s one project, not a controlled benchmark. If you try it on yours, compare fresh environments and pay attention to whether the packages are already cached.

**Install uv**

- macOS / Linux (installer script):

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

- Homebrew:

```bash
brew install uv
```

- Windows: see [Astral’s installation guide](https://docs.astral.sh/uv/getting-started/installation/) for PowerShell and package manager options.

**Useful `uv` commands**

```bash
# create venv (uses .venv by default)
uv venv

# install packages listed in requirements.txt
uv pip install -r requirements.txt
```

For a project managed with `uv`, I use `add` to record a dependency and `sync` to install what the project declares:

```bash
# add pytest to the test group in pyproject.toml
uv add --group test pytest

# install the project without any default dependency groups
uv sync --no-default-groups

# include the test group, or install all groups
uv sync --group test
uv sync --all-groups
```

There are many more interesting ways to use `uv`, like running some commands faster, but that’ll be in a future post.

## 2) Bash aliases

Stop retyping long commands. You could put frequently used aliases in `~/.bash_aliases` (or `~/.bashrc`) and use them instead.

A few I use:

```bash
alias ptree='tree -I "__pycache__|*.pyc|.venv|.git|node_modules" --dirsfirst -L 3'
alias py='python'
alias pyma='python3 manage.py'
alias entervenv='source .venv/bin/activate'
alias dc='docker compose'
alias gcm='git commit -m'
```

## 3) Small scripts > manual workflows

Updating secrets in a running Swarm stack, for example, is a multi-step, error-prone process. Although it’s not something you’d frequently do, it’s all the same a tedious process. Wrap it in a script so you don’t do it wrong at 3 AM.

```bash
#!/bin/bash

# Usage: ./update-secret.sh secret-name stack-name < /secure/path/to/new-value

set -euo pipefail

if [[ $# != 2 || -z ${1:-} || -z ${2:-} || -t 0 ]]; then
    echo "Usage: $0 <secret_name> <stack_name> < /secure/path/to/new-value" >&2
    exit 1
fi

SECRET_NAME=$1
STACK_NAME=$2
# Keep the new value out of shell history and command-line arguments.
umask 077
value_file=$(mktemp)
trap 'rm -f "$value_file"' EXIT
cat > "$value_file"
[[ -s "$value_file" ]] || { echo 'Empty secret; aborting.' >&2; exit 1; }
TEMP_SECRET_NAME="${SECRET_NAME}-temp"
docker secret create "$TEMP_SECRET_NAME" "$value_file"

for service in db-migrate django celery_beat celery_worker; do
    docker service update --detach=false \
      --secret-rm "$SECRET_NAME" \
      --secret-add "source=$TEMP_SECRET_NAME,target=$SECRET_NAME" \
      "${STACK_NAME}_${service}" > /dev/null
done

docker secret rm "$SECRET_NAME"
docker secret create "$SECRET_NAME" "$value_file"

for service in db-migrate django celery_beat celery_worker; do
    docker service update --detach=false \
      --secret-rm "$TEMP_SECRET_NAME" \
      --secret-add "source=$SECRET_NAME,target=$SECRET_NAME" \
      "${STACK_NAME}_${service}" > /dev/null
done

docker secret rm "$TEMP_SECRET_NAME"
echo "Done! Secret $SECRET_NAME updated successfully."
```

If you copy this, adapt the service list to match your stack and test on staging first. Each update waits for the service to converge, but the script doesn’t roll back the whole stack if a step fails. Check which secret each service is using before retrying.

### Bonus: prompt info at-a-glance

Add PS1 bits so your shell prompt shows whether you’re in a venv, the current git branch, and Docker context. There are various ways to customize it.

![Bash prompt showing the active virtual environment, Git branch and Docker context](https://cdn.hashnode.com/res/hashnode/image/upload/v1763918195391/bccc3817-0cbd-4da5-9881-c06e0f0f22bc.png)

From the image above, you can see that I have `(.venv)` that shows up when I’m in a virtual environment, `[release]` to show the `git branch` I’m in, and `{default}` to indicate the Docker Context I’m in. They’re colored differently so I can quickly differentiate them. The `$` is colored differently, too, purely just for style. You can do the same by editing the `PS1` environment variable in `~/.bashrc`. Here’s what mine looks like:

```bash
if [ "$color_prompt" = yes ]; then
    PS1='$(git rev-parse --abbrev-ref HEAD 2>/dev/null | sed "s/^/\[\033[31m\][/;s/$/]\[\033[00m\]/")$(docker context show 2>/dev/null | sed "s/^/\[\033[38;2;0;127;255m\]{/;s/$/}\[\033[00m\]/")\n\[\033[01;32m\]{\u}\[\033[00m\]\n\[\033[38;5;214m\]$ \[\033[00m\]'
else
    PS1='${debian_chroot:+($debian_chroot)}\u@\h:\w\$ '
fi
```

### Links / further reading

- [Official `uv` installation guide](https://docs.astral.sh/uv/getting-started/installation/)
- [`uv` documentation](https://docs.astral.sh/uv/)
- [Real Python: Managing projects with `uv`](https://realpython.com/python-uv/)
- [`uv` on GitHub](https://github.com/astral-sh/uv)
- [Bash Handbook](https://github.com/denysdovhan/bash-handbook)
