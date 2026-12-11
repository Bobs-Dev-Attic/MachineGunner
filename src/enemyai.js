// Enemy soldiers: how each man moves, takes cover, shoots, throws, burns, is wounded and
// breaks, and the medics and runners among them. Methods of Game (mixed in by game.js).
import * as THREE from 'three';
import { _v, _v2, _w3, _w, _w2, _v3 } from './scratch.js';
import { COVER_GAIT, JUMP_TIME } from './rules.js';
import { WIRE_LINES } from './environment.js';
import { waterLevel, MAP, heightAt } from './terrain.js';
import { animateSoldier, LooseWeapon, LOOK } from './soldier.js';

export class EnemyAI {
  // ------------------------------------------------------------ enemy AI
  updateEnemy(e, dt) {
    if (e.state === 'torch') { this.updateTorch(e, dt); return; }
    if (e.state === 'para') { if (e.para) this.paras.updateMan(e, dt); else e.state = 'advance'; return; }
    if (e.state === 'ride') { this.updateRider(e, dt); return; }
    if (e.state === 'dragged') { this.updateDragged(e, dt); return; }
    if (e.team && e.team.withdrawn && e.state !== 'medicLeave') { e.state = 'medicLeave'; }
    // Knocked out of a fight at the sandbags (hit, thrown down): it's over for now.
    if (e.cq && e.state !== 'cqLob' && e.state !== 'cqClose') this.endClose(e, e.state, e.stateT);
    // Objective: the nearest nest still holding out.
    if (e.target.overrun) e.target = this.pickStation(e.pos);
    const T = e.target.aimPos;
    const toP = _v.set(T.x - e.pos.x, 0, T.z - e.pos.z);
    const dist = toP.length();
    toP.normalize();
    const pe = e.pers;
    if (e.officer) this.officers.foeOrders(e, dist);
    // Reaching a nest with nobody left alive in it: it falls.
    // Reaching a nest with nobody left alive in it: the first man there wrecks the gun, and it falls.
    if (dist < 2.6 && !e.isMedic && !e.target.isPlayer && !e.target.crew.alive && !e.target.overrun && e.state !== 'wreck' && !e.target.wrecker?.alive
      && e.weapon !== 'flamer' && !e.vehicle) { e.state = 'wreck'; e.stateT = 2.4 + Math.random() * 0.8; e.target.wrecker = e; e.cq = null; }
    e.suppress = Math.max(0, e.suppress - dt * (0.5 + pe.courage * 0.6));
    // Fear fades, much faster with an officer close by to rally the men.
    const rally = this._officers.some((o) => o !== e && o.pos.distanceToSquared(e.pos) < 625);
    e.fear = Math.max(0, e.fear - dt * (0.08 + (rally ? 0.3 : 0)));
    e.stateT -= dt;
    e.voiceT -= dt;
    if (e.jumpT > 0) {
      e.jumpT -= dt;
      if (e.jumpT <= 0) this.enemySound(e, 'land');
    }
    // Bleeding wounds drip and slowly drain the soldier.
    if (e.bleed > 0) {
      e.hp -= e.bleed * dt;
      if (Math.random() < dt * e.bleed * 1.2) {
        _v2.setFromMatrixPosition(e.rig.parts.torso.matrixWorld);
        this.particles.debris.spawn(_v2, { x: (Math.random() - 0.5), y: 0, z: (Math.random() - 0.5) }, 0.04, 0x6a0a0a, 0.8);
      }
      if (e.voiceT <= 0 && Math.random() < dt * 0.25) { e.voiceT = 2; this.enemyVoice(e, 'dyingGroan'); }
      if (e.hp <= 0) { this.killEnemy(e, { part: 'torso', point: e.pos, dir: _v2.set(0, -1, 0), impulse: 4, cause: 'bleed' }); this.score += 75; return; }
    }

    // The gun facing him goes quiet (a new belt going in, an overheated barrel, the gunner
    // changing guns): up and run while it can't fire.
    if (!e.team && !e.isMedic && dist < 140 && this.gunQuiet(e.target)) {
      if (e.rushT === undefined) e.rushT = 0.25 + Math.random() * 0.8 * (1.4 - pe.aggression);
      else if (e.rushT > 0 && (e.rushT -= dt) <= 0) {
        e.rushing = true; e.cov = null; e.suppress = 0;
        if (e.state === 'prone' && e.proneFire <= 0 && !e.crippled) { e.state = 'getup'; e.stateT = 0.3; }
        else if (e.state === 'crouch' || e.state === 'kneel') { e.state = 'advance'; e.stateT = 3; }
        if (this.rushCryT <= 0 && dist < 90) { this.rushCryT = 1.5 + Math.random() * 2; this.enemyVoice(e, 'battleCry'); }
        // The nest they're rushing answers: "Get 'em!"
        const tg = e.target;
        if (dist < 90 && tg?.crew?.alive && this.time >= (this.getEmT || 0)) {
          this.getEmT = this.time + 20;
          this.radio.soon(0.6 + Math.random() * 0.6, 'line', 'GetEm', tg);
        }
        if (!this.rushHint && e.target.isPlayer) { this.rushHint = true; this.notify('They rush when your gun goes quiet: reload behind the crew\'s fire', 'info'); }
      }
    } else if (e.rushT !== undefined) { e.rushT = undefined; e.rushing = false; }

    const upright = !e.isMedic && (e.state === 'advance' || e.state === 'aim' || e.state === 'kneel' || e.state === 'push' || e.state === 'remount');
    // Fear breaks the timid: they turn and run.
    if (upright && e.fear > 0.35 + pe.courage * 1.5 && !e.crippled) {
      e.state = 'flee'; e.stateT = 3 + Math.random() * 4;
      this.enemyVoice(e, 'panic');
    }
    // Heavy fire: duck, or throw themselves flat and crawl. Brave men shrug off more.
    if (upright && e.suppress > 1.2 + pe.courage * 2.4) {
      // Cover close by: run for it and throw himself down behind it.
      const near = e.state === 'advance' && !e.cov && !e.inCover && Math.random() < 0.45 + pe.agility * 0.45 ? this.cover.pick(e, T, 9, -2) : null;
      if (near) { e.cov = near; e.covT = 0; e.covDive = true; e.suppress *= 0.5; }
      else if (Math.random() < 0.35 + pe.agility * 0.4 && pe.aggression < 0.9) { e.state = 'fall'; e.stateT = 0.45; }
      else { e.state = 'crouch'; e.stateT = (1.6 - pe.courage) * (0.8 + Math.random()); }
    }

    let pose = 'run', moveSpeed = 0, rate = 12, faceDir = null;
    // Nobody left firing from it: rush in and take the nest.
    const storming = !e.target.isPlayer && !e.target.crew.alive && dist < 40;
    const ranged = !e.inj.disarmed && e.weapon !== 'flamer' && e.weapon !== 'none';
    const limp = e.inj.legL || e.inj.legR ? 0.55 : 1;
    let heading = null; // null = toward the nest
    switch (e.state) {
      case 'advance': {
        // Mortar men go back to their tube once they've recovered.
        if (e.team && !e.team.withdrawn) { e.state = 'mortarRun'; break; }
        // Engineers back up and on for the objective.
        if (e.sapper && !e.sapDone && this.objective.active) { e.state = 'sap'; break; }
        pose = e.jumpT > 0 ? 'jump' : 'run';
        moveSpeed = e.speed * limp * (e.jumpT > 0 ? 1.1 : 1) * (e.rushing ? 1.25 : 1);
        if (!e.cov) e.inCover = null;   // up and away from it
        // How this man crosses the ground (personality.js: gait).
        const gait = pe.gait;
        if (gait === 'creep' && e.jumpT <= 0 && dist > 12 && !storming) { pose = 'creep'; moveSpeed *= 0.66; }
        else if (gait === 'bound' && ranged && !storming && !e.rushing && !e.cov && dist > 20 && dist < 110 && limp === 1) {
          // Rush, drop, fire, rush again.
          moveSpeed *= 1.12;
          e.boundT = (e.boundT ?? 1.5 + Math.random() * 3) - dt;
          if (e.boundT <= 0 && e.jumpT <= 0) {
            e.boundT = 2.2 + Math.random() * 2.8;
            if (Math.random() < 0.6) { e.state = 'kneel'; e.stateT = 1.1 + Math.random() * 1.4; e.fireT = 0.45 + Math.random() * 0.4; }
            else { e.state = 'fall'; e.stateT = 0.45; }
            break;
          }
        }
        // Cover: dash from one piece of cover to the next (cover.js), more or less often by how
        // he crosses the ground; rounds cracking past send anyone looking for it. Not while the
        // gun is quiet: then they run straight for it.
        if (!storming && !e.rushing && limp === 1 && dist > 14) {
          if (!e.cov) {
            e.covCD = (e.covCD ?? Math.random() * 2) - dt;
            if (e.covCD <= 0 && e.jumpT <= 0) {
              e.covCD = 1.2 + Math.random() * 1.5;
              const want = (COVER_GAIT[gait] ?? 0.3) + Math.min(0.5, e.suppress * 0.25) + (1 - pe.courage) * 0.15;
              if (Math.random() < want) { e.cov = this.cover.pick(e, T, 22, 2.5); e.covT = 0; }
            }
          }
          if (e.cov) {
            const sp = this.cover.spot(e.cov, T, _w3);
            heading = _v2.set(sp.x - e.pos.x, 0, sp.z - e.pos.z);
            const dh = heading.length(); heading.normalize();
            moveSpeed *= 1.15; if (pose === 'creep') pose = 'run';
            e.covT += dt;
            if (dh < 1.0 || e.covT > 9) {
              const c = e.cov; e.cov = null; e.covUsed.add(c.key);
              if (e.covT <= 9) {
                e.inCover = c;
                // Throw himself down behind it, or drop to a knee and fire round it.
                if (e.covDive || ((c.kind === 'hole' || c.kind === 'log') && Math.random() < 0.6) || !ranged) { e.state = 'fall'; e.stateT = 0.4; }
                else { e.state = Math.random() < 0.6 ? 'kneel' : 'crouch'; e.stateT = (1.4 + Math.random() * 2.4) * (1.3 - pe.aggression * 0.5); e.fireT = 0.4 + Math.random() * 0.5; }
              }
              e.covDive = false;
              break;
            }
          }
        }
        if (limp === 1) {
          // Vault the wire, hop shell holes now and then (agile men more often).
          for (const wz of WIRE_LINES) {
            if (!e.jumped.includes(wz) && e.pos.z > wz - 2.2 && e.pos.z < wz) { e.jumped.push(wz); this.startJump(e); }
          }
          if (e.jumpT <= 0 && pe.gait !== 'straight' && pe.gait !== 'creep' && Math.random() < dt * 0.14 * pe.agility) this.startJump(e);
        }
        if (e.jumpT <= 0 && Math.random() < dt * (0.03 - pe.agility * 0.025 + (limp < 1 ? 0.05 : 0))) { e.state = 'fall'; e.stateT = 0.5; break; } // tripped
        // Berserkers bellow as they make their final charge.
        if (!e.cried && pe.aggression > 0.8 && dist < 40) { e.cried = true; this.enemyVoice(e, 'battleCry'); }
        if (e.grenadier && dist < 24 && !e.thrown && !e.inj.armR) { e.state = 'throw'; e.throwT = 0; break; }
        if (e.weapon === 'flamer' && !e.inj.disarmed && e.fuel > 0) {
          if (dist < e.flameRange) { e.state = 'flame'; e.flameT = 2.2; e.flameOn = true; }
          break;
        }
        if (!storming && dist < 6.5 && this.closeAssault(e)) break;
        if (!storming && dist < (ranged ? 5.5 : 3)) { e.state = 'aim'; e.stateT = 1.0; break; }
        if (e.stateT <= 0 && ranged && !storming && !e.rushing && !e.cov) {
          const r = Math.random();
          // Aggressive men rarely stop; cautious ones stop, kneel and go prone more.
          const stopChance = (e.grenadier ? 0.25 : 0.85 - pe.aggression * 0.6);
          if (dist < 95 && r < stopChance) {
            const r2 = Math.random();
            const proneChance = pe.aggression > 0.85 ? 0 : 0.1 + (1 - pe.courage) * 0.2;
            if (r2 < proneChance) { e.state = 'fall'; e.stateT = 0.45; break; }
            e.state = r2 < proneChance + 0.35 + pe.agility * 0.1 ? 'aim' : 'kneel';
            e.stateT = (1.4 + Math.random() * 1.8) * (1.4 - pe.aggression * 0.6); e.fireT = 0.6 + Math.random() * 0.5;
          } else if (dist < 45 && r < stopChance + 0.15 && pe.aggression < 0.6) { e.state = 'fall'; e.stateT = 0.45; } // crawl the last stretch
          else e.stateT = (2 + Math.random() * 3) * (0.6 + pe.aggression);
        }
        break;
      }
      case 'push': case 'remount': {
        // Jeep crew getting their stuck jeep out: shoulders to the tailgate, then back aboard.
        const v = e.pushJeep;
        if (!v || !v.alive || v.wreck || v.stopped || (e.state === 'push' && !v.stuck)) { e.state = 'advance'; e.stateT = 1; e.pushJeep = null; break; }
        if (e.state === 'remount') v.seatWorld(e.pushSeat, _w);
        else v.pushSpot(e.pushSide, _w);
        heading = _v2.set(_w.x - e.pos.x, 0, _w.z - e.pos.z);
        const d = heading.length();
        if (e.state === 'remount') {
          if (d < 0.9) { v.remount(e); return; }
          heading.normalize(); moveSpeed = e.speed * limp;
          break;
        }
        if (d > 0.3 && !(e.pushAt && d < 0.7)) {
          e.pushAt = false;
          heading.normalize(); moveSpeed = Math.min(e.speed * limp, d * 3 + 0.6);
          break;
        }
        // In place: lean in and heave together with the others.
        e.pushAt = true;
        heading.set(Math.sin(v.heading), 0, Math.cos(v.heading));
        faceDir = _v.copy(heading);
        e.pos.x += (_w.x - e.pos.x) * Math.min(1, dt * 4); e.pos.z += (_w.z - e.pos.z) * Math.min(1, dt * 4);
        pose = 'push'; rate = 7;
        e.phase = v.heaveT * 2.4 + e.pushSide * 0.25;
        const peak = Math.sin(e.phase);
        if (peak > 0.95 && !e.heaved) {
          e.heaved = true;
          if (Math.random() < 0.6) this.enemyVoice(e, 'heave');
          if (this.weather.mud > 0.1 || waterLevel(e.pos.x, e.pos.z) > e.pos.y) {
            this.particles.mud(_w2.set(e.pos.x, e.pos.y + 0.08, e.pos.z), _w.set(-heading.x * 2.5, 1.4, -heading.z * 2.5), 4);
          }
        } else if (peak < 0.5) e.heaved = false;
        break;
      }
      case 'aim': case 'kneel': {
        pose = e.state;
        e.fireT -= dt;
        if (e.fireT <= 0) { this.enemyShoot(e, dist); e.fireT = e.weapon === 'smg' ? 1.4 + Math.random() : dist < 6 ? 0.9 : 1.3 + Math.random(); }
        if ((e.stateT <= 0 && dist >= (ranged ? 5.5 : 3)) || storming) { e.state = 'advance'; e.stateT = 2.5 + Math.random() * 3; }
        else if (e.stateT <= 0 && dist < 6.5 && this.closeAssault(e)) break;
        break;
      }
      case 'crouch': {
        pose = 'crouch';
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 1.5 + Math.random() * 2; }
        break;
      }
      case 'stagger': {
        // Knocked back a step by a hit to the body.
        pose = 'stagger'; rate = 16;
        moveSpeed = -1.2;
        if (e.stateT <= 0) { e.state = Math.random() < pe.aggression ? 'advance' : 'crouch'; e.stateT = 0.8 + Math.random(); }
        break;
      }
      case 'spin': {
        // Arm hit spins him round; he goes down on his back.
        pose = 'spin'; rate = 14;
        e.rig.root.rotation.y += e.spinDir * dt * 9 * Math.min(1, e.stateT * 2 + 0.3);
        if (e.stateT <= 0) { e.state = 'down'; e.stateT = (1.2 + Math.random() * 2) * (1.6 - pe.courage); this.enemySound(e, 'bodyDrop'); }
        break;
      }
      case 'down': {
        // Writhing on his back, then tries to get up. He might not manage it.
        pose = 'writhe'; rate = 8;
        e.phase += dt * 2.2;
        if (e.voiceT <= 0 && Math.random() < dt * 0.8) { e.voiceT = 1.5; this.enemyVoice(e, Math.random() < 0.5 ? 'pain' : 'dyingGroan', dist); }
        if (e.stateT <= 0) {
          const ok = Math.random() < 0.45 + pe.courage * 0.3 + pe.agility * 0.2 - e.getupFails * 0.2;
          if (ok) { e.state = 'getup'; e.stateT = 1.1 - pe.agility * 0.5; }
          else if (++e.getupFails >= 2) { e.crippled = true; e.wounded = true; e.state = 'fall'; e.stateT = 0.4; } // gives up, crawls
          else { e.stateT = 1 + Math.random() * 1.5; this.enemyVoice(e, 'pain'); }
        }
        break;
      }
      case 'fall': {
        // Dive forward onto the ground, sliding to a stop.
        pose = 'prone'; rate = 9;
        moveSpeed = e.speed * limp * Math.max(0, e.stateT / 0.5) * 0.9;
        if (e.stateT <= 0) {
          e.state = 'prone';
          this.enemySound(e, 'bodyDrop');
          e.stateT = e.crippled ? Infinity : e.stumble ? 0.7 + Math.random() * (1.4 - pe.courage) : (2 + Math.random() * 3.5) * (1.5 - pe.aggression);
          if (e.stumble) { e.stumble = false; e.fireT = 99; }
          e.fireT = 1 + Math.random() * 2;
        }
        break;
      }
      case 'prone': {
        rate = 8;
        if (e.proneFire > 0) {
          pose = 'proneAim'; e.proneFire -= dt;
          if (e.proneFire < 0.6 && !e.proneShot) { e.proneShot = true; this.enemyShoot(e, dist); }
        } else {
          pose = 'crawl';
          moveSpeed = (dist > 4 ? (e.crippled ? 0.35 : 0.5 + pe.agility * 0.4) : 0) * (e.rushing ? 1.6 : 1);
          // The crawl cycle keeps pace with the ground he covers (about 0.8 m a cycle); lying
          // still he stops crawling, and only shifts a little.
          e.phase += moveSpeed > 0 ? dt * (2 + moveSpeed * 5) : dt * 0.3;
          // One scrape per elbow pull (every half crawl cycle).
          const step = Math.floor(e.phase / Math.PI);
          if (moveSpeed > 0 && step !== e.crawlStep) { e.crawlStep = step; this.enemySound(e, 'crawl'); }
          e.fireT -= dt;
          if (ranged && e.fireT <= 0 && dist < 90) { e.proneFire = 1.4; e.proneShot = false; e.fireT = 2.5 + Math.random() * 2; }
        }
        if (e.stateT <= 0 && e.proneFire <= 0) { e.state = 'getup'; e.stateT = 0.9 - pe.agility * 0.4; }
        break;
      }
      case 'getup': {
        pose = 'crouch'; rate = 7;
        if (e.stateT <= 0) { e.state = 'advance'; e.stateT = 2 + Math.random() * 2; }
        break;
      }
      case 'flee': {
        // Running for it. Shot in the back counts the same.
        pose = 'run';
        moveSpeed = e.speed * limp * 1.1;
        heading = _v2.set(e.zig * 0.4, 0, -1).normalize();
        if (e.voiceT <= 0 && Math.random() < dt * 0.5) { e.voiceT = 2; this.enemyVoice(e, 'panic'); }
        if (e.pos.z < -118) { this.routEnemy(e); return; }
        if (e.stateT <= 0 && e.fear < 0.3 + pe.courage && !e.empty && !e.retreat) { e.state = 'crouch'; e.stateT = 1.2; } // regroups
        break;
      }
      case 'cqLob': {
        // A stick grenade lobbed over the sandbags into the pit.
        pose = 'throw'; faceDir = _v.set(T.x - e.pos.x, 0, T.z - e.pos.z);
        e.throwT += dt * 1.4;
        if (e.throwT >= 0.7 && !e.cqDone) { e.cqDone = true; e.nades--; this.lobIntoNest(e, e.target); }
        if (e.throwT >= 1) this.endClose(e, 'crouch', 1.4);
        break;
      }
      case 'cqClose': {
        // Up onto the sandbags and into the men behind them: bayonet, knife or a rifle fired
        // straight down into the pit.
        const st = e.target;
        if (st.overrun || (!st.isPlayer && !st.crew.alive) || e.inj.disarmed && e.cq !== 'knife' || e.stateT <= 0) { this.endClose(e, 'advance', 1); break; }
        const reach = e.cq === 'point' ? 2.7 : 1.9;
        // Stopped short by the sandbags (he's at them already): close enough.
        if (dist > reach && e.throwT === 0) e.cqStuck = dist < (e.cqLast ?? 99) - 0.02 ? 0 : (e.cqStuck || 0) + dt;
        e.cqLast = dist;
        if (dist > reach && e.throwT === 0 && e.cqStuck < 0.5) {
          pose = 'run'; moveSpeed = e.speed * limp * 1.15;
          heading = _v2.set(T.x - e.pos.x, 0, T.z - e.pos.z).normalize();
          break;
        }
        faceDir = _v.set(T.x - e.pos.x, 0, T.z - e.pos.z);
        if (e.cq === 'point') {
          pose = 'aimDown'; rate = 14;
          e.fireT -= dt;
          if (e.fireT <= 0) {
            this.pointBlank(e, st);
            e.fireT = e.weapon === 'smg' ? 0.45 + Math.random() * 0.3 : 1.0 + Math.random() * 0.5;
            if (++e.cqStep >= (e.weapon === 'smg' ? 5 : 3)) this.endClose(e, 'crouch', 1.2);
          }
          break;
        }
        // Stab: a slower wind-up at your own nest, so you see it coming and can get him first.
        pose = e.cq === 'knife' ? 'knife' : 'lunge'; rate = 18;
        if (e.cq === 'knife') e.rig.knife.visible = true;
        const was = e.throwT;
        e.throwT += dt / (st.isPlayer ? 1.25 : 0.95);
        if (was < 0.55 && e.throwT >= 0.55) this.closeStrike(e, st);
        if (e.throwT >= 1) { e.throwT = 0; if (++e.cqStep >= 3) this.endClose(e, 'crouch', 1); }
        break;
      }
      case 'wreck': {
        // Over the gun of an empty nest, smashing it with his rifle butt; then a grenade in the breech.
        const st = e.target;
        if (st.crew.alive || st.overrun) { st.wrecker = null; e.state = 'advance'; e.stateT = 1; break; }
        // Over the sandbags and into the pit first.
        if (dist > 1.25) {
          pose = 'run'; moveSpeed = Math.min(e.speed, 2.2) * limp;
          heading = _v2.set(T.x - e.pos.x, 0, T.z - e.pos.z).normalize();
          e.stateT += dt; // the work starts once he's at the gun
          break;
        }
        pose = 'smash'; rate = 12; faceDir = _v.set(T.x - e.pos.x, 0, T.z - e.pos.z);
        const ph = e.phase; e.phase += dt * 5.2;
        // A blow lands each time the butt comes down.
        if (Math.floor((ph + Math.PI / 2) / (Math.PI * 2)) !== Math.floor((e.phase + Math.PI / 2) / (Math.PI * 2))) this.gunBlow(st);
        if (e.stateT <= 0) { this.wreckGun(st); st.wrecker = null; e.state = 'advance'; e.stateT = 2; }
        break;
      }
      case 'throw': {
        pose = 'throw';
        e.throwT += dt * 1.6;
        if (e.throwT >= 0.7 && !e.thrown) { e.thrown = true; this.throwGrenade(e); }
        if (e.throwT >= 1) { e.state = 'advance'; e.stateT = 3; e.lane += (Math.random() - 0.5) * 30; }
        break;
      }
      case 'medicRun': {
        // Sprint to the wounded man.
        const pt = e.patient;
        if (!pt || !pt.alive || (pt.medic && pt.medic !== e)) { e.state = 'medicLeave'; break; }
        heading = _v2.set(pt.pos.x - e.pos.x, 0, pt.pos.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        moveSpeed = d > 0.9 ? e.speed * limp : 0;
        if (d < 1.0) {
          e.state = 'medicTreat'; e.stateT = 1.6 + Math.random() * 1.4;
          pt.state = 'dragged'; pt.bleed = 0; pt.medic = e;
          this.enemySound(e, 'bodyDrop');
        }
        break;
      }
      case 'medicTreat': {
        // Kneels over him: dressing the wound before moving him.
        pose = 'treat'; rate = 8; e.phase += dt * 5;
        const pt = e.patient;
        if (!pt || !pt.alive) { e.state = 'medicLeave'; break; }
        faceDir = _v2.set(pt.pos.x - e.pos.x, 0, pt.pos.z - e.pos.z);
        if (e.stateT <= 0) { e.state = 'medicDrag'; e.dragDir = Math.atan2(faceDir.x, faceDir.z); }
        break;
      }
      case 'medicDrag': {
        // Walks backwards toward his own lines, hauling the wounded man by the collar.
        pose = 'drag'; rate = 9;
        const pt = e.patient;
        if (!pt || !pt.alive) { e.state = 'medicLeave'; break; }
        moveSpeed = 1.25 * limp;
        heading = _v2.set(-Math.sin(e.dragDir) * 0.15, 0, -1).normalize();
        faceDir = _v.set(Math.sin(e.dragDir), 0, Math.cos(e.dragDir));
        e.dragDir += (0 - e.dragDir) * dt * 0.6; // straighten out to face the front
        e.phase += dt * 4.5;
        e.stepT -= dt;
        if (e.stepT <= 0) { e.stepT = 0.7; this.enemySound(e, 'crawl'); }
        if (e.pos.z < -116) { this.evacuate(e); return; }
        break;
      }
      case 'mortarRun': {
        heading = _v2.set(e.post.x - e.pos.x, 0, e.post.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        moveSpeed = d > 0.4 ? e.speed * limp * 1.05 : 0;
        if (d < 0.5) { e.state = 'mortarCrew'; this.enemySound(e, 'bodyDrop'); }
        break;
      }
      case 'mortarCrew': {
        if (e.team.pose) {
          // Sniper hide or gun pit: the team decides what each man is doing.
          pose = e.team.pose(e, dt); rate = 8;
          const f = e.team.facing(e);
          faceDir = _v.set(f.x - e.pos.x, 0, f.z - e.pos.z);
          break;
        }
        // Gunner kneels at the sight, the loader drops the rounds down the tube.
        e.loadT -= dt;
        pose = e.loadT > 0 ? 'crouch' : e.teamRole === 'gunner' ? 'kneel' : 'treat'; rate = 8;
        e.phase += dt * 2;
        faceDir = _v.set(e.team.target.pos.x - e.pos.x, 0, e.team.target.pos.z - e.pos.z);
        break;
      }
      case 'sap': {
        // An engineer making for the objective with his charge (or a man slipping through a pass).
        const wp = this.objective.active ? this.objective.waypoint(e) : null;
        if (!wp) { e.sapper = false; e.state = 'advance'; break; }
        heading = _v2.set(wp.x - e.pos.x, 0, wp.z - e.pos.z);
        const d = heading.length(); heading.normalize();
        pose = 'run'; moveSpeed = e.speed * limp * (e.rushing ? 1.2 : 1.05);
        if (wp === e.sapPoint?.pos && d < (e.sapPoint.kind === 'gate' ? 3 : 1.3)) {
          if (e.sapPoint.kind === 'gate') { this.objective.escape(e); return; }
          // Somebody's charge is already burning on it: on to the next part.
          if (this.objective.taken(e.sapPoint)) { e.sapPoint = null; break; }
          e.state = 'plant'; e.stateT = 4 + Math.random() * 1.5;
        }
        break;
      }
      case 'plant': {
        // Kneeling at it, setting the charge and lighting the fuse.
        pose = 'treat'; rate = 8; e.phase += dt * 5;
        if (e.sapPoint) faceDir = _v.set(e.sapPoint.pos.x - e.pos.x, 0, e.sapPoint.pos.z - e.pos.z);
        if (e.stateT <= 0) {
          this.objective.plant(e); e.sapDone = true;
          if (e.rig.satchel) e.rig.satchel.visible = false;
          e.state = 'flee'; e.stateT = 5 + Math.random() * 4;
        }
        break;
      }
      case 'medicLeave': {
        pose = 'run'; moveSpeed = e.speed * limp;
        heading = _v2.set(0, 0, -1);
        if (e.pos.z < -116) { e.alive = false; this.scene.remove(e.rig.root); return; }
        break;
      }
      case 'flame': {
        pose = 'flame';
        // Walk in closer between bursts.
        moveSpeed = !e.flameOn && dist > 8 ? e.speed * limp * 0.5 : 0;
        if (!e.flameOn) pose = moveSpeed ? 'run' : 'flame';
        e.flameT -= dt;
        if (e.flameT <= 0) { e.flameOn = !e.flameOn; e.flameT = e.flameOn ? 2.2 + Math.random() : 1.2 + Math.random(); }
        if (e.flameOn && dist < e.flameRange + 3) this.sprayFlame(e, dist, dt);
        // Tanks dry: nothing left to burn with, so he heads back for more.
        if (e.fuel <= 0) { e.flameOn = false; e.empty = true; e.state = 'flee'; e.stateT = Infinity; break; }
        if (dist > e.flameRange + 4 || e.inj.disarmed) e.state = 'advance';
        break;
      }
    }
    if (e.rig.pilot) e.rig.pilot.scale.setScalar(0.7 + Math.random() * 0.6);

    // Movement: head toward the nest along a personal lane, zig-zagging (agile men more).
    e.zigT -= dt;
    if (e.zigT <= 0) {
      const zk = pe.gait === 'weave' ? 2.1 : pe.gait === 'straight' ? 0.2 : 1;
      e.zig = (Math.random() - 0.5) * (0.6 + pe.agility * 1.4) * zk;
      e.zigT = pe.gait === 'weave' ? 0.35 + Math.random() * 0.6 : 0.8 + Math.random() * 2;
    }
    let tgt;
    if (heading) tgt = heading;
    else {
      const laneX = e.target.pos.x + e.lane * THREE.MathUtils.clamp((e.target.pos.z - e.pos.z - 6) / 120, 0, 1);
      tgt = _v2.set(laneX - e.pos.x, 0, e.target.pos.z - 3 - e.pos.z);
      // Flanking along our line after a nest falls: go straight at the next one.
      if (Math.abs(e.pos.z - e.target.pos.z) < 8 || storming) tgt.set(T.x - e.pos.x, 0, T.z - e.pos.z);
      // Paratroopers come from behind our line: at the nest's flank and rear, not round its front.
      if (e.landed && e.pos.z > e.target.pos.z - 1) tgt.set(T.x + e.paraSide * 5 - e.pos.x, 0, T.z + 3 - e.pos.z);
      // Across a canal with a bridge most rush the bridge rather than swim: make for its far
      // end, then straight over.
      const B = MAP.bridge;
      if (B && e.useBridge && e.pos.z < B.z + B.len) {
        if (e.pos.z < B.z - B.len - 1) tgt.set(B.x + e.bridgeLane - e.pos.x, 0, B.z - B.len - 0.5 - e.pos.z);
        else tgt.set((B.x + e.bridgeLane - e.pos.x) * 0.6, 0, 1);
      }
      tgt.normalize();
      if ((pose === 'run' || pose === 'creep') && !(e.useBridge && MAP.bridge && Math.abs(e.pos.z - MAP.bridge.z) < MAP.bridge.len + 1)) { tgt.x += e.zig * 0.5; tgt.normalize(); }
    }
    // Slow down on uphill slopes.
    const ahead = heightAt(e.pos.x + tgt.x, e.pos.z + tgt.z) - heightAt(e.pos.x, e.pos.z);
    let slope = THREE.MathUtils.clamp(1 - ahead * 0.8, 0.55 - this.weather.mud * 0.2, 1.15);
    // Wading a stream, or slogging through mud after rain.
    const depth = waterLevel(e.pos.x, e.pos.z) - e.pos.y, mud = this.weather.mud;
    if (depth > 0) {
      slope *= Math.max(0.35, 1 - depth * 0.9);
      if (moveSpeed > 0.5 && (e.wadeT = (e.wadeT || 0) - dt) <= 0) {
        e.wadeT = 0.35 + Math.random() * 0.2;
        this.particles.splash(_w.set(e.pos.x, e.pos.y + depth, e.pos.z), 0.5);
        const pd = e.pos.distanceTo(this.playerPos);
        if (pd < 70) this.audio.wade(pd, this.panOf(e.pos));
      }
      // Nobody lies down in the water.
      if (depth > 0.3 && (e.state === 'prone' || e.state === 'fall') && !e.crippled) { e.state = 'getup'; e.stateT = 0.5; }
    } else if (mud > 0.05) {
      slope *= 1 - mud * 0.38;
      // Boots slide out from under running men; the clumsy ones go down in the mud.
      if (e.state === 'advance' && e.jumpT <= 0 && moveSpeed > 1 && Math.random() < dt * mud * mud * 0.11 * (1.4 - pe.agility)) {
        e.state = 'fall'; e.stateT = 0.4; e.stumble = true;
        this.particles.mud(_w.set(e.pos.x, e.pos.y + 0.1, e.pos.z), _w2.set(tgt.x * 2, 1.5, tgt.z * 2), 8);
        if (Math.random() < 0.4) this.enemyVoice(e, 'pain');
      }
      if (moveSpeed > 1 && Math.random() < dt * mud * 3) this.particles.mud(_w.set(e.pos.x, e.pos.y + 0.05, e.pos.z), _w2.set(-tgt.x, 1, -tgt.z), 1);
    }
    if (moveSpeed < 0) {
      // Backward stagger: away from the player, keep facing him.
      e.vel.set(-toP.x * -moveSpeed, 0, -toP.z * -moveSpeed);
    } else e.vel.set(tgt.x * moveSpeed * slope, 0, tgt.z * moveSpeed * slope);
    if (dist < (storming ? 1 : 3) && moveSpeed > 0 && !heading) e.vel.set(0, 0, 0);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    const ph0 = e.phase;
    if (pose === 'run' || pose === 'jump' || pose === 'creep') e.phase += dt * moveSpeed * 2.4 / pe.size * (pe.cadence || 1) * (pose === 'creep' ? 1.5 : 1) * (limp < 1 ? 1.4 : 1);
    // A footfall each half stride, heard close in.
    if (pose !== 'jump' && !this.over && Math.floor(e.phase / Math.PI) !== Math.floor(ph0 / Math.PI)) {
      const fd = e.pos.distanceTo(this.playerPos);
      if (fd < 20) this.audio.footstep(fd, this.panOf(e.pos), pose === 'creep');
    }
    const jumpY = e.jumpT > 0 ? Math.sin(Math.PI * (1 - e.jumpT / JUMP_TIME)) * (0.5 + pe.agility * 0.35) : 0;
    if (e.jumpT > 0) e.vel.y = Math.cos(Math.PI * (1 - e.jumpT / JUMP_TIME)) * 3.7;

    // Face movement while moving, the player otherwise (spinning drives its own rotation).
    if (e.state !== 'spin') {
      const face = faceDir ? Math.atan2(faceDir.x, faceDir.z) : moveSpeed > 0.2 ? Math.atan2(e.vel.x, e.vel.z) : Math.atan2(toP.x, toP.z);
      let dy = face - e.rig.root.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.rig.root.rotation.y += dy * Math.min(1, dt * (e.state === 'down' ? 1 : 8));
    }
    e.rig.root.position.set(e.pos.x, e.pos.y + jumpY, e.pos.z);
    animateSoldier(e.rig, pose, e.phase, Math.min(1, dt * rate), e.throwT, e.inj);
    e.prone = pose === 'prone' || pose === 'crawl' || pose === 'proneAim' || pose === 'writhe';
  }

  /** Soldier riding in a jeep: carried along in his seat. */
  updateRider(e, dt) {
    const v = e.vehicle;
    if (!v || !v.alive) { e.state = 'advance'; e.vehicle = null; return; }
    v.seatWorld(e.seat, e.pos);
    e.vel.copy(v.vel);
    e.rig.root.position.copy(e.pos);
    e.rig.root.rotation.y = v.heading + (e.seat.role === 'gunner' ? v.mg.rotation.y : 0);
    e.suppress = Math.max(0, e.suppress - dt);
    e.voiceT -= dt;
    if (e.bleed > 0) {
      e.hp -= e.bleed * dt;
      if (e.hp <= 0) { this.killEnemy(e, { part: 'torso', point: e.pos, dir: _v2.set(0, -1, 0), impulse: 4, cause: 'bleed' }); return; }
    }
    animateSoldier(e.rig, e.seat.pose, this.time * 3, Math.min(1, dt * 10), 0, e.inj);
    e.prone = false;
  }

  /** Wounded man being treated or dragged off by a medic. */
  updateDragged(e, dt) {
    const m = e.medic;
    e.voiceT -= dt;
    if (!m || !m.alive) { e.state = 'down'; e.stateT = 2; e.medic = null; e.crippled = true; return; }
    if (m.state === 'medicDrag') {
      // On his back, head toward the medic, heels furrowing the dirt.
      const a = m.rig.root.rotation.y;
      e.pos.set(m.pos.x + Math.sin(a) * 1.25, 0, m.pos.z + Math.cos(a) * 1.25);
      e.pos.y = heightAt(e.pos.x, e.pos.z);
      e.rig.root.rotation.y = a;
      e.vel.copy(m.vel);
      if (Math.random() < dt * 3) this.particles.debris.spawn(e.pos, { x: (Math.random() - 0.5), y: 0.8, z: (Math.random() - 0.5) }, 0.04, 0x4a3d2a, 0.6);
    } else { e.vel.set(0, 0, 0); e.pos.y = heightAt(e.pos.x, e.pos.z); }
    e.phase += dt * 1.5;
    if (e.voiceT <= 0 && Math.random() < dt * 0.4) { e.voiceT = 2.5; this.enemyVoice(e, Math.random() < 0.6 ? 'dyingGroan' : 'pain'); }
    e.rig.root.position.copy(e.pos);
    animateSoldier(e.rig, 'writhe', e.phase, Math.min(1, dt * 6), 0, e.inj);
    e.prone = true;
  }

  /** Non-lethal hit: what the wound does depends on where it lands and who he is. */
  woundEnemy(e, part, dir) {
    const pe = e.pers;
    e.fear += 0.35 + (1 - pe.courage) * 0.4;
    e.bleed += 0.6;
    if (e.voiceT <= 0.6) { e.voiceT = 0.7; this.enemyVoice(e, 'pain'); }
    if (part === 'head' || part === 'satchel') return;
    if (e.state === 'ride' || e.state === 'dragged') return; // wedged in his seat / already on his back
    if (e.isMedic && e.patient && e.patient.medic === e) {
      // A wounded medic drops his man.
      if (e.patient.state === 'dragged') { e.patient.state = 'down'; e.patient.stateT = 3; e.patient.crippled = true; }
      e.patient.medic = null; e.patient = null; e.state = 'medicLeave';
    }
    if (/^(thigh|shin)/.test(part)) {
      const side = part.endsWith('L') ? 'legL' : 'legR';
      e.inj[side] = (e.inj[side] || 0) + 1;
      const legs = (e.inj.legL ? 1 : 0) + (e.inj.legR ? 1 : 0);
      // Both legs, a second hit or a soft soldier: he can't walk any more and crawls.
      if (legs >= 2 || e.inj[side] >= 2 || Math.random() < 0.3 + (1 - pe.courage) * 0.25) {
        e.crippled = true; e.wounded = true;
      }
      if (e.prone) return;
      e.state = 'fall'; e.stateT = e.crippled ? 0.45 : 0.3; e.jumpT = 0;
      e.stumble = !e.crippled; // not crippled: back up quickly, then limps on
      return;
    }
    if (/Arm/.test(part)) {
      const side = part.endsWith('L') ? 'armL' : 'armR';
      e.inj[side] = (e.inj[side] || 0) + 1;
      // Lose the weapon if both arms are hit, or often when the trigger arm is.
      if (!e.inj.disarmed && !e.rig.rifleDropped && ((e.inj.armL && e.inj.armR) || (side === 'armR' && Math.random() < 0.5))) {
        e.inj.disarmed = true;
        this.looseWeapons.push(new LooseWeapon(e.rig, this.world, this.scene, this.bodyMat, e.vel));
        if (pe.courage < 0.6 && !e.crippled) e.fear += 1; // unarmed and scared: likely to run
      }
      if (e.prone) return;
      // Spun round by the impact, toward the side that was hit.
      const right = new THREE.Vector3(Math.cos(e.rig.root.rotation.y), 0, -Math.sin(e.rig.root.rotation.y));
      e.spinDir = (side === 'armL' ? 1 : -1) * (Math.sign(dir.dot(right)) || 1);
      e.state = 'spin'; e.stateT = 0.35 + Math.random() * 0.25; e.jumpT = 0;
      return;
    }
    // Torso: knocked back a step, unless he's already down.
    if (!e.prone && e.state !== 'spin') { e.state = 'stagger'; e.stateT = 0.35 + (1 - pe.size) * 0.5; e.jumpT = 0; }
  }

  /** A fleeing soldier escaped off the field. */
  routEnemy(e) {
    e.alive = false;
    this.scene.remove(e.rig.root);
    this.score += 50;
    this.hud.popup('ENEMY ROUTED');
  }

  startJump(e) {
    e.jumpT = JUMP_TIME;
    this.enemySound(e, 'jump');
  }

  enemyPan(e) { return this.panOf(e.pos); }

  /** Positional enemy movement sound: quiet with distance, panned relative to where the gun points. */
  enemySound(e, kind) {
    const dist = e.pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 45, 0, 1), 1.5);
    if (v < 0.03 || this.over) return;
    const pan = this.enemyPan(e);
    if (kind === 'crawl') this.audio.crawl(v, pan, e.wounded);
    else this.audio[kind](v, pan);
  }

  /** Voices carry further than footsteps. Pitch comes from the soldier's personality. */
  enemyVoice(e, kind) {
    const dist = e.pos.distanceTo(this.playerPos);
    const v = Math.pow(THREE.MathUtils.clamp(1 - dist / 110, 0, 1), 1.2);
    if (v < 0.03) return;
    // Pain and death: always a recorded yell once they've loaded (if another man is already
    // yelling, this one goes unheard rather than falling back to the synthesized cry).
    // The cries cut for it come first (pain, death, a head shot); now and then one of the
    // yells instead, for variety. A man doesn't cry over himself.
    const cry = { pain: 'enemy_pain', deathScream: 'enemy_death', headshot: 'enemy_headshot', hitGrunt: 'enemy_hit' }[kind];
    if (cry && this.audio.hasFx(cry) && (kind === 'headshot' || kind === 'hitGrunt' || !this.audio.samples.yell || Math.random() < 0.75)) {
      if ((kind === 'pain' || kind === 'hitGrunt') && this.time < (e.cryEnd || 0)) return;
      if (this.audio.manCry(cry, v, this.enemyPan(e), e.pers.voice, dist)) { e.cryEnd = this.time + 1.4; return; }
      if (kind === 'headshot' || kind === 'hitGrunt') return;
    }
    if (kind === 'headshot') { if (Math.random() < 0.5) this.audio.gasp(v, this.enemyPan(e), e.pers.voice, dist); return; }
    if ((kind === 'pain' || kind === 'deathScream') && this.audio.samples.yell) { this.audio.yell(v, this.enemyPan(e), e.pers.voice, dist); return; }
    // The attackers' recorded cry in their own language, where there is one; else synthesized.
    if (kind === 'battleCry' && this.audio.hasCry(LOOK.foe, 'charge')) { this.audio.cry(LOOK.foe, 'charge', v, this.enemyPan(e), e.pers.voice, dist); return; }
    // The recorded ones by the cue sheet: a burning man screams once; a wounded man down
    // groans every five to ten seconds.
    if (kind === 'burnScream' && this.audio.hasFx('soldier_burning')) { if (e.burnCried) return; e.burnCried = true; }
    if (kind === 'dyingGroan' && this.audio.hasFx('soldier_wounded')) { if (this.time < (e.groanAt || 0)) return; e.groanAt = this.time + 5 + Math.random() * 5; }
    this.audio[kind](v, this.enemyPan(e), e.pers.voice, dist);
  }

  sprayFlame(e, dist, dt) {
    // About ten seconds of fire in his tanks.
    e.fuel = Math.max(0, e.fuel - dt / 10);
    const st = e.target, T = st.aimPos;
    e.rig.muzzle.getWorldPosition(_v2);
    // Aim at the parapet on the side facing him (short of the gunner's face).
    const ax = e.pos.x - T.x, az = e.pos.z - T.z, al = Math.hypot(ax, az) || 1;
    const target = _v.set(T.x + ax / al * 2.3 + (Math.random() - 0.5) * 2, T.y - 0.45 + Math.random() * 0.4, T.z + az / al * 2.3);
    e.flameAcc += dt * 55;
    while (e.flameAcc >= 1) { e.flameAcc--; this.particles.flameJet(_v2, target); }
    e.flameSnd -= dt;
    if (e.flameSnd <= 0) { e.flameSnd = 0.14; this.audio.flame(e.pos.distanceTo(this.playerPos), this.panOf(e.pos)); }
    if (st.isPlayer) { this.flameGlow = Math.max(this.flameGlow, 1 - dist / 25); if (dist < 14) this.ourPanic(this.playerPos); }
    else if (dist < 12 && Math.random() < dt * 0.5) this.ourPanic(st.pos);
    if (dist < e.flameRange + 1) {
      e.burnAcc += dt * 20 * THREE.MathUtils.clamp(1.3 - dist / 18, 0.3, 1);
      if (e.burnAcc >= 4) { e.burnAcc -= 4; this.hitStation(st, 4, true, e.pos); }
      // Flames catch on the parapet.
      if (Math.random() < dt * 0.8) {
        const a = Math.atan2(ax, az) + (Math.random() - 0.5) * 1.6;
        this.addFire(new THREE.Vector3(st.pos.x + Math.sin(a) * 1.8, st.ground + 0.3, st.pos.z + Math.cos(a) * 1.8), 3 + Math.random() * 3, 0.6);
      }
    }
  }

  /** A flamethrower man's fuel tanks burst. The fuel goes up like a bomb, the fuller the
   *  bigger; he lives through it for a few seconds, a running torch. */
  ruptureFlamer(e) {
    const full = e.fuel;
    e.fuel = 0; e.flameOn = false;
    // The tanks are on his back: the blast is just behind him.
    const back = e.rig.root.rotation.y;
    const c = new THREE.Vector3(e.pos.x - Math.sin(back) * 0.4, e.pos.y + 1.1, e.pos.z - Math.cos(back) * 0.4);
    this.explode(c, 3.2 + full * 3, 6 + full * 5, null, true, false, e);
    // A ball of burning fuel rolling up off him.
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      this.particles.flame.spawn(c, { x: Math.cos(a) * sp, y: 4 + Math.random() * 6, z: Math.sin(a) * sp }, 0.35 + Math.random() * 0.35, Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 0.8 + Math.random() * 0.6);
    }
    if (e.alive) this.setAlight(e);
  }

  /** A man catches fire: he runs blind, screaming, until he falls. */
  setAlight(e) {
    if (!e.alive || e.state === 'torch' || e.vehicle || e.state === 'ride' || e.state === 'dragged') return;
    if (e.weapon === 'flamer' && e.fuel > 0.04) { this.ruptureFlamer(e); return; }   // his own tanks go up too
    e.state = 'torch'; e.torchT = 2.8 + Math.random() * 3.5; e.voiceT = 0;
    e.torchDir = e.rig.root.rotation.y + (Math.random() - 0.5) * 2.5;
    e.medic = null; e.flameOn = false;
    if (e.seat) e.seat.e = null;
    this.addFire(new THREE.Vector3(), e.torchT + 0.4, 0.55, 'fire', e.rig.root);
    this.enemyVoice(e, 'burnScream');
  }

  updateTorch(e, dt) {
    e.torchT -= dt; e.voiceT -= dt;
    const pe = e.pers;
    // Blind, veering, flailing: he runs nowhere in particular, slowing as he burns out.
    e.torchDir += (Math.random() - 0.5) * dt * 8 + Math.sin(this.time * 2.7 + e.phase * 0.1) * dt * 2;
    const sp = e.speed * 1.15 * Math.min(1, 0.35 + e.torchT * 0.35);
    e.vel.set(Math.sin(e.torchDir) * sp, 0, Math.cos(e.torchDir) * sp);
    e.pos.addScaledVector(e.vel, dt);
    e.pos.y = heightAt(e.pos.x, e.pos.z);
    e.phase += dt * sp * 2.4 / pe.size;
    let dy = e.torchDir - e.rig.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    e.rig.root.rotation.y += dy * Math.min(1, dt * 10);
    e.rig.root.position.copy(e.pos);
    // Beating at the flames now and then.
    const flail = (e.torchT % 1.4) < 0.4;
    animateSoldier(e.rig, flail ? 'spin' : 'run', e.phase, Math.min(1, dt * 12), 0, e.inj);
    e.prone = false;
    // Flames all over him, dripping fuel behind.
    e.torchAcc += dt * 45;
    while (e.torchAcc >= 1) {
      e.torchAcc--;
      _v2.set(e.pos.x + (Math.random() - 0.5) * 0.45, e.pos.y + 0.2 + Math.random() * 1.6, e.pos.z + (Math.random() - 0.5) * 0.45);
      this.particles.flame.spawn(_v2, { x: -e.vel.x * 0.3 + (Math.random() - 0.5), y: 2 + Math.random() * 2.5, z: -e.vel.z * 0.3 + (Math.random() - 0.5) },
        0.12 + Math.random() * 0.14, Math.random() < 0.4 ? 0xffc050 : 0xff7a2a, 0.35 + Math.random() * 0.35);
    }
    if (Math.random() < dt * 6) this.particles.smoke.spawn(_v2.set(e.pos.x, e.pos.y + 1.9, e.pos.z), { x: -e.vel.x * 0.2, y: 1.5, z: -e.vel.z * 0.2 }, 0.3, 0x2a2624, 1.6);
    if (Math.random() < dt * 0.7) this.addFire(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), 2.5 + Math.random() * 2.5, 0.3);
    if (e.voiceT <= 0) { e.voiceT = 0.8 + Math.random() * 0.7; this.enemyVoice(e, 'burnScream'); }
    // Anyone he blunders into may catch.
    for (const o of this.enemies) {
      if (o === e || !o.alive || o.state === 'torch' || o.team) continue;
      if (Math.abs(o.pos.x - e.pos.x) < 1.3 && Math.abs(o.pos.z - e.pos.z) < 1.3 && Math.random() < dt * 1.2) this.setAlight(o);
    }
    if (e.torchT <= 0) {
      // Down at last, still burning.
      this.killEnemy(e, { part: 'torso', point: _v2.set(e.pos.x, e.pos.y + 1, e.pos.z).clone(), dir: _v.set(Math.sin(e.torchDir), -0.3, Math.cos(e.torchDir)), impulse: 22 * pe.size, cause: 'burn', burning: true });
      this.enemySound(e, 'bodyDrop');
      this.score += 50;
    }
  }

  enemyShoot(e, dist, burst = 0) {
    if (e.inj.disarmed) {
      // No weapon: fists and boots, only at the sandbags.
      if (dist < 4 && Math.random() < 0.6) this.hitStation(e.target, 5 + Math.round(Math.random() * 5), false, e.pos);
      return;
    }
    if (e.weapon === 'smg' && burst === 0) {
      // Short bursts; only dangerous up close.
      const n = 3 + ((Math.random() * 3) | 0);
      for (let i = 1; i < n; i++) setTimeout(() => { if (e.alive && !this.over) this.enemyShoot(e, dist, i); }, i * 90);
    }
    e.rig.muzzle.getWorldPosition(_v2);
    this.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.12, 0xffd27a, 0.06);
    this.particles.smoke.spawn(_v2, { x: 0, y: 0.4, z: 0 }, 0.15, 0x9a9a92, 0.8);
    if (e.weapon === 'smg') this.audio.smg(e.pos.distanceTo(this.playerPos), this.panOf(e.pos));
    else this.audio.rifle(e.pos.distanceTo(this.playerPos), this.panOf(e.pos));
    // A man running across open ground behind our line is a tempting target.
    if (burst === 0) e.runTarget = this.pickRunner(e);
    if (e.runTarget && e.runTarget.alive) { this.shootRunner(e, e.runTarget); return; }
    const st = e.target;
    let p = 0.1 * (this.diff ? this.diff.aim : 1) * THREE.MathUtils.clamp(1.2 - dist / 120, 0.15, 1.2);
    if (dist < 8) p = 0.65;
    if (e.weapon === 'smg') p *= THREE.MathUtils.clamp(1.4 - dist / 45, 0.08, 1) * 0.5;
    if (e.state === 'kneel' || e.prone) p *= 1.15;
    if (e.suppress > 1) p *= 0.4;
    p *= e.pers.accuracy * (e.inj.armL ? 0.6 : 1) * (e.inj.armR ? 0.45 : 1) * (e.fear > 0.6 ? 0.6 : 1);
    p *= 0.45 + 0.55 * this.weather.visibility; // darkness, fog and rain spoil everyone's aim
    if (e.dazzleUntil > this.time) p *= 0.5;      // held in a searchlight's glare
    p *= 0.75 + (1 - st.cover) * 0.7;              // a broken parapet exposes the crew
    p *= 1 - 0.85 * this.smokeBetween(_v3.set(e.pos.x, e.pos.y + 1.3, e.pos.z), st.aimPos); // firing blind into smoke
    const willHit = Math.random() < p;
    if (Math.random() < (e.weapon === 'smg' ? 0.3 : 0.22)) this.incomingTracer(_v2, st, willHit);
    const delay = dist / 700;
    const shotFrom = e.pos.clone();
    setTimeout(() => {
      if (this.over) return;
      if (willHit) this.hitStation(st, 6 + Math.round(Math.random() * 6), false, shotFrom);
      else if (Math.random() < 0.5) this.bagHit(st, 1 + (Math.random() < 0.3 ? 1 : 0), e.pos);
      else {
        if (st.isPlayer && Math.random() < 0.35) this.audio.whiz();
        // Bullet kicks dirt off the parapet.
        const a = Math.atan2(e.pos.x - st.pos.x, e.pos.z - st.pos.z) + (Math.random() - 0.5) * 2;
        _v3.set(st.pos.x + Math.sin(a) * 1.6, st.ground + 0.7 + Math.random() * 0.3, st.pos.z + Math.cos(a) * 1.6);
        this.particles.dirt(_v3.clone());
        if (st.isPlayer) { if (Math.random() < 0.15) this.audio.ricochet(3, this.panOf(_v3)); else this.audio.impact(1.6, this.panOf(_v3)); }
      }
    }, delay * 1000);
  }

  /** Maybe pick a replacement on his way up as this rifleman's target. */
  pickRunner(e) {
    if (e.suppress > 1.2) return null; // pinned down by covering fire
    let best = null, bd = e.weapon === 'smg' ? 45 : 130;
    for (const r of this.runners) {
      if (!r.alive) continue;
      const d = r.pos.distanceTo(e.pos);
      if (d < bd) { bd = d; best = r; }
    }
    if (best) {
      // Their own nest's crew is still shooting back: they usually keep their heads on that.
      const chance = e.target.crew.alive && !e.target.overrun ? 0.3 : 0.75;
      if (Math.random() < chance * (0.5 + e.pers.aggression * 0.5)) return best;
    }
    // Our riflemen along the line: the ones whose muzzle flashes give them away draw fire.
    let rb = null, rs = 0;
    const reach = e.weapon === 'smg' ? 40 : 110;
    for (const r of this.squad) {
      if (!r.alive || r.state === 'move' && r.pos.z > 10) continue;
      const d = r.pos.distanceTo(e.pos);
      if (d > reach) continue;
      const s = (1 - d / reach) * r.exposure * (r.flashT > 0 ? 2 : 1) * (Math.random() + 0.3);
      if (s > rs) { rs = s; rb = r; }
    }
    return rb && Math.random() < 0.3 + rs * 0.4 ? rb : null;
  }

  shootRunner(e, r) {
    const d = r.pos.distanceTo(e.pos);
    let p = 0.14 * (this.diff ? this.diff.aim : 1) * THREE.MathUtils.clamp(1.2 - d / 120, 0.15, 1.1);
    if (e.weapon === 'smg') p *= THREE.MathUtils.clamp(1.4 - d / 45, 0.08, 1) * 0.5;
    if (e.state === 'kneel' || e.prone) p *= 1.15;
    if (e.suppress > 1) p *= 0.4;
    p *= e.pers.accuracy * (e.inj.armL ? 0.6 : 1) * (e.inj.armR ? 0.45 : 1) * (e.fear > 0.6 ? 0.6 : 1);
    p *= 0.45 + 0.55 * this.weather.visibility;
    p *= r.exposure !== undefined ? r.exposure : r.duckT > 0 ? 0.3 : 0.75; // flat on the ground, or a moving target
    p *= 1 - 0.85 * this.smokeBetween(_v3.set(e.pos.x, e.pos.y + 1.3, e.pos.z), _w.set(r.pos.x, r.pos.y + 1, r.pos.z));
    const willHit = Math.random() < p;
    const aim = { aimPos: new THREE.Vector3(r.pos.x, r.pos.y + (r.posture === 'prone' && r.state === 'fire' ? 0.35 : 1.1), r.pos.z) };
    if (Math.random() < (e.weapon === 'smg' ? 0.3 : 0.22)) this.incomingTracer(_v2, aim, willHit);
    const from = e.pos.clone();
    setTimeout(() => {
      if (this.over || !r.alive) return;
      if (willHit) r.shot(from); else r.nearMiss();
    }, d / 700 * 1000);
  }

  /** An attacker at the sandbags (`e.target` with someone alive in it) picks how he goes in:
   *  a grenade over the top, the bayonet, a knife, or his rifle fired down into the pit. Two
   *  at most at one nest at a time; the rest keep shooting from close by. True if he started. */
  closeAssault(e) {
    const st = e.target;
    if (!st || st.overrun || e.isMedic || e.team || e.sapper || e.vehicle || (!st.isPlayer && !st.crew.alive)) return false;
    if (this.time < e.cqT || e.weapon === 'flamer') return false;
    let n = 0;
    for (const o of this.enemies) if (o !== e && o.alive && o.cq && o.target === st) n++;
    if (n >= 2) { e.cqT = this.time + 2; return false; }
    let act;
    const armed = !e.inj.disarmed && e.weapon !== 'none' && !e.rig.rifleDropped;
    if (e.nades > 0 && !e.inj.armR) act = 'lob';
    else if (!armed) act = e.inj.armR ? null : 'knife';
    else if (e.weapon === 'smg') act = Math.random() < 0.8 ? 'point' : 'knife';
    else if (e.rig.bayonet) act = Math.random() < 0.75 ? 'stab' : 'point';
    else act = Math.random() < (e.officer ? 0.6 : 0.4) ? 'knife' : 'point';
    if (!act) return false;
    e.cq = act; e.state = act === 'lob' ? 'cqLob' : 'cqClose';
    e.stateT = 9; e.cqStep = 0; e.throwT = 0; e.cqDone = false; e.fireT = 0.3 + Math.random() * 0.3; e.cqStuck = 0; e.cqLast = null;
    if (act !== 'lob' && Math.random() < 0.6) this.enemyVoice(e, 'battleCry');
    return true;
  }

  /** Done at the sandbags for now: back to `state` for `t` s, and not again for a few seconds. */
  endClose(e, state, t) {
    e.cq = null; e.state = state; e.stateT = t; e.throwT = 0; e.cqT = this.time + 2.5 + Math.random() * 2;
    if (e.rig.knife) e.rig.knife.visible = false;
  }

  /** The bayonet or the knife going in: a man at the gun, or you. */
  closeStrike(e, st) {
    const pd = e.pos.distanceTo(this.playerPos);
    if (Math.random() < 0.5) this.enemyVoice(e, 'heave', pd);
    // Most blows land; some are knocked aside or miss in the scramble.
    if (Math.random() > (st.isPlayer ? 0.7 : 0.78)) { this.audio.sandbag(pd, this.panOf(e.pos)); return; }
    _v2.set(st.aimPos.x, st.aimPos.y - 0.3, st.aimPos.z);
    this.particles.blood(_v2, _v3.set(st.aimPos.x - e.pos.x, 0.3, st.aimPos.z - e.pos.z).normalize());
    if (st.isPlayer) {
      // Your loader takes it if he's there, now and then; otherwise you do.
      if (st.crew.alive && Math.random() < 0.35) st.hurt(30 + Math.random() * 25, e.cq === 'knife' ? 'knife' : 'bayonet');
      else { this.damage(16 + Math.round(Math.random() * 14), false, e.pos); this.shake = Math.min(1, this.shake + 0.5); }
    } else st.hurt(32 + Math.random() * 30, e.cq === 'knife' ? 'knife' : 'bayonet');
  }

  /** A round fired from the parapet straight down into the pit. */
  pointBlank(e, st) {
    e.rig.muzzle.getWorldPosition(_v2);
    this.particles.fire.spawn(_v2, { x: 0, y: 0, z: 0 }, 0.14, 0xffd27a, 0.06);
    this.particles.smoke.spawn(_v2, { x: 0, y: 0.4, z: 0 }, 0.15, 0x9a9a92, 0.8);
    const pd = e.pos.distanceTo(this.playerPos), pan = this.panOf(e.pos);
    if (e.weapon === 'smg') this.audio.smg(pd, pan); else this.audio.rifle(pd, pan);
    if (Math.random() < 0.55) {
      if (st.isPlayer) {
        if (st.crew.alive && Math.random() < 0.3) st.hurt(14 + Math.random() * 12, 'shot');
        else this.damage(9 + Math.round(Math.random() * 9), false, e.pos);
      } else st.hurt(14 + Math.random() * 14, 'shot');
    } else this.particles.dirt(_v3.set(st.aimPos.x + (Math.random() - 0.5), st.ground + 0.1, st.aimPos.z + (Math.random() - 0.5)));
  }

  /** A short lob over the sandbags that lands in the pit (game.js: a grenade with `inNest`). */
  lobIntoNest(e, st) {
    e.rig.R.el.getWorldPosition(_v2);
    const tgt = new THREE.Vector3(st.aimPos.x + (Math.random() - 0.5) * 0.8, st.ground + 0.05, st.aimPos.z + (Math.random() - 0.5) * 0.8);
    const T = 0.75 + Math.random() * 0.2;
    const vel = new THREE.Vector3((tgt.x - _v2.x) / T, (tgt.y - _v2.y + 0.5 * 9.8 * T * T) / T, (tgt.z - _v2.z) / T);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(_v2);
    this.scene.add(mesh);
    this.grenades.push({ mesh, vel, fuse: T + 1.0 + Math.random() * 0.5, landed: false, inNest: st, from: e.pos.clone() });
    if (st.isPlayer) this.hud.banner('GRENADE!', 1.2);
  }

  /** One blow of a rifle butt on the gun: sparks and a clang. */
  gunBlow(st) {
    st.gun.muzzle.getWorldPosition(_v2);
    _v2.lerp(st.aimPos, 0.5);
    for (let i = 0; i < 4; i++) this.particles.fire.spawn(_v2, { x: (Math.random() - 0.5) * 3, y: 1 + Math.random() * 2, z: (Math.random() - 0.5) * 3 }, 0.03, 0xffd890, 0.25);
    const pd = st.pos.distanceTo(this.playerPos);
    if (pd < 90) this.audio.ricochet(pd, this.panOf(st.pos));
  }

  /** The gun of an empty nest wrecked (a grenade in the breech), and the nest falls. */
  wreckGun(st) {
    st.gun.muzzle.getWorldPosition(_v2);
    _v2.lerp(st.aimPos, 0.5);
    this.particles.fire.spawn(_v2, { x: 0, y: 1, z: 0 }, 0.5, 0xffb050, 0.18);
    for (let i = 0; i < 8; i++) this.particles.smoke.spawn(_v2, { x: (Math.random() - 0.5) * 1.5, y: 1 + Math.random(), z: (Math.random() - 0.5) * 1.5 }, 0.3, 0x3a3632, 2.5);
    const pd = st.pos.distanceTo(this.playerPos);
    this.audio.explosion(pd, this.panOf(st.pos), 1.5);
    // The gun knocked off its mount: barrel drooping, twisted on the tripod.
    st.wrecked = true;
    st.gun.group.rotation.set(0.42, 0.35, 0.55);
    st.gun.group.position.y = -0.32;
    this.overrunStation(st);
  }

  throwGrenade(e) {
    e.rig.R.el.getWorldPosition(_v2);
    const st = e.target;
    const ax = e.pos.x - st.pos.x, az = e.pos.z - st.pos.z, al = Math.hypot(ax, az) || 1, k = 1.5 + Math.random() * 4;
    const tgt = new THREE.Vector3(st.pos.x + ax / al * k + (Math.random() - 0.5) * 5, 0, st.pos.z + az / al * k);
    tgt.y = heightAt(tgt.x, tgt.z);
    const T = 1.1 + Math.random() * 0.3;
    const vel = new THREE.Vector3((tgt.x - _v2.x) / T, (tgt.y - _v2.y + 0.5 * 9.8 * T * T) / T, (tgt.z - _v2.z) / T);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(_v2);
    this.scene.add(mesh);
    this.grenades.push({ mesh, vel, fuse: T + 0.6 + Math.random() * 0.4, landed: false });
  }

  /** The attackers decide for themselves when the attack has failed. Once the whole wave is
   *  committed, the attack's morale sinks with its losses, with its officers down, its tanks
   *  burning and the shells and fighters coming down on it. When it breaks they fall back: each
   *  man weighs it up by his own courage (berserkers never go), and those who go keep going.
   *  A man on his own, badly hurt and pinned down may also decide to get out of it. */
  updateMorale(dt, fighters, committed) {
    this.shock = Math.max(0, this.shock - dt * 0.012);
    if ((this.moraleT -= dt) > 0) return;
    this.moraleT = 1;
    // A banzai attack (`banzai` mission) never falls back: they come on until the last man.
    if (this.mode === 'campaign' && this.mission.banzai) return;
    const lost = this.waveLost / Math.max(1, this.waveMen);
    // A nervous officer still out there: his men are readier to give it up.
    const jumpy = this._officers.some((o) => o.alive && o.temper === 'nervous') ? 0.1 : 0;
    this.morale = 1 - jumpy - lost * 0.95 - (this.officerLost ? 0.15 : 0) - Math.min(0.3, this.armourLost * 0.12) - this.shock;
    const OK = ['advance', 'aim', 'crouch', 'kneel', 'prone', 'flame', 'flee'];
    const canGo = (e) => e.alive && !e.retreat && !e.crippled && !e.isMedic && !e.team && !e.seat && OK.includes(e.state)
      && e.pers.archetype !== 'berserker';
    const goBack = (e) => {
      e.retreat = true; e.state = 'flee'; e.stateT = Infinity; e.prone = false; e.flameOn = false;
      e.cov = null; e.inCover = null; e.rushing = false;
      if (Math.random() < 0.5) this.enemyVoice(e, 'panic');
    };
    if (committed && !this.fallBack && fighters.length >= 3 && this.waveMen >= 8 && this.morale < 0.3) {
      this.fallBack = true;
      let n = 0;
      for (const e of fighters) {
        if (!canGo(e)) continue;
        // The timid go first; the brave may stay to cover them; officers are the last to give up.
        const p = 0.35 + (1 - e.pers.courage) * 0.6 + (0.3 - this.morale) - (e.officer ? 0.4 : 0);
        if (Math.random() < p) { goBack(e); n++; }
      }
      if (n) {
        // Their officer (or whoever is nearest) calls it: "Rückzug!"
        {
          const caller = fighters.find((e) => e.alive && e.officer) || fighters.filter((e) => e.retreat).sort((a, b) => a.pos.distanceTo(this.playerPos) - b.pos.distanceTo(this.playerPos))[0];
          if (caller) { const d = caller.pos.distanceTo(this.playerPos); this.audio.cry(LOOK.foe, 'retreat', Math.max(0.12, Math.min(0.8, 1 - d / 160)), this.enemyPan(caller), caller.pers?.voice ?? 1, d); }
        }
        // Red stars from out beyond the field: called off.
        if (!MAP.ship) this.weather.signal(0xff4030, 'foe', 1);
        // And down our line, someone sees them go: "Push them back!"
        {
          const ours = this.stations.filter((st) => st.crew?.alive && !st.overrun), st = ours[(Math.random() * ours.length) | 0];
          if (st) this.radio.soon(1.2 + Math.random() * 1.2, 'line', 'PushBack', st);
        }
        // Called in by the nest most of them were going for.
        const tally = new Map();
        for (const e of fighters) if (e.retreat && e.target) tally.set(e.target, (tally.get(e.target) || 0) + 1);
        const from = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || this.station;
        if (!this.radio.voCue('enemy_retreating', { sign: this.radio.callsign(from) }))
        this.radio.say('fallback', 'OP', n > 6 ? "They're falling back! The attack is breaking up" : "Some of them are pulling back", 'good', 20, 3);
        this.hud.popup('THEY\'RE FALLING BACK');
        this.score += 25 * n;
      }
    }
    // One man on his own, bleeding and pinned down, makes his own decision.
    for (const e of fighters) {
      if (!canGo(e) || e.suppress < 0.8 || e.hp > (e.hp0 || 100) * 0.5) continue;
      let mates = 0;
      for (const o of fighters) if (o !== e && Math.abs(o.pos.x - e.pos.x) < 15 && Math.abs(o.pos.z - e.pos.z) < 15) mates++;
      if (mates === 0 && Math.random() < (1 - e.pers.courage) * 0.25) goBack(e);
    }
  }

  /** Stretcher parties come for men who are down and can't get back on their own. */
  updateMedics(dt) {
    this.medicT -= dt;
    if (this.medicT > 0 || this.inBreak || this.over) return;
    this.medicT = 3 + Math.random() * 4;
    if (this.enemies.filter((e) => e.alive && e.isMedic).length >= 2) return;
    const p = this.enemies.find((e) => e.alive && !e.isMedic && !e.vehicle && !e.medic &&
      (e.crippled || e.state === 'down') && e.pos.z < -10 && e.pos.z > -105);
    if (!p) return;
    this.spawnEnemy({ medic: true, patient: p, x: p.pos.x + (Math.random() - 0.5) * 16, z: -112 - Math.random() * 5 });
  }
}
