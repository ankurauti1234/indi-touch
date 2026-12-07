/* js/christmas.js — Layered Winter Parallax Snowfall & Dynamic Holiday Greeting */

const TARGET_FRAME_MS = 33; // ~30 FPS cap for smooth Raspberry Pi performance
const LAYER_COUNTS = {
    far: 24,
    mid: 18,
    near: 8,
    stars: 10
};

let canvas = null;
let ctx = null;
let flakes = [];
let stars = [];
let rafId = null;
let lastFrameTime = 0;

function createFlake(width, height, layer, randomY = true) {
    const cfg = layer === 'near'
        ? { rMin: 3.4, rMax: 5.8, vyMin: 1.0, vyMax: 1.65, alphaMin: 0.22, alphaMax: 0.42, sway: 0.65 }
        : layer === 'mid'
            ? { rMin: 1.8, rMax: 3.1, vyMin: 0.65, vyMax: 1.1, alphaMin: 0.42, alphaMax: 0.72, sway: 0.4 }
            : { rMin: 0.9, rMax: 1.7, vyMin: 0.35, vyMax: 0.65, alphaMin: 0.25, alphaMax: 0.5, sway: 0.2 };

    return {
        layer,
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -14,
        r: cfg.rMin + Math.random() * (cfg.rMax - cfg.rMin),
        vy: cfg.vyMin + Math.random() * (cfg.vyMax - cfg.vyMin),
        vx: (Math.random() - 0.5) * 0.28,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.02,
        sway: cfg.sway,
        alpha: cfg.alphaMin + Math.random() * (cfg.alphaMax - cfg.alphaMin),
        crystal: layer === 'mid' && Math.random() < 0.28,
        warm: layer !== 'far' && Math.random() < 0.18
    };
}

function createStar(width, height) {
    return {
        x: Math.random() * width,
        y: Math.random() * (height * 0.68),
        r: 0.9 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.025 + Math.random() * 0.035,
        gold: Math.random() < 0.55
    };
}

function drawCrystalFlake(x, y, r, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    const arm = r * 1.65;
    for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI) / 3;
        const dx = Math.cos(angle) * arm;
        const dy = Math.sin(angle) * arm;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
    }
    ctx.restore();
}

function drawBokehFlake(f) {
    const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.1);
    const rgb = f.warm ? '243, 201, 105' : '255, 250, 240';
    grad.addColorStop(0, `rgba(${rgb}, ${f.alpha})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${f.alpha * 0.45})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
}

function shouldAnimate() {
    const saver = document.getElementById('screensaver');
    if (!saver || !saver.classList.contains('active')) return false;
    if (document.body.classList.contains('reduce-animations')) return false;
    return true;
}

function resizeCanvas() {
    if (!canvas) return;
    const saver = document.getElementById('screensaver');
    const w = saver?.clientWidth || 1024;
    const h = saver?.clientHeight || 600;
    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
    }
}

function seedParticles() {
    if (!canvas) return;
    const w = canvas.width || 1024;
    const h = canvas.height || 600;
    flakes = [];
    stars = [];

    for (let i = 0; i < LAYER_COUNTS.far; i++) flakes.push(createFlake(w, h, 'far', true));
    for (let i = 0; i < LAYER_COUNTS.mid; i++) flakes.push(createFlake(w, h, 'mid', true));
    for (let i = 0; i < LAYER_COUNTS.near; i++) flakes.push(createFlake(w, h, 'near', true));
    for (let i = 0; i < LAYER_COUNTS.stars; i++) stars.push(createStar(w, h));
}

function step(timestamp) {
    if (!shouldAnimate()) {
        stopSnow();
        return;
    }

    rafId = requestAnimationFrame(step);

    if (timestamp - lastFrameTime < TARGET_FRAME_MS) return;
    lastFrameTime = timestamp;

    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Subtle twinkling winter sky stars
    for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.phase += s.speed;
        const a = 0.15 + ((Math.sin(s.phase) + 1) * 0.5) * 0.55;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.gold
            ? `rgba(243, 201, 105, ${a})`
            : `rgba(235, 248, 245, ${a})`;
        ctx.fill();
    }

    // 3-depth parallax snowflakes
    for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += 0.025;
        f.rot += f.rotSpeed;
        f.x += f.vx + Math.sin(f.phase) * f.sway;
        f.y += f.vy;

        if (f.y > h + 16) {
            flakes[i] = createFlake(w, h, f.layer, false);
            continue;
        }
        if (f.x > w + 16) f.x = -16;
        if (f.x < -16) f.x = w + 16;

        if (f.layer === 'near') {
            drawBokehFlake(f);
        } else if (f.crystal) {
            const color = f.warm
                ? `rgba(243, 201, 105, ${f.alpha})`
                : `rgba(244, 250, 255, ${f.alpha})`;
            drawCrystalFlake(f.x, f.y, f.r, f.rot, color);
        } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = f.warm
                ? `rgba(243, 201, 105, ${f.alpha * 0.85})`
                : `rgba(255, 250, 242, ${f.alpha})`;
            ctx.fill();
        }
    }
}

export function updateChristmasGreeting() {
    const el = document.getElementById('xmas-greeting-text');
    if (!el) return;

    const now = new Date();
    const month = now.getMonth(); // 0-indexed (11 = Dec)
    const day = now.getDate();

    let text = "Season's Greetings";
    if (month === 11) {
        if (day < 24) {
            const daysLeft = 25 - day;
            text = `${daysLeft} ${daysLeft === 1 ? 'Day' : 'Days'} to Christmas`;
        } else if (day === 24) {
            text = 'Christmas Eve • Warm Wishes';
        } else if (day === 25) {
            text = 'Merry Christmas';
        } else {
            text = 'Merry & Bright • Happy Holidays';
        }
    } else if (month === 0 && day <= 7) {
        text = 'Happy Holidays & New Year';
    }

    if (el.textContent !== text) {
        el.textContent = text;
    }
}

function startSnow() {
    if (rafId !== null || !canvas || !ctx) return;
    resizeCanvas();
    if (flakes.length === 0) {
        seedParticles();
    }
    lastFrameTime = 0;
    rafId = requestAnimationFrame(step);
}

function stopSnow() {
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
}

function syncSnowState() {
    updateChristmasGreeting();
    if (shouldAnimate()) {
        startSnow();
    } else {
        stopSnow();
    }
}

export function initChristmasTheme() {
    canvas = document.getElementById('xmas-snow-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;

    const saver = document.getElementById('screensaver');
    if (saver) {
        const saverObserver = new MutationObserver(syncSnowState);
        saverObserver.observe(saver, { attributes: true, attributeFilter: ['class'] });
    }

    const bodyObserver = new MutationObserver(syncSnowState);
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    window.addEventListener('resize', resizeCanvas);
    updateChristmasGreeting();
    setInterval(updateChristmasGreeting, 60000);
    syncSnowState();
}
