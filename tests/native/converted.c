#include "jobs.h"
#include <assert.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>

static heron_package *registered;

void heron_register(heron_package *package) {
    registered = package;
}

uint64_t heron_callback(void *context, const uint64_t *words, size_t count) {
    assert(context == (void *)117 && count == 3);
    assert(words[0] == (uint64_t)INT64_MIN && heron_as_real(words[1]) == 0.5 && words[2] == UINT8_MAX);
    return heron_real_bits(42.5);
}

static const heron_operation *operation(const char *name) {
    assert(registered);
    for (size_t i = 0; i < registered->count; ++i) {
        const heron_operation *op = registered->entries + i;
        if (!strcmp(op->name, name)) return op;
    }
    abort();
}

static void convert(uint64_t *input, int invalid) {
    heron_call call = {.input = {(void *)input, 15 * 8}};
    operation("heron_5_atlas_combine")->invoke(&call);
    if (invalid) {
        assert(call.status == -ERANGE && call.length == 0);
        free(call.message);
        return;
    }
    assert(call.status == 0 && call.length == 24);
    call.input = (heron_bytes){call.output, call.length};
    assert(heron_number(&call) == (uint64_t)INT64_MIN);
    assert(heron_number(&call) == UINT64_MAX);
    assert(heron_real(&call) == 3.25);
    free(call.output);
}

int main(void) {
    uint64_t input[] = {255, -128, 65535, -32768, UINT32_MAX, INT32_MIN, -2, 3, heron_real_bits(0.25), heron_real_bits(2.5),
        7, 5, heron_real_bits(0.5), UINT64_MAX, INT64_MIN};
    convert(input, 0);
    for (int i = 0; i < 6; ++i) {
        input[i] += i % 2 ? -1 : 1;
        convert(input, 1);
        input[i] -= i % 2 ? -1 : 1;
    }

    uint64_t text[] = {4, 0x676e6970};
    const heron_operation *open = operation("heron_5_atlas_begin_scan");
    heron_call call = {.input = {(void *)text, 13}, .context = 117};
    open->invoke(&call);
    assert(!call.status && call.value);
    open->resource->interrupt(call.value);
    operation("heron_5_atlas_scan")->invoke(&call);
    assert(!call.status && call.length == 11 && !memcmp(call.output + 8, "\2\0\377", 3));
    assert(!open->resource->release(call.value));
    free(call.output);
    text[1] = 0x676e0070;
    call = (heron_call){.input = {(void *)text, 13}};
    open->invoke(&call);
    assert(!call.value && call.status == -EINVAL);
    free(call.message);
    const char *binary[] = {"heron_5_atlas_mirrored", "heron_5_atlas_inverted"};
    for (int i = 0; i < 2; ++i) {
        call = (heron_call){.input = {(void *)text, 13}};
        operation(binary[i])->invoke(&call);
        assert(!call.status && call.length == 12 && !memcmp(call.output, text, call.length));
        free(call.output);
    }
}
