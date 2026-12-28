#ifndef HERON_SQLITE_H
#define HERON_SQLITE_H

#include "heron.h"

typedef struct sqlite_session sqlite_session;

int start_session(const char *, uint8_t, sqlite_session **);
void stop_session(sqlite_session *);
int end_session(sqlite_session *);
int run_batch(sqlite_session *, const char *);
int plan_query(sqlite_session *, const char *, size_t, const uint8_t *, size_t);
int execute_query(sqlite_session *, const char *, size_t, const uint8_t *, size_t, heron_bytes *);
int read_rows(sqlite_session *, uint8_t, heron_bytes *);
int end_query(sqlite_session *);

#endif
