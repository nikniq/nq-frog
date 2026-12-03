/* NQ Frog — a canvas Frogger-style game, 1 or 2 players (same keyboard).
 * Grid: 13 columns × 14 rows of 40px, plus a 40px HUD strip.
 *   row 0      home bays
 *   rows 1–5   river (logs / turtles)
 *   row 6      safe median
 *   rows 7–11  road (cars / trucks)
 *   row 12     start bank
 *   row 13     HUD
 * Rendering is HiDPI-aware: the canvas backing store is scaled by devicePixelRatio
 * and everything is drawn in 520×600 logical units.
 */
(() => {
    const T = 40, COLS = 13, ROWS = 14;
    const W = COLS * T, H = ROWS * T + 40;
    const START_ROW = 12, TIME_LIMIT = 30; // seconds per trip
    const HOP_TIME = 0.1;                  // seconds per hop animation
    const DPR = Math.min(2, window.devicePixelRatio || 1);

    const cv = document.getElementById('canvas');
    cv.width = W * DPR; cv.height = H * DPR;
    const ctx = cv.getContext('2d');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const $ = id => document.getElementById(id);
    const ov = $('overlay'), ovTitle = $('ov-title'), ovMsg = $('ov-msg'), startBtn = $('start'), start2Btn = $('start2');

    // Lane definitions: row, speed (tiles/s, sign = direction), object length (tiles), gap (tiles), kind.
    const LANES = [
        { row: 1, speed: 1.2, len: 3, gap: 3, kind: 'log' },
        { row: 2, speed: -1.6, len: 2, gap: 2, kind: 'turtle', dive: true },
        { row: 3, speed: 2.0, len: 5, gap: 4, kind: 'log' },
        { row: 4, speed: 0.9, len: 3, gap: 3, kind: 'log' },
        { row: 5, speed: -1.3, len: 3, gap: 2, kind: 'turtle' },
        { row: 7, speed: -1.0, len: 2, gap: 4, kind: 'truck', color: '#f43f5e' },
        { row: 8, speed: 1.8, len: 1, gap: 4, kind: 'car', color: '#ec4899' },
        { row: 9, speed: -1.4, len: 1, gap: 3, kind: 'car', color: '#facc15' },
        { row: 10, speed: 1.1, len: 1, gap: 3, kind: 'car', color: '#22d3ee' },
        { row: 11, speed: -0.8, len: 1, gap: 4, kind: 'car', color: '#fb923c' },
    ];

    // Players. In 1-player mode both key sets drive P1; in 2-player mode WASD = P1, arrows = P2.
    const PLAYERS = [
        { name: 'P1', color: '#4ade80', dark: '#15803d', light: '#bbf7d0', col: 4 },
        { name: 'P2', color: '#38bdf8', dark: '#0369a1', light: '#e0f2fe', col: 8 },
    ];
    const WASD = { w: 'up', s: 'down', a: 'left', d: 'right' };
    const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

    let state, lanes, players = [], mode = 1, last = 0, running = false, paused = false;
    let pops = [], parts = [], rings = [], banner = null, shake = 0, flash = 0, attract = true;
    let rain = [], lightning = 0;

    // Power-ups that appear on the map. dur = seconds the effect lasts (0 = instant).
    const POWERUPS = {
        shield: { icon: '🛡️', color: '#38bdf8', dur: 0, label: 'SHIELD' },
        slow:   { icon: '⏱️', color: '#a78bfa', dur: 6, label: 'SLOW-MO' },
        double: { icon: '✨', color: '#fde047', dur: 10, label: '2× POINTS' },
        life:   { icon: '❤️', color: '#fb7185', dur: 0, label: '+1 LIFE' },
    };
    const THEMES = ['dusk', 'night', 'rain'];
    const theme = () => THEMES[(state.level - 1) % THEMES.length];
    const EGGS_FOR_LIFE = 5;
    let muted = localStorage.getItem('frog-muted') === '1';

    // ---- sound: tiny WebAudio blips, no assets.
    let actx;
    function sfx(kind, pitch = 1) {
        if (muted) return;
        actx ??= new (window.AudioContext || window.webkitAudioContext)();
        const tones = {
            hop: [[520, 0.05, 'square', 0.04]],
            home: [[660, 0.08, 'triangle', 0.1], [880, 0.08, 'triangle', 0.1], [1100, 0.12, 'triangle', 0.1]],
            fly: [[1200, 0.06, 'sine', 0.1], [1500, 0.1, 'sine', 0.1]],
            splat: [[140, 0.25, 'sawtooth', 0.12]],
            splash: [[300, 0.3, 'sine', 0.12]],
            level: [[523, 0.1, 'square', 0.06], [659, 0.1, 'square', 0.06], [784, 0.1, 'square', 0.06], [1047, 0.2, 'square', 0.06]],
            over: [[392, 0.2, 'triangle', 0.1], [330, 0.2, 'triangle', 0.1], [262, 0.4, 'triangle', 0.1]],
            egg: [[880, 0.05, 'sine', 0.08], [1320, 0.08, 'sine', 0.08]],
            power: [[440, 0.06, 'square', 0.05], [660, 0.06, 'square', 0.05], [990, 0.1, 'square', 0.05]],
            shield: [[200, 0.15, 'triangle', 0.12], [400, 0.15, 'triangle', 0.08]],
            thunder: [[60, 0.6, 'sawtooth', 0.08]],
        }[kind];
        let t = actx.currentTime;
        for (const [f, d, type, vol] of tones) {
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = type; o.frequency.setValueAtTime(f * pitch, t);
            if (kind === 'splash' || kind === 'splat') o.frequency.exponentialRampToValueAtTime((f * pitch) / 3, t + d);
            g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
            o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d);
            t += d * 0.9;
        }
    }
    function toggleMute() {
        muted = !muted;
        localStorage.setItem('frog-muted', muted ? '1' : '0');
        const b = $('mute'); if (b) b.textContent = muted ? '🔇' : '🔊';
    }
    const muteBtn = $('mute');
    if (muteBtn) { muteBtn.textContent = muted ? '🔇' : '🔊'; muteBtn.addEventListener('click', toggleMute); }

    function pop(text, x, y, color = '#fde047') { pops.push({ text, x, y, color, t: 1 }); }

    // ---- setup
    function newGame(m) {
        mode = m;
        state = { level: 1, homes: [null, null, null, null, null], started: performance.now(), fly: null, flyTimer: 4,
            pickups: [], puTimer: 6, slow: 0, snake: null };
        // Debug builds only (APP_DEBUG): ?level=N starts on a later level to preview scenes.
        const dbgLevel = window.FROG.debug ? parseInt(new URLSearchParams(location.search).get('level'), 10) : 0;
        if (dbgLevel > 1) state.level = dbgLevel;
        players = PLAYERS.slice(0, mode).map((p, i) => ({ ...p, idx: i, score: 0, lives: 3, frog: null,
            shield: false, double: 0, invuln: 0, eggs: 0, combo: 0 }));
        if (mode === 1) players[0].col = 6;
        pops = []; parts = []; rings = []; shake = 0; flash = 0;
        banner = { text: (mode === 2 ? '2 Players · ' : '') + `Level ${state.level}`, t: 1.6 };
        buildLevel();
        players.forEach(resetFrog);
        hud();
    }

    function buildLevel() {
        const mult = 1 + (state.level - 1) * 0.18;
        lanes = LANES.map(l => {
            const items = [];
            const span = l.len + l.gap;
            const count = Math.ceil(COLS / span) + 1;
            const offset = Math.random() * span;
            for (let i = 0; i < count; i++) items.push({ x: (i * span + offset) * T, w: l.len * T, phase: Math.random() * 6,
                // From level 3, every other long log is a crocodile: ride its back, avoid its jaws.
                croc: l.kind === 'log' && l.len >= 5 && state.level >= 3 && i % 2 === 1 });
            return { ...l, speed: l.speed * mult * T, items, total: count * span * T };
        });
        // From level 2 a snake patrols the median.
        state.snake = state.level >= 2 ? { x: Math.random() * (W - 2 * T), dir: 1, speed: (0.9 + state.level * 0.1) * T } : null;
        // Fresh eggs to rescue each level.
        state.pickups = state.pickups.filter(pk => pk.kind !== 'egg' && !pk.item);
        for (let i = 0; i < 3; i++) spawnPickup('egg');
    }

    function resetFrog(p) {
        const x = p.col * T;
        p.frog = { row: START_ROW, x, dir: 'up', furthest: START_ROW, timer: TIME_LIMIT, dying: 0, hop: 0, fromX: x, fromRow: START_ROW, burst: false };
    }

    function hud() {
        const p1 = players[0], p2 = players[1];
        $('score').textContent = p1.score;
        $('level').textContent = state.level;
        $('lives').textContent = p1.lives;
        const two = $('p2stat');
        if (two) {
            two.hidden = !p2;
            if (p2) { $('score2').textContent = p2.score; $('lives2').textContent = p2.lives; }
        }
        // Personal best only tracks single-player games.
        const best = $('best');
        if (mode === 1 && p1.score > +best.textContent) {
            best.textContent = p1.score;
            if (!window.FROG.authed) localStorage.setItem('frog-best', p1.score);
        }
    }

    // ---- pickups: eggs and power-ups. River pickups ride on a log; others sit on a tile.
    function spawnPickup(kind) {
        const rows = kind === 'egg' ? [1, 3, 4, 6, 7, 8, 9, 10, 11] : [3, 4, 6, 8, 9, 10];
        for (let tries = 0; tries < 20; tries++) {
            const row = rows[Math.floor(Math.random() * rows.length)];
            const pk = { kind, row, ttl: kind === 'egg' ? Infinity : 9, born: performance.now() / 1000 };
            if (row >= 1 && row <= 5) {
                const lane = lanes.find(l => l.row === row);
                const logs = lane.items.filter(it => !it.croc);
                if (!logs.length) continue;
                pk.lane = lane; pk.item = logs[Math.floor(Math.random() * logs.length)];
                pk.off = T * (0.5 + Math.floor(Math.random() * (pk.item.w / T - 1)));
            } else {
                pk.col = 1 + Math.floor(Math.random() * (COLS - 2));
                if (state.pickups.some(o => o.row === row && o.col === pk.col)) continue;
            }
            state.pickups.push(pk);
            return;
        }
    }
    const pickupX = pk => (pk.item ? pk.item.x + pk.off : pk.col * T + T / 2);

    function addPoints(p, n, x, y, color) {
        const total = n * (p.double > 0 ? 2 : 1);
        p.score += total;
        if (x !== undefined) pop('+' + total, x, y, color || p.color);
        return total;
    }

    function collect(p) {
        const f = p.frog, cx = f.x + T / 2;
        for (const pk of [...state.pickups]) {
            if (pk.row !== f.row || Math.abs(pickupX(pk) - cx) > T * 0.6) continue;
            state.pickups.splice(state.pickups.indexOf(pk), 1);
            const px = pickupX(pk), py = pk.row * T;
            ring(px, py + T / 2, pk.kind === 'egg' ? '253 224 71' : hexRgb(POWERUPS[pk.kind].color));
            if (pk.kind === 'egg') {
                p.eggs++;
                addPoints(p, 100, px, py, '#fde047');
                sfx('egg');
                if (p.eggs % EGGS_FOR_LIFE === 0) { p.lives = Math.min(7, p.lives + 1); pop('5 EGGS! +1 LIFE', px, py - 18, '#fb7185'); sfx('level'); }
                continue;
            }
            const def = POWERUPS[pk.kind];
            if (pk.kind === 'shield') p.shield = true;
            if (pk.kind === 'slow') state.slow = def.dur;
            if (pk.kind === 'double') p.double = def.dur;
            if (pk.kind === 'life') p.lives = Math.min(7, p.lives + 1);
            pop(def.label, px, py - 4, def.color);
            sfx('power');
        }
        hud();
    }

    function ring(x, y, c) { rings.push({ x, y, t: 0.5, c, r0: 14 }); }
    function hexRgb(h) { const n = parseInt(h.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; }

    // ---- input
    function hop(p, d) {
        const f = p?.frog;
        if (!f || !running || paused || f.dying || f.hop > 0 || p.lives <= 0) return;
        f.dir = d;
        f.fromX = f.x; f.fromRow = f.row; f.hop = HOP_TIME;
        if (d === 'up' && f.row > 0) f.row--;
        else if (d === 'down' && f.row < START_ROW) f.row++;
        else if (d === 'left') f.x = Math.max(0, f.x - T);
        else if (d === 'right') f.x = Math.min(W - T, f.x + T);
        // Off the river, line the frog back up with the grid it drifted from on a log.
        if (f.row >= 6) f.x = Math.round(f.x / T) * T;
        sfx('hop', p.idx ? 1.25 : 1);
        f.land = true;
        if (f.row < f.furthest) { f.furthest = f.row; addPoints(p, 10); hud(); }
        if (f.row === 0) reachTop(p);
    }
    addEventListener('keydown', e => {
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const wasd = WASD[key], arrow = ARROWS[key];
        if ((wasd || arrow) && running) {
            e.preventDefault();
            if (!e.repeat) {
                if (mode === 1) hop(players[0], wasd || arrow);
                else if (wasd) hop(players[0], wasd);
                else hop(players[1], arrow);
            }
        }
        if (key === 'm') toggleMute();
        if (key === 'p' && running) togglePause();
        if (key === 'Enter' && !running) start(1);
        if (key === '2' && !running) start(2);
    });
    document.querySelectorAll('.dpad button').forEach(b => b.addEventListener('click', () => hop(players[0], b.dataset.d)));
    let touch = null;
    cv.addEventListener('pointerdown', e => { touch = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointerup', e => {
        if (!touch) return;
        const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
        touch = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return hop(players[0], 'up');
        hop(players[0], Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });
    startBtn.addEventListener('click', () => (paused ? togglePause() : start(1)));
    start2Btn?.addEventListener('click', () => start(2));
    // Pause automatically when the tab is hidden.
    document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) togglePause(); });

    function togglePause() {
        paused = !paused;
        if (paused) showOverlay('Paused', 'Press P to resume.', 'Resume', false);
        else { ov.hidden = true; last = performance.now(); }
    }

    // Share box on the game-over screen, filled in with the final score.
    const shareBox = document.querySelector('.overlay .share');
    function showShare(text) {
        if (!shareBox) return;
        const u = encodeURIComponent(shareBox.dataset.url), q = encodeURIComponent(text);
        shareBox.dataset.text = text;
        const links = {
            x: `https://twitter.com/intent/tweet?text=${q}&url=${u}`,
            fb: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
            wa: `https://wa.me/?text=${q}%20${u}`,
            rd: `https://www.reddit.com/submit?url=${u}&title=${q}`,
            li: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
            tg: `https://t.me/share/url?url=${u}&text=${q}`,
        };
        for (const [k, href] of Object.entries(links)) { const a = shareBox.querySelector('.sbtn.' + k); if (a) a.href = href; }
        shareBox.hidden = false;
    }

    function showOverlay(title, msg, btn, offerTwo = true) {
        if (shareBox) shareBox.hidden = true;
        ovTitle.textContent = title;
        ovMsg.textContent = msg;
        startBtn.hidden = !btn;
        if (btn) startBtn.textContent = btn;
        if (start2Btn) start2Btn.hidden = !offerTwo;
        ov.hidden = false;
    }

    function start(m) {
        newGame(m);
        ov.hidden = true;
        running = true; paused = false; attract = false;
        last = performance.now();
    }

    // ---- game logic
    function bayAt(x) {
        const c = x + T / 2;
        for (let i = 0; i < 5; i++) if (Math.abs(c - bayCentre(i)) < T * 0.6) return i;
        return -1;
    }
    // Five bays centred on columns 0, 3, 6, 9, 12.
    function bayCentre(i) { return i * 3 * T + T / 2; }

    function reachTop(p) {
        const f = p.frog, b = bayAt(f.x);
        if (b < 0 || state.homes[b] !== null) return die(p, b < 0 ? 'Missed the bay!' : 'Bay taken!');
        state.homes[b] = p.idx;
        p.combo++;
        const mult = Math.min(4, p.combo);
        let pts = (50 + Math.floor(f.timer) * 2) * mult;
        if (state.fly === b) { pts += 200; state.fly = null; sfx('fly'); pop('+FLY!', bayCentre(b), T * 1.9, '#f0abfc'); }
        else sfx('home');
        addPoints(p, pts, bayCentre(b), T * 1.1);
        if (mult > 1) pop(`×${mult} COMBO`, bayCentre(b), T * 1.5, '#fb923c');
        if (state.homes.every(h => h !== null)) {
            p.score += 1000;
            state.level++;
            state.homes = state.homes.map(() => null);
            state.fly = null;
            buildLevel();
            banner = { text: `Level ${state.level}`, sub: { dusk: '🌆', night: '🌙', rain: '🌧️' }[theme()] + (mode === 2 ? ` +1000 ${p.name}` : ' +1000'), t: 2 };
            sfx('level');
            players.forEach(q => { if (q !== p && q.lives > 0 && !q.frog.dying) resetFrog(q); });
        }
        hud();
        resetFrog(p);
    }

    function die(p, reason) {
        const f = p.frog;
        if (f.dying || p.invuln > 0) return;
        if (p.shield && reason !== 'Out of time!' && reason !== 'Bay taken!' && reason !== 'Missed the bay!') {
            // The shield absorbs one hit: a short burst of invulnerability, and back to safe ground.
            p.shield = false; p.invuln = 1.5;
            if (f.row >= 1 && f.row <= 5) { f.row = 6; f.x = Math.round(f.x / T) * T; f.x = Math.max(0, Math.min(W - T, f.x)); }
            if (f.row === 0) { f.row = 1; }
            ring(f.x + T / 2, f.row * T + T / 2, '56 189 248');
            pop('SHIELD!', f.x + T / 2, f.row * T, '#38bdf8');
            sfx('shield');
            hud();
            return;
        }
        p.combo = 0;
        f.dying = 1;
        f.reason = reason;
        f.hop = 0;
        shake = 0.35; flash = 0.25;
        sfx(f.row >= 1 && f.row <= 5 ? 'splash' : 'splat');
    }

    function afterDeath(p) {
        p.lives--;
        hud();
        if (p.lives > 0) return resetFrog(p);
        p.frog = null;
        if (players.every(q => q.lives <= 0)) gameOver();
        else pop(`${p.name} is out!`, W / 2, 6 * T + 26, p.color);
    }

    function gameOver() {
        running = false;
        sfx('over');
        if (mode === 2) {
            const [a, b] = players;
            const verdict = a.score === b.score ? "It's a draw!" : `${a.score > b.score ? 'P1' : 'P2'} wins!`;
            showOverlay(verdict, `P1 ${a.score} · P2 ${b.score} — reached level ${state.level}. Two-player games aren't posted to the leaderboard.`, 'Play 1 player', true);
            return showShare(`We just went head-to-head in NQ Frog 🐸 ${verdict} (${a.score} vs ${b.score}). Your turn:`);
        }
        const s = players[0].score;
        const msg = `Final score ${s} — reached level ${state.level}.`;
        showOverlay('Game over', msg, 'Play again', true);
        showShare(`I scored ${s} and reached level ${state.level} in NQ Frog 🐸 Can you beat me?`);
        if (window.FROG.authed && s > 0) {
            fetch(window.FROG.scoreUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]').content },
                credentials: 'same-origin',
                body: JSON.stringify({ score: s, level: state.level, duration_ms: Math.max(1000, Math.round(performance.now() - state.started)) }),
            }).then(r => r.ok ? r.json() : null).then(j => {
                if (j && j.saved) { ovMsg.textContent = `${msg} Saved! You're #${j.rank} on the leaderboard.`; $('best').textContent = j.best; }
            }).catch(() => {});
        }
    }

    function update(dt) {
        state.slow = Math.max(0, state.slow - dt);
        const flow = state.slow > 0 ? 0.45 : 1;
        for (const p of players) { p.double = Math.max(0, p.double - dt); p.invuln = Math.max(0, p.invuln - dt); }
        if (state.snake) {
            const sn = state.snake;
            sn.x += sn.dir * sn.speed * dt * flow;
            if (sn.x < 0 || sn.x > W - 2 * T) { sn.dir *= -1; sn.x = Math.max(0, Math.min(W - 2 * T, sn.x)); }
        }
        // Power-ups pop up every so often and expire if nobody grabs them.
        if (running && (state.puTimer -= dt) <= 0) {
            const kinds = Object.keys(POWERUPS).filter(k => k !== 'life' || Math.random() < 0.35);
            spawnPickup(kinds[Math.floor(Math.random() * kinds.length)]);
            state.puTimer = 7 + Math.random() * 6;
        }
        const now = performance.now() / 1000;
        state.pickups = state.pickups.filter(pk => now - pk.born < pk.ttl && (!pk.item || (pk.item.x + pk.off > -T && pk.item.x + pk.off < W + T)) || pk.kind === 'egg');
        // Eggs that drift off-screen on a log are re-placed elsewhere.
        for (const pk of state.pickups) if (pk.item && (pk.item.x + pk.off < -T || pk.item.x + pk.off > W + T)) { pk.item = null; pk.lane = null; pk.row = 6 + Math.floor(Math.random() * 6); pk.col = 1 + Math.floor(Math.random() * (COLS - 2)); }
        if (state.level && theme() === 'rain') {
            while (rain.length < 140) rain.push({ x: Math.random() * (W + 100), y: Math.random() * 13 * T, v: 500 + Math.random() * 300 });
            for (const d of rain) { d.y += d.v * dt; d.x -= d.v * 0.25 * dt; if (d.y > 13 * T) { d.y = -10; d.x = Math.random() * (W + 100); } }
            lightning = Math.max(0, lightning - dt);
            if (Math.random() < dt / 9) { lightning = 0.35; sfx('thunder'); }
        } else if (rain.length) rain = [];
        for (const l of lanes) {
            for (const it of l.items) {
                it.x += l.speed * dt * flow;
                if (l.speed > 0 && it.x > W) it.x -= l.total;
                if (l.speed < 0 && it.x + it.w < 0) it.x += l.total;
            }
        }
        pops = pops.filter(p => (p.t -= dt) > 0);
        rings = rings.filter(r => (r.t -= dt) > 0);
        parts = parts.filter(p => (p.t -= dt) > 0);
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.96; if (!p.g) p.vy *= 0.96; }
        shake = Math.max(0, shake - dt);
        flash = Math.max(0, flash - dt);
        if (banner && (banner.t -= dt) <= 0) banner = null;
        // A fly visits a random empty bay now and then.
        if ((state.flyTimer -= dt) <= 0) {
            const empty = state.homes.map((h, i) => (h !== null ? -1 : i)).filter(i => i >= 0);
            state.fly = state.fly === null && empty.length ? empty[Math.floor(Math.random() * empty.length)] : null;
            state.flyTimer = state.fly === null ? 3 + Math.random() * 4 : 5;
        }
        for (const p of players) if (running && p.frog) updateFrog(p, dt);
    }

    function updateFrog(p, dt) {
        const f = p.frog;
        if (f.hop > 0) f.hop = Math.max(0, f.hop - dt);
        if (f.squash > 0) f.squash = Math.max(0, f.squash - dt);
        if (f.hop === 0 && f.land) {
            f.land = false; f.squash = 0.12;
            const water = f.row >= 1 && f.row <= 5;
            rings.push({ x: f.x + T / 2, y: f.row * T + T / 2, t: 0.5, c: water ? '165 243 252' : '226 232 240', r0: water ? 10 : 8 });
        }
        if (f.dying) {
            f.dying -= dt;
            if (f.dying <= 0) afterDeath(p);
            return;
        }
        f.timer -= dt;
        if (f.timer <= 0) return die(p, 'Out of time!');
        if (f.hop > 0) return; // mid-air: can't be hit or drown
        collect(p);
        if (p.invuln > 0) { if (f.row >= 1 && f.row <= 5) { const ln = lanes.find(l => l.row === f.row); f.x += ln.speed * dt * (state.slow > 0 ? 0.45 : 1); f.x = Math.max(0, Math.min(W - T, f.x)); } return; }
        if (state.snake && f.row === 6 && f.x + T - 8 > state.snake.x + 4 && f.x + 8 < state.snake.x + 2 * T - 4) return die(p, 'Snake bite!');

        const lane = lanes.find(l => l.row === f.row);
        const fl = f.x + 8, fr = f.x + T - 8;
        if (lane && f.row >= 7) {
            if (lane.items.some(it => fr > it.x && fl < it.x + it.w)) die(p, 'Splat!');
        } else if (lane && f.row >= 1 && f.row <= 5) {
            const centre = f.x + T / 2;
            const ride = lane.items.find(it => centre > it.x && centre < it.x + it.w && !(lane.dive && submerged(it)));
            if (!ride) return die(p, 'Splash!');
            if (ride.croc && mouthOpen(ride) && Math.abs(centre - (lane.speed > 0 ? ride.x + ride.w - T / 2 : ride.x + T / 2)) < T * 0.6) return die(p, 'Chomp!');
            f.x += lane.speed * dt * (state.slow > 0 ? 0.45 : 1);
            if (f.x < -T / 2 || f.x > W - T / 2) die(p, 'Swept away!');
        }
    }

    // Diving turtles cycle underwater; each group has its own phase.
    function submerged(it) { return (performance.now() / 1000 + it.phase) % 6 > 4.6; }
    function mouthOpen(it) { return (performance.now() / 1000 + it.phase) % 3 > 1.8; }

    function burst(x, y, water, color) {
        for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 150;
            parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (water ? 70 : 0), t: 0.6 + Math.random() * 0.5,
                c: water ? (i % 3 ? '#a5f3fc' : '#ffffff') : (i % 2 ? color : '#f43f5e'), r: 1.5 + Math.random() * 3, g: water ? 280 : 0 });
        }
    }

    // ================================================================ drawing
    function layer(paint) {
        const c = document.createElement('canvas');
        c.width = W * DPR; c.height = H * DPR;
        const g = c.getContext('2d');
        g.scale(DPR, DPR);
        paint(g);
        return c;
    }

    // Static scenery (banks, road, HUD strip), painted once.
    const bg = layer(b => {
        const bank = (y, h) => {
            const g = b.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, '#0f766e'); g.addColorStop(1, '#065f46');
            b.fillStyle = g; b.fillRect(0, y, W, h);
            for (let i = 0; i < W * h / 90; i++) {
                b.fillStyle = `rgb(255 255 255 / ${0.03 + Math.random() * 0.05})`;
                b.beginPath(); b.arc(Math.random() * W, y + Math.random() * h, 0.6 + Math.random() * 1.2, 0, 7); b.fill();
            }
            b.fillStyle = 'rgb(255 255 255 / .08)'; b.fillRect(0, y, W, 1);
        };
        // top bank with a rounded hedge silhouette
        bank(0, T);
        b.fillStyle = '#022c22';
        for (let x = 0; x < W; x += 12) { b.beginPath(); b.arc(x + 6, 4, 9, 0, 7); b.fill(); }
        bank(6 * T, T);
        bank(12 * T, T);

        // road: deep indigo asphalt with soft grain
        const rg = b.createLinearGradient(0, 7 * T, 0, 12 * T);
        rg.addColorStop(0, '#1e1b4b'); rg.addColorStop(1, '#0f172a');
        b.fillStyle = rg; b.fillRect(0, 7 * T, W, 5 * T);
        for (let i = 0; i < 1600; i++) { b.fillStyle = `rgb(255 255 255 / ${Math.random() * 0.04})`; b.fillRect(Math.random() * W, 7 * T + Math.random() * 5 * T, 1.5, 1.5); }

        // neon curbs and lane dashes
        b.shadowBlur = 10;
        b.shadowColor = '#22d3ee'; b.fillStyle = '#67e8f9';
        b.fillRect(0, 7 * T, W, 2); b.fillRect(0, 12 * T - 2, W, 2);
        b.shadowColor = '#a78bfa'; b.fillStyle = '#c4b5fd';
        for (let r = 8; r <= 11; r++) for (let x = 8; x < W; x += 40) { b.beginPath(); b.roundRect(x, r * T - 1, 22, 2, 1); b.fill(); }
        b.shadowBlur = 0;

        // HUD strip
        const hg = b.createLinearGradient(0, 13 * T, 0, H);
        hg.addColorStop(0, '#0b1020'); hg.addColorStop(1, '#05070f');
        b.fillStyle = hg; b.fillRect(0, 13 * T, W, H - 13 * T);
        b.fillStyle = 'rgb(255 255 255 / .08)'; b.fillRect(0, 13 * T, W, 1);
    });

    // Soft vignette over the playfield.
    const vignette = layer(v => {
        const g = v.createRadialGradient(W / 2, 6.5 * T, T * 3, W / 2, 6.5 * T, W * 0.85);
        g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(1, 'rgb(2 6 23 / .55)');
        v.fillStyle = g; v.fillRect(0, 0, W, 13 * T);
    });

    function round(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
    function glow(color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
    function noGlow() { ctx.shadowBlur = 0; }

    function drawWater(t) {
        const g = ctx.createLinearGradient(0, T, 0, 6 * T);
        g.addColorStop(0, '#0e7490'); g.addColorStop(0.5, '#155e75'); g.addColorStop(1, '#164e63');
        ctx.fillStyle = g; ctx.fillRect(0, T, W, 5 * T);
        // flowing highlight bands
        ctx.lineWidth = 1.5;
        for (let r = 1; r <= 5; r++) {
            const dir = r % 2 ? 1 : -1;
            for (let k = 0; k < 2; k++) {
                const y = r * T + 12 + k * 16;
                ctx.strokeStyle = `rgb(165 243 252 / ${k ? 0.1 : 0.16})`;
                ctx.beginPath();
                for (let x = -20; x <= W + 20; x += 8) {
                    const yy = y + Math.sin((x + t * 45 * dir) / 24 + r * 1.7 + k * 2) * 2.2;
                    x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
                }
                ctx.stroke();
            }
        }
        // sparkles
        for (let i = 0; i < 26; i++) {
            const a = (Math.sin(t * 2 + i * 12.9) + 1) / 2;
            if (a < 0.75) continue;
            const sx = (i * 97.3 + t * 18 * (i % 2 ? 1 : -1)) % W, sy = T + ((i * 53.7) % (5 * T));
            ctx.fillStyle = `rgb(255 255 255 / ${(a - 0.75) * 2.4})`;
            ctx.fillRect((sx + W) % W, sy, 2, 2);
        }
    }

    function softShadow(x, y, w, h, r = 10) { ctx.fillStyle = 'rgb(2 6 23 / .35)'; round(x + 3, y + 5, w, h, r); }

    function drawLog(x, y, w) {
        softShadow(x, y + 7, w, T - 14, 14);
        const g = ctx.createLinearGradient(0, y + 6, 0, y + T - 6);
        g.addColorStop(0, '#d97706'); g.addColorStop(0.45, '#92400e'); g.addColorStop(1, '#5b2a06');
        ctx.fillStyle = g; round(x, y + 6, w, T - 12, 14);
        ctx.fillStyle = 'rgb(255 255 255 / .18)'; round(x + 10, y + 9, w - 30, 3, 2);
        ctx.strokeStyle = 'rgb(0 0 0 / .22)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        for (let i = 0; i < w / 28; i++) {
            ctx.beginPath(); ctx.moveTo(x + 16 + i * 28, y + 18); ctx.lineTo(x + 30 + i * 28, y + 18);
            ctx.moveTo(x + 8 + i * 28, y + 26); ctx.lineTo(x + 20 + i * 28, y + 26); ctx.stroke();
        }
        const ex = x + w - 9;
        ctx.fillStyle = '#fcd34d'; ctx.beginPath(); ctx.ellipse(ex, y + T / 2, 7, 13, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1;
        for (const r of [4, 8]) { ctx.beginPath(); ctx.ellipse(ex, y + T / 2, r * 0.5, r, 0, 0, 7); ctx.stroke(); }
    }

    function drawTurtle(cx, cy, faceRight, t) {
        const legs = Math.sin(t * 10) * 2;
        ctx.fillStyle = '#65a30d';
        for (const [lx, ly] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) { ctx.beginPath(); ctx.ellipse(cx + lx + (ly < 0 ? legs : -legs), cy + ly, 5, 4, 0, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.arc(cx + (faceRight ? 16 : -16), cy, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx + (faceRight ? 19 : -19), cy - 2, 1.4, 0, 7); ctx.fill();
        const g = ctx.createRadialGradient(cx - 4, cy - 5, 1, cx, cy, 15);
        g.addColorStop(0, '#86efac'); g.addColorStop(0.4, '#10b981'); g.addColorStop(1, '#064e3b');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 13, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgb(2 44 34 / .45)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6); }
        ctx.closePath(); ctx.stroke();
    }

    function shade(hex, f) {
        const n = parseInt(hex.slice(1), 16);
        return `rgb(${((n >> 16) & 255) * f | 0} ${((n >> 8) & 255) * f | 0} ${(n & 255) * f | 0})`;
    }

    function drawVehicle(l, it, y) {
        const right = l.speed > 0, x = it.x + 3, w = it.w - 6, top = y + 7, h = T - 14;
        // motion streaks behind fast vehicles
        const sp = Math.abs(l.speed) / T;
        if (sp > 1.2) {
            ctx.strokeStyle = `rgb(255 255 255 / ${Math.min(0.25, (sp - 1.2) * 0.15)})`; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
            const bx = right ? x : x + w, d = right ? -1 : 1;
            for (const [oy, ln] of [[6, 18], [h / 2, 26], [h - 6, 14]]) { ctx.beginPath(); ctx.moveTo(bx + d * 4, top + oy); ctx.lineTo(bx + d * (4 + ln * sp / 2), top + oy); ctx.stroke(); }
        }
        // neon underglow
        glow(l.color, 16); ctx.fillStyle = shade(l.color, 0.4); round(x + 2, top + 2, w - 4, h - 4, 10); noGlow();
        // headlight cone (additive)
        const fx = right ? x + w : x, reach = right ? 56 : -56;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const beam = ctx.createLinearGradient(fx, 0, fx + reach, 0);
        beam.addColorStop(0, 'rgb(254 249 195 / .35)'); beam.addColorStop(1, 'rgb(254 249 195 / 0)');
        ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(fx, top + 3); ctx.lineTo(fx + reach, top - 6); ctx.lineTo(fx + reach, top + h + 6); ctx.lineTo(fx, top + h - 3); ctx.fill();
        ctx.restore();

        if (l.kind === 'truck') {
            const cabW = 24, cabX = right ? x + w - cabW : x, trX = right ? x : x + cabW + 3, trW = w - cabW - 3;
            const tg = ctx.createLinearGradient(0, top, 0, top + h);
            tg.addColorStop(0, '#f8fafc'); tg.addColorStop(1, '#94a3b8');
            ctx.fillStyle = tg; round(trX, top, trW, h, 6);
            ctx.fillStyle = 'rgb(15 23 42 / .12)'; for (let i = 1; i < 4; i++) ctx.fillRect(trX + i * trW / 4, top + 4, 1.5, h - 8);
            const cg = ctx.createLinearGradient(0, top, 0, top + h);
            cg.addColorStop(0, l.color); cg.addColorStop(1, shade(l.color, 0.6));
            ctx.fillStyle = cg; round(cabX, top, cabW, h, 8);
            ctx.fillStyle = 'rgb(15 23 42 / .8)'; round(right ? cabX + cabW - 10 : cabX + 4, top + 4, 6, h - 8, 3);
        } else {
            const g = ctx.createLinearGradient(0, top, 0, top + h);
            g.addColorStop(0, l.color); g.addColorStop(1, shade(l.color, 0.55));
            ctx.fillStyle = g; round(x, top, w, h, h / 2);
            // glass canopy
            const cx0 = x + w * 0.22, cw = w * 0.56;
            const gg = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0);
            gg.addColorStop(0, 'rgb(15 23 42 / .85)'); gg.addColorStop(1, 'rgb(30 41 59 / .85)');
            ctx.fillStyle = gg; round(cx0, top + 4, cw, h - 8, 7);
            ctx.fillStyle = 'rgb(255 255 255 / .35)'; round(cx0 + 4, top + 5, cw * 0.45, 2, 1);
            ctx.fillStyle = 'rgb(255 255 255 / .3)'; round(x + 8, top + 1.5, w - 16, 2, 1);
        }
        // lights
        glow('#fef9c3', 8); ctx.fillStyle = '#fefce8';
        round(fx - (right ? 4 : 0), top + 3, 4, 4, 2); round(fx - (right ? 4 : 0), top + h - 7, 4, 4, 2);
        glow('#f43f5e', 8); ctx.fillStyle = '#fb7185';
        const bx = right ? x : x + w - 3;
        round(bx, top + 3, 3, 4, 1.5); round(bx, top + h - 7, 3, 4, 1.5);
        noGlow();
    }

    function drawLilyPad(cx, cy) {
        const g = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 16);
        g.addColorStop(0, '#4ade80'); g.addColorStop(1, '#166534');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 15, 0.35, Math.PI * 2 - 0.1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgb(20 83 45 / .7)'; ctx.lineWidth = 1;
        for (let a = 0.8; a < 6; a += 0.9) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13); ctx.stroke(); }
    }

    function drawFrog(x, y, dir, p, s = 1, stretched = false, glowAmt = 0) {
        ctx.save();
        ctx.translate(x + (T * s) / 2, y + (T * s) / 2);
        ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir]);
        ctx.scale(s, s);
        const leg = stretched ? 6 : 0;
        if (glowAmt) glow(p.color, glowAmt);
        ctx.fillStyle = p.dark;
        for (const m of [-1, 1]) {
            ctx.beginPath(); ctx.ellipse(m * 12, 10 + leg, 5, 8 + leg / 2, m * 0.5, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(m * 15, 17 + leg * 1.4, 4, 3, 0, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(m * 11, -9 - leg / 2, 3.5, 6, -m * 0.4, 0, 7); ctx.fill();
        }
        const g = ctx.createRadialGradient(-3, -4, 1, 0, 2, 16);
        g.addColorStop(0, p.light); g.addColorStop(0.4, p.color); g.addColorStop(1, p.dark);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 2, 11, 14, 0, 0, 7); ctx.fill();
        noGlow();
        ctx.fillStyle = 'rgb(255 255 255 / .35)'; ctx.beginPath(); ctx.ellipse(-3, -2, 3, 5, -0.3, 0, 7); ctx.fill();
        for (const m of [-1, 1]) {
            ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(m * 6, -10, 5, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m * 6, -11, 3.5, 0, 7); ctx.fill();
            ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(m * 6, -12, 2, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m * 6 + 0.8, -12.8, 0.7, 0, 7); ctx.fill();
        }
        ctx.restore();
    }

    function outlinedText(text, x, y, color, size = 18) {
        ctx.font = `800 ${size}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgb(2 6 23 / .8)'; ctx.lineJoin = 'round';
        ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    }

    function draw() {
        const t = performance.now() / 1000;
        ctx.save();
        if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);

        ctx.drawImage(bg, 0, 0, W, H);
        drawWater(t);

        // home bays
        for (let i = 0; i < 5; i++) {
            const cx = bayCentre(i);
            const bg2 = ctx.createLinearGradient(0, 10, 0, T + 10);
            bg2.addColorStop(0, '#155e75'); bg2.addColorStop(1, '#0e7490');
            ctx.fillStyle = bg2; round(cx - T * 0.72, 10, T * 1.44, T, 12);
            drawLilyPad(cx, T / 2 + 6);
            const owner = state.homes[i];
            if (owner !== null) drawFrog(cx - T / 2, 4, 'down', PLAYERS[owner], 1, false, 10);
            else if (state.fly === i) {
                const wob = Math.sin(t * 40) * 2, hover = Math.sin(t * 4) * 2;
                glow('#fde047', 18); ctx.fillStyle = 'rgb(253 224 71 / .25)'; ctx.beginPath(); ctx.arc(cx, T / 2 + 2, 12 + Math.sin(t * 6) * 2, 0, 7); ctx.fill(); noGlow();
                ctx.fillStyle = 'rgb(224 242 254 / .85)';
                ctx.beginPath(); ctx.ellipse(cx - 6, T / 2 - 2 + wob + hover, 6, 3, -0.5, 0, 7); ctx.ellipse(cx + 6, T / 2 - 2 - wob + hover, 6, 3, 0.5, 0, 7); ctx.fill();
                ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.ellipse(cx, T / 2 + 2 + hover, 4, 7, 0, 0, 7); ctx.fill();
            }
        }

        // foam wakes trailing logs and turtles
        for (const l of lanes) {
            if (l.row > 5) continue;
            const y = l.row * T, right = l.speed > 0;
            for (const it of l.items) {
                if (l.dive && submerged(it)) continue;
                const tail = right ? it.x : it.x + it.w, len = right ? -34 : 34;
                const g = ctx.createLinearGradient(tail, 0, tail + len, 0);
                g.addColorStop(0, 'rgb(224 242 254 / .35)'); g.addColorStop(1, 'rgb(224 242 254 / 0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.moveTo(tail, y + 9); ctx.quadraticCurveTo(tail + len * 0.6, y + T / 2, tail, y + T - 9);
                ctx.lineTo(tail + len, y + T - 4); ctx.lineTo(tail + len, y + 4); ctx.closePath(); ctx.fill();
            }
        }

        // lanes
        for (const l of lanes) {
            const y = l.row * T;
            for (const it of l.items) {
                if (it.x > W + 60 || it.x + it.w < -60) continue;
                if (l.kind === 'log') it.croc ? drawCroc(it, y, l.speed > 0) : drawLog(it.x, y, it.w);
                else if (l.kind === 'turtle') {
                    ctx.globalAlpha = l.dive && submerged(it) ? 0.22 : 1;
                    for (let k = 0; k < it.w / T; k++) drawTurtle(it.x + k * T + T / 2, y + T / 2, l.speed > 0, t + k);
                    ctx.globalAlpha = 1;
                } else drawVehicle(l, it, y);
            }
        }

        if (state.snake) drawSnake(state.snake, t);
        drawPickups(t);

        // landing ripples / dust rings
        for (const r of rings) {
            const k = 1 - r.t / 0.5;
            ctx.strokeStyle = `rgb(${r.c} / ${(1 - k) * 0.6})`; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(r.x, r.y + 6, r.r0 + k * 16, (r.r0 + k * 16) * 0.55, 0, 0, 7); ctx.stroke();
        }

        // fireflies drifting over the banks
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 14; i++) {
            const band = [0, 6, 12][i % 3];
            const fx = (i * 83.7 + Math.sin(t * 0.4 + i) * 40 + t * 8 * (i % 2 ? 1 : -1)) % W;
            const fy = band * T + T / 2 + Math.sin(t * 1.3 + i * 2.1) * 12;
            const a = (Math.sin(t * 2.2 + i * 1.7) + 1) / 2;
            const g = ctx.createRadialGradient((fx + W) % W, fy, 0, (fx + W) % W, fy, 7);
            g.addColorStop(0, `rgb(253 224 71 / ${0.9 * a})`); g.addColorStop(1, 'rgb(253 224 71 / 0)');
            ctx.fillStyle = g; ctx.fillRect((fx + W) % W - 7, fy - 7, 14, 14);
        }
        ctx.restore();

        // frogs
        for (const p of attract ? [] : players) {
            const f = p.frog;
            if (!f) continue;
            if (f.dying) {
                if (!f.burst) { f.burst = true; burst(f.x + T / 2, f.row * T + T / 2, f.row >= 1 && f.row <= 5, p.color); }
                outlinedText(mode === 2 ? `${p.name}: ${f.reason}` : f.reason, Math.min(W - 80, Math.max(80, f.x + T / 2)), f.row * T - 6, '#fff');
                continue;
            }
            const k = f.hop > 0 ? 1 - f.hop / HOP_TIME : 1;
            const fx = f.hop > 0 ? f.fromX + (f.x - f.fromX) * k : f.x;
            const fy = (f.hop > 0 ? f.fromRow + (f.row - f.fromRow) * k : f.row) * T;
            const lift = Math.sin(k * Math.PI);
            ctx.fillStyle = 'rgb(2 6 23 / .35)'; ctx.beginPath(); ctx.ellipse(fx + T / 2 + 2, fy + T / 2 + 6, 13 - lift * 3, 9 - lift * 2, 0, 0, 7); ctx.fill();
            const sc = 1 + lift * 0.25 - (f.squash > 0 ? Math.sin((f.squash / 0.12) * Math.PI) * 0.1 : 0);
            if (p.invuln > 0 && Math.sin(t * 40) > 0) ctx.globalAlpha = 0.35;
            drawFrog(fx - (sc - 1) * T / 2, fy - (sc - 1) * T / 2 - lift * 6, f.dir, p, sc, lift > 0, p.double > 0 ? 26 : 14);
            ctx.globalAlpha = 1;
            if (p.shield) {
                const cx = fx + T / 2, cy = fy + T / 2 - lift * 6, rr = 23 + Math.sin(t * 5) * 1.5;
                const g = ctx.createRadialGradient(cx, cy, rr * 0.6, cx, cy, rr);
                g.addColorStop(0, 'rgb(56 189 248 / 0)'); g.addColorStop(1, 'rgb(56 189 248 / .45)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.fill();
                ctx.strokeStyle = 'rgb(186 230 253 / .7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, rr, t * 2, t * 2 + 4.5); ctx.stroke();
            }
            if (mode === 2) { ctx.font = '800 10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = p.light; ctx.fillText(p.name, fx + T / 2, fy - 2 - lift * 6); }
        }

        // particles (additive for a glow pop)
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
        ctx.restore();

        drawAtmosphere(t);
        ctx.drawImage(vignette, 0, 0, W, H);

        // score pop-ups
        for (const p of pops) { ctx.globalAlpha = p.t; outlinedText(p.text, p.x, p.y - (1 - p.t) * 30, p.color); }
        ctx.globalAlpha = 1;

        // level banner: frosted glass strip
        if (banner) {
            ctx.globalAlpha = Math.min(1, banner.t * 1.5);
            ctx.fillStyle = 'rgb(15 23 42 / .6)'; round(W * 0.12, 6 * T - 6, W * 0.76, T + 12, 16);
            ctx.strokeStyle = 'rgb(255 255 255 / .15)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(W * 0.12, 6 * T - 6, W * 0.76, T + 12, 16); ctx.stroke();
            glow('#fde047', 16);
            outlinedText(banner.text + (banner.sub ? '  ' + banner.sub : ''), W / 2, 6 * T + 28, '#fde047', 26);
            noGlow();
            ctx.globalAlpha = 1;
        }

        if (flash > 0) { ctx.fillStyle = `rgb(244 63 94 / ${flash * 0.6})`; ctx.fillRect(-20, -20, W + 40, 13 * T + 20); }
        ctx.restore();

        drawHud(t);
    }

    function drawCroc(it, y, right) {
        const x = it.x, w = it.w, open = mouthOpen(it);
        softShadow(x, y + 7, w, T - 14, 14);
        const g = ctx.createLinearGradient(0, y + 6, 0, y + T - 6);
        g.addColorStop(0, '#4d7c0f'); g.addColorStop(0.5, '#365314'); g.addColorStop(1, '#1a2e05');
        ctx.fillStyle = g; round(x, y + 7, w, T - 14, 12);
        // back scutes
        ctx.fillStyle = '#65a30d';
        for (let k = x + 14; k < x + w - 24; k += 12) { ctx.beginPath(); ctx.moveTo(k, y + T / 2 - 4); ctx.lineTo(k + 6, y + T / 2); ctx.lineTo(k, y + T / 2 + 4); ctx.fill(); }
        // head with snapping jaws
        const hx = right ? x + w - 4 : x + 4, d = right ? 1 : -1, gap = open ? 7 : 1;
        ctx.fillStyle = '#3f6212';
        ctx.beginPath(); ctx.moveTo(hx - d * 26, y + 9); ctx.lineTo(hx + d * 12, y + T / 2 - gap); ctx.lineTo(hx - d * 26, y + T / 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(hx - d * 26, y + T - 9); ctx.lineTo(hx + d * 12, y + T / 2 + gap); ctx.lineTo(hx - d * 26, y + T / 2); ctx.fill();
        if (open) { ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(hx - d * 18, y + T / 2); ctx.lineTo(hx + d * 10, y + T / 2 - gap + 2); ctx.lineTo(hx + d * 10, y + T / 2 + gap - 2); ctx.fill(); }
        glow('#facc15', 8); ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(hx - d * 20, y + 12, 2.5, 0, 7); ctx.arc(hx - d * 20, y + T - 12, 2.5, 0, 7); ctx.fill(); noGlow();
    }

    function drawSnake(sn, t) {
        const y = 6 * T + T / 2, len = 2 * T, segs = 14, head = sn.dir > 0 ? sn.x + len : sn.x;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const [wdt, col] of [[11, 'rgb(2 6 23 / .35)'], [9, '#a21caf'], [4, '#f0abfc']]) {
            ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath();
            for (let i = 0; i <= segs; i++) {
                const sx = sn.x + (i / segs) * len, sy = y + Math.sin(t * 8 - i * 0.8 * sn.dir) * 6 + (col.startsWith('rgb') ? 3 : 0);
                i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
            }
            ctx.stroke();
        }
        const hy = y + Math.sin(t * 8 - (sn.dir > 0 ? segs : 0) * 0.8 * sn.dir) * 6;
        ctx.fillStyle = '#86198f'; ctx.beginPath(); ctx.ellipse(head, hy, 8, 6, 0, 0, 7); ctx.fill();
        glow('#fde047', 6); ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(head + sn.dir * 3, hy - 3, 1.6, 0, 7); ctx.arc(head + sn.dir * 3, hy + 3, 1.6, 0, 7); ctx.fill(); noGlow();
        if (Math.sin(t * 6) > 0.3) { ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(head + sn.dir * 8, hy); ctx.lineTo(head + sn.dir * 15, hy - 2); ctx.moveTo(head + sn.dir * 8, hy); ctx.lineTo(head + sn.dir * 15, hy + 2); ctx.stroke(); }
    }

    function drawPickups(t) {
        const now = t;
        for (const pk of state.pickups) {
            const x = pickupX(pk), y = pk.row * T + T / 2, bob = Math.sin(t * 3 + x) * 2.5;
            const left = pk.ttl - (now - pk.born);
            if (left < 2.5 && Math.sin(t * 20) > 0) continue; // blink before expiring
            if (pk.kind === 'egg') {
                ctx.fillStyle = 'rgb(2 6 23 / .3)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 9, 8, 3.5, 0, 0, 7); ctx.fill();
                glow('#fde047', 16);
                const g = ctx.createRadialGradient(x - 3, y - 5 + bob, 1, x, y + bob, 11);
                g.addColorStop(0, '#fffbeb'); g.addColorStop(0.5, '#fde047'); g.addColorStop(1, '#d97706');
                ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y + bob, 7.5, 10, 0, 0, 7); ctx.fill(); noGlow();
                ctx.fillStyle = 'rgb(180 83 9 / .5)';
                for (const [sx, sy] of [[-2, -3], [3, 1], [-1, 4]]) { ctx.beginPath(); ctx.arc(x + sx, y + sy + bob, 1.2, 0, 7); ctx.fill(); }
                continue;
            }
            const def = POWERUPS[pk.kind], pulse = 1 + Math.sin(t * 6) * 0.06;
            glow(def.color, 18);
            const g = ctx.createRadialGradient(x - 4, y - 4 + bob, 2, x, y + bob, 15 * pulse);
            g.addColorStop(0, 'rgb(255 255 255 / .55)'); g.addColorStop(1, def.color);
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + bob, 15 * pulse, 0, 7); ctx.fill(); noGlow();
            ctx.strokeStyle = 'rgb(255 255 255 / .7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y + bob, 15 * pulse, -t * 3, -t * 3 + 2); ctx.stroke();
            ctx.font = '15px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(def.icon, x, y + bob + 1);
            ctx.textBaseline = 'alphabetic';
        }
    }

    // Per-level scene: dusk (as painted), night (dark, lit by headlights), rain (streaks + lightning).
    function drawAtmosphere(t) {
        const th = theme();
        if (th === 'night' || th === 'rain') {
            ctx.fillStyle = th === 'night' ? 'rgb(2 6 23 / .58)' : 'rgb(15 23 42 / .35)';
            ctx.fillRect(-20, -20, W + 40, 13 * T + 20);
            // Re-light what glows: headlights, frogs, power-ups, eggs.
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            for (const l of lanes) {
                if (l.row < 7) continue;
                for (const it of l.items) {
                    if (it.x > W + 60 || it.x + it.w < -60) continue;
                    const right = l.speed > 0, d = right ? 1 : -1, fx = right ? it.x + it.w - 3 : it.x + 3, cy = l.row * T + T / 2;
                    const g = ctx.createRadialGradient(fx, cy, 0, fx, cy, 70);
                    g.addColorStop(0, 'rgb(254 249 195 / .32)'); g.addColorStop(1, 'rgb(254 249 195 / 0)');
                    ctx.fillStyle = g;
                    ctx.beginPath(); ctx.moveTo(fx, cy - 8); ctx.lineTo(fx + d * 70, cy - 26); ctx.lineTo(fx + d * 70, cy + 26); ctx.lineTo(fx, cy + 8); ctx.closePath(); ctx.fill();
                }
            }
            const halo = (x, y, rgb, r) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgb(${rgb} / .3)`); g.addColorStop(1, `rgb(${rgb} / 0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
            for (const p of players) if (p.frog && !attract) halo(p.frog.x + T / 2, p.frog.row * T + T / 2, hexRgb(p.color), 50);
            for (const pk of state.pickups) halo(pickupX(pk), pk.row * T + T / 2, pk.kind === 'egg' ? '253 224 71' : hexRgb(POWERUPS[pk.kind].color), 34);
            ctx.restore();
        }
        if (th === 'rain') {
            ctx.strokeStyle = 'rgb(186 230 253 / .35)'; ctx.lineWidth = 1; ctx.beginPath();
            for (const d of rain) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + 14); }
            ctx.stroke();
            if (lightning > 0) { ctx.fillStyle = `rgb(224 242 254 / ${lightning * (Math.sin(t * 60) > 0 ? 0.9 : 0.4)})`; ctx.fillRect(-20, -20, W + 40, 13 * T + 20); }
        }
        if (state.slow > 0) {
            ctx.fillStyle = `rgb(167 139 250 / ${0.12 + Math.sin(t * 4) * 0.04})`; ctx.fillRect(-20, -20, W + 40, 13 * T + 20);
        }
    }

    // HUD strip: one panel per player with lives and a time bar.
    function drawHud(t) {
        ctx.drawImage(bg, 0, 13 * T * DPR, W * DPR, (H - 13 * T) * DPR, 0, 13 * T, W, H - 13 * T);
        const n = players.length, pw = W / n;
        players.forEach((p, i) => {
            const x0 = i * pw + 10, y0 = 13 * T + 10, inner = pw - 20;
            ctx.fillStyle = 'rgb(255 255 255 / .05)'; round(x0 - 4, y0 - 4, inner + 8, 40, 10);
            ctx.font = '800 12px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = p.color;
            const label = n > 1 ? `${p.name} ${p.score}` : 'TIME';
            ctx.fillText(label, x0 + 2, y0 + 14);
            let ix = x0 + 10 + ctx.measureText(label).width;
            ctx.font = '600 11px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
            const chip = (txt, col) => { ctx.fillStyle = col; ctx.fillText(txt, ix, y0 + 14); ix += ctx.measureText(txt).width + 8; };
            chip(`🥚${p.eggs % EGGS_FOR_LIFE}/${EGGS_FOR_LIFE}`, '#fde047');
            if (p.combo > 1) chip(`🔥×${Math.min(4, p.combo)}`, '#fb923c');
            if (p.shield) chip('🛡️', '#38bdf8');
            if (p.double > 0) chip(`✨${Math.ceil(p.double)}`, '#fde047');
            if (state.slow > 0 && i === 0) chip(`⏱️${Math.ceil(state.slow)}`, '#a78bfa');
            for (let k = 0; k < Math.max(0, p.lives - (p.frog ? 1 : 0)); k++) drawFrog(x0 + inner - 18 - k * 20, y0 - 3, 'up', p, 0.5);
            const frac = p.frog ? Math.max(0, p.frog.timer / TIME_LIMIT) : 0;
            const bw = inner - 4, by = y0 + 22;
            ctx.fillStyle = 'rgb(255 255 255 / .08)'; round(x0 + 2, by, bw, 6, 3);
            if (frac > 0) {
                const g = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
                g.addColorStop(0, '#f43f5e'); g.addColorStop(0.4, '#facc15'); g.addColorStop(1, p.color);
                ctx.fillStyle = frac < 0.25 && Math.sin(t * 12) > 0 ? '#fff' : g;
                glow(frac < 0.25 ? '#f43f5e' : p.color, 8); round(x0 + 2, by, bw * frac, 6, 3); noGlow();
            }
            if (!p.frog && p.lives <= 0) { ctx.fillStyle = '#94a3b8'; ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('OUT', x0 + inner, y0 + 14); }
        });
    }

    function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        // One perpetual loop: the scene keeps moving behind the menu and game-over screens.
        if (!paused) { update(dt); draw(); }
        requestAnimationFrame(loop);
    }

    // Initial attract frame.
    newGame(1);
    banner = null;
    if (location.hash === '#two') start2Btn?.focus();
    requestAnimationFrame(t => { last = t; loop(t); });
})();
