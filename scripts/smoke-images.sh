#!/usr/bin/env bash
# Starts the server images against PostgreSQL 18, in one network namespace, and checks that
# each answers. Usage: smoke-images.sh <image> <version>
set -euo pipefail

image=$1
version=$2
name=tunnet-smoke-$$
containers=("$name-db" "$name-control" "$name-management" "$name-dashboard")

cleanup() {
    status=$?
    if [ "$status" -ne 0 ]; then
        for c in "${containers[@]}"; do
            echo "--- $c"
            docker logs --tail 40 "$c" 2>&1 || true
        done
    fi
    docker rm -f "${containers[@]}" >/dev/null 2>&1 || true
    exit "$status"
}
trap cleanup EXIT

wait_for() {
    for _ in $(seq 1 60); do
        if "$@" >/dev/null 2>&1; then return 0; fi
        sleep 1
    done
    echo "timed out: $*" >&2
    return 1
}

docker run -d --name "$name-db" -e POSTGRES_USER=tunnet -e POSTGRES_PASSWORD=tunnet \
    -e POSTGRES_DB=tunnet postgres:18 >/dev/null
wait_for docker exec "$name-db" pg_isready -U tunnet -h 127.0.0.1

DATABASE_URL=postgres://tunnet:tunnet@127.0.0.1:5432/tunnet
TUNNET_SERVICE_SECRET=$(openssl rand -hex 32)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
TUNNET_AUDIT_HMAC_KEY=$(openssl rand -hex 32)
DASHBOARD_URL=http://localhost:5173
export DATABASE_URL TUNNET_SERVICE_SECRET BETTER_AUTH_SECRET TUNNET_AUDIT_HMAC_KEY DASHBOARD_URL

run=(docker run --network "container:$name-db" -e DATABASE_URL -e DASHBOARD_URL
    -e TUNNET_SERVICE_SECRET -e CONTROL_PLANE_URL=http://localhost:8080)

"${run[@]}" --rm --entrypoint sh "$image:management-$version" \
    -c 'cd packages/db && bunx drizzle-kit migrate'
"${run[@]}" -d --name "$name-control" -e TUNNET_AUDIT_HMAC_KEY "$image:control-$version" >/dev/null
"${run[@]}" -d --name "$name-management" -e BETTER_AUTH_SECRET -e PORT=3000 \
    -e MANAGEMENT_URL=http://localhost:3000 "$image:management-$version" >/dev/null
"${run[@]}" -d --name "$name-dashboard" -e PORT=5173 -e NITRO_PORT=5173 \
    -e MANAGEMENT_URL=http://localhost:3000 "$image:dashboard-$version" >/dev/null

for path in 8080/health 3000/health 5173/login; do
    wait_for docker exec "$name-dashboard" bun -e \
        "const r = await fetch('http://localhost:$path'); process.exit(r.ok ? 0 : 1)"
    echo "ok: $path"
done
