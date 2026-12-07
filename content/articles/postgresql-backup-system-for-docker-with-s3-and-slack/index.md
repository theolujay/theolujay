---
title: "PostgreSQL Backup System for Docker with S3 and Slack"
date: 2025-12-16
tags: [postgresql, docker, backups, s3]
summary: "How I back up PostgreSQL from Docker, send the dumps to S3, and check that I can restore one without touching the live database."
draft: false
---

At 2:23 AM one Tuesday, something went wrong with our database. Our backups were a few days old, and recovery took longer than it should have. That’s when I realized our backup system had to be better.

Managed databases can be expensive. I run PostgreSQL myself, which means the 2 AM backup is my responsibility, too. I wanted production backed up every night, staging once a week, and a Slack message telling me how it went. More importantly, I wanted to be able to take a file out of S3 and actually use it.

No database was harmed in the making of this system. Here’s how I did it.

## 1. Set up the host

I use PostgreSQL 17 in Docker. The host runs Bash, cron, the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html), `curl` and `jq`. The database tools come with the Postgres container. There’s no need for a `/backups` volume: `pg_dump` can write to stdout, and the host can save that stream directly.

Create a private S3 bucket and give the backup job permission to upload to its backup prefixes. Give the restore job read access. On an AWS host, prefer an IAM role to storing access keys. Make sure the credentials and region are available to the user running cron, not just to your interactive shell.

The examples use Compose projects named `myapp-prod` and `myapp-staging`, each with a service named `db`. Change those names, the bucket, and the database settings to match yours. The examples assume the database role can connect from inside its container without an interactive password prompt.

Create `~/scripts` and a private config file. Set `BACKUP_BUCKET` to your bucket name and `SLACK_WEBHOOK_URL` to your [Slack incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/). Keep the webhook out of the repo.

```bash
mkdir -p ~/scripts
(umask 077; touch ~/.backup_env)
chmod 600 ~/.backup_env
# Edit ~/.backup_env and set BACKUP_BUCKET and SLACK_WEBHOOK_URL.
```

## 2. Dump first, upload second

Here’s `~/scripts/backup.sh`. One detail worth calling out: the script waits for `pg_dump` to finish. Don’t use detached mode here. A running dump isn’t a finished backup.

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077
source "$HOME/.backup_env"
: "${BACKUP_BUCKET:?Set BACKUP_BUCKET}" "${SLACK_WEBHOOK_URL:?Set SLACK_WEBHOOK_URL}"

env_name=${1:-}
case "$env_name" in
    prod|staging) ;;
    *) echo 'Usage: backup.sh prod|staging' >&2; exit 2 ;;
esac
project="myapp-$env_name"
database="myapp_$env_name"
role=myapp_user
dir="$HOME/backups/$env_name"
mkdir -p "$dir"
name="backup_$(date -u +%Y-%m-%dT%H-%M-%SZ).dump"
part=$(mktemp "$dir/.partial.XXXXXX")
trap 'rm -f -- "$part"' EXIT
uri="s3://$BACKUP_BUCKET/$env_name/$name"

notify() {
    jq -n --arg text "DB backup ($env_name): $1 — $name" '{text: $text}' |
        curl --fail --silent --show-error --max-time 15 \
            -H 'Content-Type: application/json' --data-binary @- "$SLACK_WEBHOOK_URL" >/dev/null ||
        echo 'Slack notification failed' >&2
}

run_backup() {
    local container
    container=$(docker ps -q \
        --filter "label=com.docker.compose.project=$project" \
        --filter 'label=com.docker.compose.service=db') || return 1
    if [[ -z $container || $container == *$'\n'* ]]; then
        echo "Expected exactly one running db container for $project" >&2
        return 1
    fi
    docker exec "$container" pg_dump -U "$role" -d "$database" -Fc > "$part" || return 1
    aws s3 cp "$part" "$uri" --only-show-errors || return 1
    mv -- "$part" "$dir/$name" || return 1
}

# One initial attempt, then up to ten retries, ten minutes apart.
for ((attempt=0; attempt<=10; attempt++)); do
    if run_backup; then
        # UTC filenames sort chronologically; keep the two newest in this environment.
        export LC_ALL=C
        files=("$dir"/backup_*.dump)
        for ((i=0; i<${#files[@]}-2; i++)); do rm -- "${files[i]}"; done
        notify "uploaded on attempt $((attempt+1))"
        exit 0
    fi
    if (( attempt == 0 )); then notify 'first attempt failed'; fi
    if (( attempt < 10 )); then sleep 600; fi
done
notify 'failed after all retries'
exit 1
```

`-Fc` gives me a compressed, custom-format archive I can read with `pg_restore`. I keep two completed dumps per environment locally for quick access. The partial file never goes into that rotation. The explicit failure checks matter: Bash doesn’t reliably stop at a failed command inside a function called as an `if` condition. I don’t want a successful cleanup to hide a failed dump.

![Slack notification reporting the status of a database backup](./slack-backup.png)

## 3. Put it on the clock

Make the script executable and create the log directory **before** adding the cron jobs. The shell opens the log before it starts the script.

```bash
chmod +x ~/scripts/backup.sh
mkdir -p ~/.db_backup_logs
```

In `crontab -e`, use the backup user’s actual home directory. On Linux I use `flock` so a slow run can’t overlap the next backup for the same environment. The times below are in cron’s configured timezone.

```cron
PATH=/usr/local/bin:/usr/bin:/bin
0 2 * * * flock -n /home/username/.db_backup_logs/prod.lock /home/username/scripts/backup.sh prod >> /home/username/.db_backup_logs/prod.log 2>&1
0 2 * * 0 flock -n /home/username/.db_backup_logs/staging.lock /home/username/scripts/backup.sh staging >> /home/username/.db_backup_logs/staging.log 2>&1
```

Use log rotation for those append-only logs. Also check the age of the latest S3 backup independently: if cron never starts the script, Slack won’t tell you it failed.

## 4. Restore a backup without touching production

Backups are useless if you can’t restore them. For a drill, I’d rather restore into a **new database on an isolated test instance** than ask a script to drop an existing one. The source is a specific S3 object; the destination is a disposable PostgreSQL 17 container you provide. Use only trusted dumps and run the drill somewhere approved to hold the source data.

Save this as `~/scripts/db-restore.sh`. The test container must already be running, with a `myapp_user` role that can create databases and any extensions the dump needs.

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# != 2 || $1 != s3://* ]]; then
    echo 'Usage: db-restore.sh s3://bucket/key test-container' >&2
    exit 2
fi
uri=$1
container=$2
role=myapp_user
target="restore_check_$(date -u +%Y%m%d_%H%M%S)"
file=$(mktemp)
trap 'rm -f -- "$file"' EXIT
aws s3 cp "$uri" "$file" --only-show-errors
# No IF EXISTS or --clean: if the name is taken, stop here.
docker exec "$container" createdb -U "$role" -T template0 "$target"
docker exec -i "$container" pg_restore -U "$role" -d "$target" \
    --exit-on-error --single-transaction --no-owner --no-acl < "$file"
printf 'Restored %s into %s on %s\n' "$uri" "$target" "$container"
```

```bash
chmod +x ~/scripts/db-restore.sh
# Substitute a real object you uploaded and your disposable test container.
~/scripts/db-restore.sh s3://myapp-backups/prod/backup_2025-12-13T02-00-00Z.dump pg-restore-test
```

I’d do this at least monthly. Connect to the database name the script prints, run a query your app relies on, and check a few records you expect to find. Then dispose of the test instance. This drill checks the data and schema, not production ownership or grants. `pg_dump` also doesn’t back up cluster-wide roles or give you point-in-time recovery: with nightly dumps, changes since the last successful backup can still be lost.

## Production notes

I actually use Docker Swarm in production and staging. The dump command stays the same; finding the right container changes. Run the job on the node hosting the database task and replace the two Compose label filters with `--filter "label=com.docker.swarm.service.name=${project}_db"` if that’s your stack’s service name. Keep the check for exactly one container. A broad `name=db` filter is asking for trouble on a shared host.

For retention, I use S3 lifecycle rules scoped to the prefixes the script actually writes: `prod/` and `staging/`. Pick a retention window that fits how far back you might need to go. If bucket versioning is on, account for noncurrent versions as well.

That’s the setup: a local dump when I need one quickly, an off-site copy, and a way to tell whether either is worth anything before 2:23 AM comes around again. Peace of mind, heh…

The [original scripts are on GitHub Gist](https://gist.github.com/theolujay/b7131a0d6553299507124c46fadfd4a7). The examples above have been adapted for this edition; in particular, the restore drill doesn’t overwrite a live database.
