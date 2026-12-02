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
    function draw() {
        // backgrounds
        ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, T, W, 5 * T);           // river
        ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, W, T);               // top bank
        ctx.fillStyle = '#6d28d9'; ctx.fillRect(0, 6 * T, W, T);           // median
        ctx.fillStyle = '#111827'; ctx.fillRect(0, 7 * T, W, 5 * T);       // road
        ctx.fillStyle = '#6d28d9'; ctx.fillRect(0, 12 * T, W, T);          // start
        ctx.fillStyle = '#000'; ctx.fillRect(0, 13 * T, W, H - 13 * T);    // HUD

        // lane markings
        ctx.strokeStyle = '#4b5563'; ctx.setLineDash([16, 16]); ctx.lineWidth = 2;
        for (let r = 8; r <= 11; r++) { ctx.beginPath(); ctx.moveTo(0, r * T); ctx.lineTo(W, r * T); ctx.stroke(); }
        ctx.setLineDash([]);

        // home bays
        for (let i = 0; i < 5; i++) {
            const cx = bayCentre(i);
            ctx.fillStyle = '#1e3a8a';
            ctx.fillRect(cx - T * 0.7, 6, T * 1.4, T - 6);
            if (state.homes[i]) drawFrog(cx - T / 2, 0, 'up', '#86efac');
            else if (state.fly === i) {
                const wob = Math.sin(performance.now() / 80) * 2;
                ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.ellipse(cx - 6, T / 2 - 4 + wob, 6, 3, -0.5, 0, 7); ctx.ellipse(cx + 6, T / 2 - 4 - wob, 6, 3, 0.5, 0, 7); ctx.fill();
                ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.ellipse(cx, T / 2, 4, 7, 0, 0, 7); ctx.fill();
            }
        }

        // lanes
        for (const l of lanes) {
            const y = l.row * T;
            for (const it of l.items) {
                if (l.kind === 'log') {
                    ctx.fillStyle = '#92400e'; round(it.x, y + 6, it.w, T - 12, 10);
                    ctx.fillStyle = '#b45309'; ctx.fillRect(it.x + 8, y + 14, it.w - 16, 3);
                } else if (l.kind === 'turtle') {
                    if (l.dive && submerged(it)) { ctx.globalAlpha = 0.25; }
                    for (let k = 0; k < it.w / T; k++) {
                        ctx.fillStyle = '#065f46'; ctx.beginPath(); ctx.arc(it.x + k * T + T / 2, y + T / 2, T * 0.38, 0, 7); ctx.fill();
                        ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(it.x + k * T + T / 2, y + T / 2, T * 0.24, 0, 7); ctx.fill();
                    }
                    ctx.globalAlpha = 1;
                } else {
                    ctx.fillStyle = l.kind === 'truck' ? '#e5e7eb' : l.color;
                    round(it.x + 2, y + 7, it.w - 4, T - 14, 6);
                    ctx.fillStyle = '#0f172a';
                    const front = l.speed > 0 ? it.x + it.w - 14 : it.x + 6;
                    ctx.fillRect(front, y + 11, 8, T - 22);
                }
            }
        }

        // frog
        if (frog.dying) {
            ctx.fillStyle = '#ef4444'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('✖', frog.x + T / 2, frog.row * T + 30);
            ctx.font = 'bold 18px Inter, sans-serif'; ctx.fillStyle = '#fff';
            ctx.fillText(frog.reason, Math.min(W - 70, Math.max(70, frog.x + T / 2)), frog.row * T - 6);
        } else {
            // Ease between the old and new tile, with a little jump scale.
            const k = frog.hop > 0 ? 1 - frog.hop / HOP_TIME : 1;
            const fx = frog.hop > 0 ? frog.fromX + (frog.x - frog.fromX) * k : frog.x;
            const fy = (frog.hop > 0 ? frog.fromRow + (frog.row - frog.fromRow) * k : frog.row) * T;
            const sc = 1 + Math.sin(k * Math.PI) * 0.25;
            drawFrog(fx - (sc - 1) * T / 2, fy - (sc - 1) * T / 2, frog.dir, '#4ade80', sc);
        }

        // score pop-ups
        ctx.textAlign = 'center'; ctx.font = 'bold 18px Inter, sans-serif';
        for (const p of pops) {
            ctx.globalAlpha = p.t; ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.x, p.y - (1 - p.t) * 30);
        }
        ctx.globalAlpha = 1;

        // level banner
        if (banner) {
            ctx.globalAlpha = Math.min(1, banner.t);
            ctx.fillStyle = 'rgb(0 0 0 / .6)'; ctx.fillRect(0, 6 * T - 10, W, T + 20);
            ctx.fillStyle = '#fde047'; ctx.font = 'bold 32px Inter, sans-serif';
            ctx.fillText(banner.text + (banner.sub ? '  ' + banner.sub : ''), W / 2, 6 * T + 30);
            ctx.globalAlpha = 1;
        }

        // HUD timer bar
        const frac = Math.max(0, frog.timer / TIME_LIMIT);
        ctx.fillStyle = frac < 0.25 ? '#ef4444' : '#22c55e';
        ctx.fillRect(W - 12 - (W / 2) * frac, 13 * T + 14, (W / 2) * frac, 12);
        ctx.fillStyle = '#fff'; ctx.font = '600 16px Inter, sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('TIME', 12, 13 * T + 26);
        for (let i = 0; i < state.lives - 1; i++) drawFrog(70 + i * 28, 13 * T + 6, 'up', '#4ade80', 0.6);
    }

    function round(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }

    function drawFrog(x, y, dir, color, s = 1) {
        ctx.save();
        ctx.translate(x + (T * s) / 2, y + (T * s) / 2);
        ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir]);
        ctx.scale(s, s);
        ctx.fillStyle = '#15803d';
        [[-13, -10], [13, -10], [-13, 11], [13, 11]].forEach(([lx, ly]) => { ctx.beginPath(); ctx.ellipse(lx, ly, 5, 7, 0, 0, 7); ctx.fill(); });
        ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 2, 11, 14, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; [[-6, -10], [6, -10]].forEach(([ex, ey]) => { ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#000'; [[-6, -11], [6, -11]].forEach(([ex, ey]) => { ctx.beginPath(); ctx.arc(ex, ey, 2, 0, 7); ctx.fill(); });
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
