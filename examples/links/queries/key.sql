Identity | select owner from access_key where fingerprint = $1 and scripted = $2 and expires > $3
