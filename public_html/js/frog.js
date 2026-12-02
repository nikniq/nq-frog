/* NQ Frog — a canvas Frogger-style game.
 * Grid: 13 columns × 14 rows of 40px, plus a 40px timer strip.
 *   row 0      home bays
 *   rows 1–5   river (logs / turtles)
 *   row 6      safe median
 *   rows 7–11  road (cars / trucks)
 *   row 12     start bank
 *   row 13     HUD
 */
(() => {
    const T = 40, COLS = 13, ROWS = 14;
    const W = COLS * T, H = ROWS * T + 40;
    const START_ROW = 12, TIME_LIMIT = 30; // seconds per trip

    const cv = document.getElementById('canvas');
    const ctx = cv.getContext('2d');
    const $ = id => document.getElementById(id);
    const ov = $('overlay'), ovTitle = $('ov-title'), ovMsg = $('ov-msg'), startBtn = $('start');

    // Lane definitions: row, speed (tiles/s, sign = direction), object length (tiles), gap (tiles), kind.
    const LANES = [
        { row: 1, speed: 1.2, len: 3, gap: 3, kind: 'log' },
        { row: 2, speed: -1.6, len: 2, gap: 2, kind: 'turtle', dive: true },
        { row: 3, speed: 2.0, len: 5, gap: 4, kind: 'log' },
        { row: 4, speed: 0.9, len: 3, gap: 3, kind: 'log' },
        { row: 5, speed: -1.3, len: 3, gap: 2, kind: 'turtle' },
        { row: 7, speed: -1.0, len: 2, gap: 4, kind: 'truck' },
        { row: 8, speed: 1.8, len: 1, gap: 4, kind: 'car', color: '#f472b6' },
        { row: 9, speed: -1.4, len: 1, gap: 3, kind: 'car', color: '#facc15' },
        { row: 10, speed: 1.1, len: 1, gap: 3, kind: 'car', color: '#60a5fa' },
        { row: 11, speed: -0.8, len: 1, gap: 4, kind: 'car', color: '#fb923c' },
    ];

    let state, lanes, frog, last = 0, running = false, paused = false;
    let pops = [], banner = null, muted = localStorage.getItem('frog-muted') === '1';
    const HOP_TIME = 0.1; // seconds per hop animation

    // ---- sound: tiny WebAudio blips, no assets.
    let actx;
    function sfx(kind) {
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
        }[kind];
        let t = actx.currentTime;
        for (const [f, d, type, vol] of tones) {
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = type; o.frequency.setValueAtTime(f, t);
            if (kind === 'splash' || kind === 'splat') o.frequency.exponentialRampToValueAtTime(f / 3, t + d);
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

    function newGame() {
        state = { score: 0, level: 1, lives: 3, homes: [false, false, false, false, false], started: performance.now(), over: false, fly: null, flyTimer: 4 };
        pops = []; banner = { text: 'Level 1', t: 1.5 };
        buildLevel();
        resetFrog();
        hud();
    }

    function buildLevel() {
        const mult = 1 + (state.level - 1) * 0.18;
        lanes = LANES.map(l => {
            const items = [];
            const span = l.len + l.gap;
            const count = Math.ceil(COLS / span) + 1;
            const offset = Math.random() * span;
            for (let i = 0; i < count; i++) items.push({ x: (i * span + offset) * T, w: l.len * T });
            return { ...l, speed: l.speed * mult * T, items, total: count * span * T };
        });
    }

    function resetFrog() {
        frog = { row: START_ROW, x: 6 * T, dir: 'up', furthest: START_ROW, timer: TIME_LIMIT, dying: 0, hop: 0, fromX: 6 * T, fromRow: START_ROW };
    }

    function hud() {
        $('score').textContent = state.score;
        $('level').textContent = state.level;
        $('lives').textContent = state.lives;
        const best = $('best');
        if (state.score > +best.textContent) {
            best.textContent = state.score;
            if (!window.FROG.authed) localStorage.setItem('frog-best', state.score);
        }
    }

    // ---- input
    function hop(d) {
        if (!running || paused || frog.dying || frog.hop > 0) return;
        frog.dir = d;
        frog.fromX = frog.x; frog.fromRow = frog.row; frog.hop = HOP_TIME;
        if (d === 'up' && frog.row > 0) frog.row--;
        else if (d === 'down' && frog.row < START_ROW) frog.row++;
        else if (d === 'left') frog.x = Math.max(0, frog.x - T);
        else if (d === 'right') frog.x = Math.min(W - T, frog.x + T);
        // Off the river, line the frog back up with the grid it drifted from on a log.
        if (frog.row >= 6) frog.x = Math.round(frog.x / T) * T;
        sfx('hop');
        if (frog.row < frog.furthest) { frog.furthest = frog.row; state.score += 10; hud(); }
        if (frog.row === 0) reachTop();
    }
    const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    addEventListener('keydown', e => {
        const k = KEYS[e.key] || KEYS[e.key.toLowerCase?.()];
        if (k && running) { e.preventDefault(); if (!e.repeat) hop(k); }
        if (e.key === 'm' || e.key === 'M') toggleMute();
        if ((e.key === 'p' || e.key === 'P') && running) togglePause();
        if (e.key === 'Enter' && !running) start();
    });
    document.querySelectorAll('.dpad button').forEach(b => b.addEventListener('click', () => hop(b.dataset.d)));
    let touch = null;
    cv.addEventListener('pointerdown', e => { touch = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointerup', e => {
        if (!touch) return;
        const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
        touch = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return hop('up');
        hop(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });
    startBtn.addEventListener('click', () => (paused ? togglePause() : start()));
    // Pause automatically when the tab is hidden.
    document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) togglePause(); });

    function togglePause() {
        paused = !paused;
        if (paused) showOverlay('Paused', 'Press P to resume.', 'Resume');
        else { ov.hidden = true; last = performance.now(); }
    }

    function showOverlay(title, msg, btn) {
        ovTitle.textContent = title;
        ovMsg.textContent = msg;
        startBtn.hidden = !btn;
        if (btn) startBtn.textContent = btn;
        ov.hidden = false;
    }

    function start() {
        newGame();
        ov.hidden = true;
        running = true; paused = false;
        last = performance.now();
        requestAnimationFrame(loop);
    }

    // ---- game logic
    function bayAt(x) {
        const c = x + T / 2;
        for (let i = 0; i < 5; i++) if (Math.abs(c - bayCentre(i)) < T * 0.6) return i;
        return -1;
    }
    // Five bays centred on columns 0, 3, 6, 9, 12.
    function bayCentre(i) { return i * 3 * T + T / 2; }

    function reachTop() {
        const b = bayAt(frog.x);
        if (b < 0 || state.homes[b]) return die('Missed the bay!');
        state.homes[b] = true;
        let pts = 50 + Math.floor(frog.timer) * 2;
        if (state.fly === b) { pts += 200; state.fly = null; sfx('fly'); pop('+200 FLY!', bayCentre(b), T * 1.6, '#f0abfc'); }
        else sfx('home');
        state.score += pts;
        pop('+' + pts, bayCentre(b), T * 1.1);
        if (state.homes.every(Boolean)) {
            state.score += 1000;
            state.level++;
            state.homes = state.homes.map(() => false);
            state.fly = null;
            buildLevel();
            banner = { text: `Level ${state.level}`, sub: '+1000', t: 1.8 };
            sfx('level');
        }
        hud();
        resetFrog();
    }

    function die(reason) {
        if (frog.dying) return;
        frog.dying = 1;
        frog.reason = reason;
        frog.hop = 0;
        sfx(frog.row >= 1 && frog.row <= 5 ? 'splash' : 'splat');
    }

    function afterDeath() {
        state.lives--;
        hud();
        if (state.lives <= 0) return gameOver();
        resetFrog();
    }

    function gameOver() {
        running = false;
        sfx('over');
        const s = state.score;
        const msg = `Final score ${s} — reached level ${state.level}.`;
        showOverlay('Game over', msg, 'Play again');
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
        for (const l of lanes) {
            for (const it of l.items) {
                it.x += l.speed * dt;
                if (l.speed > 0 && it.x > W) it.x -= l.total;
                if (l.speed < 0 && it.x + it.w < 0) it.x += l.total;
            }
        }
        pops = pops.filter(p => (p.t -= dt) > 0);
        stepParts(dt);
        if (banner && (banner.t -= dt) <= 0) banner = null;
        // A fly visits a random empty bay now and then.
        if ((state.flyTimer -= dt) <= 0) {
            const empty = state.homes.map((h, i) => (h ? -1 : i)).filter(i => i >= 0);
            state.fly = state.fly === null && empty.length ? empty[Math.floor(Math.random() * empty.length)] : null;
            state.flyTimer = state.fly === null ? 3 + Math.random() * 4 : 5;
        }
        if (frog.hop > 0) frog.hop = Math.max(0, frog.hop - dt);
        if (frog.dying) {
            frog.dying -= dt;
            if (frog.dying <= 0) { frog.dying = 0; afterDeath(); }
            return;
        }
        frog.timer -= dt;
        if (frog.timer <= 0) return die('Out of time!');
        if (frog.hop > 0) return; // mid-air: can't be hit or drown

        const lane = lanes.find(l => l.row === frog.row);
        const fl = frog.x + 8, fr = frog.x + T - 8;
        if (lane && frog.row >= 7) {
            if (lane.items.some(it => fr > it.x && fl < it.x + it.w)) die('Splat!');
        } else if (lane && frog.row >= 1 && frog.row <= 5) {
            const centre = frog.x + T / 2;
            const ride = lane.items.find(it => centre > it.x && centre < it.x + it.w && !(lane.dive && submerged(it)));
            if (!ride) return die('Splash!');
            frog.x += lane.speed * dt;
            if (frog.x < -T / 2 || frog.x > W - T / 2) die('Swept away!');
        }
    }

    // Diving turtles cycle underwater; each group has its own phase.
    function submerged(it) {
        const t = (performance.now() / 1000 + (it.phase ??= Math.random() * 6)) % 6;
        return t > 4.6;
    }

    // ---- drawing
    let parts = []; // death particles

    function burst(x, y, water) {
        for (let i = 0; i < 18; i++) {
            const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 120;
            parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (water ? 60 : 0), t: 0.7 + Math.random() * 0.4,
                c: water ? (i % 2 ? '#bfdbfe' : '#ffffff') : (i % 2 ? '#4ade80' : '#dc2626'), r: 2 + Math.random() * 3, g: water ? 260 : 0 });
        }
    }
    function stepParts(dt) {
        parts = parts.filter(p => (p.t -= dt) > 0);
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.96; p.vy *= p.g ? 1 : 0.96; }
    }

    // Static background (grass, road, curbs) is drawn once to an offscreen canvas.
    const bg = document.createElement('canvas');
    bg.width = W; bg.height = H;
    (function paintBackground() {
        const b = bg.getContext('2d');
        const grass = (y, h) => {
            const g = b.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, '#3f7d2c'); g.addColorStop(1, '#2f6321');
            b.fillStyle = g; b.fillRect(0, y, W, h);
            for (let i = 0; i < W * h / 60; i++) {
                b.fillStyle = Math.random() < 0.5 ? 'rgb(255 255 255 / .06)' : 'rgb(0 0 0 / .08)';
                const gx = Math.random() * W, gy = y + Math.random() * h;
                b.fillRect(gx, gy, 1.5, 3 + Math.random() * 3);
            }
            for (let i = 0; i < W / 40; i++) {
                const fx = Math.random() * W, fy = y + 6 + Math.random() * (h - 12);
                b.fillStyle = ['#fde047', '#f9a8d4', '#ffffff'][i % 3];
                b.beginPath(); b.arc(fx, fy, 1.8, 0, 7); b.fill();
            }
        };
        // top bank with hedge
        grass(0, T);
        b.fillStyle = '#1f4d17';
        for (let x = 0; x < W; x += 10) { b.beginPath(); b.arc(x + 5, 6, 8, 0, 7); b.fill(); }
        // median + start bank
        grass(6 * T, T); grass(12 * T, T);
        // road
        const rg = b.createLinearGradient(0, 7 * T, 0, 12 * T);
        rg.addColorStop(0, '#2b2f36'); rg.addColorStop(1, '#1d2026');
        b.fillStyle = rg; b.fillRect(0, 7 * T, W, 5 * T);
        for (let i = 0; i < 1400; i++) { b.fillStyle = `rgb(255 255 255 / ${Math.random() * 0.05})`; b.fillRect(Math.random() * W, 7 * T + Math.random() * 5 * T, 2, 2); }
        // curbs
        for (const y of [7 * T, 12 * T - 4]) for (let x = 0; x < W; x += 20) { b.fillStyle = (x / 20) % 2 ? '#e5e7eb' : '#dc2626'; b.fillRect(x, y, 20, 4); }
        // lane dashes
        b.fillStyle = '#e5e7eb';
        for (let r = 8; r <= 11; r++) for (let x = 6; x < W; x += 40) b.fillRect(x, r * T - 1.5, 22, 3);
        // HUD
        b.fillStyle = '#0b0f19'; b.fillRect(0, 13 * T, W, H - 13 * T);
    })();

    function drawWater(t) {
        const g = ctx.createLinearGradient(0, T, 0, 6 * T);
        g.addColorStop(0, '#1d4ed8'); g.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = g; ctx.fillRect(0, T, W, 5 * T);
        ctx.strokeStyle = 'rgb(255 255 255 / .12)'; ctx.lineWidth = 2;
        for (let r = 1; r <= 5; r++) {
            const dir = r % 2 ? 1 : -1;
            for (let k = 0; k < 2; k++) {
                const y = r * T + 12 + k * 16;
                ctx.beginPath();
                for (let x = -20; x <= W + 20; x += 10) {
                    const yy = y + Math.sin((x + t * 40 * dir) / 22 + r + k * 2) * 2.5;
                    x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
                }
                ctx.stroke();
            }
        }
    }

    function shadow(x, y, w, h) { ctx.fillStyle = 'rgb(0 0 0 / .28)'; round(x + 3, y + 4, w, h, 8); }

    function drawLog(x, y, w) {
        shadow(x, y + 7, w, T - 14);
        const g = ctx.createLinearGradient(0, y + 6, 0, y + T - 6);
        g.addColorStop(0, '#a16207'); g.addColorStop(0.5, '#7c4a12'); g.addColorStop(1, '#4a2c0a');
        ctx.fillStyle = g; round(x, y + 6, w, T - 12, 12);
        ctx.strokeStyle = 'rgb(0 0 0 / .25)'; ctx.lineWidth = 1.5;
        for (let i = 0; i < w / 26; i++) { ctx.beginPath(); ctx.moveTo(x + 14 + i * 26, y + 13); ctx.lineTo(x + 30 + i * 26, y + 13); ctx.moveTo(x + 6 + i * 26, y + 26); ctx.lineTo(x + 20 + i * 26, y + 26); ctx.stroke(); }
        // cut end rings
        const ex = x + w - 9;
        ctx.fillStyle = '#d6a868'; ctx.beginPath(); ctx.ellipse(ex, y + T / 2, 7, 13, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 1;
        for (const r of [4, 8]) { ctx.beginPath(); ctx.ellipse(ex, y + T / 2, r * 0.5, r, 0, 0, 7); ctx.stroke(); }
    }

    function drawTurtle(cx, cy, faceRight, t) {
        const legs = Math.sin(t * 10) * 2;
        ctx.fillStyle = '#4d7c0f';
        for (const [lx, ly] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) { ctx.beginPath(); ctx.ellipse(cx + lx + (ly < 0 ? legs : -legs), cy + ly, 5, 4, 0, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.arc(cx + (faceRight ? 16 : -16), cy, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx + (faceRight ? 19 : -19), cy - 2, 1.4, 0, 7); ctx.fill();
        const g = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 14);
        g.addColorStop(0, '#22c55e'); g.addColorStop(1, '#14532d');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 13, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgb(0 0 0 / .35)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(cx - 6, cy - 5); ctx.lineTo(cx + 6, cy - 5); ctx.lineTo(cx + 8, cy + 4); ctx.lineTo(cx - 8, cy + 4); ctx.closePath(); ctx.stroke();
    }

    function drawVehicle(l, it, y) {
        const right = l.speed > 0, x = it.x + 2, w = it.w - 4, top = y + 6, h = T - 12;
        shadow(x, top, w, h);
        // wheels
        ctx.fillStyle = '#0a0a0a';
        for (const wx of l.kind === 'truck' ? [x + 8, x + w / 2, x + w - 16] : [x + 6, x + w - 14]) { ctx.fillRect(wx, top - 3, 9, 4); ctx.fillRect(wx, top + h - 1, 9, 4); }
        if (l.kind === 'truck') {
            const cabW = 22, cabX = right ? x + w - cabW : x;
            ctx.fillStyle = '#e5e7eb'; round(right ? x : x + cabW + 2, top, w - cabW - 2, h, 4);
            ctx.fillStyle = '#cbd5e1'; for (let i = 1; i < 4; i++) ctx.fillRect((right ? x : x + cabW + 2) + i * (w - cabW) / 4, top + 3, 1.5, h - 6);
            ctx.fillStyle = '#dc2626'; round(cabX, top + 1, cabW, h - 2, 6);
            ctx.fillStyle = '#93c5fd'; ctx.fillRect(right ? cabX + cabW - 8 : cabX + 3, top + 5, 5, h - 10);
        } else {
            const g = ctx.createLinearGradient(0, top, 0, top + h);
            g.addColorStop(0, l.color); g.addColorStop(1, shade(l.color));
            ctx.fillStyle = g; round(x, top, w, h, 9);
            ctx.fillStyle = 'rgb(15 23 42 / .75)';
            round(right ? x + w - 16 : x + 9, top + 4, 7, h - 8, 2);  // windscreen
            round(right ? x + 6 : x + w - 12, top + 5, 5, h - 10, 2);  // rear window
            ctx.fillStyle = 'rgb(255 255 255 / .25)'; ctx.fillRect(x + 12, top + 3, w - 24, 3);
        }
        // headlights + beams
        const fx = right ? x + w : x;
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(fx - (right ? 3 : 0), top + 3, 3, 4); ctx.fillRect(fx - (right ? 3 : 0), top + h - 7, 3, 4);
        const beam = ctx.createLinearGradient(fx, 0, fx + (right ? 40 : -40), 0);
        beam.addColorStop(0, 'rgb(254 240 138 / .25)'); beam.addColorStop(1, 'rgb(254 240 138 / 0)');
        ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(fx, top + 4); ctx.lineTo(fx + (right ? 40 : -40), top - 4); ctx.lineTo(fx + (right ? 40 : -40), top + h + 4); ctx.lineTo(fx, top + h - 4); ctx.fill();
        ctx.fillStyle = '#ef4444'; const bx = right ? x : x + w - 2; ctx.fillRect(bx, top + 3, 2, 4); ctx.fillRect(bx, top + h - 7, 2, 4);
    }
    function shade(hex) {
        const n = parseInt(hex.slice(1), 16), f = 0.65;
        return `rgb(${((n >> 16) & 255) * f | 0} ${((n >> 8) & 255) * f | 0} ${(n & 255) * f | 0})`;
    }

    function drawLilyPad(cx, cy) {
        ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 15, 0.35, Math.PI * 2 - 0.1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#166534'; ctx.lineWidth = 1;
        for (let a = 0.8; a < 6; a += 0.9) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13); ctx.stroke(); }
    }

    function draw() {
        const t = performance.now() / 1000;
        ctx.drawImage(bg, 0, 0);
        drawWater(t);

        // home bays: water inlets cut into the hedge, with lily pads
        for (let i = 0; i < 5; i++) {
            const cx = bayCentre(i);
            ctx.fillStyle = '#1d4ed8'; round(cx - T * 0.72, 10, T * 1.44, T, 10);
            drawLilyPad(cx, T / 2 + 6);
            if (state.homes[i]) drawFrog(cx - T / 2, 4, 'down', '#86efac');
            else if (state.fly === i) {
                const wob = Math.sin(t * 40) * 2, hover = Math.sin(t * 4) * 2;
                ctx.fillStyle = 'rgb(229 231 235 / .8)';
                ctx.beginPath(); ctx.ellipse(cx - 6, T / 2 - 2 + wob + hover, 6, 3, -0.5, 0, 7); ctx.ellipse(cx + 6, T / 2 - 2 - wob + hover, 6, 3, 0.5, 0, 7); ctx.fill();
                ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.ellipse(cx, T / 2 + 2 + hover, 4, 7, 0, 0, 7); ctx.fill();
                ctx.fillStyle = 'rgb(253 224 71 / .25)'; ctx.beginPath(); ctx.arc(cx, T / 2 + 2, 16 + Math.sin(t * 6) * 2, 0, 7); ctx.fill();
            }
        }

        // lanes
        for (const l of lanes) {
            const y = l.row * T;
            for (const it of l.items) {
                if (it.x > W + 10 || it.x + it.w < -10) continue;
                if (l.kind === 'log') drawLog(it.x, y, it.w);
                else if (l.kind === 'turtle') {
                    const sub = l.dive && submerged(it);
                    ctx.globalAlpha = sub ? 0.22 : 1;
                    for (let k = 0; k < it.w / T; k++) drawTurtle(it.x + k * T + T / 2, y + T / 2, l.speed > 0, t + k);
                    ctx.globalAlpha = 1;
                } else drawVehicle(l, it, y);
            }
        }

        // frog
        if (frog.dying) {
            if (!frog.burst) { frog.burst = true; burst(frog.x + T / 2, frog.row * T + T / 2, frog.row >= 1 && frog.row <= 5); }
            ctx.textAlign = 'center'; ctx.font = 'bold 18px Inter, sans-serif';
            ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
            const rx = Math.min(W - 70, Math.max(70, frog.x + T / 2)), ry = frog.row * T - 6;
            ctx.strokeText(frog.reason, rx, ry); ctx.fillText(frog.reason, rx, ry);
        } else {
            const k = frog.hop > 0 ? 1 - frog.hop / HOP_TIME : 1;
            const fx = frog.hop > 0 ? frog.fromX + (frog.x - frog.fromX) * k : frog.x;
            const fy = (frog.hop > 0 ? frog.fromRow + (frog.row - frog.fromRow) * k : frog.row) * T;
            const lift = Math.sin(k * Math.PI);
            ctx.fillStyle = 'rgb(0 0 0 / .3)'; ctx.beginPath(); ctx.ellipse(fx + T / 2 + 2, fy + T / 2 + 6, 13 - lift * 3, 9 - lift * 2, 0, 0, 7); ctx.fill();
            const sc = 1 + lift * 0.25;
            drawFrog(fx - (sc - 1) * T / 2, fy - (sc - 1) * T / 2 - lift * 6, frog.dir, '#4ade80', sc, lift > 0);
        }
        for (const p of parts) { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;

        // score pop-ups
        ctx.textAlign = 'center'; ctx.font = 'bold 18px Inter, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgb(0 0 0 / .7)';
        for (const p of pops) {
            ctx.globalAlpha = p.t; ctx.fillStyle = p.color;
            const py = p.y - (1 - p.t) * 30;
            ctx.strokeText(p.text, p.x, py); ctx.fillText(p.text, p.x, py);
        }
        ctx.globalAlpha = 1;

        // level banner
        if (banner) {
            ctx.globalAlpha = Math.min(1, banner.t);
            const g = ctx.createLinearGradient(0, 0, W, 0);
            g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(0.5, 'rgb(0 0 0 / .7)'); g.addColorStop(1, 'rgb(0 0 0 / 0)');
            ctx.fillStyle = g; ctx.fillRect(0, 6 * T - 10, W, T + 20);
            ctx.fillStyle = '#fde047'; ctx.font = 'bold 32px Inter, sans-serif';
            ctx.fillText(banner.text + (banner.sub ? '  ' + banner.sub : ''), W / 2, 6 * T + 30);
            ctx.globalAlpha = 1;
        }

        // HUD: lives + timer
        ctx.drawImage(bg, 0, 13 * T, W, H - 13 * T, 0, 13 * T, W, H - 13 * T);
        for (let i = 0; i < state.lives - 1; i++) drawFrog(12 + i * 28, 13 * T + 8, 'up', '#4ade80', 0.6);
        const frac = Math.max(0, frog.timer / TIME_LIMIT), bw = W / 2, bx = W - 12 - bw, by = 13 * T + 14;
        ctx.fillStyle = '#1f2937'; round(bx, by, bw, 12, 6);
        const tg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        tg.addColorStop(0, '#ef4444'); tg.addColorStop(0.35, '#facc15'); tg.addColorStop(1, '#22c55e');
        ctx.fillStyle = frac < 0.25 && Math.sin(t * 12) > 0 ? '#fff' : tg;
        if (frac > 0) round(bx + bw * (1 - frac), by, bw * frac, 12, 6);
        ctx.fillStyle = '#9ca3af'; ctx.font = '600 13px Inter, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText('TIME', bx - 8, by + 11);
    }

    function round(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }

    function drawFrog(x, y, dir, color, s = 1, stretched = false) {
        ctx.save();
        ctx.translate(x + (T * s) / 2, y + (T * s) / 2);
        ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir]);
        ctx.scale(s, s);
        const leg = stretched ? 6 : 0;
        ctx.fillStyle = '#166534';
        // back legs (folded or kicked out mid-hop) and front feet
        for (const m of [-1, 1]) {
            ctx.beginPath(); ctx.ellipse(m * 12, 10 + leg, 5, 8 + leg / 2, m * 0.5, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(m * 15, 17 + leg * 1.4, 4, 3, 0, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(m * 11, -9 - leg / 2, 3.5, 6, -m * 0.4, 0, 7); ctx.fill();
        }
        const g = ctx.createRadialGradient(-3, -3, 2, 0, 2, 15);
        g.addColorStop(0, '#bbf7d0'); g.addColorStop(0.35, color); g.addColorStop(1, '#15803d');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 2, 11, 14, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgb(21 128 61 / .6)';
        for (const [sx, sy] of [[-4, 5], [5, 8], [1, -1]]) { ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, 7); ctx.fill(); }
        for (const m of [-1, 1]) {
            ctx.fillStyle = color; ctx.beginPath(); ctx.arc(m * 6, -10, 5, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m * 6, -11, 3.5, 0, 7); ctx.fill();
            ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(m * 6, -12, 2, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m * 6 + 0.8, -12.8, 0.7, 0, 7); ctx.fill();
        }
        ctx.restore();
    }

    function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!paused) { update(dt); draw(); }
        if (running) requestAnimationFrame(loop);
        else draw();
    }

    // Initial attract frame.
    newGame();
    draw();
})();
