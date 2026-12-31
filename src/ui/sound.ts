import type { WeatherType } from '../engine/types';

/** 程序合成的环境声与操作音效，不依赖音频文件。默认关闭（浏览器要求用户先交互）。 */
const KEY = 'jiangyuan.sound';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let birdTimer: ReturnType<typeof setInterval> | null = null;
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

export const soundEnabled = () => enabled;

function ensure(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, slideTo?: number, delay = 0) {
  const c = ensure();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(dur: number, freq: number, vol = 0.25, q = 1) {
  const c = ensure();
  if (!c || !master) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  src.connect(f).connect(g).connect(master);
  src.start();
}

export type Sfx = 'turn' | 'cover' | 'coin' | 'bell' | 'press' | 'bad';

export function play(s: Sfx) {
  if (!enabled) return;
  switch (s) {
    case 'turn': // 翻酱咕嘟
      tone(120, 0.18, 'sine', 0.2, 70);
      tone(160, 0.15, 'sine', 0.15, 90, 0.12);
      break;
    case 'cover': // 竹盖落下
      burst(0.08, 1800, 0.3, 4);
      break;
    case 'coin': // 舀油回款
      tone(1320, 0.25, 'triangle', 0.08);
      tone(1760, 0.3, 'triangle', 0.06, undefined, 0.08);
      break;
    case 'bell': // 节气铃
      tone(880, 1.6, 'sine', 0.08);
      tone(1318, 1.2, 'sine', 0.03);
      break;
    case 'press': // 木榨吱呀
      tone(220, 0.5, 'sawtooth', 0.04, 180);
      break;
    case 'bad':
      tone(200, 0.4, 'square', 0.05, 120);
      break;
  }
}

export function setAmbient(w: WeatherType) {
  const c = ensure();
  if (rain) {
    rain.gain.gain.setTargetAtTime(0, c?.currentTime ?? 0, 0.5);
    const old = rain;
    setTimeout(() => old.src.stop(), 1500);
    rain = null;
  }
  if (birdTimer) clearInterval(birdTimer);
  birdTimer = null;
  if (!c || !master) return;
  if (w === 'rain' || w === 'storm') {
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, 3);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = w === 'storm' ? 1600 : 900;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(w === 'storm' ? 0.12 : 0.06, c.currentTime, 0.8);
    src.connect(f).connect(g).connect(master);
    src.start();
    rain = { src, gain: g };
  } else if (w === 'sunny') {
    birdTimer = setInterval(() => {
      if (Math.random() < 0.5) {
        tone(2400 + Math.random() * 800, 0.12, 'sine', 0.03, 3200);
        tone(2600 + Math.random() * 600, 0.1, 'sine', 0.025, 3400, 0.16);
      }
    }, 5000);
  }
}

export function toggleSound(w: WeatherType): boolean {
  enabled = !enabled;
  try {
    localStorage.setItem(KEY, enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (enabled) {
    setAmbient(w);
    play('bell');
  } else {
    setAmbient('cloudy');
    if (ctx) void ctx.suspend();
  }
  return enabled;
}
