# Run a team link library

[Folio](../examples/links/main.heron) is one Linux process. It listens on loopback, renders HTML and CSS, serves JSON and polls a PostgreSQL table for links that need titles. Each account has its own library. Restrict access before creating the first account. Anyone who can reach the empty service can claim it.

## Start locally

Use PostgreSQL 18 and a Heron compiler built from this checkout. Run these commands from the repository root. The first two need a database administrator and are only for a fresh installation.

```sh
createuser --pwprompt links
createdb --owner=links links
psql -U links -d links -f examples/links/migrate.sql
heron test examples/links
heron build --features=x86-64 --profile=release examples/links/main.heron build/links
build/links examples/links/links.toml
```

The [settings file](../examples/links/links.toml) uses the local PostgreSQL socket. Run as the matching OS user for peer authentication. For password authentication choose SCRAM and supply `PGPASSWORD` through the service manager. Set `LINKS_SOCKET` to override the full socket filename. Use `http://localhost:8080` in a browser that accepts Secure cookies on localhost. Choose **Create account** with a name and a password of at least 12 characters.

By default, after that first account the sign-in page says registration is closed and both registration routes return 403. To admit teammates, set `registration = true` in TOML and restart behind your team's access gateway. Everyone with access can then register. Set it back to false and restart to close enrollment.

Choose **New link**. Leave the title empty for an HTTPS lookup. The worker checks the actual TCP destination, permits public addresses on port 443, follows no redirects, and gives up after six seconds or 512 KiB. It attempts a job once. Save again with a blank title to retry. Use comma-separated tags and click one to open its Atom feed. The feed requires a session or bearer token. Trash retains links until restored.

Under **Settings**, import a UTF-8 Netscape bookmark file up to 5 MiB. The importer flattens folders, keeps HTTP and HTTPS links and reads tags and descriptions. It shortens titles to 300 characters. It saves the usable entries together and reports skipped URLs, invalid text and tag errors, including more than 12 distinct tags. Export downloads active bookmarks. It omits passwords, tokens and trash. Back up the database separately.

## Use a script

Create a token under **Settings**. Copy it once and keep it out of logs. With `SITE` set to the service origin and `TOKEN` supplied by your secret store, try

```sh
curl --fail -H "Authorization: Bearer $TOKEN" \
  "$SITE/api/links?page=1&tag=design&q=maps"
curl --fail -H "Authorization: Bearer $TOKEN" \
  --json '{"url":"https://example.org/","title":"Example","note":"Read later","tags":"design,maps"}' \
  "$SITE/api/links"
```

All routes below start with `/api`. Use JSON for POST, including `{}` for actions without fields. Browser forms require an exact Origin match. Scripts omit Origin and cookies.

| Request | Result |
|---|---|
| POST `/register` or `/login` with `name`, `password` | A 90-day bearer token. Five attempts per name per 15 minutes, including registration and successes. |
| GET `/links` | Newest IDs first, 20 at a time. Combine `page`, `tag`, `q` and `trash=1`. Search uses PostgreSQL web search syntax. |
| GET `/links?id=42` | One active link |
| POST `/links` or `/edit?id=42` | The saved link. Supply all four strings in the example above. |
| POST `/delete?id=42` or `/undo?id=42` | The moved link |
| GET `/export`, POST `/import` | Send the exported object with its `html` string. Import returns `imported`, `skipped`, `shortened`, counts by reason in `reasons` and a `message`. No usable entries gives HTTP 400. |
| GET `/feed?tag=maps` | An `atom` string. Use `/feed?tag=maps` outside the API for XML. |
| POST `/logout` or `/revoke` | Invalidate the current key or all script tokens respectively. |

## Deploy and upgrade

Terminate HTTPS at a reverse proxy on the same host. Set `LINKS_ORIGIN` to the exact external origin without a trailing slash. Preserve the Origin header, limit request size and concurrent connections, and throttle registration and login at the gateway. Set `max_clients` from 1 to 256 (default 128). Excess connections get 503 and close. The database login limit is per account name. Password hashing uses Argon2id with 19 MiB, two passes and one lane. Registration and login use `aside` for the hash. Up to four hashes can run together, so allow another 76 MiB for their working arrays. Other requests can run while they finish. Session cookies expire after seven days. Only key digests are stored. A background task removes expired keys and elapsed attempt windows every minute.

Back up with `pg_dump -Fc` and rehearse a restore. Run [migrate.sql](../examples/links/migrate.sql) before starting each release. An advisory lock serializes deploys and a ledger records each numbered file in the same transaction. Give the runtime role access to the tables and identity sequences it needs. Keep schema privileges with the migration role.

HEAD on a page or health check returns the GET headers without a body. Check `GET /health` for a database round trip. Expect 503 during an outage while failed connections leave the pool. Confirm the outcome of interrupted writes before retrying. Collect stdout as JSON lines. A failed cleanup emits a `cleanup_failed` event. Request lines record Unix seconds, method, status and handler time in microseconds. Remove the instance from traffic and send SIGTERM. Allow more than 30 seconds before a forced stop. The service uses `http.start_server` with persistent connections and a five-second read timeout per request. Idle connections count toward `max_clients`. On SIGTERM, `http.stop_server` shuts down the listener, closes idle connections and gives running handlers up to 30 seconds to send their last response. It stops the remaining handlers at the deadline and the service logs `drain_timeout`. A hash still running at process exit is abandoned.

## Change a query

Keep each statement in [queries](../examples/links/queries) and import it through the reader in [store.heron](../examples/links/store.heron). For each new numbered migration, add it to the ledger script and append its text to the reader expression in the same order. The catalog understands simple `ALTER TABLE … ADD COLUMN` statements. The queue claim checks offline. For full-text search, bulk import, registration lock and login counter, refresh saved descriptions against a database with those migrations applied. The role needs no permission to create databases.

```sh
cd examples/links
schema=$(mktemp)
cat migrations/*.sql > "$schema"
PGDATABASE=links heron run ../../tools/refresh_postgres.heron "$LINKS_SOCKET" links \
  "$schema" checked.pg queries/limit.sql \
  queries/search.sql queries/import.sql queries/lock.sql
rm "$schema"
heron check main.heron
```

The saved descriptions match exact SQL and schema text. PostgreSQL describes types but cannot establish non-nullability here. Convert optional fields to application values at the database boundary.
