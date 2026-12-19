import actionBank from './audio/court.wav';
import crowdBed from './audio/stands.mp3';
import glow from './audio/glow.mp3';
import pulse from './audio/pulse.mp3';
import { cues } from './audio/cues.js';

const db = (n) => 10 ** (n / 20);
const unit = (x, fallback = 0) => (Number.isFinite(x) ? Math.max(0, Math.min(x, 1)) : fallback);
const panOf = (x) => (Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0);
const vary = (x = 0.04) => 1 + x * (2 * Math.random() - 1);
const profiles = {
  // Original 112.5 BPM music stems and arena levels, in dB.
  menu: [-15, -8, -36],
  play: [-110, -110, -23],
  pause: [-23, -32, -38],
  end: [-16, -11, -28],
};
const hitLevel = { serve: -7, clear: -4, drive: -4, drop: -8, net: -10, lift: -5, smash: -1 };
const masterLevel = db(4.8);
const blocked = () => typeof document !== 'undefined' && document.hidden;

// First reflections from both side walls, then a diffuse high-frequency roll-off.
function hallResponse(ctx) {
  const sr = ctx.sampleRate;
  const ir = ctx.createBuffer(2, Math.round(sr * 0.61), sr);
  let seed = 48011;
  for (let ch = 0; ch < 2; ch++) {
    const channel = ir.getChannelData(ch);
    let last = 0;
    for (let i = Math.round(sr * 0.032); i < channel.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      last = last * 0.68 + (seed / 2147483648 - 1) * 0.32;
      channel[i] = last * 0.057 * Math.exp((-8.5 * i) / sr);
    }
    [0.011, 0.021, 0.035, 0.049, 0.068].forEach((seconds, i) => {
      channel[Math.round(sr * (seconds + ch * 0.0023 * (i % 2 ? -1 : 1)))] = [
        0.32, -0.39, 0.28, 0.21, -0.16,
      ][i];
    });
  }
  return ir;
}

// Identical curves on both ears. Keep normal transients intact and round off overloads.
function safetyCurve() {
  const points = new Float32Array(4097);
  for (let i = 0; i < points.length; i++) {
    const x = (2 * i) / (points.length - 1) - 1;
    const a = Math.abs(x);
    points[i] = Math.sign(x) * (a < 0.5 ? a : 0.5 + 0.269 * Math.tanh((a - 0.5) / 0.269));
  }
  return points;
}

function bytesOf(dataURL) {
  const body = atob(dataURL.slice(dataURL.indexOf(',') + 1));
  const bytes = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) bytes[i] = body.charCodeAt(i);
  return bytes.buffer;
}

export function createAudio() {
  let ctx, ready, master, effects, music, duck, actions, uiBus, room, stadium, pads, rhythm;
  let crowdVolume=.64,cueVolume=.78,stands,cheers,stakes=0;
  let samples,
    scene = 'menu',
    sfxVolume = 0.9,
    musicVolume = 0.58;
  let disabled = false,
    disposed = false;
  const active = new Set();
  const lastIndex = new Map();
  const lastTime = new Map();
  const canPlay = () => ctx && !disposed && !blocked() && ctx.state !== 'closed';
  const onCourt = () => canPlay() && scene === 'play';
  const bus = (dest, volume = 1) => {
    const node = ctx.createGain();
    node.gain.value = volume;
    node.connect(dest);
    return node;
  };

  function ramp(node, gain, duration = 0.04) {
    const param = node.gain,
      now = ctx.currentTime;
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
    }
    param.linearRampToValueAtTime(gain, now + duration);
  }

  function gate(key, interval) {
    const now = ctx.currentTime;
    if (now - (lastTime.get(key) ?? -1e5) < interval) return false;
    lastTime.set(key, now);
    return true;
  }

  function soften(amount = -3, release = 0.28) {
    ramp(duck, db(amount), 0.013);
    duck.gain.linearRampToValueAtTime(1, ctx.currentTime + release);
  }

  function applyMode() {
    const [a, b, c] = profiles[scene];
    ramp(pads, db(a), 0.62);
    ramp(rhythm, db(b), scene === 'play' ? 0.34 : 0.72);
    ramp(stadium, db(c), 0.4);
    ramp(actions, scene === 'pause' || scene === 'menu' ? 0 : 1, 0.044);
  }

  function mode(name) {
    if (!Object.hasOwn(profiles, name) || scene === name) return;
    scene = name;
    if (!ctx || disposed) return;
    lastTime.clear();
    applyMode();
  }

  function volumes(sfx, score, crowd=.64, cue=.78) {
    crowdVolume=unit(crowd);cueVolume=unit(cue);
    sfxVolume = unit(sfx, sfxVolume);
    musicVolume = unit(score, musicVolume);
    if (!ctx || disposed) return;
    ramp(effects, sfxVolume ** 1.75);
    ramp(music, musicVolume ** 1.75);ramp(stands,crowdVolume**1.75);ramp(uiBus,cueVolume**1.75);
  }

  function visibility() {
    if (!ctx || disposed) return;
    if (blocked()) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0, ctx.currentTime);
      for (const voice of active) {
        try {
          voice.stop();
        } catch {
          /* already stopped */
        }
      }
      ctx.suspend().catch(() => {});
    } else {
      ramp(master, masterLevel, 0.16);
      ctx.resume().catch(() => {});
    }
  }

  function playLoop(buffer, dest, start) {
    if (!buffer || disposed) return;
    const player = ctx.createBufferSource();
    player.buffer = buffer;
    player.loop = true;
    player.connect(dest);
    player.start(start);
  }

  function graph() {
    const limiter = ctx.createWaveShaper();
    limiter.curve = safetyCurve();
    limiter.oversample = '2x';
    limiter.connect(ctx.destination);
    master = bus(limiter, masterLevel);
    effects = bus(master, sfxVolume ** 1.75);
    music = bus(master, musicVolume ** 1.75);
    duck = bus(music);
    pads = bus(duck, 0);
    rhythm = bus(duck, 0);
    stands=bus(master,crowdVolume**1.75);cheers=bus(stands);stadium = bus(stands, 0);
    actions = bus(effects, 0);
    uiBus = bus(master, cueVolume**1.75);
    const convolver = ctx.createConvolver();
    convolver.normalize = false;
    convolver.buffer = hallResponse(ctx);
    convolver.connect(actions);
    room = bus(convolver);
    applyMode();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
  }

  // Called from a user gesture. Resume synchronously, decode bundled samples only once.
  function unlock() {
    if (disposed || disabled || blocked()) return Promise.resolve(false);
    if (ctx) {
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      return ready;
    }
    try {
      const Device = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Device) return Promise.resolve(false);
      ctx = new Device({ latencyHint: 'interactive' });
      const awake = ctx.resume().then(
        () => true,
        () => false,
      );
      graph();
      const decode = async (data) => {
        try {
          const bytes = data.startsWith('data:')
            ? bytesOf(data)
            : await (await fetch(data)).arrayBuffer();
          return await ctx.decodeAudioData(bytes);
        } catch {
          return null;
        }
      };
      const loaded = Promise.resolve().then(async () => {
        const bank = decode(actionBank).then((value) => {
          if (!disposed) samples = value;
        });
        const ambience = decode(crowdBed).then((value) => playLoop(value, stadium, ctx.currentTime));
        const song = Promise.all([decode(glow), decode(pulse)]).then(([a, b]) => {
          const start = ctx.currentTime + 0.018;
          playLoop(a, pads, start);
          playLoop(b, rhythm, start);
        });
        await Promise.all([bank, ambience, song]);
      });
      ready = Promise.all([awake, loaded]).then(
        ([ok]) => ok && !!samples,
        () => false,
      );
      return ready;
    } catch {
      disabled = true;
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
      return Promise.resolve(false);
    }
  }

  function register(source, nodes) {
    active.add(source);
    source.onended = () => {
      active.delete(source);
      for (const node of nodes) node.disconnect();
    };
  }

  // A mono sample with independently positioned dry and reverberant paths.
  function shot(group, level, pan = 0, rate = 1, wet = 0.17, delay = 0, cutoff = 0, tail = 0) {
    if (!samples || active.size >= 36) return;
    const list = cues[group];
    const last = lastIndex.get(group);
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === last) index = (index + 1) % list.length;
    lastIndex.set(group, index);
    const [offset, duration] = list[index];
    const voice = ctx.createBufferSource();
    voice.buffer = samples;
    const speed = rate * vary(0.035);
    voice.playbackRate.value = speed;
    const gain = ctx.createGain();
    gain.gain.value = db(level) * vary(0.046);
    const position = ctx.createStereoPanner();
    position.pan.value = panOf(pan);
    const nodes = [voice, gain, position];
    if (cutoff > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = -0.7;
      voice.connect(filter);
      filter.connect(gain);
      nodes.push(filter);
    } else voice.connect(gain);
    gain.connect(position);
    const audience=group==='cheer'||group==='gasp';position.connect(audience?cheers:actions);
    if (!audience&&wet > 0) {
      const send = bus(room, wet);
      position.connect(send);
      nodes.push(send);
    }
    const start = ctx.currentTime + delay;
    register(voice, nodes);
    voice.start(start, offset, duration);
    if (tail && tail < duration / speed) {
      gain.gain.setValueAtTime(gain.gain.value, start + tail * 0.54);
      gain.gain.linearRampToValueAtTime(0, start + tail);
      voice.stop(start + tail + 0.012);
    }
  }

  function note(freq, length, level, time = 0, target = freq, dest = uiBus) {
    if (active.size >= 44) return;
    const start = ctx.currentTime + time;
    const voice = ctx.createOscillator();
    voice.type = 'sine';
    voice.frequency.setValueAtTime(freq, start);
    voice.frequency.exponentialRampToValueAtTime(target, start + length * 0.81);
    const env = bus(dest, 0);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(db(level), start + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.connect(env);
    register(voice, [voice, env]);
    voice.start(start);
    voice.stop(start + length + 0.013);
  }

  function ui(kind = 'click') {
    if (!canPlay() || !gate('ui:' + kind, kind === 'hover' ? 0.073 : 0.043)) return;
    if (kind === 'hover') note(960, 0.067, -30, 0, 1180);
    else if (kind === 'ready') {
      note(660, 0.187, -20);
      note(988, 0.219, -22, 0.093);
      soften(-4, 0.34);
    } else if (kind === 'back') {
      note(640, 0.126, -24, 0, 477);
      note(440, 0.099, -26, 0.056, 370);
    } else {
      note(740, 0.097, -22, 0, 985);
      note(1480, 0.071, -31, 0.009, 1650);
    }
  }

  function swing(kind = 'drive', power = 0.7, pan=.29, far=false) {
    if (!onCourt() || !gate(far?'oppSwing':'swing', 0.071)) return;
    const v = unit(power, 0.7);
    shot('swipe', -20 + v * 11 + (kind === 'smash' ? 1.7 : 0)-(far?9:0), pan, 0.87 + 0.33 * v, 0.113);
    if (!far&&(kind === 'smash' || kind === 'miss')) shot('swipe', -22 + v * 4, -0.19, 1.34, 0.12, 0.044);
  }

  function hit(kind = 'drive', quality = 0.78, side = 'player', pan = 0, back=false, model=0, tired=0, preview=false) {
    if (preview?!canPlay():!onCourt()) return;
    if (kind === 'miss') {
      swing('miss', quality);
      return;
    }
    const ai = side === 'ai',
      p = panOf(pan),
      q = unit(quality, 0.78);
    if (!gate(ai ? 'opponentHit' : 'ownHit', 0.061)) return;
    const key = ({jump:'smash',kill:'drive',block:'net',dive:'drop'})[kind]|| (Object.hasOwn(hitLevel, kind) ? kind : 'drive');
    if(kind==='kill')note(674,.063,ai?-25:-19,0,262,actions);
    if(kind==='dive')shot('brake',-20,p,.71,.28,.11,3000);
    if(kind==='jump')shot('swipe',-17,p,1.45,.25,0,3500);
    if(kind==='block')note(356,.053,-23,0,209,actions);
    const smash = key === 'smash';
    if (!samples) note(smash ? 441 : 762, 0.083, -16, 0, 185, actions);
    shot(
      key,
      hitLevel[key] + (q - 1) * 6 - (ai ? 3.8 : 0),
      p,
      (.918+.102*q)*(1-.071*tired)*(back?1.046:1)*[1,1.027,.965,1.045][model]*(({kill:1.17,dive:.81,jump:.93,block:.85})[kind]||1),
      ai ? 0.42 : 0.19,
      0,
      ai ? 7900 : 0,
    );

    if (smash) {
      note(193-12*tired, 0.142, (ai ? -23 : -17)-2*tired, 0, 82, actions);
      if(q>.87)note(682, .039, ai?-32:-25, 0, 302, actions);
      if (!ai) breath(0.85 + 0.15 * q);
    }
    soften(smash ? -7 : -3.1, smash ? 0.41 : 0.243);
  }

  function special(name,far=false,player=0){
    if(!onCourt()||!gate('special',.15))return
    const level=far?-24:-19
    soften(-8,.56)
    const chord=[[554,830,1109],[1175,1568,2349],[110,165,82],[740,493,988]][player]
    chord.forEach((hz,n)=>note(hz,.23,level-5-n*2,.08*n,hz*(player===2?.52:1.014),actions))
    if(name==='rush'){
      note(196,.28,level,0,49,actions)
      note(392,.12,level-4,.045,83,actions)
      shot('swipe',level-1,far?0:.16,1.39,.26,.11)
    }else{
      for(const [n,f] of [932,1397,1864].entries())note(f,.28,level-6-n*2,n*.057,f*1.009,actions)
      shot('pass',level-4,far?0:-.18,.74,.34,.08)
    }
  }

  function step(strength = 0.5, side = 'player', pan = 0) {
    const ai = side === 'ai';
    if (!onCourt() || !gate(ai ? 'footAI' : 'foot', 0.092)) return;
    const v = unit(strength, 0.5),
      p = panOf(pan);
    const g = -23 + 12 * v - (ai ? 6 : 0);
    shot('foot', g, p, 1.112 - v * 0.189, ai ? 0.43 : 0.15, 0, ai ? 4200 : 0);
    if (v > 0.69 || (v > 0.38 && Math.random() < 0.34))
      shot('brake', g - 5.7, p, (0.921 + v * 0.119) * vary(0.085), ai ? 0.36 : 0.18, 0.026);
  }

  function breath(strength = 0.6) {
    if (!onCourt() || !gate('breath', 0.437)) return;
    const v = unit(strength, 0.6);
    shot('breath', -25 + 11 * v, 0.039, 0.94 + 0.272 * v, 0.073);
  }

  function point(won, final = false, rally = 1) {
    if (!canPlay() || !gate('point', 0.24)) return;
    ramp(cheers,1,.06)
    if(!final&&stakes<2)ramp(pads,db(stakes?-36:-22),.15)
    const excitement = unit(rally / 11, 0.1);
    shot(
      'cheer',
      (final ? -9 : -15) + (excitement - 1) * 5,
      0.019,
      won ? 1.018 : 0.958,
      0.251,
      0.091,
      0,
      final ? 0 : 1.46,
    );
    if (final || excitement > 0.62) shot('gasp', -16, 0.05, 0.937, 0.22, 0.01);
    const melody = won ? [587, 740, 880, 1175] : [523, 392, 330];
    melody
      .slice(0, final ? 4 : 2)
      .forEach((f, i) => note(f, 0.39, final ? -21 : -25, 0.045 + i * 0.074));
    soften(-5, 0.51);
  }

  function net() {
    if (onCourt() && gate('net', 0.09)) shot('cord', -9, 0.047, 0.93, 0.22);
  }

  function land(pan = 0) {
    if (onCourt() && gate('land', 0.08)) shot('land', -9, pan, 1, 0.24);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
    if (ctx) ctx.close().catch(() => {});
    active.clear();
    samples = null;
  }
  function score(a,b){
    stakes=a===b&&a>=20?2:Math.min(a,b)>=14?1:0
    if(!ctx||disposed)return
    ramp(cheers,0,.085);ramp(stadium,db(stakes===2?-43:stakes?-32:-23),.16)
    ramp(pads,0,.14);ramp(rhythm,0,.12)
  }
  function slide(pan,far){
    if(!onCourt())return
    shot('brake',far?-24:-15,pan,.72,.23,.012,3300)
    shot('swipe',far?-30:-22,pan,.66,.14,.13,2300)
    if(!far)breath(.77)
  }
  function pass(speed,pan){if(onCourt())shot('pass',speed>42?-15:-22,pan,speed>42?1.16:.95,.09)}
  return { ...(__TEST__?{levels:()=>Object.fromEntries(Object.entries({music,pads,rhythm,stands,cheers,effects,uiBus,stadium,actions}).map(([k,n])=>[k,n.gain.value]))}:{}),unlock, volumes, mode, score, pass, slide, special, hit, swing, step, point, ui, net, land, breath, dispose };
}
