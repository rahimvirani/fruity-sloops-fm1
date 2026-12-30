/* SPDX-License-Identifier: GPL-3.0-only
 * Fruity Sloops: a project rendered to sound, faster than it plays. This is the firmware itself (fw/main.c and all it
 * uses, unchanged) as WebAssembly for the phone app: it starts on a flash made here, opens the project, plays its song,
 * and each half of the output goes to the app (phone/www/render.js) instead of the DAC. What the FM-1 has around the
 * firmware (hal/fm1) is below: a flash, a clock that waits for no one, the second core (its job done when waited for).
 *   the song:   the output as the FM-1 gives it over USB, MASTER all the way up
 *   a stem:     the same, the other tracks' levels at 0 (they still play: the ducking, the random numbers are the song's),
 *               before the limiter and without DUST (both work on the whole mix): the stems add up to the song before them
 *   its notes:  every note the sequencer starts and ends, on its exact tick, for a MIDI file: made with no sound
 * The FM-1's sound clock is 44117.6 Hz, and its tempo is a hair under the one shown (rounded to 1/65536 of a tick a
 * frame): here 44100 Hz and the tempo to the last digit, so that a song stays on the grid of a DAW. */
#include "../../hal/fm1/fm1.h"
#include "../../hal/fm1/flash.h"
#include "../../seq/seq.h"
#include "../../engine/engine.h"
static uint32_t rd_num = 44100000u, rd_den = 1000u;     /* (as_fm1: 24000000 / 544) */
static uint8_t rd_flash[0x100000];
#undef AUDIO_RATE_NUM
#undef AUDIO_RATE_DEN
#undef FLASH_WIN
#undef CSYNC
#define CSYNC() ((void)0)
#define AUDIO_RATE_NUM rd_num
#define AUDIO_RATE_DEN rd_den
#define FLASH_WIN ((uintptr_t)rd_flash + 0x4000u)
static void rd_advance(seq_t *q, uint32_t frames);
#define seq_advance(q, n) rd_advance(q, n)
static void rd_note(gb_sound *s, gb_owner o, int t, int n, float vel, int on);
#define snd_note_on(s, o, t, n, v) rd_note(s, o, t, n, v, 1)
#define snd_note_off(s, o, t, n) rd_note(s, o, t, n, 0.0f, 0)
#include "../../fw/main.c"
#undef seq_advance
#undef snd_note_on
#undef snd_note_off
#include "../../build/render/bank.h"                    /* assets/samples.bin as BANK[] */
#define OUT(name) __attribute__((export_name(#name)))

/* ---------------------------------------------------------------- the FM-1 around it */
uint32_t __stack_low[1], __stack_top[1];                 /* (above the stack here: stack_mark marks nothing) */
fault_rec fault_last;
static uint64_t rd_ns;
void time_init(uint32_t m) { (void)m; }
uint32_t time_ticks(void) { rd_ns += 50u; return (uint32_t)(rd_ns * 60u / 1000u); }
uint32_t time_mhz(void) { return 60u; }
void time_wait_us(uint32_t us) { rd_ns += us * 1000ull; }
int flash_open(void) { return 0; }
uint32_t flash_jedec(void) { return 0x00EF4014u; }
int flash_read(uint32_t a, void *d, uint32_t n) { if (a > sizeof rd_flash || n > sizeof rd_flash - a) return -1; memcpy(d, rd_flash + a, n); return 0; }
int flash_busy(void) { return 0; }
void flash_wait_idle(void) { }
int flash_erase_start(uint32_t a) { if (a >= sizeof rd_flash) return -1; memset(rd_flash + (a & ~4095u), 0xFF, 4096); return 0; }
int flash_program_start(uint32_t a, const void *s, uint32_t n) { if (a > sizeof rd_flash || n > sizeof rd_flash - a) return -1; memcpy(rd_flash + a, s, n); return 0; }
int flash_xip_on(void) { return 1; }
void flash_plain_from(uint32_t f) { (void)f; }
void flash_xip_forget(uint32_t o, uint32_t n) { (void)o; (void)n; }
void lcd_init(void) { }
void lcd_fill(int x, int y, int w, int h, uint16_t c) { (void)x; (void)y; (void)w; (void)h; (void)c; }
void lcd_text(int c, int r, const char *s, uint16_t f, uint16_t b) { (void)c; (void)r; (void)s; (void)f; (void)b; }
void lcd_char(int x, int y, char c, uint16_t f, uint16_t b, int s) { (void)x; (void)y; (void)c; (void)f; (void)b; (void)s; }
void lcd_tile_start(int x, int y, int w, int h, const void *p) { (void)x; (void)y; (void)w; (void)h; (void)p; }
int lcd_tile_busy(void) { return 0; }
void keys_init(void) { }
int key_down(uint32_t c) { (void)c; return 0; }
void panel_init(void) { }
int panel_step(void) { return 1; }
void panel_dark(void) { }
void panel_ticking(void) { }
void panel_tick(void) { }
void panel_glow_us(int us) { (void)us; }
uint32_t panel_keys(void) { return 0; }
uint32_t panel_buttons(void) { return 0; }
uint32_t panel_key_edges(uint32_t *r) { *r = 0; return 0; }
uint32_t panel_button_edges(uint32_t *r) { *r = 0; return 0; }
int panel_enc_take(int e) { (void)e; return 0; }
void panel_led(int i, int on) { (void)i; (void)on; }
void panel_glow(int i) { (void)i; }
void panel_glow_clear(void) { }
void panel_level(int i, int l) { (void)i; (void)l; }
void panel_glow_off(void) { }
int panel_map(const uint8_t b[14], const uint8_t e[7], const int8_t d[7]) { (void)b; (void)e; (void)d; return 0; }
uint32_t panel_raw_buttons(void) { return 0; }
int panel_raw_enc_take(int e) { (void)e; return 0; }
void adc_init(void) { }
int32_t adc_read(uint32_t c) { (void)c; return 1023; }
static int32_t *rd_half;
int audio_start(int32_t *b, uint32_t n) { (void)n; rd_half = b; return AUDIO_OK; }
int audio_half_free(void) { return 1; }
int32_t *audio_free_half(void) { return rd_half; }
int audio_playing_half(void) { return 1; }
void audio_half_done(void) { }
void audio_stop(void) { }
uint32_t audio_rate_milli(void) { return (uint32_t)((uint64_t)rd_num * 1000u / rd_den); }
void fault_init(void) { }
void cpu0_traps_quiet(void) { }
int cpu1_start(void) { return 0; }
int cpu1_running(void) { return 1; }
int cpu1_check(void) { return 1; }
void cpu1_stop(void) { }
uint32_t cpu1_jobs(void) { return 0; }
uint32_t cpu1_misreads(void) { return 0; }
uint32_t cpu1_core_id(void) { return 1; }
void sys_download_mode(void) { }
void sys_supplies_stock(void) { }
uint32_t sys_reset_bits(void) { return 1; }
void sys_wdt_arm(void) { }
void sys_wdt_feed(void) { }
void sys_wdt_stop(void) { }
uint32_t sys_p33_timeouts(void) { return 0; }
void irq_start(void (*f)(void)) { (void)f; }
uint32_t irq_ticks(void) { return 0; }
void irq_off(void) { }
void irq_on(void) { }
void usb_midi_open(void) { }
void usb_midi_poll(void) { }
int usb_midi_ready(void) { return 0; }
int usb_host_live(void) { return 0; }
void usb_midi_close(void) { }
int usb_midi_take(uint8_t p[4]) { (void)p; return 0; }
int usb_midi_put(const uint8_t p[4]) { (void)p; return 0; }
uint32_t usb_midi_lost(void) { return 0; }
void usb_tick(void) { }
void usb_by_tick(void) { }
void usb_audio_rate(int m) { (void)m; }
void trs_midi_open(void) { }
int trs_midi_byte(void) { return -1; }
uint32_t trs_midi_count(void) { return 0; }

/* ---------------------------------------------------------------- the song's clock, the stems, the output */
enum { STEM_SUM = -2, STEM_ALL = -1, STEM_TEXTURE = NTRK };   /* (STEM_SUM: what the stems add up to, for the tests) */
#define HELD(t) (only != STEM_SUM && (t) != only)
#define STEM_DOWN 32.0f                                 /* (a stem's mix so far under the limiter: it never works) */
static int only = STEM_ALL, as_fm1, stopped = 1;
static uint64_t end_at; static double frac;              /* where it stops, in ticks << 16; what the tempo leaves over */
static float pcm[HALF_FRAMES * 2]; static uint32_t pcm_n;
static float lvl_was[NTRK];
/* the notes of the last half (or bar, notes()): on: its velocity, 0 it ends. tick: 384 a beat, from the start */
extern uint32_t seq_note_tick;                           /* (seq.c, built with SEQ_TICKS) */
static struct { uint32_t tick; uint8_t trk, note, on, pad; } note_log[4096]; static uint32_t note_n, tick_from; static int mute_all, at_end;
static void rd_note(gb_sound *s, gb_owner o, int t, int n, float vel, int on)
{
    if (!mute_all) { if (on) snd_note_on(s, o, t, n, vel); else snd_note_off(s, o, t, n); }
    if (o >> 8 != OWN_SEQ || note_n >= sizeof note_log / sizeof note_log[0]) return;
    uint32_t end = (uint32_t)(end_at >> 16), g = tick_from, b = (uint32_t)(Q.pos >> 16);
    if (at_end) g = end; else while (g < b && (int32_t)(seq_local(&Q, t, g) - seq_note_tick) < 0) g++;   /* (the track's own clock: its DIV) */
    int v = (int)(vel * 127.0f + 0.5f); if (is_drum(t)) n = midi_drum_out(n, MIDI_DMAP_GM);
    note_log[note_n].tick = g; note_log[note_n].trk = (uint8_t)t; note_log[note_n].note = (uint8_t)n; note_log[note_n++].on = (uint8_t)(!on ? 0 : v < 1 ? 1 : v > 127 ? 127 : v);
}
static void rd_advance(seq_t *q, uint32_t frames)
{
    tick_from = q->tick;
    if (!q->playing) return;
    uint64_t by;
    if (as_fm1) by = (uint64_t)(uint32_t)(q->bpm * 4.0f * (float)SEQ_TPS / 60.0f / q->rate * 65536.0f + 0.5f) * frames;   /* (seq.c's) */
    else { double x = (double)(int32_t)(q->bpm * 10.0f + 0.5f) * (0.1 * 4.0 * SEQ_TPS * 65536.0 / 60.0) * frames * rd_den / rd_num + frac; by = (uint64_t)x; frac = x - (double)by; }
    if (q->pos + by < end_at) { seq_advance_by(q, by); return; }
    if (end_at - 1u > q->pos) seq_advance_by(q, end_at - 1u - q->pos);        /* (to the end, not the note that starts there) */
    at_end = 1; transport(0); at_end = 0; stopped = 1; S.tx[5] = 0;                                    /* (a TEXTURE that stays on would never end) */
}
/* called by the firmware between the sequencer and the mix: the place to hold the other tracks down */
static cpu1_fn c1_fn; static uint32_t c1_arg;
int cpu1_run(cpu1_fn f, uint32_t a)
{
    c1_fn = f; c1_arg = a;
    if (only != STEM_ALL) {
        S.dust = 0.0f; if (HELD(STEM_TEXTURE)) S.tx[1] = 0;
        for (int t = 0; t < NTRK; t++) if (HELD(t)) { lvl_was[t] = S.trk[t].level.tgt; sm_jump(&S.trk[t].level, 0.0f); }
    }
    return 1;
}
int cpu1_wait(uint32_t us) { (void)us; c1_fn(c1_arg); return 0; }
void usb_audio_put(const int32_t *lr, uint32_t n)
{
    float *o = pcm + 2 * pcm_n; pcm_n += n;
    if (only == STEM_ALL) { for (uint32_t i = 0; i < 2 * n; i++) o[i] = (float)lr[i] * (1.0f / 8388608.0f); return; }
    for (uint32_t i = 0; i < n; i++) { o[2 * i] = snd_last_l[i] * STEM_DOWN; o[2 * i + 1] = snd_last_r[i] * STEM_DOWN; }
    for (int t = 0; t < NTRK; t++) if (HELD(t)) sm_jump(&S.trk[t].level, lvl_was[t]);
}

/* ---------------------------------------------------------------- for the app, in this order: flash() and what goes in
 * it, project(), boot(), then what it asks, then play() and half() until it gives 0. Once a start of the module */
static uint8_t in_proj[STORE_PMAX] __attribute__((aligned(4)));
OUT(flash) uint8_t *rd_flash_at(void) { return rd_flash; }          /* 1 MB, 0xFF when blank: your samples, FM patches, kits */
OUT(project) uint8_t *rd_proj_at(void) { return in_proj; }
OUT(room) uint32_t rd_room(void) { return sizeof in_proj; }
/* 0: started, the project open; -1 it does not fit, -2 it cannot be read */
OUT(boot) int rd_boot(uint32_t len, int like_fm1)
{
    as_fm1 = like_fm1; if (as_fm1) { rd_num = 24000000u; rd_den = 544u; }
    if (len > sizeof in_proj) return -1;
    if (project_check(in_proj, len)) return -2;
    memcpy(rd_flash + 0x4D900, BANK, sizeof BANK);
    store_init(&SF); int r;
    if (store_proj_begin(len, crc32_ieee(0, in_proj, len), 1)) return -2;
    while ((r = store_step()) == 1 || r == 3) if (r == 3) { uint32_t at = store_proj_need(), n = len - at; store_proj_give(in_proj + at, n > 4096u ? 4096u : n); }
    if (r != 2) return -2;
    half_ticks = (uint32_t)((uint64_t)HALF_FRAMES * rd_den * 60000000u / rd_num); blk_ticks = half_ticks / (HALF_FRAMES / GB_BLOCK);   /* (app_main's) */
    start(60);
    if (!proj_used) return -2;
    /* what belongs to this FM-1 or to the player, not to the music */
    two = 1; hs[HS_CORE2] = 1; hs[HS_LOWCUT] = 0; S.lowcut = 0; S.usb_full = 0; click_mode = 0; MC.sync = MIDI_SYNC_INT; MC.clk_out = 0;
    /* (the interface's part: MASTER, the delay in time with the tempo, your FM patches) */
    sm_jump(&S.master, 0.5f); sm_jump(&S.dly_time, rate_hz * 60.0f / Q.bpm * (float)DIV[dly_div].b24 * (1.0f / 24.0f));
    for (int i = 0; i < 40; i++) fm6_bank_poll();
    return 0;
}
OUT(bpm) float rd_bpm(void) { return Q.bpm; }
OUT(bars) int rd_bars(void) { return Q.song_n ? Q.song_len : 0; }                   /* the song's (0: none) */
OUT(loop_ticks) uint32_t rd_loop(void) { return seq_loop_ticks(&Q); }                /* the longest pattern now on (384 a beat) */
OUT(dust) int rd_dust(void) { return S.dust >= 0.004f; }
/* the stems with something in them, a bit each (bit 5: TEXTURE); song: in the song, else in the patterns now on */
static int plays(int song, int t, int pat)
{
    if (!Q.t[t].pat[pat].n) return 0;
    if (!song) return pat == Q.t[t].cur && !Q.t[t].mute;
    for (int i = 0; i < Q.song_n; i++) if (Q.song[i].pat[t] == pat && !((Q.song[i].mute >> t) & 1u)) return 1;
    return 0;
}
OUT(stems) uint32_t rd_stems(int song)
{
    uint32_t m = S.tx[0] && S.tx[1] ? 1u << STEM_TEXTURE : 0u;
    for (int t = 0; t < NTRK; t++) for (int p = 0; p < SEQ_NPAT; p++) if (plays(song, t, p)) m |= 1u << t;
    return m;
}
/* your samples it plays: a bit for each of the 4 slots; bit 4: your FM patches */
OUT(needs) uint32_t rd_needs(int song)
{
    uint32_t m = S.tx[0] >= 7 && S.tx[0] < 7 + SMP_NUSR && S.tx[1] ? 1u << (S.tx[0] - 7) : 0u;
    for (int t = 0; t < NTRK; t++) for (int p = 0; p < SEQ_NPAT; p++) {
        if (!plays(song, t, p)) continue;
        gb_patch q = S.trk[t].patch;
        if (p != PS.cur[t]) { const psound *s = &PS.s[t][p]; q.engine = s->engine; for (int i = 0; i < GB_NPARAM; i++) q.p[i] = (float)s->p[i] * (1.0f / 255.0f); }
        int v = gb_ev(&q, 0), k = q.engine == ENG_SAMPLE || q.engine == ENG_GRAIN ? v - smp_nsets() : q.engine == ENG_SLICE ? v - 1 : q.engine == ENG_DRUM ? v - GB_KIT_USR : -1;
        if (q.engine == ENG_DRUM && k == 4) m |= 12u; else if (k >= 0 && k < SMP_NUSR) m |= 1u << k;
        if (q.engine == ENG_FM6 && gb_ev(&q, SP_E7) >= FM6_NFACTORY) m |= 16u;
    }
    return m;
}
OUT(pcm) float *rd_pcm(void) { return pcm; }
static uint32_t half_now(void) { pcm_n = note_n = 0; audio_half(); return pcm_n; }
/* song: its song; else the patterns now on, loops times. stem: -1 everything, 0..4 a track, 5 the TEXTURE */
OUT(play) uint32_t rd_play(int song, uint32_t loops, int stem)
{
    only = stem; if (only != STEM_ALL) S.mix_gain /= STEM_DOWN;
    for (int i = 0; i < 100; i++) half_now();                                  /* (0.6 s: every knob where the project has it) */
    if (song) seq_song_play(&Q, 1);
    uint32_t t = song ? (uint32_t)Q.song_len * SEQ_BAR : seq_loop_ticks(&Q) * loops;
    end_at = (uint64_t)t << 16; frac = 0.0; stopped = 0; transport(1);
    return t;
}
/* the next 256 frames in pcm(); 0: the last note's echo has died away (or 30 s have passed) */
OUT(half) uint32_t rd_half_make(void)
{
    static uint32_t quiet, after; static uint8_t done;
    if (done) return 0;
    uint32_t n = half_now();
    if (!stopped) return n;
    float pk = 0.0f; for (uint32_t i = 0; i < 2 * n; i++) pk = gb_maxf(pk, gb_absf(pcm[i]));
    quiet = pk < 3e-5f ? quiet + 1u : 0u;                                      /* (-90 dB, for 0.3 s: between two echoes) */
    if (quiet >= 52u || ++after >= 5168u) done = 1;
    return n;
}
/* the notes: after play() too, but no sound is made: the same blocks, so the same notes. How many in note_log(), again and
 * again until done(): 1 */
OUT(note_log) void *rd_log(void) { return note_log; }
OUT(logged) uint32_t rd_logged(void) { return note_n; }
OUT(notes) uint32_t rd_notes(void)
{
    note_n = 0; mute_all = 1;
    for (int i = 0; i < 1024 && !stopped && note_n < 3072u; i++) { ps_follow(); rd_advance(&Q, GB_BLOCK); }
    return note_n;
}
OUT(done) int rd_done(void) { return stopped; }
OUT(part) float rd_part(void) { return stopped ? 1.0f : (float)((double)Q.pos / (double)end_at); }
OUT(trouble) uint32_t rd_trouble(void) { return S.panics | (only != STEM_ALL && S.lim_gain < 1.0f ? 0x10000u : 0u); }
