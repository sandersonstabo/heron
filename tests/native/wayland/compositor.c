#define _GNU_SOURCE
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

static int client, incoming = -1;
static uint32_t words[UINT16_MAX / 4];

static void send_words(uint32_t id, uint32_t opcode, const uint32_t *body, size_t bytes, int fd) {
    uint32_t header[] = {id, ((bytes + 8) << 16) | opcode};
    struct iovec v[] = {{header, 8}, {(void *)body, bytes}};
    struct msghdr message = {.msg_iov = v, .msg_iovlen = 2};
    char control[CMSG_SPACE(sizeof fd)] = {0};
    if (fd >= 0) {
        message.msg_control = control;
        message.msg_controllen = sizeof control;
        struct cmsghdr *h = CMSG_FIRSTHDR(&message);
        h->cmsg_level = SOL_SOCKET;
        h->cmsg_type = SCM_RIGHTS;
        h->cmsg_len = CMSG_LEN(sizeof fd);
        memcpy(CMSG_DATA(h), &fd, sizeof fd);
    }
    assert(sendmsg(client, &message, 0) == (ssize_t)bytes + 8);
}

#define emit(id, op, ...) send_words(id, op, (uint32_t[]){__VA_ARGS__}, sizeof((uint32_t[]){__VA_ARGS__}), -1)

static void advertise(uint32_t registry, uint32_t name, const char *kind, uint32_t version) {
    uint32_t global[16] = {name, strlen(kind) + 1};
    size_t n = 2 + (global[1] + 3) / 4;
    assert(n < 16);
    memcpy(global + 2, kind, global[1]);
    global[n] = version;
    send_words(registry, 0, global, 4 * (n + 1), -1);
}

static int request(void) {
    char control[CMSG_SPACE(sizeof(int))];
    struct iovec v = {words, 8};
    struct msghdr message = {.msg_iov = &v, .msg_iovlen = 1, .msg_control = control, .msg_controllen = sizeof control};
    ssize_t got = recvmsg(client, &message, MSG_WAITALL);
    if (!got) return 0;
    assert(got == 8);
    struct cmsghdr *h = CMSG_FIRSTHDR(&message);
    if (h) {
        assert(h->cmsg_level == SOL_SOCKET && h->cmsg_type == SCM_RIGHTS && h->cmsg_len == CMSG_LEN(sizeof(int)));
        assert(incoming == -1);
        memcpy(&incoming, CMSG_DATA(h), sizeof incoming);
    }
    size_t n = words[1] >> 16;
    assert(n >= 8 && n % 4 == 0);
    if (n > 8) assert(recv(client, words + 2, n - 8, MSG_WAITALL) == (ssize_t)n - 8);
    return 1;
}

static void input(uint32_t keyboard, uint32_t pointer, uint32_t surface) {
    assert(keyboard && pointer);
    const char map[] =
        "xkb_keymap { xkb_keycodes { minimum=8; maximum=255; <AD11>=34; };"
        "xkb_types { type \"TWO_LEVEL\" { modifiers=Shift; map[Shift]=Level2; }; };"
        "xkb_compatibility {}; xkb_symbols { key <AD11> { [ aring, Aring ] }; }; };";
    int fd = memfd_create("test-keymap", MFD_CLOEXEC);
    assert(fd >= 0 && write(fd, map, sizeof map) == sizeof map);
    send_words(keyboard, 0, (uint32_t[]){1, sizeof map}, 8, fd);
    close(fd);
    emit(keyboard, 5, 0, 0);
    emit(keyboard, 1, 2, surface, 0);
    emit(keyboard, 4, 3, 1, 0, 0, 0);
    emit(keyboard, 3, 4, 1, 26, 1);
    emit(keyboard, 3, 5, 2, 26, 0);
    emit(pointer, 0, 6, surface, 0, 0);
    emit(pointer, 2, 10, -384, 1856);
    emit(pointer, 3, 7, 11, 272, 1);
    emit(pointer, 4, 12, 0, -896);
    emit(pointer, 5);
}

static void check_pixels(int fd, unsigned n) {
    unsigned char pixels[34 * 18 * 4];
    size_t size = n == 0 ? 17 * 9 * 4 : sizeof pixels;
    assert(pread(fd, pixels, size, 0) == (ssize_t)size);
    for (size_t i = 0; i < size; i++) assert(pixels[i] == 41 + n);
}

static void exchange(int cancel, int bad, int signal) {
    uint32_t registry = 0, compositor = 0, shm = 0, shell = 0, seat = 0, output = 0;
    uint32_t surface = 0, role = 0, top = 0, keyboard = 0, pointer = 0;
    uint32_t synced = 0, title = 0, ack = 0, scaled = 0, attached = 0, damaged = 0, frame = 0;
    uint32_t pool = 0, buffer = 0, previous = 0, held = 0, n = 0, closed = 0;
    int current = -1, prior = -1;
    while (request()) {
        uint32_t id = words[0], op = words[1] & 65535, bytes = words[1] >> 16;
        if (cancel) {
            if (id == 1 && op == 0) {
                assert(write(signal, "\n", 1) == 1);
                synced++;
            }
            continue;
        }
        if (id == 1 && op == 1) {
            registry = words[2];
            advertise(registry, 7, "wl_output", 3);
            advertise(registry, 11, "wl_shm", 1);
            advertise(registry, 5, "xdg_wm_base", 1);
            advertise(registry, 3, "wl_seat", 7);
            advertise(registry, 19, "wl_compositor", 4);
        } else if (id == 1 && op == 0) {
            emit(words[2], 0, 1);
        } else if (id == registry) {
            assert(!op && bytes == 24 + ((words[3] + 3) & ~3u));
            uint32_t bound = words[bytes / 4 - 1];
            switch (words[2]) {
                case 7: output = bound; emit(output, 3, 2); emit(output, 2); break;
                case 11: shm = bound; break;
                case 5: shell = bound; break;
                case 3: seat = bound; emit(seat, 0, 3); break;
                case 19: compositor = bound; break;
                default: abort();
            }
        } else if (id == compositor && !op && !surface) surface = words[2];
        else if (id == seat && !op) pointer = words[2];
        else if (id == seat && op == 1) keyboard = words[2];
        else if (id == shell && op == 2) {
            assert(surface && words[3] == surface);
            role = words[2];
        } else if (id == role && op == 1) top = words[2];
        else if (id == top && op == 2) {
            assert(bytes == 20 && words[2] == sizeof "λ lake" && !memcmp(words + 3, "λ lake", sizeof "λ lake"));
            title++;
        } else if (id == role && op == 4) {
            assert(words[2] == 99);
            ack++;
        } else if (id == surface && op == 6 && !ack) {
            assert(title == 1 && role && top && bytes == 8);
            emit(top, 0, 17, 9, 0);
            emit(role, 0, 99);
        } else if (id == shm && !op && n < 3) {
            assert(ack == 1 && incoming >= 0 && bytes == 16 && words[3] == (n ? 34 * 18 : 17 * 9) * 4);
            pool = words[2];
            current = incoming;
            incoming = -1;
        } else if (id == pool && !op) {
            assert(bytes == 32 && !words[3] && words[4] == (n ? 34 : 17) && words[5] == (n ? 18 : 9));
            assert(words[6] == 4 * words[4] && words[7] == 1);
            buffer = words[2];
        } else if (id == surface && op == 8) scaled = words[2];
        else if (id == surface && op == 1) attached = words[2];
        else if (id == surface && op == 2) damaged = words[4] == 17 && words[5] == 9;
        else if (id == surface && op == 3) frame = words[2];
        else if (id == surface && op == 6) {
            assert(ack == 1 && frame && buffer && attached == buffer && damaged && scaled == (n ? 2u : 1u));
            check_pixels(current, n);
            if (n) {
                assert(previous != buffer);
                check_pixels(prior, n - 1);
                close(prior);
            }
            prior = current;
            current = -1;
            held = previous;
            previous = buffer;
            if (n == 0) {
                emit(frame, 0, 17);
                emit(surface, 0, output);
            } else if (n == 1) {
                emit(frame, 0, 18);
                emit(shell, 0, 777);
            } else {
                assert(n == 2);
                input(keyboard, pointer, surface);
                emit(top, 1);
            }
            frame = attached = damaged = scaled = 0;
            n++;
        } else if (id == shell && op == 3) {
            assert(words[2] == 777 && n == 2);
            emit(held, 0);
        } else if (id == top && !op) closed++;
        else if (id == role && !op) assert(closed++ == 1);
        else if (id == surface && !op) assert(closed++ == 2);
    }
    if (cancel) assert(synced == 1);
    else assert(closed == 3 && n == (bad ? 0u : 3u));
    if (incoming >= 0) close(incoming);
    if (prior >= 0) close(prior);
}

int main(int argc, char **argv) {
    assert(argc == 3);
    int pair[2], input[2];
    assert(socketpair(AF_UNIX, SOCK_STREAM, 0, pair) == 0 && pipe(input) == 0);
    pid_t child = fork();
    assert(child >= 0);
    if (!child) {
        close(pair[0]);
        close(input[1]);
        assert(dup2(input[0], 0) == 0);
        close(input[0]);
        char socket[24];
        snprintf(socket, sizeof socket, "%d", pair[1]);
        assert(!setenv("WAYLAND_SOCKET", socket, 1));
        execl(argv[1], argv[1], argv[2], NULL);
        abort();
    }
    close(pair[1]);
    close(input[0]);
    client = pair[0];
    exchange(!strcmp(argv[2], "cancel"), !strcmp(argv[2], "bad"), input[1]);
    close(input[1]);
    close(client);
    int status;
    assert(waitpid(child, &status, 0) == child && WIFEXITED(status));
    return WEXITSTATUS(status);
}
