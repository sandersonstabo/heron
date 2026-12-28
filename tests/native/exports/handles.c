#include "paper.h"
#include <assert.h>
#include <pthread.h>
#include <string.h>

static void check_line(const paper_document *doc, uint32_t n, const char *expected) {
    paper_text out, error;
    assert(paper_line(doc, n, &out, &error) == PAPER_OK && !error.data);
    assert(out.size == strlen(expected) && memcmp(out.data, expected, out.size) == 0);
    paper_drop(&out);
}

static void *create(void *arg) {
    paper_document **out = (paper_document **)arg;
    paper_text error;
    char input[] = "first\nβ\nlast";
    assert(paper_parse(NULL, 0, out, &error) == PAPER_FAILED && !*out);
    assert(error.size == 10 && !memcmp(error.data, "empty file", 10));
    paper_drop(&error);
    assert(paper_parse(input, sizeof(input) - 1, out, &error) == PAPER_OK && !error.data);
    memset(input, 0, sizeof(input));
    return NULL;
}

static void *read_many(void *arg) {
    const paper_document *doc = (const paper_document *)arg;
    for (unsigned i = 0; i < 200; i++) {
        uint32_t n;
        assert(paper_count(doc, &n) == PAPER_OK && n == 3);
        paper_document *copy, *error;
        assert(paper_edit(doc, 1, "new", 3, &copy, &error) == PAPER_OK && !error);
        check_line(copy, 0, "first");
        check_line(copy, 1, "new");
        paper_drop_document(&copy);
        assert(!copy);
        check_line(doc, 1, "β");
    }
    return NULL;
}

static void documents(void) {
    paper_document *doc, *copy, *error;
    pthread_t maker, readers[6];
    assert(!pthread_create(&maker, NULL, create, &doc));
    assert(!pthread_join(maker, NULL));
    for (unsigned i = 0; i < 6; ++i) assert(!pthread_create(readers + i, NULL, read_many, doc));
    for (unsigned i = 0; i < 6; ++i) assert(!pthread_join(readers[i], NULL));
    paper_text text, refusal;
    assert(paper_line(doc, 17, &text, &refusal) == PAPER_FAILED && !text.data);
    assert(refusal.size == 15 && !memcmp(refusal.data, "missing line 17", 15));
    paper_drop(&refusal);
    assert(paper_edit(doc, 3, "no", 2, &copy, &error) == PAPER_FAILED && !copy && error && error != doc);
    assert(paper_line(doc, 2, &text, &refusal) == PAPER_OK);
    paper_drop_document(&doc);
    assert(!doc && text.size == 4 && !memcmp(text.data, "last", 4));
    paper_drop(&text);
    check_line(error, 2, "last");
    paper_drop_document(&error);
    assert(!error);
    paper_drop_document(&error);
}

static void trees(void) {
    char prefix[] = "ha\0!";
    uint8_t bytes[] = {0, 255, 1};
    paper_tree *leaf, *tree;
    assert(paper_leaf(prefix, 4, bytes, 3, UINT64_MAX, -0.25, &leaf) == PAPER_OK);
    prefix[0] = '?';
    bytes[1] = 0;
    assert(paper_expand(leaf, 80, &tree) == PAPER_OK);
    paper_drop_tree(&leaf);
    assert(!leaf);
    paper_text text;
    paper_bytes data;
    uint64_t number;
    double fraction;
    assert(paper_render(tree, "z", 1, &text) == PAPER_OK);
    assert(paper_bytes_of(tree, &data) == PAPER_OK);
    assert(paper_number(tree, &number) == PAPER_OK && number == UINT64_MAX);
    assert(paper_fraction(tree, &fraction) == PAPER_OK && fraction == -0.25);
    paper_drop_tree(&tree);
    assert(text.size == 5 && !memcmp(text.data, "ha\0!z", 5));
    assert(data.size == 3 && !memcmp(data.data, "\0\xff\1", 3));
    paper_drop(&text);
    paper_drop_bytes(&data);
}

static void types(void) {
    paper_option *option;
    uint8_t on;
    uint32_t n = 123;
    assert(paper_count(NULL, &n) == PAPER_INVALID && !n);
    for (int i = 0; i < 2; ++i) {
        assert(paper_toggle(i, &option) == PAPER_OK && option);
        paper_document *wrong = (paper_document *)option;
        n = 123;
        assert(paper_count(wrong, &n) == PAPER_INVALID && !n);
        paper_text out, error;
        assert(paper_line(wrong, 0, &out, &error) == PAPER_INVALID && !out.data && !error.data);
        paper_drop_document(&wrong);
        assert(wrong && paper_enabled(option, &on) == PAPER_OK && on == i);
        paper_drop_option(&option);
    }
}

int main(void) {
    documents();
    trees();
    types();
    return 0;
}
