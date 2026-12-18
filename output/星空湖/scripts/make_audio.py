"""Synthesize the 33.0-second hushed highland night-air ambience for the 16:9 `星空湖` film (48 kHz WAV).

Setting: December Geminid night at a mirror-calm plateau lake (~4,700 m altitude). The film is a
screen recording: the viewer drags around the lake, then sweeps up over the top of the sky and down
the Milky Way's bright north-west arm, holds, fades to black and shows the credit.

Design principles (pure stillness, zero abruptness):
  - NO close-mic water splashes or gurgling bubbles (fits a mirror-calm lake).
  - NO synthetic harmonic drone or hum.
  - NO high-frequency white-noise hiss (cosine low-pass rolloff reaches zero by 1,350 Hz).
  - Soft 1.8 s fade-in; fades out with the picture (27.6-29.8 s) so the credit plays in silence.

Layers (all follow the exact camera path from src/app.js DRAGS):
  1. Silky deep night air bed (65-220 Hz): warm, weightless open-valley air.
  2. Soft drifting plateau breeze (180-820 Hz): warm overlapping bands with slow swells on each drag,
     opening slightly (+1.5 dB) as the view tilts up into the sky.
  3. Distant mirror-lake shore hush (220-650 Hz): whisper-quiet velvety micro-ripple breaths placed in
     the east; they move around the listener and recede as the camera turns north-west and skyward.

Run with Blender's bundled Python (which includes numpy):
  python3 scripts/make_audio.py
"""
import math
import wave
from pathlib import Path
import numpy as np

PROJECT_DIR = Path(__file__).resolve().parents[1]
OUT_WAV = PROJECT_DIR / "audio" / "星空湖_环境音_33s.wav"

SR = 48000
DUR = 33.0
N = int(round(DUR * SR))  # 1,584,000 samples
FADE_IN = (0.0, 1.8)
FADE_OUT = (27.6, 29.8)    # picture fades to black 27.9-29.1 s; credit follows in silence

# ---- Camera path: exact copy of DRAGS in src/app.js (16:9 viewport) ----
VIEW_AZ, PITCH0, ASPECT = 94.0, 5.0, 16.0 / 9.0
DRAGS = [  # (t0, t1, (x0, y0), (x1, y1), pressed, control point or None)
    (0, 1.6, (.62, .42), (.62, .42), False, None), (1.6, 2.5, (.62, .42), (.57, .41), False, None),
    (2.5, 6.8, (.57, .41), (.74, .43), True, None), (6.8, 7.9, (.74, .43), (.46, .45), False, None),
    (7.9, 13.4, (.46, .45), (.12, .47), True, None), (13.4, 14.3, (.12, .47), (.40, .34), False, None),
    (14.3, 16.9, (.40, .34), (.42, .50), True, None),
    (16.9, 17.6, (.42, .50), (.14, .17), False, None), (17.6, 21.8, (.14, .17), (.868, .886), True, (.30, .80)),
    (21.8, 22.5, (.868, .886), (.20, .90), False, None), (22.5, 26.1, (.20, .90), (.711, .235), True, (.60, .86)),
    (26.1, 33.0, (.711, .235), (.725, .255), False, None),
]


def save_stereo_wav(path: Path, audio: np.ndarray) -> None:
    """Write float64 stereo audio in [-1, 1] to 16-bit PCM WAV."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.round(np.clip(audio, -1.0, 1.0) * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def smooth_bandpass(x: np.ndarray, lo: float | None, hi: float | None, lo_bw: float = 0.35, hi_bw: float = 0.40) -> np.ndarray:
    """Zero-phase FFT filter with raised-cosine frequency tapers for 1D or 2D (N, 2) signals."""
    n = x.shape[0]
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    gain = np.ones_like(f)
    if lo is not None and lo > 0.0:
        u = np.clip((f - lo * (1.0 - lo_bw)) / max(2.0 * lo * lo_bw, 1e-9), 0.0, 1.0)
        gain *= 0.5 * (1.0 - np.cos(math.pi * u))
    if hi is not None:
        u = np.clip((f - hi * (1.0 - hi_bw)) / max(2.0 * hi * hi_bw, 1e-9), 0.0, 1.0)
        gain *= 0.5 * (1.0 + np.cos(math.pi * u))
    if x.ndim == 2:
        gain = gain[:, None]
    return np.fft.irfft(X * gain, n=n, axis=0)


def pink_tilt(x: np.ndarray, slope_exp: float = 0.55) -> np.ndarray:
    """Gentle warm spectral tilt (~f^-slope_exp above 60 Hz) for velvety natural air."""
    n = x.shape[0]
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    tilt = (np.maximum(f, 60.0) / 200.0) ** (-slope_exp)
    if x.ndim == 2:
        tilt = tilt[:, None]
    return np.fft.irfft(X * tilt, n=n, axis=0)


def smoothstep5(p: np.ndarray) -> np.ndarray:
    """Quintic smootherstep matching `smooth()` in src/app.js."""
    u = np.clip(p, 0.0, 1.0)
    return u * u * u * (u * (u * 6.0 - 15.0) + 10.0)


def seg_point(seg, k: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Cursor position along a drag segment (straight, or quadratic through the control point)."""
    _, _, f, g, _, c = seg
    if c is None:
        return f[0] + (g[0] - f[0]) * k, f[1] + (g[1] - f[1]) * k
    u = 1.0 - k
    return (u * u * f[0] + 2 * u * k * c[0] + k * k * g[0], u * u * f[1] + 2 * u * k * c[1] + k * k * g[1])


def camera_path(t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Camera yaw (azimuth, deg) and pitch (deg) per sample, same mapping as the pointer handler."""
    yaw = np.full_like(t, VIEW_AZ)
    pitch = np.full_like(t, PITCH0)
    for seg in DRAGS:
        a, b, f, _, pressed, _ = seg
        if not pressed:
            continue
        k = smoothstep5((np.minimum(t, b) - a) / (b - a)) * (t > a)
        x, y = seg_point(seg, k)
        yaw -= (x - f[0]) * ASPECT * 70.0 * (t > a)
        pitch += (y - f[1]) * 70.0 * (t > a)
    return yaw, np.clip(pitch, -25.0, 70.0)


def raised_cos(t: np.ndarray, a: float, b: float) -> np.ndarray:
    """0 -> 1 raised-cosine ramp between a and b."""
    return 0.5 * (1.0 - np.cos(math.pi * np.clip((t - a) / (b - a), 0.0, 1.0)))


def pan_gains(pan: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Constant-power L/R gains (normalized to unity at centre) for pan in [-1, 1]."""
    p = np.clip(pan, -1.0, 1.0)
    return np.cos((p + 1.0) * math.pi * 0.25) * math.sqrt(2.0), np.sin((p + 1.0) * math.pi * 0.25) * math.sqrt(2.0)


def norm_rms(x: np.ndarray) -> np.ndarray:
    return x / (float(np.sqrt(np.mean(x ** 2))) + 1e-12)


def build_deep_night_air(t: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Layer 1: silky deep night air bed (65-220 Hz) with ultra-slow breathing."""
    raw = rng.normal(0.0, 1.0, (N, 2))
    mid, side = 0.5 * (raw[:, 0] + raw[:, 1]), 0.5 * (raw[:, 0] - raw[:, 1])
    shaped = np.stack([mid * 0.72 + side * 0.68, mid * 0.72 - side * 0.68], axis=1)
    bed = norm_rms(smooth_bandpass(pink_tilt(shaped, 0.5), lo=65.0, hi=220.0, lo_bw=0.38, hi_bw=0.45))
    breath = 0.80 + 0.14 * np.sin(2.0 * math.pi * 0.06 * t + 0.3) + 0.08 * np.cos(2.0 * math.pi * 0.09 * t + 1.1)
    return bed * breath[:, None]


def build_drifting_breeze(t: np.ndarray, yaw: np.ndarray, sky: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Layer 2: soft drifting plateau breeze (180-820 Hz) swelling gently on each drag."""
    bands = [(180.0, 340.0, 0.55, 0.45), (290.0, 520.0, 0.55, 0.45), (460.0, 820.0, 0.60, 0.50)]
    b1, b2, b3 = (norm_rms(smooth_bandpass(pink_tilt(rng.normal(0.0, 1.0, (N, 2)), s), lo=lo, hi=hi, lo_bw=0.40, hi_bw=hb))
                  for lo, hi, s, hb in bands)

    def swell(center: float, width: float, lag_r: float) -> np.ndarray:
        return np.stack([np.exp(-((t - center) / width) ** 2), np.exp(-((t - center - lag_r) / (width * 1.05)) ** 2)], axis=1)

    # One soft swell per drag: tent pan, lake sweep, tilt up, over the top of the sky, down the north-west arm.
    swells = [(4.5, 2.0, 0.25, 1.0), (10.8, 2.6, 0.35, 1.0), (15.5, 2.1, -0.22, 0.9), (19.8, 2.3, 0.30, 0.95), (24.3, 2.1, -0.25, 0.85)]
    s = sum(w * swell(c, wd, lag) for c, wd, lag, w in swells)
    wander_1 = 0.52 + 0.30 * s + 0.08 * np.sin(2.0 * math.pi * 0.11 * t)[:, None]
    wander_2 = 0.36 + 0.38 * s + 0.08 * np.cos(2.0 * math.pi * 0.13 * t + 0.8)[:, None]
    wander_3 = 0.20 + 0.36 * s

    breeze = 0.48 * b1 * wander_1 + 0.36 * b2 * wander_2 + 0.22 * b3 * wander_3
    breeze = smooth_bandpass(breeze, lo=140.0, hi=960.0, lo_bw=0.35, hi_bw=0.40)  # zero energy above ~1.35 kHz
    breeze *= (1.0 + (10.0 ** (1.5 / 20.0) - 1.0) * sky)[:, None]                  # open air when looking up
    gl, gr = pan_gains(0.14 * np.sin(np.radians(VIEW_AZ - yaw)))                    # faint drift with the view
    breeze[:, 0] *= gl
    breeze[:, 1] *= gr
    return norm_rms(breeze)


def build_lake_shore_hush(t: np.ndarray, yaw: np.ndarray, sky: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Layer 3: distant mirror-lake hush (220-650 Hz) anchored to the east shore, zero splashes."""
    raw = norm_rms(smooth_bandpass(pink_tilt(rng.normal(0.0, 1.0, (N, 2)), 0.65), lo=220.0, hi=650.0, lo_bw=0.40, hi_bw=0.48))
    breaths = [(2.4, 2.5, 0.72), (6.6, 2.8, 0.80), (10.6, 3.0, 0.88), (14.0, 2.4, 0.65), (18.4, 2.6, 0.50)]
    env = np.zeros(N)
    for center, dur_s, amp in breaths:
        u = (t - (center - 0.5 * dur_s)) / dur_s
        m = (u >= 0.0) & (u <= 1.0)
        env[m] += amp * 0.5 * (1.0 - np.cos(2.0 * math.pi * u[m]))

    rel = np.radians(VIEW_AZ - yaw)               # where the lake sits relative to the view (+ = to the right)
    facing = 0.35 + 0.65 * 0.5 * (1.0 + np.cos(rel))  # quieter when the lake is behind the viewer
    sky_dip = 1.0 - (1.0 - 10.0 ** (-3.0 / 20.0)) * sky
    gl, gr = pan_gains(0.45 * np.sin(rel))
    hush = raw * (env * facing * sky_dip)[:, None]
    hush[:, 0] *= gl
    hush[:, 1] *= gr
    ref = t < 18.0                                    # keep per-breath level identical to the approved 18 s mix
    return hush / (float(np.sqrt(np.mean(raw[ref] ** 2 * (env[ref] ** 2)[:, None]))) + 1e-12)


def main() -> None:
    t = np.arange(N, dtype=np.float64) / SR
    rng = np.random.default_rng(20261213)
    yaw, pitch = camera_path(t)
    sky = np.clip((pitch - 5.0) / 55.0, 0.0, 1.0)   # 0 at the horizon view, 1 when looking ~60 deg up

    mix = 0.52 * build_deep_night_air(t, rng) + 0.58 * build_drifting_breeze(t, yaw, sky, rng) \
        + 0.24 * build_lake_shore_hush(t, yaw, sky, rng)
    mix = smooth_bandpass(mix, lo=55.0, hi=960.0, lo_bw=0.35, hi_bw=0.40)

    gain = raised_cos(t, *FADE_IN) * (1.0 - raised_cos(t, *FADE_OUT))
    mix *= gain[:, None]

    # Same hushed level as before over the audible part (~ -25.6 LUFS), true peak <= -10 dBFS.
    active = t < FADE_OUT[0]
    mix *= 0.040 / (float(np.sqrt(np.mean(mix[active] ** 2))) + 1e-12)
    ceil_lin, knee = 10.0 ** (-10.0 / 20.0), 0.24
    mag = np.abs(mix)
    over = mag > knee
    if np.any(over):
        mix[over] = np.sign(mix[over]) * (knee + (ceil_lin - knee) * np.tanh((mag[over] - knee) / (ceil_lin - knee)))

    save_stereo_wav(OUT_WAV, mix)
    peak_db = 20.0 * math.log10(max(float(np.max(np.abs(mix))), 1e-12))
    print(f"wrote {OUT_WAV} ({N} samples, {DUR:.2f}s @ {SR}Hz, peak={peak_db:.2f} dBFS, "
          f"yaw {yaw.min():.1f}..{yaw.max():.1f}, pitch {pitch.min():.1f}..{pitch.max():.1f})")


if __name__ == "__main__":
    main()
