#!/usr/bin/env bash
# Builds the image and checks it with the sample Compose file, as the README says: it starts with no other setup, the first
# account needs the code from the logs, a person can be added and log in (SQLite and argon2), an assistant can connect,
# the data survives a new container, a backup can be restored, and the health check notices a missing database.
# It uses its own project name, so it can't touch a planner that's already here. Port 3000 must be free.
set -euo pipefail
cd "$(dirname "$0")/.."

compose() {
	docker compose --project-name planner-check --file compose.yaml --file scripts/check-image.compose.yaml "$@"
}
jar=$(mktemp)
copy=$(mktemp)
finish() {
	status=$?
	[ "$status" = 0 ] || compose logs || true
	compose down --volumes --timeout 5 >/dev/null 2>&1
	rm -f "$jar" "$copy"
	exit "$status"
}
trap finish EXIT

# The status of a page, with the cookies so far.
page() { curl --silent --output /dev/null --write-out '%{http_code}' --cookie "$jar" --cookie-jar "$jar" "$@"; }
expect() { [ "$2" = "$3" ] || { echo "$1: expected $2, got $3" >&2; exit 1; }; echo "ok: $1"; }

docker build --tag ghcr.io/nexushomelab/planner:latest .
compose up --detach --wait --pull never
echo 'ok: it starts and is healthy'

code=$(compose logs planner | grep --only-matching --extended-regexp '([A-Z2-9]{4}-){2}[A-Z2-9]{4}' | tail -n 1)
first() {
	page --header 'Origin: http://localhost:3000' --header 'Accept: text/html' --data "code=$1" --data 'username=first&timeZone=UTC' \
		--data-urlencode 'password=an invented password' --data-urlencode 'again=an invented password' http://localhost:3000/setup
}
expect 'the first account needs the code' 400 "$(first AAAA-AAAA-AAAA)"
expect 'the first account is created' 303 "$(first "$code")"
expect 'and is logged in' 200 "$(page http://localhost:3000/)"
expect 'the page for it is gone' 404 "$(page http://localhost:3000/setup)"
: >"$jar"

compose exec --no-TTY planner node src/commands/user.ts add robin UTC <<<'an invented password'
expect 'pages need a session' 303 "$(page http://localhost:3000/)"
expect 'a wrong password is refused' 400 \
	"$(page --header 'Origin: http://localhost:3000' --header 'Accept: text/html' --data 'username=robin&password=wrong' http://localhost:3000/login)"
expect 'the right password logs in' 303 \
	"$(page --header 'Origin: http://localhost:3000' --header 'Accept: text/html' --data-urlencode 'password=an invented password' --data 'username=robin' http://localhost:3000/login)"
expect 'Today opens' 200 "$(page http://localhost:3000/)"

key=$(curl --silent --cookie "$jar" --header 'Origin: http://localhost:3000' --header 'Accept: text/html' \
	--data 'name=Check&habits=read' 'http://localhost:3000/settings/keys?/create' | grep --only-matching --extended-regexp --max-count 1 'pillar_[A-Za-z0-9_-]{43}')
expect 'an assistant can connect' 200 \
	"$(page --header "Authorization: Bearer $key" --header 'Content-Type: application/json' \
		--header 'Accept: application/json, text/event-stream' \
		--data '{ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }' http://localhost:3000/mcp)"

compose exec --no-TTY planner node src/commands/backup.ts /data/copy.db
compose up --detach --wait --pull never --force-recreate
expect 'the login survives a new container' 200 "$(page http://localhost:3000/)"

compose cp planner:/data/copy.db "$copy"
compose exec --no-TTY planner node src/commands/user.ts add later UTC <<<'an invented password'
compose stop --timeout 5
compose run --rm --no-deps -T planner sh -c 'rm -f /data/planner.db-wal /data/planner.db-shm && cat > /data/planner.db' <"$copy"
compose up --detach --wait --pull never
expect 'a restored backup works' 200 "$(page http://localhost:3000/)"
compose exec --no-TTY planner node src/commands/user.ts add later UTC <<<'an invented password'
echo 'ok: what came after the backup is gone'

compose exec --no-TTY planner rm /data/planner.db
expect 'a missing database is noticed' 503 "$(page http://localhost:3000/health)"
for _ in $(seq 60); do
	health=$(docker inspect --format '{{.State.Health.Status}}' "$(compose ps --quiet planner)")
	[ "$health" = unhealthy ] && break
	sleep 2
done
expect 'the container is unhealthy' unhealthy "$health"
