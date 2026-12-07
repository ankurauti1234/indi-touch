/* js/christmas.js — Lightweight Christmas Lockscreen Snowfall Engine */

const FLAKES_COUNT = 38;
const TARGET_FRAME_MS = 33; // ~30fps cap for Raspberry Pi efficiency

let canvas = null;
let ctx = null;
let flakes = [];
let rafId = null;
let lastFrameTime = 0;

function createFlake(width, height, randomY = true) {
    return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10,
        r: 1.4 + Math.random() * 2.8,
        vy: 0.45 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.55,
        warm: Math.random() < 0.18 // occasional subtle warm-gold sparkle flake
    };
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

    for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += 0.025;
        f.x += f.vx + Math.sin(f.phase) * 0.3;
        f.y += f.vy;

        if (f.y > h + 8) {
            flakes[i] = createFlake(w, h, false);
            continue;
        }
        if (f.x > w + 8) f.x = -8;
        if (f.x < -8) f.x = w + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.warm
            ? `rgba(243, 201, 105, ${f.alpha * 0.85})`
            : `rgba(255, 250, 240, ${f.alpha})`;
        ctx.fill();
    }
}

function startSnow() {
    if (rafId !== null || !canvas || !ctx) return;
    resizeCanvas();
    if (flakes.length === 0) {
        for (let i = 0; i < FLAKES_COUNT; i++) {
            flakes.push(createFlake(canvas.width, canvas.height, true));
        }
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
    syncSnowState();
}
