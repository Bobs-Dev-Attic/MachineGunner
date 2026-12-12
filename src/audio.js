// Sounds are synthesised with WebAudio, except where a recording has been added (public/sfx, MP3s,
// loaded in init()): until one has loaded, or if it can't be, the synthesised sound plays.
const SAMPLES = { mg: Array.from({ length: 8 }, (_, i) => `mg_shot${i + 1}`), mgTail: ['mg_tail'],
  // The enemy's machine guns: four other guns, three rounds of each.
  mgFoe: Array.from({ length: 12 }, (_, i) => `mg_foe${i + 1}`), rifle: Array.from({ length: 5 }, (_, i) => `rifle_shot_${i + 1}`), cannon: Array.from({ length: 5 }, (_, i) => `cannon_${i + 1}`),
  flak: Array.from({ length: 13 }, (_, i) => `flak_burst_${i + 1}`), battle: ['battle_loop'],
  shoutReload: ['shout_reload1', 'shout_reload2', 'shout_reload3', 'shout_reload4', 'shout_reload5'],
  shoutIncoming: ['shout_incoming1', 'shout_incoming2', 'shout_incoming3', 'shout_incoming4', 'shout_incoming5'],
  // "I'm hit!" (1-9), "I've been shot!" (10-13), "I've been wounded, medic!" (14-18), "I'm wounded, medic!" (19-23),
  // "I'm hit, help!" (24-28), "Help!" (29-33), "Ahh, I'm hit!" (34-38), "Medic! I need a medic!" (39-43),
  // "I need a medic!" (44-48).
  shoutHit: Array.from({ length: 48 }, (_, i) => `shout_hit${i + 1}`),
  // A man badly hurt: "I don't want to die!" (1-5), "I'm dying, help!" (6-10).
  shoutDying: Array.from({ length: 10 }, (_, i) => `shout_dying${i + 1}`),
  // A nest's gunner loading his last belt ("Low ammo!") and out of belts ("Get more ammo!").
  shoutLowAmmo: Array.from({ length: 5 }, (_, i) => `shout_lowammo${i + 1}`),
  shoutAmmo: Array.from({ length: 5 }, (_, i) => `shout_ammo${i + 1}`),
  // Calls along our line: "Hold the line!" (a wave going in), "Get 'em!" (the enemy rushing),
  // "They're close!", "Push them back!" (the attack breaking), and your loader's prompts
  // "Call in artillery!" / "Call in an airstrike!".
  shoutHold: Array.from({ length: 5 }, (_, i) => `shout_hold${i + 1}`),
  shoutGetEm: Array.from({ length: 5 }, (_, i) => `shout_getem${i + 1}`),
  shoutClose: Array.from({ length: 5 }, (_, i) => `shout_close${i + 1}`),
  shoutPushBack: Array.from({ length: 5 }, (_, i) => `shout_pushback${i + 1}`),
  shoutArty: Array.from({ length: 5 }, (_, i) => `shout_arty${i + 1}`),
  shoutAir: Array.from({ length: 5 }, (_, i) => `shout_air${i + 1}`),
  // "Fall back!" (1-5), "Retreat!" (6-10): a nest overrun, or the position lost.
  shoutFallBack: Array.from({ length: 10 }, (_, i) => `shout_fallback${i + 1}`),
  // "We're getting killed out here!": our men falling fast.
  shoutLosses: Array.from({ length: 5 }, (_, i) => `shout_losses${i + 1}`),
  // "Watch the line!" (between waves), "Here they come!" (the first of a wave in sight), "Short
  // controlled bursts!" (your loader, when you hold the trigger down too long).
  shoutWatch: Array.from({ length: 5 }, (_, i) => `shout_watch${i + 1}`),
  shoutHereThey: Array.from({ length: 5 }, (_, i) => `shout_herethey${i + 1}`),
  shoutBursts: Array.from({ length: 5 }, (_, i) => `shout_bursts${i + 1}`),
  // The spotter at your nest calling the range as they close: "Enemy, 1,000 yards!" ... "50 yards!"
  ...Object.fromEntries([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100, 50].map((y) => [`shoutRange${y}`, [`shout_range${y}`]])),
  // The same from a French spotter, in metres (French missions, or a French-language device): takes of each.
  ...Object.fromEntries(Object.entries({ 1000: 3, 900: 3, 800: 3, 700: 4, 600: 3, 500: 7, 400: 3, 300: 4, 200: 4, 100: 5, 50: 4 })
    .map(([y, n]) => [`shoutRangeFr${y}`, Array.from({ length: n }, (_, i) => `shout_rangefr${y}_${i + 1}`)])),
  // "Reload!": your loader, as your belt runs low.
  shoutReloadNow: Array.from({ length: 5 }, (_, i) => `shout_reloadnow${i + 1}`),
  // "Barrel overheating!" (1-5), "Hot barrel!" (6-10): your loader's warning, or a nest's gunner.
  shoutHot: Array.from({ length: 10 }, (_, i) => `shout_hot${i + 1}`),
  shoutFireAtWill: ['shout_fireatwill1', 'shout_fireatwill2', 'shout_fireatwill3'],
  shoutFire: ['shout_fire1', 'shout_fire2', 'shout_fire3', 'shout_fire4', 'shout_fire5'],
  // "Enemy armor!" and "Enemy tank!" share one pool: either fits a tank coming up.
  shoutArmor: ['shout_armor1', 'shout_armor2', 'shout_armor3', 'shout_armor4', 'shout_armor5',
    'shout_tank1', 'shout_tank2', 'shout_tank3', 'shout_tank4', 'shout_tank5'],
  yell: Array.from({ length: 18 }, (_, i) => `yell${i + 1}`),
  whiz: Array.from({ length: 10 }, (_, i) => `whiz${i + 1}`),
  shotBg: Array.from({ length: 6 }, (_, i) => `shot_bg${i + 1}`),
  firefight: ['firefight'],
  explosion: Array.from({ length: 8 }, (_, i) => `explosion${i + 1}`),
  impact: Array.from({ length: 32 }, (_, i) => `impact${i + 1}`),
  ricochet: Array.from({ length: 11 }, (_, i) => `ricochet${i + 1}`),
  // The belt change, cut to fit the two reload times: with a loader (~1.8 s) and alone (~3 s).
  reloadFast: Array.from({ length: 5 }, (_, i) => `mgreload_fast${i + 1}`),
  reloadSlow: Array.from({ length: 5 }, (_, i) => `mgreload_slow${i + 1}`),
  planeLoop: Array.from({ length: 5 }, (_, i) => `plane_loop${i + 1}`),
  tankLoop: Array.from({ length: 5 }, (_, i) => `tank_loop${i + 1}`),
  rainLoop: Array.from({ length: 4 }, (_, i) => `rain_loop${i + 1}`),
  windLoop: ['wind_loop'], streamLoop: ['stream_loop'], barrelLoop: ['barrel_hiss_loop'],
  // Falling whistles, each cut to end the instant the bomb or shell lands.
  fall: Array.from({ length: 7 }, (_, i) => `fall${i + 1}`),
  mortar: Array.from({ length: 7 }, (_, i) => `mortar${i + 1}`),
  flameLoop: ['flame_loop1', 'flame_loop2', 'flame_loop3'], fireLoop: ['fire_loop'],
  cryDe: Array.from({ length: 5 }, (_, i) => `cry_de${i + 1}`),            // "Angriff!"
  // "Angreifen!" and "Angriff!" together: what men shout as they rush the line.
  cryDeCharge: [...Array.from({ length: 5 }, (_, i) => `cry_decharge${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `cry_de${i + 1}`)],
  cryDeRetreat: Array.from({ length: 5 }, (_, i) => `cry_deretreat${i + 1}`), // "Rückzug!"
  cryJp: Array.from({ length: 5 }, (_, i) => `cry_jp${i + 1}`),            // "Kougekida!" (attack)
  cryJpCharge: [...Array.from({ length: 5 }, (_, i) => `cry_jpbanzai${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `cry_jp${i + 1}`)], // "Banzai!", "Kougekida!"
  cryJpRetreat: Array.from({ length: 4 }, (_, i) => `cry_jpretreat${i + 1}`), // "Tettai!" (retreat)
  cryFr: Array.from({ length: 5 }, (_, i) => `cry_fr${i + 1}`),               // "Attaque!" (Vichy French)
  cryFrCharge: [...Array.from({ length: 5 }, (_, i) => `cry_frcharge${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `cry_fr${i + 1}`)], // "Charge!", "Attaque!"
  cryFrRetreat: Array.from({ length: 5 }, (_, i) => `cry_frretreat${i + 1}`), // "Retraite!"
  cryIt: Array.from({ length: 5 }, (_, i) => `cry_it${i + 1}`),               // "Attacca!"
  cryItCharge: [...Array.from({ length: 5 }, (_, i) => `cry_itcharge${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `cry_it${i + 1}`)], // "Avanti!", "Attacca!"
  cryItRetreat: Array.from({ length: 5 }, (_, i) => `cry_itretreat${i + 1}`), // "Ritirata!"
  radio: ['radio1', 'radio2', 'radio3'] }; // static and broken traffic on the net

// Which recordings each nationality shouts: German (and the Afrika Korps) "Angriff!",
// "Angreifen!", "Rückzug!"; Japanese "Kougekida!", "Tettai!" (banzai attacks never fall back);
// Italian "Attacca!", "Avanti!", "Ritirata!"; Vichy French "Attaque!", "Charge!", "Retraite!".
const DE = { attack: 'cryDe', charge: 'cryDeCharge', retreat: 'cryDeRetreat' };
const FOE_CRIES = { german: DE, afrika: DE, japanese: { attack: 'cryJp', charge: 'cryJpCharge', retreat: 'cryJpRetreat' },
  vichy: { attack: 'cryFr', charge: 'cryFrCharge', retreat: 'cryFrRetreat' },
  italian: { attack: 'cryIt', charge: 'cryItCharge', retreat: 'cryItRetreat' } };

// The ambience beds stay in stereo: they're the space around you, not a sound from one place.
// Loaded first, with the radio's clips: your own gun.
const URGENT = new Set(['mg', 'mgTail', 'reloadFast', 'reloadSlow']);
const STEREO = new Set(['battle', 'rainLoop', 'windLoop', 'streamLoop']);
// The sharp, close sounds keep the full sample rate; the rest (voices, blasts, thunder, engines,
// distant fire: nothing much above 11 kHz) are decoded at 22 kHz, half the memory.
const CRISP = new Set(['mg', 'mgFoe', 'mgTail', 'rifle', 'whiz', 'ricochet', 'impact', 'reloadFast', 'reloadSlow', 'rainLoop',
  'fx:casing_drop', 'fx:brick_hit', 'fx:sandbag_hit', 'fx:sniper_shot', 'fx:branch_snap', 'fx:water_hit', 'fx:flare_pop',
  'fx:barrel_hiss', 'fx:shell_frag', 'fx:aa_fire']);
const rateFor = (key) => (key.startsWith('vo:') ? 16000 : CRISP.has(key) ? 0 : 22050);

// One-shot recordings playing at once before the faint ones are skipped (see _sample).
// Speed of sound, m/s: every positional sound arrives dist / SOUND_SPEED seconds late.
const SOUND_SPEED = 340;
const VOICES = 40;

export class Audio {
  constructor() { this.ctx = null; this.volume = 0.7; this.samples = {}; this.fx = {}; this.voCues = null; this.voSrc = null; this.tail = null; this.shoutAt = -9; this.lastShout = {}; this.yellAt = -9; this.gaspAt = -9; this.duck = 1; this.oneShots = 0; this.mix = { fx: 1, vo: 1, amb: 1 }; }
  /** Fetch and decode the recordings, each set as it arrives. */
  loadSamples() {
    if (this.loading) return; // started when the game opens (main.js), before there's a context
    this.loading = true;
    // Most needed first: your own gun, then the rest of the main sounds; the radio's clips
    // (few and short) jump ahead of the effects when their sheet arrives.
    for (const [key, names] of Object.entries(SAMPLES)) this._loadSet(key, names, URGENT.has(key) ? 0 : 1);
    // The effects and the radio's spoken traffic come with cue sheets (public/sfx/cues_*.json)
    // saying when each plays, how loud and how often. Effects load as sets by event
    // ('fx:dog_alert'); each radio clip on its own ('vo:vo_man_hit.mp3').
    const sheet = (name) => fetch(`sfx/${name}`).then((r) => { if (!r.ok) throw new Error(name); return r.json(); });
    sheet('cues_effects.json').then((j) => {
      const by = {};
      for (const c of j.cues) (by[c.event] ||= []).push(c);
      for (const [ev, cs] of Object.entries(by)) {
        this.fx[ev] = { vol: cs[0].volume ?? 1, loop: !!cs[0].loop, repeat: cs[0].repeat };
        this._loadSet('fx:' + ev, cs.map((c) => c.file.replace(/\.mp3$/, '')), 2);
      }
    }).catch(() => { /* no sheet: the synthesised sounds */ });
    sheet('cues_radio.json').then((j) => {
      this.voCues = j.cues;
      for (const c of j.cues) this._loadSet('vo:' + c.file, [c.file.replace(/\.mp3$/, '')], 0);
    }).catch(() => { /* no sheet: text calls only */ });
  }
  _loadSet(key, names, pri = 1) {
    // Each take on its own: one that fails to load is skipped (and logged), the rest still play.
    Promise.allSettled(names.map((n) => this._decode(n, key, pri)))
      .then((rs) => {
        const bufs = rs.filter((r) => r.status === 'fulfilled').map((r) => r.value);
        const bad = rs.filter((r) => r.status === 'rejected');
        if (bad.length) console.warn(`sfx ${key}: ${bad.length} of ${names.length} not loaded`, bad.map((r) => r.reason?.message || r.reason));
        if (bufs.length) this.samples[key] = bufs; // none at all: keep the synthesised sound
      });
  }
  /** Fetch and decode one recording, and shape it to keep it small: the radio's clips at 16 kHz
   *  (the set's narrow band needs no more), most of the rest at 22 kHz (rateFor), and everything
   *  but the ambience beds in mono (they're panned in the game). Fetches and decodes each run a
   *  limited number at a time (hundreds of decodes at once is a big spike of memory on a phone),
   *  most urgent (`pri`, lowest) first. Decoding is on offline contexts, never the live one (which
   *  sleeps in the menus and on pause), so it needs no tap and starts as the game opens. */
  _decode(name, key, pri = 1) {
    return this._run('net', pri, () => fetch(`sfx/${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`); return r.arrayBuffer(); }))
      .then((b) => this._run('dec', pri, () => {
        const rate = rateFor(key) || 48000, ctxs = (this._decoders ||= {}); // 48 kHz: most phones' own rate
        const ctx = (ctxs[rate] ||= new OfflineAudioContext(1, 1, rate));
        return new Promise((res, rej) => ctx.decodeAudioData(b, res, rej));
      }))
      .then((buf) => this._trim(buf, !STEREO.has(key)));
  }
  /** Run `job` (returns a promise) when one of the pool's slots is free, the most urgent first.
   *  Each waits on its own fetch or decode, so many run at once; one that hasn't finished in
   *  20 s fails and gives up its slot, so nothing stuck holds up the rest. */
  _run(pool, pri, job) {
    const P = (this._pools ||= { net: { max: 96, busy: 0, q: [] }, dec: { max: 32, busy: 0, q: [] } })[pool];
    return new Promise((res, rej) => {
      P.q.push({ pri, go: () => {
        let t;
        const late = new Promise((_, no) => { t = setTimeout(() => no(new Error(`${pool} timed out`)), 20000); });
        Promise.race([job(), late]).then(res, rej).finally(() => { clearTimeout(t); P.busy--; this._pump(P); });
      } });
      this._pump(P);
    });
  }
  _pump(P) {
    while (P.busy < P.max && P.q.length) {
      let i = 0;
      for (let j = 1; j < P.q.length; j++) if (P.q[j].pri < P.q[i].pri) i = j;
      P.busy++; P.q.splice(i, 1)[0].go();
    }
  }
  /** A recorded effect from the effects cue sheet (`ev` is its event), at the sheet's volume
   *  times `v`. Null if it isn't loaded. */
  fxPlay(ev, v = 1, pan = 0, dist = 0, rate = 1) {
    if (!this.samples['fx:' + ev]) return null;
    return this._sample('fx:' + ev, { gain: (this.fx[ev]?.vol ?? 1) * v, pan, delay: dist / SOUND_SPEED, rate, lowpass: dist ? Math.max(1000, 12000 - dist * 70) : 0 });
  }
  /** True once the recordings for effect `ev` have loaded. */
  hasFx(ev) { return !!this.samples['fx:' + ev]; }
  /** A spoken radio exchange (the clip already has the set's tone, static and key clicks). Stops
   *  whatever clip is playing. Returns its length in seconds, or 0 if not loaded. */
  vo(file, part = null) {
    const set = this.samples['vo:' + file];
    if (!this.ctx || !set) return 0;
    const buf = set[0];
    // Half a clip: 'a' the call, 'b' the reply, either side of the silent gap between them.
    let from = 0, len = buf.duration;
    if (part) {
      const cut = this.voSplit(buf);
      if (cut == null) { if (part === 'b') return 0; }
      else if (part === 'a') len = cut;
      else { from = cut; len = buf.duration - cut; }
    }
    this.voStop();
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = 1.0;
    src.connect(g); g.connect(this.voBus);
    src.start(this.ctx.currentTime + 0.02, from, len);
    this.voSrc = { src, g };
    src.onended = () => { if (this.voSrc && this.voSrc.src === src) this.voSrc = null; };
    return len;
  }
  /** Where a two-part radio exchange breaks: the middle of the longest dead-silent stretch
   *  (at least 0.15 s) in the middle of the clip, or null if there's none. */
  voSplit(buf) {
    if (buf._split !== undefined) return buf._split;
    const d = buf.getChannelData(0), sr = buf.sampleRate;
    let best = 0, bestAt = null, run = 0;
    for (let i = (d.length * 0.2) | 0, end = (d.length * 0.85) | 0; i < end; i++) {
      if (Math.abs(d[i]) < 2e-4) { run++; if (run > best) { best = run; bestAt = i - run / 2; } } else run = 0;
    }
    return (buf._split = best >= sr * 0.15 ? bestAt / sr : null);
  }
  /** Cut off the radio clip that's playing (a more urgent call is coming through). */
  voStop() {
    if (!this.voSrc) return;
    const { src, g } = this.voSrc, t = this.ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.03);
    try { src.stop(t + 0.15); } catch { /* already stopped */ }
    this.voSrc = null;
  }
  /** The recordings are MP3s, and an MP3 decoder may leave a few ms of silence at either end
   *  (the encoder's padding): cut it off, so shots start on time and the battle loop has no gap. */
  /** The silence trimmed off both ends, and the channels mixed down to one if `mono`. */
  _trim(buf, mono = false) {
    const d = buf.getChannelData(0), n = d.length, max = Math.floor(buf.sampleRate * 0.08), q = 0.0008;
    let a = 0, b = n;
    while (a < max && a < n - 1 && Math.abs(d[a]) < q) a++;
    while (n - b < max && b > a + 1 && Math.abs(d[b - 1]) < q) b--;
    const chans = buf.numberOfChannels;
    if (a === 0 && b === n && (chans === 1 || !mono)) return buf;
    const out = new AudioBuffer({ numberOfChannels: mono ? 1 : chans, length: b - a, sampleRate: buf.sampleRate });
    if (mono && chans > 1) {
      const o = out.getChannelData(0);
      for (let c = 0; c < chans; c++) { const src = buf.getChannelData(c); for (let i = a; i < b; i++) o[i - a] += src[i] / chans; }
    } else for (let c = 0; c < out.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(a, b));
    return out;
  }
  /** Play a recording: a random take from the set, varied a little in pitch and level. */
  _sample(key, { gain = 1, pan = 0, delay = 0, rate = 1, lowpass = 0 } = {}) {
    const set = this.samples[key];
    if (!this.ctx || !set) return null;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    // Never the same take twice running.
    let i = (Math.random() * set.length) | 0;
    if (set.length > 1 && i === this.lastShout[key]) i = (i + 1) % set.length;
    this.lastShout[key] = i;
    src.buffer = set[i];
    src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    // In heavy fire hundreds of these start a second. Past VOICES at once, the faint ones (far
    // off, under the din anyway) are skipped, and past twice that, all but the loud ones close
    // by (your own gun is always heard).
    if ((this.oneShots >= VOICES * 2 && gain < 0.6) || (this.oneShots >= VOICES && gain < 0.3)) return null;
    const g = this.ctx.createGain(); g.gain.value = gain * (0.9 + Math.random() * 0.2);
    src.connect(g);
    let node = g;
    // Centred sounds skip the panner; the distance filter is one of a few shared buses.
    if (Math.abs(pan) > 0.04 && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this._bus(lowpass));
    this.oneShots++;
    src.onended = () => { this.oneShots--; };
    src.start(t);
    return src;
  }
  /** The shared distance filter nearest `hz` (0: none): ~11, 6, 3.2 and 1.8 kHz. Its corner
   *  is within ~25% of the one asked for, which the ear doesn't tell apart on a distant shot. */
  _bus(hz) {
    if (!hz || hz >= 14000) return this.fxBus;
    const i = hz > 8500 ? 0 : hz > 4500 ? 1 : hz > 2400 ? 2 : 3;
    const b = (this._buses ||= []);
    if (!b[i]) { b[i] = this.ctx.createBiquadFilter(); b[i].type = 'lowpass'; b[i].frequency.value = [11000, 6000, 3200, 1800][i]; b[i].connect(this.fxBus); }
    return b[i];
  }
  /** Master volume 0..1 (options page). */
  /** The three channels, each 0..1.5 (1: as mixed). */
  setMix(fx = 1, vo = 1, amb = 1) {
    this.mix = { fx, vo, amb };
    if (this.fxBus) { this.fxBus.gain.value = fx; this.voBus.gain.value = vo; this.ambBus.gain.value = amb; }
  }
  setVolume(v) { this.volume = 0.7 * Math.max(0, Math.min(1.4, v)); if (this.master) this.master.gain.value = this.volume * this.duck; }
  /** Bring the whole mix to `d` (1 = full) over about `secs` seconds: down to a murmur when a
   *  battle is over, back up when the next one starts. */
  fadeTo(d, secs = 1, delay = 0) {
    this.duck = d;
    if (!this.ctx) return;
    const m = this.master.gain, t = this.ctx.currentTime;
    m.cancelScheduledValues(t); m.setValueAtTime(m.value, t);
    m.setTargetAtTime(this.volume * d, t + delay, Math.max(0.02, secs / 3));
  }
  /** Battery: with nothing to hear (paused, the menus, the app in the background) the audio thread stops. */
  sleep() { this.awake = false; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  wake() { this.awake = true; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  init() {
    if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.awake = true;
    // A phone call or another app can take the audio away; it comes back with the game, unless asleep.
    this.ctx.onstatechange = () => { if (this.awake && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.awake) this.wake(); });
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume * this.duck;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // Three channels under the main volume (Options): effects, voices and radio, ambience.
    const bus = (v) => { const b = this.ctx.createGain(); b.gain.value = v; b.connect(this.master); return b; };
    this.fxBus = bus(this.mix.fx); this.voBus = bus(this.mix.vo); this.ambBus = bus(this.mix.amb);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.loadSamples();
  }
  _noise(dur, { freq = 1000, q = 1, type = 'lowpass', gain = 1, attack = 0.002, decay = dur, pan = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    src.connect(f); f.connect(g); node.connect(this.fxBus);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  _tone(freq, dur, { type = 'sine', gain = 0.3, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.fxBus); o.start(t); o.stop(t + dur + 0.02);
  }
  /** Short voiced grunt: sawtooth through a vowel-like band-pass, panned. */
  _voice(freq, dur, { gain = 0.2, pan = 0, delay = 0, slide = -30, formant = 650 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = formant; f.Q.value = 2.5;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(lp); lp.connect(g);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.fxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  /**
   * Human vocal: sawtooth glottal source with vibrato and breath noise, shaped by
   * parallel formant filters (which can glide, e.g. "u" -> "a"). `contour` is a list of
   * [time 0..1, pitch multiplier]. Limited to a few voices at once so mass deaths don't
   * turn into noise.
   */
  _vocal({ f0 = 140, dur = 0.5, contour = [[0, 1], [1, 1]], formants = [[700, 1100]], formantsEnd = null,
    gain = 0.3, pan = 0, delay = 0, vibrato = 0.02, vibRate = 6, breath = 0.15, rasp = 0 }) {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    this.voices = (this.voices || []).filter((t) => t > now);
    if (this.voices.length >= 5) return false;
    this.voices.push(now + delay + dur);
    const t = now + delay;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * contour[0][1], t);
    for (const [ct, m] of contour.slice(1)) o.frequency.linearRampToValueAtTime(f0 * m, t + ct * dur);
    // Vibrato (plus a little random wobble for strained voices)
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = vibRate * (0.9 + Math.random() * 0.2);
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = f0 * vibrato;
    lfo.connect(lfoGain); lfoGain.connect(o.frequency);
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.04, dur * 0.2));
    out.gain.setValueAtTime(gain, t + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let src = o;
    if (rasp > 0) {
      // Soft clipping makes screams raw and strained.
      const ws = this.ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * (1 + rasp * 6)); }
      ws.curve = curve; o.connect(ws); src = ws;
    }
    formants.forEach(([f1, f2], i) => {
      for (const [f, q, g] of [[f1, 5, 1], [f2, 7, 0.55]]) {
        const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f, t); bp.Q.value = q;
        if (formantsEnd) bp.frequency.linearRampToValueAtTime(g === 1 ? formantsEnd[i][0] : formantsEnd[i][1], t + dur * 0.35);
        const fg = this.ctx.createGain(); fg.gain.value = g * 2.2;
        src.connect(bp); bp.connect(fg); fg.connect(out);
      }
    });
    if (breath > 0 && this.noise) {
      const n = this.ctx.createBufferSource(); n.buffer = this.noise;
      const nf = this.ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = (formants[0][1] || 1200) * 1.4; nf.Q.value = 1;
      const ng = this.ctx.createGain(); ng.gain.value = breath;
      n.connect(nf); nf.connect(ng); ng.connect(out);
      n.start(t, Math.random()); n.stop(t + dur + 0.05);
    }
    let node = out;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); node = p; }
    node.connect(this.fxBus);
    o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    return true;
  }
  // ---- enemy voices. `v` 0..1 loudness from distance, `p` pitch multiplier (personality).
  pain(v, pan, p = 1) {
    const vowels = [[[650, 1100]], [[500, 900]], [[750, 1250]]];
    this._vocal({ f0: 150 * p, dur: 0.22 + Math.random() * 0.18, contour: [[0, 1.3], [0.15, 1.75], [1, 1.05]],
      formants: vowels[(Math.random() * 3) | 0], gain: 0.32 * v, pan, vibrato: 0.03, breath: 0.25, rasp: 0.3 });
  }
  deathScream(v, pan, p = 1) {
    const d = 0.65 + Math.random() * 0.7;
    this._vocal({ f0: 150 * p, dur: d, contour: [[0, 1.4], [0.1, 2.1 + Math.random() * 0.4], [0.55, 1.8], [1, 0.95]],
      formants: [[750, 1200]], formantsEnd: [[600, 1000]], gain: 0.38 * v, pan, vibrato: 0.045, vibRate: 7, breath: 0.3, rasp: 0.5 });
  }
  burnScream(v, pan, p = 1, dist = 30) {
    if (this.fxPlay('soldier_burning', Math.min(1, v * 1.2), pan, dist, Math.max(0.9, Math.min(1.1, p)))) return;
    this._vocal({ f0: 160 * p, dur: 1.6, contour: [[0, 1.6], [0.1, 2.4], [0.3, 1.9], [0.45, 2.5], [0.7, 2.0], [1, 1.2]],
      formants: [[800, 1300]], gain: 0.4 * v, pan, vibrato: 0.08, vibRate: 9, breath: 0.35, rasp: 0.7 });
  }
  gasp(v, pan, p = 1, dist = 30) {
    // Recorded: no more than one every two seconds (the cue sheet), and none synthesized between.
    if (this.hasFx('soldier_hit')) {
      if (!this.ctx || this.ctx.currentTime - this.gaspAt < 2) return;
      this.gaspAt = this.ctx.currentTime;
      this.fxPlay('soldier_hit', Math.min(1, v * 1.3), pan, dist, Math.max(0.9, Math.min(1.1, p)));
      return;
    }
    this._vocal({ f0: 110 * p, dur: 0.12, contour: [[0, 1.2], [1, 0.8]], formants: [[500, 900]], gain: 0.18 * v, pan, breath: 0.6 });
  }
  dyingGroan(v, pan, p = 1, dist = 30) {
    // Two sets of groans recorded: either.
    if (this.hasFx('enemy_wounded') && (!this.hasFx('soldier_wounded') || Math.random() < 0.55)
      && this.fxPlay('enemy_wounded', Math.min(1, v * 1.2), pan, dist, Math.max(0.9, Math.min(1.1, p)))) return;
    if (this.fxPlay('soldier_wounded', Math.min(1, v * 1.2), pan, dist, Math.max(0.9, Math.min(1.1, p)))) return;
    this._vocal({ f0: 105 * p, dur: 1.1, contour: [[0, 1.1], [0.3, 1.2], [1, 0.75]], formants: [[450, 800]], gain: 0.2 * v, pan,
      vibrato: 0.05, vibRate: 4, breath: 0.4, rasp: 0.2 });
  }
  /** A man's recorded cry from the effects sheet: 'enemy_pain' (hit, or lying wounded),
   *  'enemy_death' (shot dead), 'enemy_headshot'. No more than three at once and none within
   *  0.15 s of the last, so a burst into a squad doesn't become a choir. True if it played. */
  manCry(ev, v, pan, p = 1, dist = 30) {
    if (!this.ctx || !this.hasFx(ev) || v < 0.03) return false;
    const now = this.ctx.currentTime;
    this.cries = (this.cries || []).filter((t) => t > now);
    if (this.cries.length >= 3 || now - (this.cryAt ?? -9) < 0.15) return false;
    const src = this.fxPlay(ev, Math.min(1, v * 1.25), pan, dist, Math.max(0.9, Math.min(1.1, p)));
    if (!src) return false;
    this.cryAt = now; this.cries.push(now + dist / SOUND_SPEED + src.buffer.duration);
    return true;
  }
  battleCry(v, pan, p = 1) {
    // "Hurraaa": vowel glides from u to a.
    this._vocal({ f0: 135 * p, dur: 1.1, contour: [[0, 1.05], [0.25, 1.45], [1, 1.35]], formants: [[350, 800]],
      formantsEnd: [[760, 1200]], gain: 0.34 * v, pan, vibrato: 0.03, breath: 0.2, rasp: 0.4 });
  }
  heave(v, pan, p = 1, dist = 30) {
    // Strained grunt of a man shoving his weight against something: "hhnngh". Recorded; if
    // three men are already heard, this one goes unheard.
    if (this.hasFx('soldier_heave')) { this.manCry('soldier_heave', v, pan, p, dist); return; }
    this._vocal({ f0: 118 * p, dur: 0.38 + Math.random() * 0.12, contour: [[0, 0.95], [0.3, 1.2], [1, 1.05]], formants: [[420, 900]],
      gain: 0.3 * v, pan, vibrato: 0.02, breath: 0.35, rasp: 0.55 });
  }
  panic(v, pan, p = 1, dist = 30) {
    if (this.manCry('soldier_panic', v, pan, p, dist)) return;
    if (this.hasFx('soldier_panic') && v > 0.03) return; // three already crying: this one unheard
    for (let i = 0; i < 2; i++) {
      this._vocal({ f0: 190 * p, dur: 0.2, delay: i * 0.28, contour: [[0, 1.3], [0.4, 1.6], [1, 1.2]], formants: [[700, 1500]],
        gain: 0.25 * v, pan, breath: 0.3, rasp: 0.2 });
    }
  }
  // ---- enemy movement. `v` is 0..1 loudness from distance, `pan` -1..1 relative to the view.
  /** A man's effort grunt (recorded, no more than one every quarter second). True if it played. */
  grunt(v, pan, delay = 0) {
    if (!this.ctx || this.ctx.currentTime < (this.gruntAt || 0)) return false;
    const src = this._sample('fx:man_grunt', { gain: (this.fx.man_grunt?.vol ?? 1) * Math.min(1, v * 1.4), pan, delay, rate: 0.92 + Math.random() * 0.16 });
    if (src) this.gruntAt = this.ctx.currentTime + 0.25;
    return !!src;
  }
  jump(v, pan) {
    if (!this.grunt(v, pan)) this._voice(120 + Math.random() * 50, 0.2, { gain: 0.22 * v, pan, slide: -40, formant: 550 + Math.random() * 250 });
    this._noise(0.25, { freq: 900, type: 'bandpass', q: 0.7, gain: 0.25 * v, attack: 0.05, decay: 0.22, pan });   // cloth/air whoosh
    this._noise(0.06, { freq: 3800, type: 'bandpass', q: 4, gain: 0.18 * v, decay: 0.05, pan, delay: 0.02 });     // gear rattle
    this._noise(0.06, { freq: 3100, type: 'bandpass', q: 4, gain: 0.14 * v, decay: 0.05, pan, delay: 0.09 });
  }
  land(v, pan) {
    this._noise(0.3, { freq: 170, gain: 0.7 * v, decay: 0.25, pan });                                              // boots into dirt
    this._tone(75, 0.15, { gain: 0.18 * v, slide: -30 });
    this._noise(0.18, { freq: 2500, type: 'highpass', gain: 0.12 * v, attack: 0.01, decay: 0.15, pan, delay: 0.02 }); // dirt scatter
    this._noise(0.05, { freq: 4200, type: 'bandpass', q: 5, gain: 0.15 * v, decay: 0.04, pan, delay: 0.04 });      // helmet/gear clink
  }
  bodyDrop(v, pan) {
    this._noise(0.4, { freq: 140, gain: 0.85 * v, decay: 0.35, pan });
    this._noise(0.35, { freq: 1100, type: 'bandpass', q: 0.8, gain: 0.2 * v, attack: 0.02, decay: 0.3, pan });   // sliding in the dirt
    if (!this.grunt(v * 0.8, pan, 0.05)) this._voice(105, 0.22, { gain: 0.12 * v, pan, slide: -35, formant: 480, delay: 0.05 }); // winded "oof"
  }
  crawl(v, pan, wounded) {
    // A recorded elbow pull and drag (no more than one every 0.15 s), a wounded man groaning now
    // and then; the synthesized one if not loaded.
    if (this.hasFx('crawl_drag')) {
      if (!this.ctx || this.ctx.currentTime < (this.crawlAt || 0)) return;
      if (this.fxPlay('crawl_drag', Math.min(1, v * 1.1), pan, 0, 0.9 + Math.random() * 0.2)) {
        this.crawlAt = this.ctx.currentTime + 0.15;
        if (wounded && Math.random() < 0.3) this.manCry('enemy_wounded', v * 0.8, pan, 1, 45 * (1 - Math.sqrt(v)));
        return;
      }
    }
    // Elbow pull: a soft thump and a dragging scrape of cloth on earth.
    this._noise(0.08, { freq: 260, gain: 0.3 * v, decay: 0.07, pan });
    this._noise(0.38, { freq: 1300 + Math.random() * 500, type: 'bandpass', q: 1.8, gain: 0.22 * v, attack: 0.07, decay: 0.34, pan });
    if (Math.random() < 0.3) this._noise(0.05, { freq: 3600, type: 'bandpass', q: 5, gain: 0.1 * v, decay: 0.04, pan, delay: 0.12 });
    if (wounded && Math.random() < 0.35) {
      this._voice(95 + Math.random() * 25, 0.55, { gain: 0.12 * v, pan, slide: -25, formant: 420, delay: 0.1 }); // groan
    }
  }
  mgShot() {
    if (this.samples.mg) {
      // The recorded gun: one round, and the report rolling away once the burst ends (it is
      // queued a little after each round, and the next round cancels it).
      this._sample('mg', { gain: 0.85 });
      if (this.samples.mgTail) {
        if (this.tail) { try { this.tail.stop(); } catch { /* already finished */ } }
        this.tail = this._sample('mgTail', { gain: 0.9, delay: 0.085 });
      }
      return;
    }
    this._noise(0.12, { freq: 2200 + Math.random() * 600, gain: 0.55, decay: 0.09 });
    this._noise(0.25, { freq: 380, gain: 0.7, decay: 0.2 });
    this._tone(110, 0.08, { type: 'square', gain: 0.12, slide: -60 });
  }
  rifle(dist, pan) {
    const v = Math.max(0.03, 0.35 - dist / 400);
    if (this.samples.rifle) {
      // The recorded shot: duller and later with distance, each rifle pitched a little differently.
      this._sample('rifle', { gain: v * 1.5, pan, delay: dist / SOUND_SPEED, rate: 0.9 + Math.random() * 0.16, lowpass: Math.max(1100, 9000 - dist * 45) });
      return;
    }
    this._noise(0.4, { freq: 900 - dist * 3, gain: v, decay: 0.35, pan, delay: dist / SOUND_SPEED });
  }
  /** A round striking the ground: a recorded impact (one of thirty-two), fainter and duller with
   *  distance; the synthesized tick if not loaded. */
  impact(dist, pan = 0) {
    if (dist > 160) return;
    if (this._sample('impact', { gain: Math.max(0.04, 0.45 - dist / 300), pan, delay: dist / SOUND_SPEED, rate: 0.9 + Math.random() * 0.25, lowpass: Math.max(1200, 11000 - dist * 70) })) return;
    if (dist > 60) return;
    this._noise(0.05, { freq: 3000, type: 'bandpass', gain: 0.05, decay: 0.04 });
  }
  /** A round striking brick or stone: the recordings, fainter and duller with distance; else the
   *  plain ground impact. */
  brick(dist, pan = 0) {
    if (dist > 160) return;
    if (this.fxPlay('brick_hit', Math.max(0.06, 0.9 - dist / 160), pan, dist, 0.9 + Math.random() * 0.2)) return;
    this.impact(dist, pan);
  }
  /** A round whizzing past close: a recorded whizz (one of ten), else the synthesized one. */
  whiz() {
    const pan = Math.random() * 2 - 1;
    if (this._sample('whiz', { gain: 0.55, pan, rate: 0.92 + Math.random() * 0.16 })) return;
    this._noise(0.18, { freq: 2600, q: 6, type: 'bandpass', gain: 0.25, attack: 0.05, decay: 0.18, pan });
  }
  /** Gunfire elsewhere on the field: `n` shots from a rifle out of sight, `dist` m off. */
  distantShots(dist, pan, n = 1) {
    const v = Math.max(0.05, 0.5 - dist / 600);
    for (let i = 0; i < n; i++) this._sample('shotBg', { gain: v, pan, delay: dist / SOUND_SPEED + i * (0.25 + Math.random() * 0.6), rate: 0.9 + Math.random() * 0.15, lowpass: Math.max(700, 6000 - dist * 12) });
  }
  /** A firefight breaking out somewhere along the line: a few seconds of rapid fire, far off. */
  firefight(dist, pan) {
    this._sample('firefight', { gain: Math.max(0.05, 0.4 - dist / 800), pan, delay: dist / SOUND_SPEED, rate: 0.9 + Math.random() * 0.15, lowpass: Math.max(700, 4500 - dist * 8) });
  }
  hitMarker() { this._tone(1400, 0.05, { type: 'triangle', gain: 0.08 }); }
  /** A blast `dist` m off. `radius` (m) picks the recording: small (under 5 m: grenades, small
   *  charges, a jeep going up), medium (to 8.5 m: shells, satchels, bombs, most vehicles) or
   *  large; none (the front far off) the general set of eight. Duller the farther off; the
   *  synthesized one if nothing is loaded. */
  explosion(dist = 30, pan = 0, radius = 0) {
    const v = Math.max(0.15, 1.2 - dist / 120);
    const delay = dist / SOUND_SPEED;
    const tier = !radius ? null : radius < 5 ? ['small_blast', 0.8] : radius < 8.5 ? ['medium_blast', 0.92] : ['large_blast', 1];
    const opts = (k) => ({ gain: Math.min(1.1, v * 0.85 * k), pan, delay, rate: 0.88 + Math.random() * 0.2, lowpass: Math.max(450, 9000 - dist * 40) });
    if (tier && this.samples['fx:' + tier[0]] && this._sample('fx:' + tier[0], opts(tier[1] * (this.fx[tier[0]]?.vol ?? 1)))) return;
    if (this._sample('explosion', { ...opts(1), rate: 0.85 + Math.random() * 0.25 })) return;
    this._noise(1.8, { freq: 160, gain: v, decay: 1.6, pan, delay });
    this._noise(0.5, { freq: 1200, gain: v * 0.5, decay: 0.4, pan, delay });
    this._tone(60, 0.9, { gain: v * 0.6, slide: -30, delay }); // the thump in the chest
  }
  /** Our barrage called in: shells whistling over towards the enemy (a recorded falling whistle,
   *  far and faint); synthesized if the recordings aren't loaded. */
  whistle() { if (this.fallWhistle(1.3, 70, (Math.random() - 0.5) * 0.6)) return; this._tone(1600, 1.3, { type: 'sine', gain: 0.06, slide: -900 }); }
  /** A gunner shouting that he's reloading, one of the recorded calls. */
  shoutReload(dist = 1.5, pan = 0) { this._shout('shoutReload', dist, pan); }
  /** "Incoming!": someone at a nest seeing shells or a diving aircraft about to land on it. */
  shoutIncoming(dist = 1.5, pan = 0) { this._shout('shoutIncoming', dist, pan, true); }
  /** "I'm hit!": one of ours wounded; `bad`, left badly hurt, "I'm dying!" (or, until those load,
   *  the same as any wound). Returns true if it was played (the recording loaded and nobody else
   *  was already shouting), so the caller can fall back to a synthesized cry. */
  shoutHit(dist = 1.5, pan = 0, bad = false) { return this._shout(bad && this.samples.shoutDying ? 'shoutDying' : 'shoutHit', dist, pan, true); }
  /** "Low ammo!": a nest's gunner loading his last belt. Returns true if it played. */
  shoutLowAmmo(dist = 1.5, pan = 0) { return this._shout('shoutLowAmmo', dist, pan); }
  /** "Get more ammo!": a nest out of belts, waiting for the runner. */
  shoutAmmo(dist = 1.5, pan = 0) { return this._shout('shoutAmmo', dist, pan, true); }
  /** "Hot barrel!": your loader warning you the barrel is near overheating, or a nest's gun overheated. */
  shoutHot(dist = 1.5, pan = 0) { return this._shout('shoutHot', dist, pan); }
  /** A call along our line, one of 'Hold', 'GetEm', 'Close', 'PushBack', 'Arty', 'Air', 'FallBack', 'Losses', 'ReloadNow', 'Watch', 'HereThey', 'Bursts', 'Range1000'...'Range50' (see
   *  SAMPLES). Returns true if it played. */
  shoutLine(what, dist = 1.5, pan = 0) { return this._shout('shout' + what, dist, pan); }
  /** "Fire at will!": a nest about to be overrun, every man on it shooting. */
  shoutFireAtWill(dist = 1.5, pan = 0) { return this._shout('shoutFireAtWill', dist, pan, true); }
  /** "Fire!": an order to open fire, from the battery commander or a nest. */
  shoutFire(dist = 1.5, pan = 0) { return this._shout('shoutFire', dist, pan, true); }
  /** "Enemy armor!" / "Enemy tank!": a tank sighted coming up. */
  shoutArmor(dist = 1.5, pan = 0) { return this._shout('shoutArmor', dist, pan, true); }
  /** A man's yell of pain or rage out on the field, recorded: `v` 0..1 loudness from distance,
   *  `p` his pitch (personality). Its own voice, apart from the shouted calls. Returns true if
   *  it played, so the caller can fall back to a synthesized cry. */
  yell(v, pan = 0, p = 1, dist = 30) { return this._man('yell', v, pan, p, dist); }
  /** The attackers' own voices, recorded, by nationality (`foe`): the order as the wave goes in
   *  ('attack'), the cry as men rush the line ('charge'), the call to fall back ('retreat').
   *  Same terms as yell(). False if there's no recording for that foe and call. */
  cry(foe, what, v, pan = 0, p = 1, dist = 30) {
    const key = (FOE_CRIES[foe] || {})[what];
    if (!key) return false;
    // The orders (attack, retreat) are heard over whoever else is yelling.
    return this._man(key, v, pan, p, dist, what !== 'charge');
  }
  /** True if `foe` has a recorded `what` call loaded. */
  hasCry(foe, what) { const key = (FOE_CRIES[foe] || {})[what]; return !!(key && this.samples[key]); }
  /** One of the enemy's recorded voices (`key`), at loudness `v`, pitched to the man (`p`). */
  _man(key, v, pan, p, dist, force = false) {
    const set = this.samples[key];
    if (!this.ctx || !set || v < 0.03) return false;
    const now = this.ctx.currentTime;
    if (!force && now - this.yellAt < 0.6) return false;
    this.yellAt = now;
    let i = (Math.random() * set.length) | 0;
    if (i === this.lastShout[key]) i = (i + 1) % set.length;
    this.lastShout[key] = i;
    const src = this.ctx.createBufferSource(); src.buffer = set[i];
    src.playbackRate.value = Math.max(0.85, Math.min(1.15, p)) * (0.96 + Math.random() * 0.08);
    const g = this.ctx.createGain(); g.gain.value = 0.6 * v;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 12000 - dist * 70);
    src.connect(f); f.connect(g);
    let node = g;
    if (this.ctx.createStereoPanner) { const pn = this.ctx.createStereoPanner(); pn.pan.value = pan; g.connect(pn); node = pn; }
    node.connect(this.voBus);
    src.start(now + 0.02 + dist / SOUND_SPEED);
    return true;
  }
  /** A recorded call (never the same take twice running), fainter, duller and later the
   *  further off the man is, and none past earshot. One voice at a time; a warning can
   *  talk over an earlier call. */
  _shout(key, dist, pan, urgent = false) {
    const set = this.samples[key];
    if (!this.ctx || !set || dist > 260) return false;
    const now = this.ctx.currentTime;
    if (now - this.shoutAt < (urgent ? 0.4 : 1.2)) return false;
    this.shoutAt = now;
    let i = (Math.random() * set.length) | 0;
    if (i === this.lastShout[key]) i = (i + 1) % set.length;
    this.lastShout[key] = i;
    const src = this.ctx.createBufferSource(); src.buffer = set[i];
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.ctx.createGain(); g.gain.value = 0.75 / (1 + dist / 18);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 12000 - dist * 70);
    src.connect(f); f.connect(g);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.voBus);
    src.start(now + (urgent ? 0.05 : 0.15) + dist / SOUND_SPEED);
    return true;
  }
  /** Changing belts on your gun: a recorded belt change (one of five) the length of the
   *  reload, `secs` long; at `dist` m another nest's, quieter and duller. */
  reload(secs = 1.9, dist = 0, pan = 0) {
    const key = secs > 2.4 ? 'reloadSlow' : 'reloadFast';
    const rate = secs < 1.2 ? 1.5 : 1;   // a quick hand
    if (this._sample(key, { gain: dist ? Math.max(0.03, 0.4 - dist / 120) : 0.8, pan, delay: dist / SOUND_SPEED, rate, lowpass: dist ? Math.max(1200, 9000 - dist * 80) : 0 })) return;
    if (dist) return;
    this._noise(0.08, { freq: 3500, type: 'bandpass', q: 3, gain: 0.3, decay: 0.06 });
    this._noise(0.08, { freq: 2500, type: 'bandpass', q: 3, gain: 0.3, decay: 0.06, delay: 0.35 });
    this._noise(0.1, { freq: 1800, type: 'bandpass', q: 3, gain: 0.4, decay: 0.08, delay: 1.4 });
    this._noise(0.1, { freq: 3000, type: 'bandpass', q: 3, gain: 0.4, decay: 0.08, delay: 2.2 });
  }
  /** A recorded loop that only sounds while it is kept fed: `bump(v, pan)` raises it, and it
   *  dies away on its own a moment after the last bump. Started when its recording loads. */
  _fedLoop(key, k, hold = 0.22) {
    const ctx = this.ctx, au = this;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8000; lp.connect(g);
    let node = g, panner = null;
    if (ctx.createStereoPanner) { panner = ctx.createStereoPanner(); g.connect(panner); node = panner; }
    node.connect(this.fxBus);
    let src = null;
    return {
      bump(v, pan = 0, dist = 0) {
        if (!src) {
          const set = au.samples[key]; if (!set) return false;
          src = ctx.createBufferSource(); src.buffer = set[(Math.random() * set.length) | 0]; src.loop = true;
          src.connect(lp); src.start(0, Math.random() * src.buffer.duration);
        }
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(v * k, now, 0.04);
        g.gain.setTargetAtTime(0, now + hold, 0.12);
        lp.frequency.setTargetAtTime(Math.max(900, 10000 - dist * 90), now, 0.1);
        if (panner) panner.pan.setTargetAtTime(pan, now, 0.1);
        return true;
      },
      off() { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    };
  }
  /** A flamethrower spraying `dist` m off: the recorded roar, kept going while it sprays. */
  flame(dist, pan = 0) {
    const v = Math.max(0.04, 0.4 - dist / 60);
    if (this.ctx && (this.flameSnd ||= this._fedLoop('flameLoop', 1.6)).bump(Math.max(0.05, 0.75 - dist / 90), pan, dist)) return;
    this._noise(0.22, { freq: 420 + Math.random() * 200, gain: v, attack: 0.03, decay: 0.2 });
    this._noise(0.18, { freq: 2600, type: 'bandpass', q: 0.8, gain: v * 0.25, attack: 0.02, decay: 0.15 });
  }
  /** Something burning `dist` m off (the nearest fire): the recorded crackle, fed while it burns. */
  fire(v, pan = 0, dist = 0) {
    if (!this.ctx) return;
    (this.fireSnd ||= this._fedLoop('fireLoop', 0.7, 0.6)).bump(v, pan, dist);
  }
  /** Quiet the loops that are fed (pause / menu). */
  hushLoops() { this.flameSnd?.off(); this.fireSnd?.off(); this.barrelHiss(0); }
  /** The barrel overheats: a recorded burst of hiss, then the hiss going on (barrelHiss) until it
   *  has cooled; the synthesized hiss if not loaded. */
  overheat() {
    if (!this.fxPlay('barrel_hiss', 1, 0, 0, 0.95 + Math.random() * 0.1)) this._noise(1.2, { freq: 6000, type: 'highpass', gain: 0.15, attack: 0.05, decay: 1.1 });
    this.barrelHiss(1);
  }
  /** The hot barrel's steady hiss at `v` (0..1), looped from the recordings; 0 fades it out. */
  barrelHiss(v) {
    const ctx = this.ctx, set = this.samples.barrelLoop;
    if (!ctx || !set) return;
    const now = ctx.currentTime;
    if (v <= 0) {
      if (this.hiss) { const h = this.hiss; this.hiss = null; h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(0, now, 0.4); h.src.stop(now + 2.5); }
      return;
    }
    if (!this.hiss) {
      const src = ctx.createBufferSource(); src.buffer = set[0]; src.loop = true; src.playbackRate.value = 0.95 + Math.random() * 0.1;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, now);
      src.connect(g); g.connect(this.fxBus); src.start(now, Math.random() * src.buffer.duration);
      this.hiss = { src, g, start: now + 0.8 };
    }
    // Fade in under the burst, then follow the heat (rescheduled only when it has moved).
    v = Math.min(1, v);
    if (Math.abs(v - (this.hiss.v ?? -1)) < 0.03) return;
    this.hiss.v = v;
    this.hiss.g.gain.setTargetAtTime(0.3 * v, Math.max(now, this.hiss.start), 0.5);
  }
  /** You're hit: the recorded grunt (no more than one every 0.35 s), else a synthesized thud. */
  hurt() {
    if (this.hasFx('player_hit')) {
      const now = this.ctx.currentTime;
      if (now - (this.hurtAt ?? -9) < 0.35) return;
      this.hurtAt = now;
      this.fxPlay('player_hit', 1, (Math.random() - 0.5) * 0.15, 0, 0.97 + Math.random() * 0.06);
      return;
    }
    this._tone(180, 0.25, { type: 'sawtooth', gain: 0.12, slide: -80 }); this._noise(0.15, { freq: 600, gain: 0.3, decay: 0.12 });
  }
  /** Your last sound, as you're killed (recorded only), just after the hit. */
  playerDie() {
    if (!this.hasFx('player_dying')) return false;
    return !!this._sample('fx:player_dying', { gain: this.fx.player_dying.vol, pan: (Math.random() - 0.5) * 0.1, delay: 0.15 });
  }
  /** A laboured, bleeding breath from you (recorded only). */
  playerBleed() {
    if (!this.hasFx('player_bleeding')) return false;
    return !!this._sample('fx:player_bleeding', { gain: this.fx.player_bleeding.vol, pan: (Math.random() - 0.5) * 0.1 });
  }
  /** You groan, badly hurt (recorded only). Returns true if it played. */
  playerGroan(delay = 0) {
    if (!this.hasFx('player_wounded')) return false;
    return !!this._sample('fx:player_wounded', { gain: this.fx.player_wounded.vol, pan: (Math.random() - 0.5) * 0.1, delay });
  }
  whistleBlow() { if (this.fxPlay('charge_signal', 0.7, (Math.random() - 0.5) * 0.6, 60)) return; this._tone(2300, 0.5, { type: 'square', gain: 0.05 }); this._tone(2300, 0.6, { type: 'square', gain: 0.05, delay: 0.6 }); }
  /** General quarters: the ship's alarm, a harsh rising-and-falling klaxon, three times. Sounded
   *  instead of the officer's whistle when a wave is aircraft only. */
  siren() {
    for (let i = 0; i < 3; i++) {
      this._tone(420, 0.5, { type: 'sawtooth', gain: 0.045, slide: 260, delay: i * 0.75 });
      this._tone(210, 0.5, { type: 'square', gain: 0.025, slide: 130, delay: i * 0.75 });
    }
  }
  // ---- other guns
  /** A friendly gun firing from another nest: same gun, further off and to the side. */
  mgDistant(dist, pan) {
    const v = Math.max(0.05, 0.42 - dist / 120);
    const delay = dist / SOUND_SPEED;
    if (this.samples.mg) {
      // The same gun further off: quieter, duller and later the further away.
      this._sample('mg', { gain: v * 1.3, pan, delay, lowpass: Math.max(900, 5000 - dist * 45) });
      return;
    }
    this._noise(0.1, { freq: 1700 + Math.random() * 400, gain: v * 0.6, decay: 0.08, pan, delay });
    this._noise(0.22, { freq: 300, gain: v, decay: 0.18, pan, delay });
  }
  ricochet(dist = 40, pan = 0) {
    if (!this.ctx) return;
    const v = Math.max(0.04, 0.25 - dist / 300);
    // A recorded ricochet (one of eleven), each pitched a little differently.
    if (this._sample('ricochet', { gain: Math.min(0.8, v * 2.6), pan, delay: dist / SOUND_SPEED, rate: 0.88 + Math.random() * 0.24, lowpass: Math.max(2000, 12000 - dist * 50) })) return;
    const t = this.ctx.currentTime + dist / SOUND_SPEED;
    // Metallic ping with a falling whine.
    const o = this.ctx.createOscillator(); o.type = 'triangle';
    const f0 = 2600 + Math.random() * 1600;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + 0.35);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    o.connect(g); node.connect(this.fxBus); o.start(t); o.stop(t + 0.4);
    this._noise(0.04, { freq: 5000, type: 'highpass', gain: v * 0.8, decay: 0.03, pan, delay: dist / SOUND_SPEED });
  }
  cannon(dist, pan) {
    const v = Math.max(0.25, 1.3 - dist / 150);
    const delay = dist / SOUND_SPEED;
    if (this.samples.cannon) {
      // The recorded gun: a deep roll far off, a hard crack up close.
      this._sample('cannon', { gain: Math.min(1.1, v * 0.9), pan, delay, rate: 0.9 + Math.random() * 0.14, lowpass: Math.max(500, 7000 - dist * 30) });
      return;
    }
    this._noise(1.2, { freq: 240, gain: v, decay: 1.0, pan, delay });
    this._noise(0.15, { freq: 2600, gain: v * 0.5, decay: 0.12, pan, delay });
    this._tone(48, 0.6, { gain: v * 0.5, slide: -20, delay });
  }
  /** A tank shell about to arrive at your nest: the last half-second of a falling whistle. */
  shellIncoming() { if (this.fallWhistle(0.45, 15)) return; this._noise(0.45, { freq: 1500, q: 3, type: 'bandpass', gain: 0.18, attack: 0.3, decay: 0.45 }); }
  /** One round of an enemy submachine gun: the machine-gun recording pitched up and lighter,
   *  sharp because it's fired at us. */
  smg(dist, pan) {
    if (this._sample(this.samples.mgFoe ? 'mgFoe' : 'mg', { gain: Math.max(0.1, 0.8 - dist / 200), pan, delay: dist / SOUND_SPEED, rate: 1.3 + Math.random() * 0.1, lowpass: Math.max(1600, 10000 - dist * 40) })) return;
    this.rifle(dist, pan);
  }
  planeGuns(dist, pan) {
    const v = Math.max(0.06, 0.5 - dist / 200);
    if (this.samples.mg) {
      for (let i = 0; i < 3; i++) this._sample(this.samples.mgFoe ? 'mgFoe' : 'mg', { gain: Math.max(0.15, 0.9 - dist / 300), pan, delay: i * 0.05 + dist / SOUND_SPEED, rate: 0.95 + Math.random() * 0.08, lowpass: Math.max(1500, 9000 - dist * 20) });
      return;
    }
    for (let i = 0; i < 3; i++) this._noise(0.07, { freq: 1300, gain: v, decay: 0.06, pan, delay: i * 0.045 + dist / SOUND_SPEED });
  }
  /** A shell coming in: a tearing shriek that drops in pitch, louder the nearer it will land. */
  shellShriek(dist = 30) {
    if (this.fallWhistle(1.15, dist)) return;
    const v = Math.max(0.03, 0.14 - dist / 700);
    this._tone(1500, 1.15, { type: 'sawtooth', gain: v * 0.35, slide: -950 });
    this._noise(1.1, { freq: 1800, q: 2, type: 'bandpass', gain: v, attack: 0.6, decay: 1.0 });
  }
  /** A bomb or shell coming down `timeLeft` s from now, `dist` m off where it will land: a
   *  recorded falling whistle (one of seven), timed so it ends as it lands, the last part of it
   *  if there isn't time for all of it. Returns false if not loaded (the caller synthesizes). */
  fallWhistle(timeLeft, dist = 30, pan = 0) {
    const set = this.samples.fall;
    if (!this.ctx || !set || timeLeft <= 0.2) return false;
    // A whistle long enough for the time left, if there is one.
    const fits = set.filter((b) => b.duration >= Math.min(timeLeft, 4));
    const buf = (fits.length ? fits : set)[(Math.random() * (fits.length || set.length)) | 0];
    const now = this.ctx.currentTime, start = now + Math.max(0, timeLeft - buf.duration);
    const offset = Math.max(0, buf.duration - timeLeft);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const v = Math.max(0.04, 0.7 - dist / 180);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(v, start + (offset ? 0.25 : 0.05));
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(1500, 12000 - dist * 60);
    src.connect(f); f.connect(g);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.fxBus);
    src.start(start, offset);
    return true;
  }
  bombWhistle() { this._tone(1300, 1.4, { type: 'sine', gain: 0.07, slide: -800 }); }

  /**
   * Continuous engine voice. kind: 'jeep' | 'tank' | 'plane'. Returns a handle:
   * set(volume 0..1, pan, rate multiplier), stop().
   */
  /** An engine loop (see _engine). Its level, pan and pitch follow the vehicle at most 10 times
   *  a second: every frame was ~60 automation events a second per engine for no audible gain. */
  engine(kind, recorded = true) {
    const e = this._engine(kind, recorded);
    if (!this.ctx) return e;
    const ctx = this.ctx;
    let last = -1;
    return { set(...a) { const now = ctx.currentTime; if (now - last < 0.1) return; last = now; e.set(...a); }, stop() { e.stop(); } };
  }
  _engine(kind, recorded = true) {
    if (!this.ctx) return { set() {}, stop() {} };
    const ctx = this.ctx;
    // Aircraft, tanks and jeeps: a recorded engine (one of five) looped; the caller still moves its
    // loudness, direction and pitch as it comes over or grinds forward. Duller the farther off.
    const loop = kind === 'plane' ? this.samples.planeLoop : kind === 'tank' ? this.samples.tankLoop : kind === 'jeep' ? this.samples['fx:jeep_moving'] : null;
    if (recorded && loop) {
      const set = loop, k = kind === 'plane' ? 0.55 : kind === 'jeep' ? (this.fx.jeep_moving?.vol ?? 0.6) * 1.1 : 0.6;
      const src = ctx.createBufferSource(); src.buffer = set[(Math.random() * set.length) | 0]; src.loop = true;
      const r0 = 0.94 + Math.random() * 0.12;
      src.playbackRate.value = r0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
      const out = ctx.createGain(); out.gain.value = 0;
      src.connect(lp); lp.connect(out);
      let node = out, panner = null;
      if (ctx.createStereoPanner) { panner = ctx.createStereoPanner(); out.connect(panner); node = panner; }
      node.connect(this.fxBus);
      src.start(ctx.currentTime, Math.random() * src.buffer.duration);
      let stopped = false;
      return {
        set(vol, pan = 0, rate = 1) {
          if (stopped) return;
          const now = ctx.currentTime;
          out.gain.setTargetAtTime(Math.max(0, vol) * k, now, 0.08);
          lp.frequency.setTargetAtTime(700 + Math.min(1, Math.max(0, vol)) * 9000, now, 0.1);
          // `rate` was made for the synthesized engine: ease it for a recording (a deep bomber
          // drone at 0.42 plays at ~0.6, a diving fighter's Doppler stays).
          src.playbackRate.setTargetAtTime(r0 * Math.min(1.5, Math.max(0.55, Math.pow(rate, 0.6))), now, 0.1);
          if (panner) panner.pan.setTargetAtTime(pan, now, 0.1);
        },
        stop() {
          if (stopped) return; stopped = true;
          const now = ctx.currentTime;
          out.gain.setTargetAtTime(0, now, 0.15);
          src.stop(now + 0.8);
        },
      };
    }
    const base = kind === 'tank' ? 34 : kind === 'plane' ? 92 : 62;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = base;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = base * 0.5;
    const o2g = ctx.createGain(); o2g.gain.value = kind === 'tank' ? 0.8 : 0.4;
    // Firing pulses: amplitude-modulate the tone for the chug of the cylinders.
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'plane' ? base * 0.25 : base * 0.18;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.35;
    const amp = ctx.createGain(); amp.gain.value = 0.65;
    lfo.connect(lfoG); lfoG.connect(amp.gain);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'plane' ? 900 : kind === 'tank' ? 380 : 650;
    const out = ctx.createGain(); out.gain.value = 0;
    o1.connect(amp); o2.connect(o2g); o2g.connect(amp); amp.connect(lp); lp.connect(out);
    // Tracks clatter / prop wash: filtered noise.
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = kind === 'tank' ? 1400 : kind === 'plane' ? 600 : 900; nf.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = kind === 'tank' ? 0.5 : kind === 'plane' ? 0.6 : 0.2;
    n.connect(nf); nf.connect(ng); ng.connect(out);
    let node = out, panner = null;
    if (ctx.createStereoPanner) { panner = ctx.createStereoPanner(); out.connect(panner); node = panner; }
    node.connect(this.fxBus);
    const t = ctx.currentTime;
    for (const src of [o1, o2, lfo, n]) src.start(t);
    let stopped = false;
    return {
      set(vol, pan = 0, rate = 1) {
        if (stopped) return;
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(Math.max(0, vol) * (kind === 'plane' ? 0.4 : 0.32), now, 0.08);
        o1.frequency.setTargetAtTime(base * rate, now, 0.1);
        o2.frequency.setTargetAtTime(base * 0.5 * rate, now, 0.1);
        lfo.frequency.setTargetAtTime((kind === 'plane' ? base * 0.25 : base * 0.18) * rate, now, 0.1);
        if (panner) panner.pan.setTargetAtTime(pan, now, 0.1);
      },
      stop() {
        if (stopped) return; stopped = true;
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(0, now, 0.15);
        for (const src of [o1, o2, lfo, n]) src.stop(now + 0.8);
      },
    };
  }
  /** A radio call lasting `dur` seconds: the squelch opening, a stretch of recorded static and
   *  broken traffic through the set's narrow band, a mumble of voice under it, and the click off.
   *  `kind` 'bad' (a mayday, a call for help) comes through louder and harsher. */
  radio(dur = 2, kind = 'info') {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05, loud = kind === 'bad' ? 1.3 : 1;
    this._noise(0.06, { freq: 2400, type: 'bandpass', q: 0.8, gain: 0.22, decay: 0.05 });
    const set = this.samples.radio;
    if (set) {
      const buf = set[(Math.random() * set.length) | 0], len = Math.min(dur, buf.duration - 0.2);
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.96 + Math.random() * 0.08;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.55;
      const g = ctx.createGain(), v = 0.3 * loud;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.04);
      g.gain.setValueAtTime(v, t0 + len - 0.08); g.gain.linearRampToValueAtTime(0, t0 + len);
      src.connect(bp); bp.connect(g); g.connect(this.voBus);
      src.start(t0, Math.random() * Math.max(0, buf.duration - len - 0.1), len + 0.05);
    } else this._noise(dur, { freq: 1800, type: 'bandpass', q: 0.6, gain: 0.05, attack: 0.03, decay: dur - 0.05, delay: 0.05 });
    // Clipped syllables, pitched like a man shouting into a handset, through the whole call.
    const n = Math.max(3, Math.round(dur / 0.22)), base = (kind === 'bad' ? 165 : 135) + Math.random() * 40;
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.18) continue; // a breath, or a word lost in the static
      this._voice(base * (0.9 + Math.random() * 0.25), 0.08 + Math.random() * 0.1, { gain: (set ? 0.035 : 0.07) * loud, slide: -15, formant: 900 + Math.random() * 600, delay: 0.1 + i * (dur - 0.3) / n });
    }
    this._noise(0.05, { freq: 3000, type: 'bandpass', q: 1, gain: 0.18, decay: 0.04, delay: 0.05 + dur });
  }
  // ---- weather, flares, mortars
  thunder(delay = 2) {
    // A recorded roll (one of five), each pitched a little differently.
    if (this._sample('fx:thunder', { gain: (this.fx.thunder?.vol ?? 1) * (0.75 + Math.random() * 0.25), delay, pan: Math.random() * 0.8 - 0.4, rate: 0.9 + Math.random() * 0.15 })) return;
    this._noise(3.5, { freq: 110, gain: 0.9, attack: 0.25, decay: 3.2, delay });
    this._noise(1.2, { freq: 600, gain: 0.25, attack: 0.05, decay: 1.0, delay });
    this._tone(42, 2.5, { gain: 0.35, slide: -10, delay });
  }
  flarePop() {
    if (this.fxPlay('flare_pop', 1, 0, 0, 0.95 + Math.random() * 0.1)) return;
    this._noise(0.3, { freq: 900, type: 'bandpass', q: 1, gain: 0.25, decay: 0.25 });
    this._noise(1.4, { freq: 3000, type: 'bandpass', q: 2, gain: 0.08, attack: 0.1, decay: 1.3, delay: 0.1 });
  }
  /** A star shell bursting high overhead: a dull crack, then the flare hissing as it catches. */
  shellBurst(dist = 100) {
    const v = Math.max(0.1, 0.5 - dist / 500), delay = dist / SOUND_SPEED;
    // The recorded burst (one of five), its crack and the flare catching.
    // High in open air, so only a little duller with distance.
    if (this._sample('fx:star_shell', { gain: (this.fx.star_shell?.vol ?? 1) * Math.min(1, v * 1.8), pan: (Math.random() - 0.5) * 0.6, delay, rate: 0.92 + Math.random() * 0.16, lowpass: Math.max(2500, 12000 - dist * 25) })) return;
    this._noise(0.5, { freq: 420, gain: v, decay: 0.45, delay });
    this._tone(70, 0.4, { gain: v * 0.4, slide: -25, delay });
    this._noise(2.2, { freq: 2600, type: 'bandpass', q: 1.5, gain: v * 0.18, attack: 0.3, decay: 2, delay: delay + 0.2 });
  }
  /** Anti-aircraft guns firing a few seconds' worth, `dist` m off (recorded). One at a time.
   *  True if it played. */
  aaFire(dist, pan = 0) {
    if (!this.ctx || !this.hasFx('aa_fire')) return false;
    const now = this.ctx.currentTime;
    if (now < (this.aaEnd ?? 0)) return false;
    const v = Math.max(0.05, Math.min(1, 1.1 - dist / 500));
    const src = this.fxPlay('aa_fire', v, pan, Math.min(dist, 700), 0.95 + Math.random() * 0.1);
    if (!src) return false;
    this.aaEnd = now + Math.min(2.5, dist / SOUND_SPEED) + src.buffer.duration - 0.2;
    return true;
  }
  /** Flak bursting high up and far off: a flat, dull cough, a beat after the flash. */
  flak(dist = 600, pan = 0) {
    const v = Math.max(0.03, 0.16 - dist / 4000), delay = Math.min(2.5, dist / SOUND_SPEED);
    // The recorded bursts, dulled by the height and distance; else the cannon pitched up.
    if (this._sample('flak', { gain: v * 2.6, pan, delay, rate: 0.9 + Math.random() * 0.2, lowpass: Math.max(600, 2600 - dist * 1.5) })) return;
    if (this.samples.cannon) { this._sample('cannon', { gain: v * 1.6, pan, delay, rate: 1.15 + Math.random() * 0.2, lowpass: 700 }); return; }
    this._noise(0.35, { freq: 300, gain: v, decay: 0.3, pan, delay });
    this._tone(60, 0.25, { gain: v * 0.5, slide: -15, delay, pan });
  }
  /** Mortar firing: a hollow thump. */
  mortarThump(dist, pan) {
    const v = Math.max(0.08, 0.6 - dist / 220);
    const delay = dist / SOUND_SPEED;
    // A recorded launch (one of seven): the hollow cough of the tube, duller the farther off.
    if (this._sample('mortar', { gain: Math.min(1, v * 1.4), pan, delay, rate: 0.9 + Math.random() * 0.2, lowpass: Math.max(700, 9000 - dist * 35) })) return;
    this._noise(0.35, { freq: 220, gain: v, decay: 0.3, pan, delay });
    this._tone(90, 0.25, { gain: v * 0.5, slide: -40, delay });
  }
  /** Sniper rifle: a sharp crack, then the report rolling back off the field. */
  sniperShot(dist, pan) {
    const v = Math.max(0.12, 0.6 - dist / 300);
    const delay = dist / SOUND_SPEED;
    // The sniper's own recorded shot: a sharp crack and its echo, duller and later with distance.
    if (this.fxPlay('sniper_shot', v * 1.5, pan, dist, 0.97 + Math.random() * 0.06)) return;
    // Else a heavier rifle than the rest: the rifle recording pitched down.
    if (this._sample('rifle', { gain: v * 1.4, pan, delay, rate: 0.8, lowpass: Math.max(1500, 8000 - dist * 30) })) return;
    this._noise(0.08, { freq: 4200, type: 'highpass', gain: v * 0.5, decay: 0.06, pan });
    this._noise(0.5, { freq: 700, gain: v, decay: 0.45, pan, delay });
    this._noise(1.6, { freq: 380, gain: v * 0.35, attack: 0.08, decay: 1.5, pan: -pan * 0.5, delay: delay + 0.25 });
  }
  /** Bullet passing very close: a supersonic snap. */
  snap() {
    this._noise(0.05, { freq: 5200, type: 'highpass', gain: 0.4, decay: 0.04, pan: Math.random() * 2 - 1 });
  }
  /** Enemy machine gun: a fast, tearing rattle (one call per round). */
  mgEnemy(dist, pan) {
    const v = Math.max(0.05, 0.38 - dist / 160);
    const delay = dist / SOUND_SPEED;
    // Their own guns, pointed at you: louder and sharper than one of ours at the same range.
    // (Before those have loaded, ours a touch higher-pitched.)
    const foe = !!this.samples.mgFoe;
    if (this._sample(foe ? 'mgFoe' : 'mg', { gain: Math.max(0.12, 0.95 - dist / 260), pan, delay, rate: (foe ? 0.97 : 1.08) + Math.random() * 0.08, lowpass: Math.max(1800, 10000 - dist * 30) })) return;
    this._noise(0.06, { freq: 2300 + Math.random() * 500, gain: v * 0.55, decay: 0.05, pan, delay });
    this._noise(0.13, { freq: 420, gain: v * 0.9, decay: 0.11, pan, delay });
  }
  /** A footfall `dist` m off (recorded; nothing if not loaded): quieter creeping (`soft`), and
   *  no more than one every 0.07 s however many men are running in. */
  footstep(dist, pan, soft = false) {
    if (dist > 20 || !this.ctx || this.ctx.currentTime < (this.stepAt || 0)) return;
    const v = Math.pow(1 - dist / 20, 1.5) * (soft ? 0.45 : 0.9);
    if (this.fxPlay('foot_step', v, pan, dist, 0.9 + Math.random() * 0.2)) this.stepAt = this.ctx.currentTime + 0.07;
  }
  /** Spade biting into earth: filling sandbags. */
  dig(dist, pan) {
    const v = Math.max(0.03, 0.3 - dist / 120);
    // The recorded spade stroke, one finishing before the next begins.
    if (this.hasFx('shovel_dig')) {
      if (!this.ctx || this.ctx.currentTime < (this.digEnd || 0)) return;
      const src = this.fxPlay('shovel_dig', Math.min(1, v * 3), pan, dist, 0.92 + Math.random() * 0.16);
      if (src) { this.digEnd = this.ctx.currentTime + src.buffer.duration * 0.85; return; }
    }
    this._noise(0.16, { freq: 900, type: 'bandpass', q: 1.5, gain: v, attack: 0.02, decay: 0.14, pan, delay: dist / SOUND_SPEED });
  }
  /** A whole tree coming down, recorded: the trunk going, then the crash 0.85 s in, as the
   *  tree lands. True if it played (else crack now and crash on landing, synthesized). */
  treeFall(dist, pan) {
    return !!this.fxPlay('tree_fall', Math.max(0.06, Math.min(1, 1.1 - dist / 180)), pan, dist, 0.95 + Math.random() * 0.1);
  }
  /** A branch snapping off a tree: the recordings, fainter and duller with distance; else the
   *  synthesized crack. */
  branchSnap(dist, pan) {
    if (this.fxPlay('branch_snap', Math.max(0.08, 1 - dist / 200), pan, dist, 0.9 + Math.random() * 0.2)) return;
    this.treeCrack(dist, pan);
  }
  /** Trunk splitting: sharp cracks then a long creak. */
  treeCrack(dist, pan) {
    const v = Math.max(0.05, 0.5 - dist / 160), delay = dist / SOUND_SPEED;
    for (let i = 0; i < 3; i++) this._noise(0.07, { freq: 1800 + Math.random() * 800, type: 'bandpass', q: 2, gain: v, decay: 0.06, pan, delay: delay + i * 0.06 });
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay + 0.15;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(140, t + 0.9);
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 6;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(f); f.connect(g); g.connect(this.fxBus); o.start(t); o.stop(t + 1.2);
  }
  /** A tree hitting the ground. */
  treeCrash(dist, pan) {
    const v = Math.max(0.06, 0.7 - dist / 150), delay = dist / SOUND_SPEED;
    this._noise(0.9, { freq: 260, gain: v, decay: 0.8, pan, delay });
    this._noise(0.6, { freq: 2200, type: 'bandpass', q: 0.7, gain: v * 0.35, decay: 0.5, pan, delay: delay + 0.03 }); // branches
  }
  /** Bullet or fragment slapping into a sandbag. */
  /** Brass bouncing on the ground at the gun (each hop quieter). */
  casing(hop = 1) {
    // The recorded brass landing (it already holds its own bounces), no more than a few a second.
    if (hop === 1 && this.ctx && this.ctx.currentTime > (this.brassAt || 0) && this.fxPlay('casing_drop', 0.8 + Math.random() * 0.2, Math.random() * 0.6 - 0.3, 0, 0.92 + Math.random() * 0.16)) {
      this.brassAt = this.ctx.currentTime + 0.22 + Math.random() * 0.2; return;
    }
    if (this.ctx && this.ctx.currentTime < (this.brassAt || 0)) return;
    const f = 3200 + Math.random() * 2200;
    this._tone(f, 0.05, { type: 'triangle', gain: 0.022 / hop });
    this._tone(f * 1.48, 0.035, { type: 'sine', gain: 0.012 / hop });
  }
  sandbag(dist, pan) {
    const v = Math.max(0.04, 0.28 - dist / 80);
    // A round thumping into the sandbags: the recordings, else the impact, heavier and duller.
    if (this.fxPlay('sandbag_hit', Math.min(1, v * 3.2), pan, dist, 0.92 + Math.random() * 0.16)) return;
    if (this._sample('impact', { gain: v * 2.4, pan, delay: dist / SOUND_SPEED, rate: 0.75 + Math.random() * 0.15, lowpass: 3500 })) return;
    this._noise(0.12, { freq: 500, gain: v, decay: 0.1, pan, delay: dist / SOUND_SPEED });
  }
  /** Shell fragment whining past. */
  zing(pan = Math.random() * 2 - 1) {
    if (!this.ctx) return;
    // Recorded fragments whining past: one take (each holds several) per blast.
    if (this.hasFx('shell_frag')) {
      if (this.ctx.currentTime < (this.fragAt || 0)) return;
      if (this._sample('fx:shell_frag', { gain: (this.fx.shell_frag?.vol ?? 1) * 0.8, pan, delay: Math.random() * 0.1, rate: 0.9 + Math.random() * 0.2 })) { this.fragAt = this.ctx.currentTime + 0.3; return; }
    }
    const t = this.ctx.currentTime + Math.random() * 0.15;
    const o = this.ctx.createOscillator(); o.type = 'triangle';
    const f0 = 1500 + Math.random() * 1800;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + 0.25);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    o.connect(g); node.connect(this.fxBus); o.start(t); o.stop(t + 0.3);
  }
  /** Ears ringing after a close blast: the rest of the mix ducks for a moment. */
  tinnitus(strength = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(3900 + Math.random() * 400, 2.6 * strength, { type: 'sine', gain: 0.035 * strength });
    const m = this.master.gain;
    m.cancelScheduledValues(t); m.setValueAtTime(m.value, t);
    m.linearRampToValueAtTime(this.volume * this.duck * (1 - 0.6 * strength), t + 0.05);
    m.linearRampToValueAtTime(this.volume * this.duck, t + 2.2 * strength);
  }
  // ---- dogs. `dist` metres from the player, `p` pitch (each dog has its own voice).
  /** One or two sharp barks: a rasping vocal with a fast falling pitch. */
  bark(dist, pan, p = 1) {
    const v = Math.max(0.03, 0.42 - dist / 160);
    if (this.fxPlay('dog_alert', Math.min(1, v * 2.2), pan, dist, Math.max(0.9, Math.min(1.12, p)))) return;
    const n = Math.random() < 0.6 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      this._vocal({ f0: 330 * p, dur: 0.11 + Math.random() * 0.04, contour: [[0, 1.25], [0.3, 1.1], [1, 0.6]], formants: [[900, 1700]],
        gain: v, pan, delay: dist / SOUND_SPEED + i * (0.16 + Math.random() * 0.06), vibrato: 0.01, breath: 0.5, rasp: 0.8 });
    }
  }
  /** A dog's recorded growl or snarl (`ev`), `dist` m off, pitched to the dog (`p`). Returns its
   *  length in seconds, or 0 if it isn't loaded. */
  dogFx(ev, dist, pan, p = 1) {
    const src = this.fxPlay(ev, Math.max(0.08, Math.min(1, 1.2 - dist / 70)), pan, dist, Math.max(0.9, Math.min(1.12, p)));
    return src ? src.buffer.duration / src.playbackRate.value : 0;
  }
  /** The bared-teeth snarl as it lunges and bites (recorded; else the synthesized growl). */
  snarl(dist, pan, p = 1) { if (!this.dogFx('dog_snarl', dist, pan, p)) this.growl(dist, pan, p); }
  /** Low snarl while it is tearing at someone. */
  growl(dist, pan, p = 1) {
    const v = Math.max(0.04, 0.32 - dist / 60);
    if (this.dogFx('dog_growl', dist, pan, p)) return;
    this._vocal({ f0: 95 * p, dur: 0.5 + Math.random() * 0.3, contour: [[0, 1], [0.5, 1.15], [1, 0.9]], formants: [[450, 900]],
      gain: v, pan, vibrato: 0.08, vibRate: 22, breath: 0.6, rasp: 1 });
  }
  /** Yelp when hit. */
  yelp(dist, pan, p = 1) {
    const v = Math.max(0.04, 0.4 - dist / 140);
    if (this.fxPlay('dog_yelp', Math.min(1, v * 2.4), pan, dist, Math.max(0.9, Math.min(1.12, p)))) return;
    this._vocal({ f0: 620 * p, dur: 0.28, contour: [[0, 1.3], [0.2, 1.5], [1, 0.7]], formants: [[1100, 2200]],
      gain: v, pan, delay: dist / SOUND_SPEED, vibrato: 0.04, breath: 0.3, rasp: 0.2 });
  }
  /** Bullet or body hitting water. `big` for shells. */
  splash(dist, pan, big = false) {
    const v = Math.max(0.03, (big ? 0.5 : 0.2) - dist / (big ? 300 : 120));
    // The recorded bullet strike on water; a shell gets it slowed right down under the plume's hiss.
    if (this.fxPlay('water_hit', Math.min(1, v * (big ? 2 : 4)), pan, dist, big ? 0.5 + Math.random() * 0.1 : 0.9 + Math.random() * 0.2)) {
      if (big) this._noise(1.6, { freq: 3000, type: 'highpass', gain: v * 0.35, attack: 0.3, decay: 1.5, pan, delay: dist / SOUND_SPEED + 0.2 });
      return;
    }
    this._noise(big ? 0.9 : 0.18, { freq: big ? 900 : 2400, q: 0.8, type: 'bandpass', gain: v, decay: big ? 0.85 : 0.16, pan, delay: dist / SOUND_SPEED });
    if (big) this._noise(1.6, { freq: 3000, type: 'highpass', gain: v * 0.35, attack: 0.3, decay: 1.5, pan, delay: dist / SOUND_SPEED + 0.2 });
  }
  /** Feet wading through a stream. */
  wade(dist, pan) {
    const v = Math.max(0.02, 0.16 - dist / 90);
    // A recorded stride through the water, no more than one every 0.12 s however many are wading.
    if (this.hasFx('wade_step')) {
      if (!this.ctx || this.ctx.currentTime < (this.wadeAt || 0)) return;
      if (this.fxPlay('wade_step', Math.min(1, v * 5), pan, dist, 0.9 + Math.random() * 0.2)) { this.wadeAt = this.ctx.currentTime + 0.12; return; }
    }
    this._noise(0.22, { freq: 1300, q: 1.2, type: 'bandpass', gain: v, attack: 0.04, decay: 0.2, pan });
  }

  /** Rounds coming down all around you (a few seconds of a recorded barrage landing close), as a
   *  layer under the blasts themselves. One at a time, with a breath between. True if it played. */
  barrageNear(dist, pan = 0) {
    if (!this.ctx || !this.hasFx('barrage_near')) return false;
    const now = this.ctx.currentTime;
    if (now < (this.barrageEnd ?? 0)) return false;
    const v = Math.max(0, Math.min(1, 1.15 - dist / 60));
    if (v < 0.1) return false;
    const src = this.fxPlay('barrage_near', v, pan * 0.6, dist * 0.3, 0.96 + Math.random() * 0.08);
    if (!src) return false;
    this.barrageEnd = now + src.buffer.duration + 2;
    return true;
  }
  /** Falling round: a descending whistle just before impact. */
  mortarWhistle() { if (this.fallWhistle(1.1, 20)) return; this._tone(1900, 1.1, { type: 'sine', gain: 0.08, slide: -1100 }); }
  /** The battle going on along the rest of the front: the recording looped under everything,
   *  muffled by distance. It starts once the recording has loaded. Returns { set(volume) }. */
  battleBed() {
    if (!this.ctx) return { set() {} };
    const ctx = this.ctx, au = this;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    const g = ctx.createGain(); g.gain.value = 0;
    f.connect(g); g.connect(this.ambBus);
    let src = null;
    return {
      set(v) {
        if (!src && au.samples.battle) {
          src = ctx.createBufferSource(); src.buffer = au.samples.battle[0]; src.loop = true;
          src.connect(f); src.start(0, Math.random() * src.buffer.duration);
        }
        g.gain.setTargetAtTime(Math.max(0, v) * 0.32, ctx.currentTime, 0.8);
      },
    };
  }
  /** A flare-up somewhere along the line: a few seconds of the battle recording, swelling and
   *  dying away off to one side. */
  battleSwell(pan = 0, v = 1) {
    const set = this.samples.battle;
    if (!this.ctx || !set) return;
    const ctx = this.ctx, buf = set[0], t = ctx.currentTime;
    const dur = 1.8 + Math.random() * 2.2, at = Math.random() * (buf.duration - dur - 0.1);
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.9 + Math.random() * 0.15;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400 + Math.random() * 2200;
    const g = ctx.createGain(), peak = 0.28 * v * (0.7 + Math.random() * 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g);
    let node = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.ambBus);
    src.start(t, at); src.stop(t + dur + 0.05);
  }
  /** Looping weather bed: 'rain' hiss or 'wind'. Returns { set(volume) }. */
  ambience(kind) {
    if (!this.ctx) return { set() {} };
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
    if (kind === 'rain') { f1.type = 'highpass'; f1.frequency.value = 1400; f2.type = 'lowpass'; f2.frequency.value = 7000; }
    else if (kind === 'stream') { f1.type = 'bandpass'; f1.frequency.value = 1700; f1.Q.value = 1.4; f2.type = 'lowpass'; f2.frequency.value = 4200; }
    else { f1.type = 'bandpass'; f1.frequency.value = 380; f1.Q.value = 0.6; f2.type = 'lowpass'; f2.frequency.value = 900; }
    const g = ctx.createGain(); g.gain.value = 0;
    n.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.ambBus);
    if (kind === 'wind' || kind === 'stream') {
      // Gusts: slowly wandering filter frequency.
      // (A stream babbles: a much faster, wider wobble.)
      const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'stream' ? 3.1 : 0.13;
      const lg = ctx.createGain(); lg.gain.value = kind === 'stream' ? 700 : 180;
      lfo.connect(lg); lg.connect(f1.frequency); lfo.start();
    }
    n.start();
    const base = kind === 'rain' ? 0.22 : kind === 'stream' ? 0.12 : 0.3;
    const loop = { rain: 'rainLoop', wind: 'windLoop', stream: 'streamLoop' }[kind];
    if (!loop) return { set(v) { g.gain.setTargetAtTime(Math.max(0, v) * base, ctx.currentTime, 0.4); } };
    // Rain and wind: the recording once it has loaded, two takes (or one loop twice, from
    // different points) layered at slightly different speeds so the pattern never repeats; the
    // synthesized bed until then.
    const au = this, rg = ctx.createGain(); rg.gain.value = 0; rg.connect(this.ambBus);
    const recGain = { rain: 0.42, wind: 0.24, stream: 0.2 }[kind];
    let rec = false;
    return {
      set(v) {
        const now = ctx.currentTime;
        if (!rec && au.samples[loop]) {
          rec = true;
          const set = au.samples[loop], a = (Math.random() * set.length) | 0;
          const b = set.length > 1 ? (a + 1 + ((Math.random() * (set.length - 1)) | 0)) % set.length : a;
          [[a, 0.97], [b, 1.03]].forEach(([i, r]) => {
            const src = ctx.createBufferSource(); src.buffer = set[i]; src.loop = true; src.playbackRate.value = r;
            src.connect(rg); src.start(now, Math.random() * src.buffer.duration);
          });
          g.gain.setTargetAtTime(0, now, 0.4);
        }
        if (rec) rg.gain.setTargetAtTime(Math.max(0, v) * recGain, now, 0.4);
        else g.gain.setTargetAtTime(Math.max(0, v) * base, now, 0.4);
      },
    };
  }
}
