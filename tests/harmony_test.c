/* SPDX-License-Identifier: GPL-3.0-only
 * The key, scales and chords (app/harmony.c): what the keys play, as SLOOP's guide describes it; the chord buttons. */
#include "../app/harmony.h"
#include <stdio.h>
#include <string.h>

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; printf("  FAIL: " __VA_ARGS__); printf("\n"); } } while (0)
/* the keys: F3 = 0 ... the white ones */
enum { F3 = 0, Fs3 = 1, G3 = 2, Gs3 = 3, A3 = 4, As3 = 5, B3 = 6, C4 = 7, Cs4 = 8, D4 = 9, Ds4 = 10, E4 = 11, Fs4 = 13, G4 = 14, Gs4 = 15, A4 = 16, As4 = 17,
       Cs5 = 20, Ds5 = 22, Fs5 = 25 };

/* ---- SLOOP 3.4.5's own (its app/harmony.c, as it was): its chords must stay the same */
enum { CP_MINMAJ = 1, CP_7TH = 2, CP_SUS4 = 4, CP_9TH = 8, CP_INV = 16 };
static const uint8_t STEPS[SCALE_N][12] = {
    { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 }, { 0, 2, 4, 5, 7, 9, 11 }, { 0, 2, 3, 5, 7, 8, 10 }, { 0, 2, 3, 5, 7, 9, 10 },
    { 0, 2, 4, 5, 7, 9, 10 }, { 0, 2, 4, 7, 9 }, { 0, 3, 5, 7, 10 }, { 0, 2, 3, 5, 7, 8, 11 }, { 0, 1, 3, 5, 7, 8, 10 },
    { 0, 2, 4, 6, 7, 9, 11 }, { 0, 1, 3, 5, 6, 8, 10 }, { 0, 2, 3, 5, 7, 9, 11 }, { 0, 3, 5, 6, 7, 10 }, { 0, 2, 4, 6, 8, 10 },
    { 0, 1, 3, 4, 6, 7, 9, 10 }, { 0, 2, 3, 5, 6, 8, 9, 11 } };
static const uint8_t SIZE[SCALE_N] = { 12, 7, 7, 7, 7, 5, 5, 7, 7, 7, 7, 7, 6, 6, 8, 8 };

static int degree(int scale, int base, int d)            /* the scale's d-th note above base (d < 0: below) */
{
    int n = SIZE[scale], o = d >= 0 ? d / n : -((-d + n - 1) / n), i = d - o * n;
    return base + 12 * o + STEPS[scale][i];
}
static int white_index(int key)                           /* 0..15, or -1 for a black key */
{
    int pc = (53 + key) % 12, w = 0;
    if (pc == 1 || pc == 3 || pc == 6 || pc == 8 || pc == 10) return -1;
    for (int k = 0; k < key; k++) { int p = (53 + k) % 12; if (!(p == 1 || p == 3 || p == 6 || p == 8 || p == 10)) w++; }
    return w;
}
static void sort(uint8_t *a, int n) { for (int i = 1; i < n; i++) { uint8_t x = a[i]; int j = i; while (j > 0 && a[j - 1] > x) { a[j] = a[j - 1]; j--; } a[j] = x; } }
static int has(const int *a, int n, int v) { for (int i = 0; i < n; i++) if (a[i] == v) return 1; return 0; }

/* the chord of degree d (before the transposition), in v; its count */
static int chord(const harm_cfg *c, int d, int oct, int plus, int *v)
{
    int sc = c->scale == 0 ? 2 : c->scale;                /* chromatic: the chords come from the minor scale */
    int base = 60 + c->root + 12 * oct, n = 0, r = degree(sc, base, d);
    switch (c->chord) {
    case CH_TRIAD: v[n++] = r; v[n++] = degree(sc, base, d + 2); v[n++] = degree(sc, base, d + 4); break;
    case CH_7TH: v[n++] = r; v[n++] = degree(sc, base, d + 2); v[n++] = degree(sc, base, d + 4); v[n++] = degree(sc, base, d + 6); break;
    case CH_9TH: v[n++] = r; v[n++] = degree(sc, base, d + 2); v[n++] = degree(sc, base, d + 6); v[n++] = degree(sc, base, d + 8); break;
    case CH_SUS4: v[n++] = r; v[n++] = degree(sc, base, d + 3); v[n++] = degree(sc, base, d + 4); break;
    default: v[n++] = r; v[n++] = r + 7; v[n++] = r + 12; break;   /* POWER */
    }
    int third = c->chord == CH_POWER || c->chord == CH_SUS4 ? -1 : 1;   /* where the third is */
    if ((plus & CP_MINMAJ) && third > 0) v[third] = v[third] - r == 4 ? r + 3 : v[third] - r == 3 ? r + 4 : v[third];
    if ((plus & CP_SUS4) && third > 0) v[third] = r + 5;
    if ((plus & CP_7TH) && n < 5) { int x = degree(sc, base, d + 6); if (!has(v, n, x)) v[n++] = x; }
    if ((plus & CP_9TH) && n < 5) { int x = degree(sc, base, d + 8); if (!has(v, n, x)) v[n++] = x; }
    if (plus & CP_INV) { int lo = 0; for (int i = 1; i < n; i++) if (v[i] < v[lo]) lo = i; v[lo] += 12; }
    return n;
}
static int sloop_notes(const harm_cfg *c, int key, int oct, int plus, uint8_t *out)
{
    int w = white_index(key), v[5], n = 0;
    if (c->chord != CH_OFF) {
        if (w < 0) return 0;                              /* (a black key changes the chord: CHORD+) */
        n = chord(c, w - 4, oct, plus, v);
    } else if (c->keys == KEYS_WHITE) {
        if (w < 0) return 0;
        v[n++] = degree(c->scale, 60 + c->root + 12 * oct, w - 4);
    } else {
        int x = 53 + key + 12 * oct;
        if (c->keys == KEYS_SNAP) {                       /* down to the nearest note of the scale */
            int rel = ((x - c->root) % 12 + 12) % 12, best = 0;
            for (int i = 0; i < SIZE[c->scale]; i++) if (STEPS[c->scale][i] <= rel) best = STEPS[c->scale][i];
            x -= rel - best;
        }
        v[n++] = x;
    }
    int m = 0;
    for (int i = 0; i < n; i++) { int x = v[i] + c->transpose; if (x >= 0 && x <= 127) out[m++] = (uint8_t)x; }
    sort(out, m);
    return m;
}
/* ---- */
static chord_hand H; static chord_set S; static chord_is IS; static uint8_t o[HARM_MAX]; static char nm[16];
static void fresh(int lay) { memset(&S, 0, sizeof S); S.lay = (uint8_t)lay; harm_hand_clear(&H); }
static void press(int key, int down) { int b = harm_button(S.lay, key); CHECK(b >= 0, "key %d is no button", key); harm_press(&H, &S, b, down); }
static int notes(const harm_cfg *c, int key) { int n = harm_notes(c, &H, &S, key, 0, 0, 0, o, &IS); harm_name(&IS, nm); return n; }
/* the notes as text, with the name: "CM7: 60 64 67 71" */
static const char *got(const harm_cfg *c, int key)
{
    static char b[96]; int n = notes(c, key), p = sprintf(b, "%s:", n ? nm : "-");
    for (int i = 0; i < n; i++) p += sprintf(b + p, " %d", o[i]);
    return b;
}
#define IS_(c, key, want) do { const char *g_ = got(c, key); CHECK(!strcmp(g_, want), "line %d: %s, not %s", __LINE__, g_, want); } while (0)

int main(void)
{
    int n;
    printf("harmony: keys, scales, chords, the chord buttons\n");
    fresh(LAY_TOP_LOCK);
    harm_cfg c = { 0, 0, KEYS_OFF, CH_OFF, 0 };
    IS_(&c, C4, "C: 60"); IS_(&c, Fs3, "F#: 54");
    c = (harm_cfg){ 2, 2, KEYS_SNAP, CH_OFF, 0 };             /* SNAP in D minor: C#4 rounds down to C4 */
    IS_(&c, Cs4, "C: 60"); IS_(&c, D4, "D: 62");
    c.keys = KEYS_WHITE;                                      /* WHITE in D minor: C4 is D4, E4 is F4; B3 is C4; the black keys silent */
    IS_(&c, C4, "D: 62"); IS_(&c, E4, "F: 65"); IS_(&c, B3, "C: 60"); IS_(&c, Cs4, "-:");
    c = (harm_cfg){ 0, 1, KEYS_OFF, CH_TRIAD, 0 };            /* chords in C major */
    IS_(&c, C4, "C: 60 64 67"); IS_(&c, D4, "Dm: 62 65 69"); IS_(&c, G4, "G: 67 71 74"); IS_(&c, B3, "Bdim: 59 62 65");
    IS_(&c, Cs4, "-:");
    c.chord = CH_7TH; IS_(&c, G4, "G7: 67 71 74 77"); IS_(&c, D4, "Dm7: 62 65 69 72"); IS_(&c, C4, "CM7: 60 64 67 71");
    c.chord = CH_9TH; IS_(&c, C4, "CM9: 60 64 71 74");
    c.chord = CH_POWER; IS_(&c, C4, "C5: 60 67 72");
    c.chord = CH_SUS4; IS_(&c, C4, "Csus4: 60 65 67");
    c.chord = CH_NOTES; IS_(&c, C4, "C: 60"); IS_(&c, E4, "E: 64"); CHECK(harm_single(&c, &H, &S), "NOTES: each key its note");
    c = (harm_cfg){ 9, 0, KEYS_OFF, CH_TRIAD, 0 }; IS_(&c, C4, "Am: 69 72 76");   /* the chromatic scale: minor chords */
    c = (harm_cfg){ 0, 1, KEYS_OFF, CH_OFF, -12 };
    n = harm_notes(&c, &H, &S, C4, 1, 0, 0, o, 0); CHECK(n == 1 && o[0] == 60, "transpose -12, octave +1: %d", o[0]);

    /* the same as SLOOP 3.4.5 with no button on: every key, scale, setting (a note it gives twice: once) */
    int diff = 0, seen = 0;
    for (int lay = 0; lay < 2; lay++) for (int r = 0; r < 12; r++) for (int s = 0; s < SCALE_N; s++) for (int k = 0; k < KEYS_N; k++) for (int ch = 0; ch < CH_NOTES; ch++)
        for (int key = 0; key < 27; key++) for (int oc = -2; oc < 3; oc++) for (int tr = -12; tr < 13; tr += 6) {
            harm_cfg x = { (uint8_t)r, (uint8_t)s, (uint8_t)k, (uint8_t)ch, (int8_t)tr }; uint8_t a[5], b[5]; int m = sloop_notes(&x, key, oc, 0, a), q = 0;
            for (int i = 0; i < m; i++) if (!q || b[q - 1] != a[i]) b[q++] = a[i];
            fresh(lay); n = harm_notes(&x, &H, &S, key, oc, 0, 0, o, 0); seen++;
            if (n != q || memcmp(o, b, (size_t)n)) { if (!diff++) printf("  first: root %d scale %d keys %d chord %d key %d oct %d tr %d: %d notes, SLOOP %d\n", r, s, k, ch, key, oc, tr, n, q); }
        }
    CHECK(!diff, "%d of %d differ from SLOOP 3.4.5", diff, seen);

    /* TOP: the buttons, held */
    c = (harm_cfg){ 0, 1, KEYS_OFF, CH_TRIAD, 0 }; fresh(LAY_TOP);
    press(Gs3, 1); IS_(&c, C4, "CM7: 60 64 67 71"); IS_(&c, D4, "DM7: 62 66 69 73"); press(Gs3, 0); IS_(&c, D4, "Dm: 62 65 69");
    press(Fs4, 1); IS_(&c, C4, "Cm6: 60 63 67 69"); press(Fs4, 0);
    press(Gs4, 1); IS_(&c, G4, "Gm7: 67 70 74 77"); press(Gs4, 0);
    press(Ds5, 1); IS_(&c, C4, "Cm: 60 63 67"); press(Ds5, 0);
    press(Cs4, 1); IS_(&c, C4, "Csus2: 60 62 67"); press(Cs4, 0);
    CHECK(harm_button(LAY_TOP, Fs5) == CB_HOLD && harm_button(LAY_SIDE, Fs5) == CB_HOLD, "HOLD: the last black key");
    CHECK(harm_button(LAY_TOP, C4) < 0 && harm_button(LAY_SIDE, C4) < 0 && harm_button(LAY_SIDE, Cs4) < 0, "the roots");
    /* LOCK: let go, it stays; tapped again, off */
    fresh(LAY_TOP_LOCK); press(Gs3, 1); press(Gs3, 0); IS_(&c, C4, "CM7: 60 64 67 71"); CHECK(harm_buttons(&H, &S), "a lit button");
    press(Gs4, 1); press(Gs4, 0); IS_(&c, C4, "Cm7: 60 63 67 70");
    press(Gs4, 1); press(Gs4, 0); IS_(&c, C4, "C: 60 64 67"); CHECK(!harm_buttons(&H, &S) && !S.lock, "off again");
    /* SIDE: the types and what is added; the roots a piano, C#4 its own with QNT OFF */
    fresh(LAY_SIDE); press(Fs3, 1); press(A3, 1); IS_(&c, C4, "C7: 60 64 67 70"); press(A3, 0); press(Fs3, 0);
    press(As3, 1); IS_(&c, C4, "Cdim: 60 63 66"); press(As3, 0);
    S.qnt = QNT_OFF; press(Fs3, 1); IS_(&c, Cs4, "C#: 61 65 68"); press(Fs3, 0);
    /* QNT FULL: the notes in the scale too: D with M: F# becomes a note of C major */
    fresh(LAY_TOP); S.qnt = QNT_FULL; press(Cs5, 1); n = notes(&c, D4); press(Cs5, 0);
    { int bad = 0; for (int i = 0; i < n; i++) { int p = o[i] % 12; if (p == 1 || p == 3 || p == 6 || p == 8 || p == 10) bad++; } CHECK(n == 3 && !bad, "QNT FULL: %d notes, %d out of the scale", n, bad); }
    /* inversions, the bass */
    fresh(LAY_TOP); S.inv = INV_1; IS_(&c, C4, "C: 64 67 72"); S.inv = INV_2; IS_(&c, C4, "C: 67 72 76");
    S.inv = INV_OFF; S.bass = 1; IS_(&c, C4, "C: 48 60 64 67"); S.bass = 2; IS_(&c, C4, "C: 36 60 64 67");
    S.bass = 0; S.inv = INV_AUTO;
    { static const uint8_t P[3] = { 60, 64, 67 }; n = harm_notes(&c, &H, &S, G4, 0, P, 3, o, 0); int far = 0; for (int i = 0; i < n; i++) if (o[i] < 57 || o[i] > 69) far++; CHECK(n == 3 && !far, "AUTO: G near C: %d %d %d", o[0], o[1], o[2]); }

    /* every key, every setting, every pair of buttons: notes in range, sorted, one of each, no more than there is room for; a name that fits */
    int bad = 0;
    for (int r = 0; r < 12; r += 5) for (int s = 0; s < SCALE_N; s++) for (int ch = 0; ch < CH_N; ch++) for (int lay = 0; lay < LAY_N; lay++) for (int qi = 0; qi < QNT_N * INV_N * 3; qi++)
        for (int b1 = 0; b1 < CB_N; b1++) for (int b2 = 0; b2 < CB_N; b2 += 3) {
            harm_cfg x = { (uint8_t)r, (uint8_t)s, 0, (uint8_t)ch, 0 }; fresh(lay); S.qnt = (uint8_t)(qi % QNT_N); S.inv = (uint8_t)(qi / QNT_N % INV_N); S.bass = (uint8_t)(qi / QNT_N / INV_N);
            harm_press(&H, &S, b1, 1); if (b2 != b1) harm_press(&H, &S, b2, 1);
            for (int key = (b1 + qi) % 4; key < 27; key += 4) {
                static const uint8_t P[3] = { 55, 60, 64 }; char t[24]; memset(t, 1, sizeof t);
                n = harm_notes(&x, &H, &S, key, 3, P, 3, o, &IS); if (n > HARM_MAX) bad++;
                for (int i = 0; i < n; i++) if (o[i] > 127 || (i && o[i] <= o[i - 1])) bad++;
                if (n) { harm_name(&IS, t); if (!memchr(t, 0, 16)) bad++; for (int i = 16; i < 24; i++) if (t[i] != 1) bad++; }
            }
        }
    CHECK(!bad, "%d bad note lists or names", bad);
    printf("%d checks, %d failed\n", checks, fails);
    return fails != 0;
}
