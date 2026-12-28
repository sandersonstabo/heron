#include "heron.h"

typedef struct hook hook;
typedef int32_t (*Visit)(void *, int64_t, float, uint64_t, int64_t *);
int attach(Visit, void *, hook **);
int emit(hook *, int64_t, int64_t *);
int detach(hook *);
int64_t retired(void);
