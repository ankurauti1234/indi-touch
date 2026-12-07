/**
 * Unified App-Wide Christmas Theme Overlay
 * - Single global GPU-accelerated snowfall layer (body > .xmas-global-snow-layer)
 * - Organic layered SVG snowdrifts (.main-stage & #screensaver)
 * - Screensaver "Merry Christmas" greeting & 10s wallpaper slideshow
 */

const FLAKE_COUNT = 28;
const SLIDESHOW_INTERVAL_MS = 10000;

function createSnowLayer() {
    const layer = document.createElement('div');
    layer.className = 'xmas-global-snow-layer';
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

function initScreensaverSlideshow(screensaver) {
    if (screensaver.querySelector('.xmas-wallpaper-slideshow')) return;

    const container = document.createElement('div');
    container.className = 'xmas-wallpaper-slideshow';
    container.setAttribute('aria-hidden', 'true');

    const slideA = document.createElement('img');
    slideA.className = 'xmas-wp-slide';
    slideA.alt = '';
    slideA.decoding = 'async';

    const slideB = document.createElement('img');
    slideB.className = 'xmas-wp-slide';
    slideB.alt = '';
    slideB.decoding = 'async';

    const scrim = document.createElement('div');
    scrim.className = 'xmas-wallpaper-scrim';

    container.appendChild(slideA);
    container.appendChild(slideB);
    container.appendChild(scrim);
    screensaver.insertBefore(container, screensaver.firstChild);

    const slides = [slideA, slideB];
    let activeLayer = 0;
    let currentIndex = 0;
    let wallpapers = [];
    let rotationTimer = null;
    let isRunning = false;

    function stopSlideshow() {
        isRunning = false;
        if (rotationTimer !== null) {
            clearInterval(rotationTimer);
            rotationTimer = null;
        }
    }

    function showSlide(url, immediate = false) {
        const nextLayer = immediate ? activeLayer : 1 - activeLayer;
        const incoming = slides[nextLayer];
        const outgoing = slides[activeLayer];

        const reveal = () => {
            if (!isRunning) return;
            incoming.classList.add('is-visible');
            if (!immediate && outgoing !== incoming) {
                outgoing.classList.remove('is-visible');
            }
            activeLayer = nextLayer;
        };

        if (incoming.getAttribute('src') === url && incoming.complete) {
            reveal();
            return;
        }

        incoming.onload = reveal;
        incoming.onerror = () => {
            // Skip broken/removed image silently without console spam
        };
        incoming.src = url;
    }

    async function startSlideshow() {
        stopSlideshow();
        isRunning = true;

        try {
            const res = await fetch('/api/wallpaper/slideshow', { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            wallpapers = Array.isArray(data.wallpapers) ? data.wallpapers : [];
        } catch {
            wallpapers = [];
        }

        if (!isRunning) return;

        if (wallpapers.length === 0) {
            screensaver.classList.remove('xmas-has-slideshow');
            document.body.classList.remove('xmas-saver-photo');
            slideA.classList.remove('is-visible');
            slideB.classList.remove('is-visible');
            return;
        }

        screensaver.classList.add('xmas-has-slideshow');
        document.body.classList.add('xmas-saver-photo');
        currentIndex = currentIndex % wallpapers.length;
        showSlide(wallpapers[currentIndex], true);

        if (wallpapers.length > 1) {
            rotationTimer = setInterval(() => {
                if (!screensaver.classList.contains('active')) {
                    stopSlideshow();
                    return;
                }
                currentIndex = (currentIndex + 1) % wallpapers.length;
                showSlide(wallpapers[currentIndex], false);
            }, SLIDESHOW_INTERVAL_MS);
        }
    }

    const observer = new MutationObserver(() => {
        const isActive = screensaver.classList.contains('active');
        if (isActive && !isRunning) {
            startSlideshow();
        } else if (!isActive && (isRunning || rotationTimer !== null)) {
            document.body.classList.remove('xmas-saver-photo');
            stopSlideshow();
        }
    });

    observer.observe(screensaver, { attributes: true, attributeFilter: ['class'] });

    if (screensaver.classList.contains('active')) {
        startSlideshow();
    }
}

function initChristmasTheme() {
    // 1. Clean up any legacy per-view snow layers if present
    document.querySelectorAll('.xmas-snow-layer').forEach((el) => el.remove());

    // 2. Mount single unified global snowfall layer at document body root
    if (!document.body.querySelector('.xmas-global-snow-layer')) {
        document.body.appendChild(createSnowLayer());
    }

    // 3. Bottom snowdrift across main app views (.main-stage)
    const mainStage = document.querySelector('.main-stage');
    if (mainStage && !mainStage.querySelector('.xmas-snow-bank')) {
        mainStage.appendChild(createSnowBank());
    }

    // 4. Screensaver snowdrift, greeting & wallpaper slideshow
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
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
