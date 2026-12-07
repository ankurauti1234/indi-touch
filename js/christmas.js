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
        const sizePx = tier === 0 ? 4.5 : tier === 1 ? 6.5 : 8.5;
        const opacity = tier === 0 ? 0.35 : tier === 1 ? 0.52 : 0.7;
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

function createSnowBank() {
    const bank = document.createElement('div');
    bank.className = 'xmas-snow-bank';
    bank.setAttribute('aria-hidden', 'true');
    bank.innerHTML = `
        <svg viewBox="0 0 1200 60" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <path class="xmas-snow-ridge-back" d="M0,22 C95,8 175,38 295,28 C410,18 485,4 615,24 C735,42 825,14 955,20 C1060,25 1130,6 1200,18 L1200,60 L0,60 Z"/>
            <path class="xmas-snow-ridge-front" d="M0,36 C125,24 215,46 355,34 C465,24 560,44 695,30 C815,18 910,44 1045,33 C1115,27 1160,38 1200,30 L1200,60 L0,60 Z"/>
        </svg>
    `;
    return bank;
}

function initChristmasTheme() {
    const homeView = document.getElementById('view-home');
    if (homeView) {
        if (!homeView.querySelector('.xmas-snow-layer')) {
            homeView.appendChild(createSnowLayer());
        }
        if (!homeView.querySelector('.xmas-snow-bank')) {
            homeView.appendChild(createSnowBank());
        }
    }

    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        if (!screensaver.querySelector('.xmas-snow-layer')) {
            screensaver.appendChild(createSnowLayer());
        }
        if (!screensaver.querySelector('.xmas-snow-bank')) {
            screensaver.appendChild(createSnowBank());
        }
        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock && !saverClock.querySelector('.xmas-saver-badge')) {
            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.innerHTML = `
                <span class="material-symbols-rounded">ac_unit</span>
                <span>Merry Christmas</span>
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
