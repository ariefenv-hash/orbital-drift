/* cc0_sampler.c — Minimal CC0 acoustic multisample renderer for orbital-drift BGM.
 * Compiles with: gcc -O2 -lm scripts/cc0_sampler.c -o /tmp/cc0_sampler
 * Reads a text score file referencing pre-decoded 44.1kHz float32 mono PCM files,
 * mixes with 4-point Hermite resampling, natural release envelopes, equal-power pan,
 * stereo Freeverb-style concert-hall reverb, two-pass seamless loop wrap, and soft clip.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>

#define SR 44100
#define MAX_SAMPLES 512
#define MAX_NOTES 8192
#define PI 3.14159265358979323846

typedef struct {
    int id;
    float *data;
    int len;
    double root_midi;
    double gain_db;
} Sample;

typedef struct {
    int inst_id;
    int sample_idx;
    double start_sec;
    double dur_sec;
    double rel_sec;
    double atk_sec;
    double midi;
    double vel;
    double pan;      /* -1 .. +1 */
    double rev_send; /* 0 .. 1 */
    double lpf_hz;   /* <=0 disables */
    int one_shot;
} Note;

static Sample g_samples[MAX_SAMPLES];
static int g_num_samples = 0;

static float *load_f32_pcm(const char *path, int *out_len) {
    FILE *f = fopen(path, "rb");
    if (!f) { fprintf(stderr, "WARN: cannot open %s\n", path); *out_len = 0; return NULL; }
    fseek(f, 0, SEEK_END);
    long sz = ftell(f);
    fseek(f, 0, SEEK_SET);
    int n = (int)(sz / 4);
    if (n <= 0) { fclose(f); *out_len = 0; return NULL; }
    float *buf = (float *)malloc((size_t)n * sizeof(float));
    if (!buf) { fclose(f); *out_len = 0; return NULL; }
    size_t rd = fread(buf, sizeof(float), (size_t)n, f);
    fclose(f);
    *out_len = (int)rd;
    return buf;
}

static inline float hermite4(const float *d, int len, double pos) {
    int i1 = (int)floor(pos);
    if (i1 < 0 || i1 >= len) return 0.0f;
    double t = pos - (double)i1;
    float xm1 = (i1 > 0) ? d[i1 - 1] : 0.0f;
    float x0  = d[i1];
    float x1  = (i1 + 1 < len) ? d[i1 + 1] : 0.0f;
    float x2  = (i1 + 2 < len) ? d[i1 + 2] : 0.0f;
    float c = 0.5f * (x1 - xm1);
    float v = x0 - x1;
    float w = c + v;
    float a = w + v + 0.5f * (x2 - x0);
    float b = w + a;
    return (((a * (float)t) - b) * (float)t + c) * (float)t + x0;
}

/* Simple stereo Schroeder/Freeverb hall */
#define N_COMB 8
#define N_AP 4
typedef struct {
    float *buf; int size; int idx; float store;
} Comb;
typedef struct {
    float *buf; int size; int idx;
} Allpass;

static const int COMB_LENS[N_COMB] = {1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116};
static const int AP_LENS[N_AP] = {225, 341, 441, 556};

static void apply_reverb(float *inL, float *inR, float *outL, float *outR, int n, float wet, float room, float damp) {
    Comb cL[N_COMB], cR[N_COMB];
    Allpass aL[N_AP], aR[N_AP];
    for (int i = 0; i < N_COMB; i++) {
        cL[i].size = COMB_LENS[i];
        cR[i].size = COMB_LENS[i] + 23;
        cL[i].buf = (float *)calloc((size_t)cL[i].size, sizeof(float));
        cR[i].buf = (float *)calloc((size_t)cR[i].size, sizeof(float));
        cL[i].idx = cR[i].idx = 0; cL[i].store = cR[i].store = 0.0f;
    }
    for (int i = 0; i < N_AP; i++) {
        aL[i].size = AP_LENS[i];
        aR[i].size = AP_LENS[i] + 23;
        aL[i].buf = (float *)calloc((size_t)aL[i].size, sizeof(float));
        aR[i].buf = (float *)calloc((size_t)aR[i].size, sizeof(float));
        aL[i].idx = aR[i].idx = 0;
    }
    float damp2 = 1.0f - damp;
    for (int s = 0; s < n; s++) {
        float xL = inL[s], xR = inR[s];
        float mL = 0.0f, mR = 0.0f;
        float input = 0.5f * (xL + xR) * 0.015f;
        float inL_s = (xL * 0.75f + xR * 0.25f) * 0.018f;
        float inR_s = (xR * 0.75f + xL * 0.25f) * 0.018f;
        (void)input;
        for (int i = 0; i < N_COMB; i++) {
            float yL = cL[i].buf[cL[i].idx];
            cL[i].store = yL * damp2 + cL[i].store * damp;
            cL[i].buf[cL[i].idx] = inL_s + cL[i].store * room;
            if (++cL[i].idx >= cL[i].size) cL[i].idx = 0;
            mL += yL;

            float yR = cR[i].buf[cR[i].idx];
            cR[i].store = yR * damp2 + cR[i].store * damp;
            cR[i].buf[cR[i].idx] = inR_s + cR[i].store * room;
            if (++cR[i].idx >= cR[i].size) cR[i].idx = 0;
            mR += yR;
        }
        for (int i = 0; i < N_AP; i++) {
            float bL = aL[i].buf[aL[i].idx];
            float yL = -mL + bL;
            aL[i].buf[aL[i].idx] = mL + bL * 0.5f;
            if (++aL[i].idx >= aL[i].size) aL[i].idx = 0;
            mL = yL;

            float bR = aR[i].buf[aR[i].idx];
            float yR = -mR + bR;
            aR[i].buf[aR[i].idx] = mR + bR * 0.5f;
            if (++aR[i].idx >= aR[i].size) aR[i].idx = 0;
            mR = yR;
        }
        outL[s] += mL * wet;
        outR[s] += mR * wet;
    }
    for (int i = 0; i < N_COMB; i++) { free(cL[i].buf); free(cR[i].buf); }
    for (int i = 0; i < N_AP; i++) { free(aL[i].buf); free(aR[i].buf); }
}

static void write_wav_stereo_f32(const char *path, const float *L, const float *R, int n) {
    FILE *f = fopen(path, "wb");
    if (!f) { fprintf(stderr, "ERR: cannot write %s\n", path); exit(1); }
    uint32_t data_bytes = (uint32_t)n * 2 * 2; /* 16-bit PCM stereo */
    uint32_t riff_size = 36 + data_bytes;
    uint16_t audio_fmt = 1, ch = 2, bits = 16, block_align = 4;
    uint32_t sr = SR, byte_rate = SR * 4, fmt_len = 16;
    fwrite("RIFF", 1, 4, f); fwrite(&riff_size, 4, 1, f);
    fwrite("WAVEfmt ", 1, 8, f); fwrite(&fmt_len, 4, 1, f);
    fwrite(&audio_fmt, 2, 1, f); fwrite(&ch, 2, 1, f);
    fwrite(&sr, 4, 1, f); fwrite(&byte_rate, 4, 1, f);
    fwrite(&block_align, 2, 1, f); fwrite(&bits, 2, 1, f);
    fwrite("data", 1, 4, f); fwrite(&data_bytes, 4, 1, f);
    int16_t *pcm = (int16_t *)malloc((size_t)n * 2 * sizeof(int16_t));
    for (int i = 0; i < n; i++) {
        /* Gentle soft-knee saturation prevents harsh digital clips */
        float a = L[i]; float b = R[i];
        if (a > 0.85f) a = 0.85f + 0.14f * tanhf((a - 0.85f) / 0.14f);
        else if (a < -0.85f) a = -0.85f + 0.14f * tanhf((a + 0.85f) / 0.14f);
        if (b > 0.85f) b = 0.85f + 0.14f * tanhf((b - 0.85f) / 0.14f);
        else if (b < -0.85f) b = -0.85f + 0.14f * tanhf((b + 0.85f) / 0.14f);
        int ia = (int)lrintf(a * 32767.0f);
        int ib = (int)lrintf(b * 32767.0f);
        if (ia > 32767) ia = 32767; else if (ia < -32768) ia = -32768;
        if (ib > 32767) ib = 32767; else if (ib < -32768) ib = -32768;
        pcm[i * 2] = (int16_t)ia;
        pcm[i * 2 + 1] = (int16_t)ib;
    }
    fwrite(pcm, sizeof(int16_t), (size_t)n * 2, f);
    free(pcm);
    fclose(f);
}

int main(int argc, char **argv) {
    if (argc < 3) {
        fprintf(stderr, "Usage: %s score.txt out.wav\n", argv[0]);
        return 1;
    }
    FILE *f = fopen(argv[1], "r");
    if (!f) { fprintf(stderr, "ERR: cannot open score %s\n", argv[1]); return 1; }

    double loop_sec = 40.0;
    float rev_wet = 1.6f, rev_room = 0.80f, rev_damp = 0.35f;
    float master_gain = 1.0f;
    Note *notes = (Note *)malloc(MAX_NOTES * sizeof(Note));
    int num_notes = 0;

    char line[1024];
    while (fgets(line, sizeof(line), f)) {
        if (line[0] == '#' || line[0] == '\n' || line[0] == '\r') continue;
        if (strncmp(line, "LEN ", 4) == 0) {
            sscanf(line + 4, "%lf %f %f %f %f", &loop_sec, &rev_wet, &rev_room, &rev_damp, &master_gain);
        } else if (strncmp(line, "SMP ", 4) == 0) {
            if (g_num_samples >= MAX_SAMPLES) continue;
            int id; double root, gdb; char path[512];
            if (sscanf(line + 4, "%d %lf %lf %511s", &id, &root, &gdb, path) == 4) {
                int slen = 0;
                float *data = load_f32_pcm(path, &slen);
                g_samples[g_num_samples].id = id;
                g_samples[g_num_samples].data = data;
                g_samples[g_num_samples].len = slen;
                g_samples[g_num_samples].root_midi = root;
                g_samples[g_num_samples].gain_db = gdb;
                g_num_samples++;
            }
        } else if (strncmp(line, "N ", 2) == 0) {
            if (num_notes >= MAX_NOTES) continue;
            Note nt;
            memset(&nt, 0, sizeof(nt));
            if (sscanf(line + 2, "%d %lf %lf %lf %lf %lf %lf %lf %lf %lf %d",
                       &nt.sample_idx, &nt.start_sec, &nt.dur_sec, &nt.atk_sec, &nt.rel_sec,
                       &nt.midi, &nt.vel, &nt.pan, &nt.rev_send, &nt.lpf_hz, &nt.one_shot) == 11) {
                notes[num_notes++] = nt;
            }
        }
    }
    fclose(f);

    int loop_n = (int)llround(loop_sec * SR);
    /* Render 2 full loops so reverb and long sample tails wrap seamlessly into loop 2 */
    int total_n = loop_n * 2;
    float *dryL = (float *)calloc((size_t)total_n, sizeof(float));
    float *dryR = (float *)calloc((size_t)total_n, sizeof(float));
    float *revL = (float *)calloc((size_t)total_n, sizeof(float));
    float *revR = (float *)calloc((size_t)total_n, sizeof(float));

    for (int pass = 0; pass < 2; pass++) {
        int pass_off = pass * loop_n;
        for (int i = 0; i < num_notes; i++) {
            const Note *nt = &notes[i];
            if (nt->sample_idx < 0 || nt->sample_idx >= g_num_samples) continue;
            const Sample *sm = &g_samples[nt->sample_idx];
            if (!sm->data || sm->len < 4) continue;

            double rate = pow(2.0, (nt->midi - sm->root_midi) / 12.0);
            if (rate < 0.25) rate = 0.25;
            if (rate > 4.0) rate = 4.0;

            int s0 = pass_off + (int)llround(nt->start_sec * SR);
            int atk_n = (int)llround(nt->atk_sec * SR);
            if (atk_n < 16) atk_n = 16;
            int dur_n = (int)llround(nt->dur_sec * SR);
            int rel_n = (int)llround(nt->rel_sec * SR);
            if (rel_n < 64) rel_n = 64;

            int max_src_out = (int)((sm->len - 1) / rate);
            int note_n = nt->one_shot ? max_src_out : (dur_n + rel_n);
            if (note_n > max_src_out) note_n = max_src_out;
            if (note_n <= 0) continue;

            float gain = (float)(nt->vel * pow(10.0, sm->gain_db / 20.0));
            double ang = (nt->pan + 1.0) * 0.25 * PI;
            float gL = (float)cos(ang) * gain;
            float gR = (float)sin(ang) * gain;
            float rs = (float)nt->rev_send;

            float lp_a = 1.0f;
            if (nt->lpf_hz > 20.0 && nt->lpf_hz < 20000.0) {
                double dt = 1.0 / SR;
                double rc = 1.0 / (2.0 * PI * nt->lpf_hz);
                lp_a = (float)(dt / (rc + dt));
            }
            float lp_z = 0.0f;

            for (int k = 0; k < note_n; k++) {
                int dst = s0 + k;
                if (dst < 0) continue;
                if (dst >= total_n) break;
                float env = 1.0f;
                if (k < atk_n) env *= (float)k / (float)atk_n;
                if (!nt->one_shot && k >= dur_n) {
                    float t = (float)(k - dur_n) / (float)rel_n;
                    env *= (1.0f - t) * (1.0f - t);
                } else if (k > note_n - 180) {
                    float t = (float)(note_n - k) / 180.0f;
                    if (t < 0.0f) t = 0.0f;
                    env *= t;
                }
                float v = hermite4(sm->data, sm->len, (double)k * rate);
                if (lp_a < 0.999f) {
                    lp_z += lp_a * (v - lp_z);
                    v = lp_z;
                }
                v *= env;
                dryL[dst] += v * gL;
                dryR[dst] += v * gR;
                revL[dst] += v * gL * rs;
                revR[dst] += v * gR * rs;
            }
        }
    }

    apply_reverb(revL, revR, dryL, dryR, total_n, rev_wet, rev_room, rev_damp);

    /* Extract loop 2 with subtle 12ms boundary crossfade so seam error is near 0 */
    float *outL = (float *)malloc((size_t)loop_n * sizeof(float));
    float *outR = (float *)malloc((size_t)loop_n * sizeof(float));
    int xf = (int)(0.012 * SR);
    for (int i = 0; i < loop_n; i++) {
        float l = dryL[loop_n + i] * master_gain;
        float r = dryR[loop_n + i] * master_gain;
        if (i < xf) {
            float t = (float)i / (float)xf;
            float headL = dryL[loop_n * 2 - xf + i] * master_gain;
            float headR = dryR[loop_n * 2 - xf + i] * master_gain;
            l = l * t + headL * (1.0f - t);
            r = r * t + headR * (1.0f - t);
        }
        outL[i] = l;
        outR[i] = r;
    }

    /* Peak normalize before loudnorm so 16-bit intermediate has maximal headroom */
    float pk = 0.0001f;
    for (int i = 0; i < loop_n; i++) {
        float a = fabsf(outL[i]), b = fabsf(outR[i]);
        if (a > pk) pk = a;
        if (b > pk) pk = b;
    }
    if (pk > 0.01f) {
        float s = 0.82f / pk;
        for (int i = 0; i < loop_n; i++) { outL[i] *= s; outR[i] *= s; }
    }

    write_wav_stereo_f32(argv[2], outL, outR, loop_n);

    for (int i = 0; i < g_num_samples; i++) free(g_samples[i].data);
    free(notes); free(dryL); free(dryR); free(revL); free(revR); free(outL); free(outR);
    fprintf(stderr, "OK: rendered %d notes, %.2fs loop (peak %.3f)\n", num_notes, loop_sec, pk);
    return 0;
}
