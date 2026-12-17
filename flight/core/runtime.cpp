// Freestanding builds can emit these calls when structs are assigned or cleared.
#if defined(__wasm__)
using Size = __SIZE_TYPE__;
extern "C" {
void *memset(void *to, int byte, Size length) {
    auto dst = static_cast<volatile unsigned char *>(to);
    while (length--) *dst++ = static_cast<unsigned char>(byte);
    return to;
}
void *memcpy(void *to, const void *from, Size length) {
    auto dst = static_cast<volatile unsigned char *>(to);
    auto src = static_cast<const unsigned char *>(from);
    while (length--) *dst++ = *src++;
    return to;
}
void *memmove(void *to, const void *from, Size length) {
    if (to < from) return memcpy(to, from, length);
    auto dst = static_cast<volatile unsigned char *>(to);
    auto src = static_cast<const unsigned char *>(from);
    while (length) {
        --length;
        dst[length] = src[length];
    }
    return to;
}
}
#endif
