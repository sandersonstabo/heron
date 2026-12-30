# Run a team link library

[Folio](../examples/links/main.heron) is one Linux process. It listens on loopback, renders HTML and CSS, serves JSON and polls a PostgreSQL table for links that need titles. Each account has its own library. Registration is open to anyone who can reach the service. Put it behind your team's access gateway.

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

Choose **New link**. Leave the title empty for an HTTPS lookup. The worker checks the actual TCP destination, permits public addresses on port 443, follows no redirects, and gives up after six seconds or 512 KiB. It attempts a job once. Save again with a blank title to retry. Use comma-separated tags and click one to open its Atom feed. The feed requires a session or bearer token. Trash retains links until restored.

Under **Settings**, import a UTF-8 Netscape bookmark file up to 5 MiB. Import appends the whole batch or fails. It accepts HTTP and HTTPS links, flattens folders and reads tags and descriptions. Export downloads active bookmarks. It omits passwords, tokens and trash. Back up the database separately.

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
| GET `/export`, POST `/import` | Pass the exported JSON object with its `html` string back to import. |
| GET `/feed?tag=maps` | An `atom` string. Use `/feed?tag=maps` outside the API for XML. |
| POST `/logout` or `/revoke` | Invalidate the current key or all script tokens respectively. |

## Deploy and upgrade

Terminate HTTPS at a reverse proxy on the same host. Set `LINKS_ORIGIN` to the exact external origin without a trailing slash. Preserve the Origin header, limit request size and concurrent connections, and throttle registration and login at the gateway. The database limit is per account name. Password hashing uses Argon2id with 19 MiB, two passes and one lane. Hashing occupies the request scheduler until it finishes. Session cookies expire after seven days. Only key digests are stored.

Back up with `pg_dump -Fc` and rehearse a restore. Run [migrate.sql](../examples/links/migrate.sql) before starting each release. An advisory lock serializes deploys and a ledger records each numbered file in the same transaction. Give the runtime role access to the tables and identity sequences it needs. Keep schema privileges with the migration role.

Check `GET /health` for a database round trip. Expect 503 during an outage while failed connections leave the pool. Confirm the outcome of interrupted writes before retrying. Collect stdout as JSON lines. Each records Unix seconds, method, status and handler time in microseconds. Remove the instance from traffic and send SIGTERM. Allow more than 30 seconds before a forced stop. Existing connections have up to 30 seconds to finish.

## Change a query

Keep each statement in [queries](../examples/links/queries) and import it through the reader in [store.heron](../examples/links/store.heron). After a schema change, supply the current table definitions to the reader. For full-text search, the queue, bulk import and the login counter, refresh the saved descriptions against a disposable PostgreSQL server with permission to create databases.

```sh
cd examples/links
heron run ../../tools/refresh_postgres.heron "$LINKS_SOCKET" postgres \
  migrations/001-library.sql checked.pg queries/claim.sql queries/limit.sql \
  queries/search.sql queries/import.sql
heron check main.heron
```

The saved descriptions match exact SQL and schema text. PostgreSQL describes types but cannot establish non-nullability here. Convert optional fields to application values at the database boundary.
