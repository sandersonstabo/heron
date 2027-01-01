#define _POSIX_C_SOURCE 200809L
#include "sqlite.h"
#include <limits.h>
#include <malloc.h>
#include <sqlite3.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

enum { cache_size = 128, block_count = 32, block_bytes = 256 * 1024 };

typedef struct {
    size_t size;
    void *data;
} block;

typedef struct {
    sqlite3_stmt *statement;
    size_t length;
    int count;
    int indices[];
} prepared;

struct sqlite_session {
    sqlite3 *db;
    sqlite3_stmt *statement;
    prepared *cache[cache_size];
    block blocks[block_count];
    size_t retained;
    int used;
    atomic_int stopped;
    uint8_t *bytes;
    size_t size;
    size_t capacity;
    int columns;
    int done;
};

static _Thread_local sqlite_session *reading;

void *heron_sqlite_malloc(size_t size) {
    sqlite_session *s = reading;
    if (!s) return malloc(size);
    for (int i = s->used - 1; i >= 0; --i) {
        if (s->blocks[i].size != size) continue;
        void *data = s->blocks[i].data;
        s->blocks[i] = s->blocks[--s->used];
        s->retained -= size;
        return data;
    }
    return malloc(size);
}

void heron_sqlite_free(void *data) {
    sqlite_session *s = reading;
    if (!s || !data) {
        free(data);
        return;
    }
    size_t size = malloc_usable_size(data);
    if (size > block_bytes) {
        free(data);
        return;
    }
    while (s->used == block_count || size > block_bytes - s->retained) {
        s->retained -= s->blocks[0].size;
        free(s->blocks[0].data);
        --s->used;
        memmove(s->blocks, s->blocks + 1, s->used * sizeof(block));
    }
    s->blocks[s->used++] = (block){size, data};
    s->retained += size;
}

static int reported(sqlite_session *s, int code) {
    if (code == SQLITE_OK) return 0;
    if (s->db && sqlite3_errcode(s->db) == code)
        return heron_error(sqlite3_extended_errcode(s->db), sqlite3_errmsg(s->db));
    return heron_error(code, sqlite3_errstr(code));
}

static int stopping(void *context) {
    sqlite_session *s = context;
    return atomic_load(&s->stopped);
}

#if defined(__heron__) && defined(__x86_64__)
static char *rooted(const char *path) {
    int shared = (path[0] == '\\' || path[0] == '/') && path[1] == path[0];
    int drive = ((path[0] | 32) >= 'a' && (path[0] | 32) <= 'z') && path[1] == ':';
    const char *root = shared ? "/UNC/" : drive ? "/" : "";
    char *made = malloc(strlen(root) + strlen(path) + 1);
    if (!made) return NULL;
    strcpy(made, root);
    strcat(made, path + (shared ? 2 : 0));
    for (char *at = made; *at; ++at)
        if (*at == '\\') *at = '/';
    return made;
}
#else
static char *rooted(const char *path) {
    return strdup(path);
}
#endif

int start_session(const char *path, uint8_t create, sqlite_session **out) {
    sqlite_session *s = calloc(1, sizeof *s);
    if (!s) return heron_error(SQLITE_NOMEM, "cannot allocate a SQLite connection");
    *out = s;
    atomic_init(&s->stopped, 0);
    int flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX;
    if (create) flags |= SQLITE_OPEN_CREATE;
    char *place = rooted(path);
    if (!place) return heron_error(SQLITE_NOMEM, "cannot allocate a SQLite path");
    int code = sqlite3_open_v2(place, &s->db, flags, NULL);
    free(place);
    if (code == SQLITE_OK) code = sqlite3_extended_result_codes(s->db, 1);
    if (code == SQLITE_OK) code = sqlite3_busy_timeout(s->db, 0);
    if (code == SQLITE_OK) sqlite3_progress_handler(s->db, 1000, stopping, s);
    return reported(s, code);
}

void stop_session(sqlite_session *s) {
    atomic_store(&s->stopped, 1);
    sqlite3_interrupt(s->db);
}

int end_query(sqlite_session *s) {
    if (!s->statement) return 0;
    sqlite3_stmt *q = s->statement;
    s->statement = NULL;
    int code = reported(s, sqlite3_reset(q));
    int cleared = sqlite3_clear_bindings(q);
    return code ? code : reported(s, cleared);
}

static int discard(prepared *entry) {
    if (!entry) return 0;
    int code = sqlite3_finalize(entry->statement);
    free(entry);
    return code;
}

int end_session(sqlite_session *s) {
    int code = end_query(s);
    for (int i = 0; i < cache_size; ++i) {
        int finalized = discard(s->cache[i]);
        if (!code) code = reported(s, finalized);
    }
    int closed = s->db ? sqlite3_close_v2(s->db) : 0;
    while (s->used) free(s->blocks[--s->used].data);
    free(s->bytes);
    free(s);
    if (code) return code;
    return closed ? heron_error(closed, sqlite3_errstr(closed)) : 0;
}

int run_batch(sqlite_session *s, const char *sql) {
    if (s->statement) return heron_error(SQLITE_MISUSE, "finish the current SQLite statement first");
    return reported(s, sqlite3_exec(s->db, sql, NULL, NULL, NULL));
}

static int number(heron_bytes *input, uint64_t *result) {
    if (input->size < sizeof *result) return 0;
    memcpy(result, input->data, sizeof *result);
    input->data += sizeof *result;
    input->size -= sizeof *result;
    return 1;
}

static int bind_value(sqlite3_stmt *q, int index, heron_bytes *input) {
    if (!input->size) return SQLITE_MISMATCH;
    int tag = *input->data++;
    --input->size;
    if (tag == SQLITE_NULL) return sqlite3_bind_null(q, index);
    uint64_t bits;
    if (!number(input, &bits)) return SQLITE_MISMATCH;
    if (tag == SQLITE_INTEGER) return sqlite3_bind_int64(q, index, (sqlite3_int64)bits);
    if (tag == SQLITE_FLOAT) {
        double value;
        memcpy(&value, &bits, sizeof value);
        return sqlite3_bind_double(q, index, value);
    }
    if (bits > input->size) return SQLITE_MISMATCH;
    const void *data = bits ? (const void *)input->data : (const void *)"";
    input->data += bits;
    input->size -= bits;
    if (tag == SQLITE_TEXT) return sqlite3_bind_text64(q, index, data, bits, SQLITE_TRANSIENT, SQLITE_UTF8);
    if (tag == SQLITE_BLOB) return sqlite3_bind_blob64(q, index, data, bits, SQLITE_TRANSIENT);
    return SQLITE_MISMATCH;
}

static int blank(const char *p, const char *end) {
    while (p < end) {
        if (*p == '-' && end - p > 1 && p[1] == '-') {
            while (p < end && *p != '\n') ++p;
        } else if (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') {
            ++p;
        } else {
            return 0;
        }
    }
    return 1;
}

static int compiled(sqlite_session *s, const char *sql, size_t length) {
    sqlite3_stmt *q;
    const char *tail;
    int code = sqlite3_prepare_v3(s->db, sql, (int)length, SQLITE_PREPARE_PERSISTENT, &q, &tail);
    if (code) return reported(s, code);
    if (!q) return heron_error(SQLITE_MISUSE, "empty SQLite statement");
    if (!blank(tail, sql + length)) {
        sqlite3_finalize(q);
        return heron_error(SQLITE_MISUSE, "give one SQLite statement at a time");
    }
    int count = sqlite3_bind_parameter_count(q);
    prepared *entry = malloc(sizeof *entry + count * sizeof(int) + length);
    if (!entry) {
        sqlite3_finalize(q);
        return reported(s, SQLITE_NOMEM);
    }
    entry->statement = q;
    entry->length = length;
    entry->count = count;
    memcpy(entry->indices + count, sql, length);
    for (int i = 1; i <= count; ++i) {
        char name[32];
        sqlite3_snprintf(sizeof name, name, "$%d", i);
        int index = sqlite3_bind_parameter_index(q, name);
        if (!index) {
            name[0] = '?';
            index = sqlite3_bind_parameter_index(q, name);
        }
        if (!index) {
            discard(entry);
            return heron_error(SQLITE_RANGE, "expected numbered SQLite parameters");
        }
        entry->indices[i - 1] = index;
    }
    code = discard(s->cache[cache_size - 1]);
    memmove(s->cache + 1, s->cache, (cache_size - 1) * sizeof entry);
    s->cache[0] = entry;
    return reported(s, code);
}

static int cached(sqlite_session *s, const char *sql, size_t length) {
    for (int i = 0; i < cache_size && s->cache[i]; ++i) {
        prepared *entry = s->cache[i];
        if (entry->length != length || memcmp(entry->indices + entry->count, sql, length)) continue;
        if (i) {
            memmove(s->cache + 1, s->cache, i * sizeof entry);
            s->cache[0] = entry;
        }
        return 0;
    }
    return compiled(s, sql, length);
}

int plan_query(sqlite_session *s, const char *sql, size_t length, const uint8_t *data, size_t size) {
    if (s->statement) return heron_error(SQLITE_MISUSE, "finish the current SQLite statement first");
    if (length > INT_MAX) return heron_error(SQLITE_TOOBIG, "SQLite statement is too long");
    if (memchr(sql, 0, length)) return heron_error(SQLITE_MISUSE, "SQLite statement contains a zero byte");
    heron_bytes args = {data, size};
    uint64_t width;
    if (!number(&args, &width) || width > INT_MAX)
        return heron_error(SQLITE_MISMATCH, "invalid SQLite row width");
    int code = cached(s, sql, length);
    if (code) return code;
    prepared *entry = s->cache[0];
    sqlite3_stmt *q = entry->statement;
    if ((int)width != sqlite3_column_count(q))
        return heron_error(SQLITE_MISMATCH, "SQLite returned an unexpected column count");
    s->statement = q;
    for (int i = 0; !code && i < entry->count; ++i)
        code = reported(s, bind_value(q, entry->indices[i], &args));
    if (!code && args.size) code = heron_error(SQLITE_RANGE, "too many SQLite parameters");
    if (code) {
        end_query(s);
        return code;
    }
    s->columns = (int)width;
    s->done = 0;
    return 0;
}

static int append(sqlite_session *s, const void *data, size_t size) {
    if (!size) return 0;
    if (size > PTRDIFF_MAX - s->size) return SQLITE_TOOBIG;
    size_t next = s->size + size;
    if (next > s->capacity) {
        size_t capacity = s->capacity > PTRDIFF_MAX / 2 ? next : s->capacity * 2;
        if (capacity < next) capacity = next;
        uint8_t *p = realloc(s->bytes, capacity);
        if (!p) return SQLITE_NOMEM;
        s->bytes = p;
        s->capacity = capacity;
    }
    memcpy(s->bytes + s->size, data, size);
    s->size = next;
    return 0;
}

static int column(sqlite_session *s, int i) {
    sqlite3_stmt *q = s->statement;
    uint8_t type = sqlite3_column_type(q, i);
    int code = append(s, &type, 1);
    if (code || type == SQLITE_NULL) return code;
    if (type == SQLITE_INTEGER) {
        sqlite3_int64 n = sqlite3_column_int64(q, i);
        return append(s, &n, sizeof n);
    }
    if (type == SQLITE_FLOAT) {
        double value = sqlite3_column_double(q, i);
        return append(s, &value, sizeof value);
    }
    if (type != SQLITE_TEXT && type != SQLITE_BLOB) return SQLITE_MISMATCH;
    const void *data = type == SQLITE_TEXT ? (const void *)sqlite3_column_text(q, i) : sqlite3_column_blob(q, i);
    if (!data && (type == SQLITE_TEXT || sqlite3_errcode(s->db) == SQLITE_NOMEM)) return SQLITE_NOMEM;
    uint64_t length = sqlite3_column_bytes(q, i);
    if (length && !data) return SQLITE_NOMEM;
    code = append(s, &length, sizeof length);
    return code ? code : append(s, data, length);
}

static int rows(sqlite_session *s, uint8_t one) {
    s->size = 0;
    if (!one) {
        uint8_t more = 0;
        int code = append(s, &more, 1);
        if (code) return reported(s, code);
    }
    while (!s->done) {
        if (stopping(s)) return reported(s, SQLITE_INTERRUPT);
        int code = sqlite3_step(s->statement);
        if (code == SQLITE_DONE) {
            if (s->columns != sqlite3_column_count(s->statement))
                return heron_error(SQLITE_MISMATCH, "SQLite changed the number of columns");
            s->done = 1;
            break;
        }
        if (code != SQLITE_ROW) return reported(s, code);
        if (!s->columns || s->columns != sqlite3_column_count(s->statement))
            return heron_error(SQLITE_MISMATCH, "SQLite changed the number of columns");
        for (int i = 0; i < s->columns; ++i) {
            code = column(s, i);
            if (code) return reported(s, code);
        }
        if (one || s->size >= 65536) break;
    }
    return 0;
}

int read_rows(sqlite_session *s, uint8_t one, heron_bytes *out) {
    if (!s->statement) return heron_error(SQLITE_MISUSE, "no active SQLite statement");
    reading = s;
    int code = rows(s, one);
    reading = NULL;
    if (!one) {
        if (!code) s->bytes[0] = !s->done;
        if (code || s->done) {
            int finished = end_query(s);
            if (!code) code = finished;
        }
    }
    if (!code) *out = (heron_bytes){s->bytes, s->size};
    return code;
}

int execute_query(sqlite_session *s, const char *sql, size_t length, const uint8_t *data, size_t size, heron_bytes *out) {
    int code = plan_query(s, sql, length, data, size);
    return code ? code : read_rows(s, 0, out);
}
