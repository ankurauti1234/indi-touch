/**
 * Modular Christmas Theme Overlay
 * Strictly scoped to:
 *   1. #view-home (Main Page / Members View)
 *   2. #screensaver (Screensaver View)
 *
 * Uses pure CSS GPU-accelerated keyframe animations (zero rAF / canvas loops).
 */

const FLAKE_COUNT = 26;

function createSnowLayer() {
    const layer = document.createElement('div');
    layer.className = 'xmas-snow-layer';
    layer.setAttribute('aria-hidden', 'true');

    const frag = document.createDocumentFragment();

    for (let i = 0; i < FLAKE_COUNT; i++) {
        const flake = document.createElement('span');
        flake.className = 'xmas-flake';

        // Evenly spread horizontal positions with subtle deterministic offset
        const leftPct = ((i + 0.5) / FLAKE_COUNT) * 100 + ((i % 3) - 1) * 1.4;
        const clampedLeft = Math.max(1, Math.min(99, leftPct));

        // 3 depth tiers for subtle parallax feel without blur filters
        const tier = i % 3;
        const sizePx = tier === 0 ? 3 : tier === 1 ? 4.5 : 6;
        const opacity = tier === 0 ? 0.32 : tier === 1 ? 0.48 : 0.65;
        const durationSec = tier === 0 ? 15 + (i % 4) : tier === 1 ? 11 + (i % 3) : 8.5 + (i % 3);
        const delaySec = -((i * 1.37) % durationSec);
        const driftPx = ((i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 4));

        flake.style.setProperty('--x', `${clampedLeft.toFixed(1)}%`);
        flake.style.setProperty('--s', `${sizePx}px`);
        flake.style.setProperty('--o', `${opacity}`);
        flake.style.setProperty('--dur', `${durationSec}s`);
        flake.style.setProperty('--delay', `${delaySec.toFixed(2)}s`);
        flake.style.setProperty('--dx', `${driftPx}px`);

        frag.appendChild(flake);
    }

    layer.appendChild(frag);
    return layer;
}

function initChristmasTheme() {
    const homeView = document.getElementById('view-home');
    if (homeView) {
        if (!homeView.querySelector('.xmas-snow-layer')) {
            homeView.appendChild(createSnowLayer());
        }
        if (!homeView.querySelector('.xmas-home-accent')) {
            const accent = document.createElement('div');
            accent.className = 'xmas-home-accent';
            accent.setAttribute('aria-hidden', 'true');
            accent.innerHTML = `
                <span class="xmas-home-line"></span>
                <span class="xmas-home-pill">
                    <span class="material-symbols-rounded">ac_unit</span>
                    <span>Happy Holidays</span>
                </span>
                <span class="xmas-home-line"></span>
            `;
            homeView.insertBefore(accent, homeView.firstChild);
        }
    }

    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        if (!screensaver.querySelector('.xmas-snow-layer')) {
            screensaver.appendChild(createSnowLayer());
        }
        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock && !saverClock.querySelector('.xmas-saver-badge')) {
            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.innerHTML = `
                <span class="material-symbols-rounded">ac_unit</span>
                <span>Season's Greetings</span>
            `;
            saverClock.insertBefore(badge, saverClock.firstChild);
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChristmasTheme);
} else {
    initChristmasTheme();
}
