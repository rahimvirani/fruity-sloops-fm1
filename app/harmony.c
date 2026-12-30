/* SPDX-License-Identifier: GPL-3.0-only
 * The key, scales and chords (harmony.h). Written for this project, after the behaviour SLOOP's guide describes.
 * The chord buttons, after CoralFlower's cf_chord.c and cf_theory.c (ficusficusov, GPL-3.0-only), reworked for SLOOP's
 * scales, its 8 voices and the room here. */
#include "harmony.h"

const char *const harm_scale_name[SCALE_N] = { "CHR", "MAJ", "MIN", "DOR", "MIX", "PEN", "MPEN", "HARM", "PHRY", "LYD",
                                               "LOC", "MEL", "BLUES", "WHOLE", "DIMHW", "DIMWH" };
const char *const harm_keys_name[KEYS_N] = { "OFF", "SNAP", "WHITE" };
const char *const harm_chord_name[CH_N] = { "OFF", "TRIAD", "7TH", "9TH", "SUS4", "POWER", "NOTES" };
const char *const harm_lay_name[LAY_N] = { "TOP LK", "TOP", "SIDE LK", "SIDE" };
const char *const harm_qnt_name[QNT_N] = { "BASIC", "FULL", "OFF" };
const char *const harm_inv_name[INV_N] = { "OFF", "AUTO", "1ST", "2ND", "3RD" };
const char *const harm_note_name[12] = { "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B" };

/* each scale's steps from its root, in semitones */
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
static int black_index(int key) { int n = 0; for (int k = 0; k < key; k++) n += white_index(k) < 0; return n; }
static int pc12(int v) { return ((v % 12) + 12) % 12; }

/* ---------------------------------------------------------------- the buttons: a type (bits 24..) and the tones it adds */
enum { TY_NONE, TY_MAJ, TY_MIN, TY_DIM, TY_SUS2, TY_SUS4, TY_N };
#define B(n) (1u << (n))
#define F(t, a) ((uint32_t)(t) << 24 | (a))
static const uint32_t FORM[2][CB_N] = {
    { F(TY_MAJ, B(9)), F(TY_MAJ, B(11)), F(TY_MAJ, B(14)), F(TY_SUS2, 0), F(TY_SUS4, 0),
      F(TY_MIN, B(9)), F(TY_MIN, B(10)), F(TY_MIN, B(14)), F(TY_MAJ, 0), F(TY_MIN, 0) },
    { F(TY_MAJ, 0), F(TY_MIN, 0), F(TY_DIM, 0), F(TY_SUS2, 0), F(TY_SUS4, 0), F(TY_NONE, B(10)), F(TY_NONE, B(14)) } };
static const char BNAME[2][CB_N + 1][5] = { { "M6", "M7", "M9", "s2", "s4", "m6", "m7", "m9", "M", "m", "HOLD" },
                                            { "M", "m", "dim", "s2", "s4", "7", "9", "", "", "", "HOLD" } };
static const uint32_t TYPE[TY_N] = { B(0), B(0) | B(4) | B(7), B(0) | B(3) | B(7), B(0) | B(3) | B(6), B(0) | B(2) | B(7), B(0) | B(5) | B(7) };
static int side(int lay) { return lay >= LAY_SIDE_LOCK; }
static int lock_on(const chord_set *s) { return !(s->lay & 1); }

int harm_button(int lay, int key)
{
    int w = white_index(key), b = w < 0 ? black_index(key) : 0;
    if (w < 0 && b == 10) return CB_HOLD;
    if (!side(lay)) return w < 0 ? b : -1;
    return w < 0 ? (b < 3 ? b : -1) : w < 4 ? 3 + w : -1;
}
const char *harm_button_name(int lay, int b) { return BNAME[side(lay)][b]; }
void harm_hand_clear(chord_hand *h) { h->held = h->gest = 0; h->again = 0; for (int i = 0; i < CB_N; i++) h->ord[i] = (uint8_t)i; }
void harm_press(chord_hand *h, chord_set *s, int b, int down)
{
    uint16_t bit = (uint16_t)B(b);
    if (down) {
        h->again = (uint8_t)(!h->held && s->lock == bit);     /* (LOCK: the only one on, again: off when let go) */
        h->gest = h->held ? h->gest | bit : bit;              /* (a new press replaces what was on) */
        h->held |= bit;
        int i = 0; while (h->ord[i] != b) i++;
        for (; i < CB_N - 1; i++) h->ord[i] = h->ord[i + 1];
        h->ord[CB_N - 1] = (uint8_t)b;
    } else if (h->held & bit) {
        h->held &= (uint16_t)~bit;
        if (lock_on(s) && !h->held) s->lock = h->again ? 0 : h->gest;
    }
}
static unsigned effective(const chord_hand *h, const chord_set *s) { return !lock_on(s) ? h->held : h->held ? h->gest : s->lock; }
/* the buttons on as one: its type (TY_NONE: none of its own), the tones added, the buttons in it */
static int merge(const chord_hand *h, const chord_set *s, uint32_t *add, unsigned *used)
{
    unsigned eff = effective(h, s), u = 0; const uint32_t *f = FORM[side(s->lay)];
    int cnt[TY_N] = { 0 }, last[TY_N] = { 0 }, win = 0; uint32_t a = 0;
    for (int i = 0; i < CB_N; i++) if (eff & B(h->ord[i])) { int t = (int)(f[h->ord[i]] >> 24); cnt[t]++; last[t] = i; }
    for (int t = TY_MAJ; t <= TY_DIM; t++) if (cnt[t] && (!win || cnt[t] > cnt[win] || (cnt[t] == cnt[win] && last[t] > last[win]))) win = t;
    for (int b = 0; b < CB_N; b++) if (eff & B(b)) {
        int t = (int)(f[b] >> 24);
        if (win && t >= TY_MAJ && t <= TY_DIM && t != win) continue;      /* (major and minor never join) */
        a |= f[b] & 0xFFFFFFu; u |= B(b);
    }
    if (win) a |= (cnt[TY_SUS2] ? B(2) : 0u) | (cnt[TY_SUS4] ? B(5) : 0u);   /* (a sus with a third: the 2nd, the 4th added) */
    else if (cnt[TY_SUS2]) { win = TY_SUS2; if (cnt[TY_SUS4]) a |= B(5); }
    else if (cnt[TY_SUS4]) win = TY_SUS4;
    *add = a; *used = u;
    return win;
}
unsigned harm_buttons(const chord_hand *h, const chord_set *s) { uint32_t a; unsigned u; merge(h, s, &a, &u); return u; }
int harm_single(const harm_cfg *c, const chord_hand *h, const chord_set *s) { return c->chord == CH_OFF || (c->chord == CH_NOTES && !effective(h, s)); }

/* ---------------------------------------------------------------- the notes */
static unsigned scale_mask(int sc) { unsigned m = 0; for (int i = 0; i < SIZE[sc]; i++) m |= B(STEPS[sc][i]); return m; }
static int snap(unsigned m, int root, int x, int up)      /* x to the nearest note of the scale (a tie: up or down) */
{
    int rel = pc12(x - root);
    for (int d = 0; d < 12; d++) {
        int u = (m >> pc12(rel + d)) & 1u, l = (m >> pc12(rel - d)) & 1u;
        if (u || l) return u && (!l || up) ? x + d : x - d;
    }
    return x;
}
/* the tones moved into the scale: a third stays a third, a seventh a seventh (cf_mask_snap) */
static uint32_t tones_snap(uint32_t mask, int r, unsigned sm, int root)
{
    static const uint8_t CLS[12] = { 1, 2, 2, 3, 3, 4, 5, 5, 5, 6, 7, 7 };
    uint32_t out = 1u;
    for (int i = 1; i < 24; i++) if ((mask >> i) & 1u) {
        int u = snap(sm, root, r + i, 1) - r, l = snap(sm, root, r + i, 0) - r, c = CLS[i % 12];
        int cu = CLS[pc12(u)] == c, cl = CLS[pc12(l)] == c, x;
        if (cu != cl) x = cu ? u : l;
        else if (u - i != i - l) x = u - i < i - l ? u : l;
        else x = (out >> u) & 1u ? l : u;
        if (x > 0 && x < 24) out |= B(x);
    }
    return out;
}
static uint32_t scale_chord(int ch, int sc, int root, int r)   /* TRIAD, 7TH... of the scale on r (a root out of it: major's) */
{
    static const uint8_t D[5][3] = { { 2, 4, 0 }, { 2, 4, 6 }, { 2, 6, 8 }, { 3, 4, 0 }, { 0, 0, 0 } };
    if (ch == CH_POWER) return B(0) | B(7) | B(12);
    int i = 0; while (i < SIZE[sc] && STEPS[sc][i] != pc12(r - root)) i++;
    if (i == SIZE[sc]) { sc = 1; i = 0; }
    uint32_t m = 1u;
    for (int k = 0; k < 3; k++) m |= B(degree(sc, 0, i + D[ch - 1][k]) - STEPS[sc][i]);
    return m;
}
static int voice(uint32_t mask, int r, int inv, int *v)        /* inv times: the lowest an octave up */
{
    int n = 0;
    for (int i = 0; i < 24 && n < 12; i++) if ((mask >> i) & 1u) v[n++] = r + i;
    for (int k = 0; k < inv && n > 1; k++) {
        int x = v[0] + 12, j = 0;
        for (; j < n - 1 && v[j + 1] < x; j++) v[j] = v[j + 1];
        v[j] = x;
    }
    return n;
}
static int motion(const uint8_t *p, int n, const int *q, int m)   /* how far the voices go, paired from the lowest (cf's match_cost) */
{
    int row[12] = { 0 };
    for (int i = 0; i < n; i++) {
        int diag = 0;
        for (int j = 0; j < m; j++) {
            int c = p[i] - q[j], best = i && j ? diag : i || j ? 1 << 24 : 0;
            if (c < 0) c = -c;
            diag = row[j];
            if (i && row[j] + 1 < best) best = row[j] + 1;
            if (j && row[j - 1] + 1 < best) best = row[j - 1] + 1;
            row[j] = 16 * c + best;
        }
    }
    return row[m - 1];
}
static int chord(const harm_cfg *c, const chord_hand *h, const chord_set *s, int key, int oct, const uint8_t *prev, int np, int *v, chord_is *is)
{
    int sc = c->scale == 0 ? 2 : c->scale, w = white_index(key), r;   /* chromatic: the chords come from the minor scale */
    if (harm_button(s->lay, key) >= 0) return 0;
    if (side(s->lay)) {
        r = 53 + key + 12 * oct;
        if (s->qnt != QNT_OFF) r = snap(scale_mask(c->scale), c->root, r, w >= 0);
    } else r = s->qnt == QNT_OFF ? 56 + c->root + 12 * oct + w : degree(sc, 60 + c->root + 12 * oct, w - 4);
    uint32_t mask = 1u, add; unsigned on, sm = scale_mask(sc); int ty = merge(h, s, &add, &on), n;
    if (ty) mask = TYPE[ty] | add;
    else if (c->chord != CH_NOTES || on) {
        mask = scale_chord(c->chord == CH_NOTES ? CH_TRIAD : c->chord, sc, c->root, r);
        if (add) mask |= s->qnt == QNT_BASIC ? tones_snap(add, r, sm, c->root) : add;
    }
    if (on && s->qnt == QNT_FULL) mask = tones_snap(mask, r, sm, c->root);
    is->mask = mask; is->root = (uint8_t)pc12(r + c->transpose);
    if (mask == 1u) { v[0] = r; return 1; }
    int inv = s->inv >= INV_1 ? s->inv - INV_1 + 1 : 0, base = r;
    n = voice(mask, r, inv, v);
    if (s->inv == INV_AUTO && np > 1) {                        /* the inversion nearest the last chord, an octave lower too */
        int best = 1 << 30;
        for (int k = 0; k < 2 * n; k++) {
            int b = k < n ? r : r - 12; voice(mask, b, k % n, v);
            int x = v[0] < 12 || v[n - 1] > 120 ? 1 << 29 : motion(prev, np, v, n);
            if (x < best) { best = x; inv = k % n; base = b; }
        }
        voice(mask, base, inv, v);
    }
    int most = HARM_MAX - (s->bass != 0);                      /* too many for the voices: the fifth goes first */
    if (n > most) { int i = 0; while (i < n - 1 && pc12(v[i] - r) != 7) i++; for (n--; i < n; i++) v[i] = v[i + 1]; }
    if (n > most) n = most;
    if (s->bass) v[n++] = r - 12 * s->bass;
    return n;
}
int harm_notes(const harm_cfg *c, const chord_hand *h, const chord_set *s, int key, int oct, const uint8_t *prev, int np, uint8_t *out, chord_is *is)
{
    int w = white_index(key), v[13], n = 0;
    chord_is none; if (!is) is = &none;
    is->mask = 1u;
    if (c->chord != CH_OFF) n = chord(c, h, s, key, oct, prev, np, v, is);
    else if (c->keys == KEYS_WHITE) {
        if (w < 0) return 0;
        v[n++] = degree(c->scale, 60 + c->root + 12 * oct, w - 4);
    } else {
        int x = 53 + key + 12 * oct;
        if (c->keys == KEYS_SNAP) {                       /* down to the nearest note of the scale */
            int rel = pc12(x - c->root), best = 0;
            for (int i = 0; i < SIZE[c->scale]; i++) if (STEPS[c->scale][i] <= rel) best = STEPS[c->scale][i];
            x -= rel - best;
        }
        v[n++] = x;
    }
    int m = 0;
    for (int i = 0; i < n; i++) {                         /* in range, sorted, none twice */
        int x = v[i] + c->transpose, j = m;
        if (x < 0 || x > 127) continue;
        while (j > 0 && out[j - 1] > x) j--;
        if (j > 0 && out[j - 1] == x) continue;
        for (int k = m; k > j; k--) out[k] = out[k - 1];
        out[j] = (uint8_t)x; m++;
    }
    if (c->chord == CH_OFF && m) is->root = (uint8_t)(out[0] % 12);
    return m;
}
static char *put(char *p, const char *s) { while (*s) *p++ = *s++; *p = 0; return p; }
void harm_name(const chord_is *is, char *out)
{
    uint32_t m = is->mask;
#define T(n) ((m >> (n)) & 1u)
    char *p = put(out, harm_note_name[is->root % 12]);
    if (m == 1u) return;
    int M3 = T(4), m3 = T(3) && !M3, M7 = T(11), sev = M7 || T(10), dim = m3 && T(6) && !T(7);
    if (!M3 && !m3) {
        if (sev) p = put(p, M7 ? "M7" : "7");
        p = put(p, T(2) ? T(5) ? "s24" : "sus2" : T(5) ? "sus4" : "5");
        return;
    }
    if (dim) p = put(p, T(10) ? "m7b5" : T(9) ? "dim7" : "dim");
    else {
        if (m3) p = put(p, "m");
        if (M3 && T(8) && !T(7)) p = put(p, "+");
        if (sev) { if (M7) p = put(p, "M"); p = put(p, T(14) ? "9" : "7"); }
        else if (T(9)) p = put(p, T(14) ? "6/9" : "6");
    }
    if (T(13)) p = put(p, "b9");
    if (T(14) && (dim || (!sev && !T(9)))) p = put(p, "ADD9");
    if (T(2)) p = put(p, "+2");
    if (T(5)) p = put(p, "+4");
}
