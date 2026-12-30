/* SPDX-License-Identifier: GPL-3.0-only
 * The key, scales and chords (harmony.c), as SLOOP's SEL: what a key of the FM-1 plays on a synth track.
 *   KEYS  OFF: every key chromatic · SNAP: rounded down to the scale · WHITE: the white keys walk the scale from
 *         C4 (C4 = the root), the black keys silent
 *   CHORD what a root key plays with no chord button: OFF (no chords: KEYS), TRIAD (1 3 5), 7TH (1 3 5 7), 9TH (1 3 7 9),
 *         SUS4 (1 4 5), POWER (1 5 8), of the scale, C4 the I chord, D4 the II...; with the chromatic scale, the chords
 *         come from the minor one; NOTES: the note alone
 * Fruity Sloops (2026-12-30): the chord buttons, in place of SLOOP's CHORD+: CoralFlower's chord model (ficusficusov,
 * GPL-3.0; its cf_chord.c and cf_theory.c), on SLOOP's scales:
 *   TOP   the black keys: M6 M7 M9 | s2 s4 | m6 m7 m9 | M m | HOLD; the white keys walk the scale
 *   SIDE  F#3 G#3 A#3 F3 G3 A3 B3: M m dim s2 s4 7 9, F#5 HOLD; the others, a piano
 *   LOCK  the buttons let go stay on until others are pressed (the only one on tapped again: off)
 *   several buttons together: one chord (the type held most, on a tie the last; a sus or a degree joins it)
 *   QNT   OFF: the roots a semitone a key · BASIC: the roots in the scale · FULL: the chords' notes too
 * Portable; the caller keeps the state: the PC tests it (tests/harmony_test.c). */
#pragma once
#include <stdint.h>

enum { KEYS_OFF, KEYS_SNAP, KEYS_WHITE, KEYS_N };
enum { CH_OFF, CH_TRIAD, CH_7TH, CH_9TH, CH_SUS4, CH_POWER, CH_NOTES, CH_N };   /* (NOTES: SLOOP 3 reads it as OFF) */
enum { LAY_TOP_LOCK, LAY_TOP, LAY_SIDE_LOCK, LAY_SIDE, LAY_N };
enum { QNT_BASIC, QNT_FULL, QNT_OFF, QNT_N };                 /* (0: how a SLOOP 3 project opens) */
enum { INV_OFF, INV_AUTO, INV_1, INV_2, INV_3, INV_N };       /* (0, 1: SLOOP 3's VLEAD off, on) */
#define SCALE_N 16
#define HARM_MAX 8                                /* a track's voices */
#define CB_N 10                                   /* chord buttons */
#define CB_HOLD CB_N                              /* .. and the HOLD key */

typedef struct { uint8_t root, scale, keys, chord; int8_t transpose; } harm_cfg;   /* root 0..11 (C..B) */
typedef struct { uint8_t lay, qnt, inv, bass; uint16_t lock; } chord_set;          /* a track's; bass: octaves below, 0 none; lock: the buttons on */
typedef struct { uint16_t held, gest; uint8_t again, ord[CB_N]; } chord_hand;      /* the hand on the buttons; ord: the last pressed at the end */
typedef struct { uint32_t mask; uint8_t root; } chord_is;                         /* a chord: its root (a MIDI note), its tones above (bit n: n semitones) */

extern const char *const harm_scale_name[SCALE_N], *const harm_keys_name[KEYS_N], *const harm_chord_name[CH_N];
extern const char *const harm_lay_name[LAY_N], *const harm_qnt_name[QNT_N], *const harm_inv_name[INV_N];
extern const char *const harm_note_name[12];

int harm_button(int lay, int key);                /* the chord button a key is (CB_HOLD: HOLD), -1: a root */
const char *harm_button_name(int lay, int b);
void harm_hand_clear(chord_hand *h);              /* nothing held */
void harm_press(chord_hand *h, chord_set *s, int b, int down);
unsigned harm_buttons(const chord_hand *h, const chord_set *s);   /* the buttons in the chord: lit */
int harm_single(const harm_cfg *c, const chord_hand *h, const chord_set *s);   /* each key its own note, no chord */
/* the notes a key plays (out: up to HARM_MAX, lowest first); 0: none (a chord button; a black key with KEYS WHITE).
 * key: 0..26 (F3..G5); oct: the octave shift; prev, np: the last chord (INV AUTO); is: what it is, or 0 */
int harm_notes(const harm_cfg *c, const chord_hand *h, const chord_set *s, int key, int oct, const uint8_t *prev, int np, uint8_t *out, chord_is *is);
void harm_name(const chord_is *is, char *out);    /* C, Dm, Bdim, G7, CM7...: 16 bytes */
