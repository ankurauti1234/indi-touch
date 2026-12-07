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

function createHollySvg(width = 34, height = 22) {
    return `<svg width="${width}" height="${height}" viewBox="0 0 40 26" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 14 C12 6, 4 6, 2 11 C6 12, 7 16, 4 19 C10 20, 14 17, 18 14 Z" fill="#1F5E3B" stroke="#133D26" stroke-width="1"/>
        <path d="M22 14 C28 6, 36 6, 38 11 C34 12, 33 16, 36 19 C30 20, 26 17, 22 14 Z" fill="#277349" stroke="#133D26" stroke-width="1"/>
        <path d="M8 12 L16 14 M32 12 L24 14" stroke="#D4AF37" stroke-width="0.9" stroke-linecap="round" opacity="0.75"/>
        <circle cx="20" cy="13" r="3.2" fill="#B53338"/>
        <circle cx="17" cy="17.2" r="2.8" fill="#9E2A2B"/>
        <circle cx="23" cy="17.2" r="2.8" fill="#9E2A2B"/>
        <circle cx="19.2" cy="12" r="0.9" fill="#FFD6D6"/>
    </svg>`;
}

function createNavStockingSvg() {
    return `<svg width="42" height="44" viewBox="0 0 44 46" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 4 L14 8" stroke="#D4AF37" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M13 10 H27 V24 C27 29, 32 31, 32 36 C32 40, 27 42, 21 42 C15 42, 12 38, 12 33 V10 Z" fill="#9E2A2B" stroke="#D4AF37" stroke-width="1.2"/>
        <rect x="11" y="7" width="18" height="6.5" rx="3" fill="#FFF8EB" stroke="#D4AF37" stroke-width="1"/>
        <path d="M29 14 C34 11, 38 14, 37 19" stroke="#FFF8EB" stroke-width="3" stroke-linecap="round"/>
        <path d="M29 14 C34 11, 38 14, 37 19" stroke="#B53338" stroke-width="3" stroke-dasharray="2.5 2.5" stroke-linecap="round"/>
        <circle cx="16" cy="16" r="1.8" fill="#277349"/>
        <circle cx="18.5" cy="17.5" r="1.5" fill="#E5C158"/>
    </svg>`;
}

function createCornerOrnamentSvg() {
    return `<svg width="48" height="48" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M50 4 C38 4, 28 9, 20 18" stroke="#1F5E3B" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M48 6 C40 12, 32 13, 25 14 M44 10 C42 18, 36 22, 30 24 M36 8 C30 8, 25 11, 21 15" stroke="#277349" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="39" y1="12" x2="39" y2="23" stroke="#D4AF37" stroke-width="1.2"/>
        <circle cx="39" cy="29" r="6.5" fill="#B53338" stroke="#E5C158" stroke-width="1.2"/>
        <rect x="37" y="21.5" width="4" height="2.2" rx="0.8" fill="#E5C158"/>
        <circle cx="37" cy="27" r="1.6" fill="#FFD6D6" opacity="0.65"/>
        <circle cx="29" cy="14" r="2.2" fill="#B53338"/>
        <circle cx="33" cy="16" r="2" fill="#9E2A2B"/>
    </svg>`;
}

function createSaverCornerSvg(isRight = false) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-148, 0)"' : '';
    return `<svg width="148" height="92" viewBox="0 0 148 92" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <path d="M0 10 C32 12, 68 18, 114 4" stroke="#194D31" stroke-width="4" stroke-linecap="round"/>
            <path d="M12 10 C18 22, 10 30, 4 36 M32 13 C38 25, 30 33, 24 38 M54 14 C60 26, 52 32, 46 36 M78 12 C84 23, 78 29, 72 32 M100 8 C104 18, 98 24, 92 26" stroke="#246B44" stroke-width="2.2" stroke-linecap="round"/>
            <line x1="36" y1="15" x2="36" y2="34" stroke="#D4AF37" stroke-width="1.3"/>
            <circle cx="36" cy="43" r="9" fill="#B53338" stroke="#E5C158" stroke-width="1.3"/>
            <rect x="33.5" y="32.5" width="5" height="2.8" rx="1" fill="#E5C158"/>
            <circle cx="33" cy="40" r="2.2" fill="#FFD6D6" opacity="0.6"/>
            <line x1="84" y1="12" x2="84" y2="26" stroke="#D4AF37" stroke-width="1.2"/>
            <path d="M84 27 C79 27, 77 32, 76 37 H92 C91 32, 89 27, 84 27 Z" fill="#E5C158" stroke="#B68D40" stroke-width="1"/>
            <circle cx="84" cy="38.5" r="2" fill="#B68D40"/>
            <circle cx="22" cy="14" r="2.8" fill="#B53338"/>
            <circle cx="26.5" cy="16.5" r="2.5" fill="#9E2A2B"/>
            <circle cx="64" cy="15" r="2.6" fill="#B53338"/>
        </g>
    </svg>`;
}

function decorateAppChrome() {
    // Nav rail bottom stocking & candy cane ornament
    const navRail = document.querySelector('.nav-rail');
    if (navRail && !navRail.querySelector('.xmas-nav-accent')) {
        const navAccent = document.createElement('div');
        navAccent.className = 'xmas-nav-accent';
        navAccent.setAttribute('aria-hidden', 'true');
        navAccent.innerHTML = createNavStockingSvg();
        navRail.appendChild(navAccent);
    }

    // Page headers holly & berry sprig (respecting headers that already have right-side buttons)
    document.querySelectorAll('.page-header').forEach((header) => {
        if (header.querySelector('.xmas-header-ornament')) return;
        const hasRightButton = !!header.querySelector('.icon-btn-ghost');
        const ornament = document.createElement('span');
        ornament.className = `xmas-header-ornament ${hasRightButton ? 'xmas-header-ornament--inline' : 'xmas-header-ornament--right'}`;
        ornament.setAttribute('aria-hidden', 'true');
        ornament.innerHTML = createHollySvg(32, 20);
        if (hasRightButton) {
            const title = header.querySelector('.page-title');
            if (title) {
                title.insertAdjacentElement('afterend', ornament);
            } else {
                header.appendChild(ornament);
            }
        } else {
            header.appendChild(ornament);
        }
    });

    // Modals & popovers top-right pine & ornament trim
    document.querySelectorAll('.modal-card, .conn-card, .critical-card').forEach((card) => {
        if (card.querySelector('.xmas-card-corner-tr')) return;
        const corner = document.createElement('div');
        corner.className = 'xmas-card-corner-tr';
        corner.setAttribute('aria-hidden', 'true');
        corner.innerHTML = createCornerOrnamentSvg();
        card.appendChild(corner);
    });
}

function createSantaSleighSvg() {
    return `<svg width="200" height="62" viewBox="0 0 220 68" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Reins -->
        <path d="M62 42 C92 38, 126 32, 168 29" stroke="#E5C158" stroke-width="1.2" opacity="0.85"/>
        <path d="M62 45 C95 42, 130 37, 174 34" stroke="#E5C158" stroke-width="1" opacity="0.7"/>

        <!-- Lead Reindeer -->
        <g transform="translate(154, 14)">
            <ellipse cx="22" cy="22" rx="11" ry="5.5" fill="#7A4E2D"/>
            <path d="M29 19 L35 9 L41 11 L36 20 Z" fill="#7A4E2D"/>
            <circle cx="41.5" cy="11" r="2" fill="#E53935"/>
            <path d="M34 9 L31 2 M34 6 L37 3 M36 9 L39 2" stroke="#D4AF37" stroke-width="1.3" stroke-linecap="round"/>
            <path d="M14 25 L9 34 M19 26 L18 35 M27 25 L31 33 M30 24 L36 30" stroke="#5E3A20" stroke-width="2" stroke-linecap="round"/>
        </g>

        <!-- Second Reindeer -->
        <g transform="translate(110, 20)">
            <ellipse cx="22" cy="22" rx="10.5" ry="5" fill="#8C5B35"/>
            <path d="M28 19 L34 10 L39 12 L35 20 Z" fill="#8C5B35"/>
            <path d="M33 10 L30 3 M35 10 L38 4" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M14 25 L10 34 M19 26 L18 35 M27 25 L31 33" stroke="#6B4324" stroke-width="1.9" stroke-linecap="round"/>
        </g>

        <!-- Sleigh Runners -->
        <path d="M10 56 H64 C72 56, 77 51, 76 45" stroke="#E5C158" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M24 56 L26 48 M52 56 L52 48" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>

        <!-- Gift Sack -->
        <circle cx="24" cy="36" r="9.5" fill="#1F5E3B" stroke="#D4AF37" stroke-width="1.1"/>
        <path d="M20 27 L28 27" stroke="#E5C158" stroke-width="1.5" stroke-linecap="round"/>

        <!-- Santa -->
        <circle cx="44" cy="33" r="6" fill="#B53338"/>
        <circle cx="45" cy="24.5" r="4.2" fill="#FAD7B8"/>
        <path d="M41 25 C41 29, 48 29, 49 25 Z" fill="#FFFDF8"/>
        <path d="M40.5 23 C42 16, 48 16, 49 23 Z" fill="#B53338"/>
        <circle cx="41" cy="17.5" r="1.6" fill="#FFFDF8"/>

        <!-- Sleigh Body -->
        <path d="M14 34 C16 46, 24 50, 38 50 H60 C66 50, 70 44, 68 38 C63 40, 56 39, 51 39 H32 C24 39, 19 37, 14 34 Z" fill="#9E2A2B" stroke="#E5C158" stroke-width="1.4"/>
    </svg>`;
}

function initChristmasTheme() {
    // 1. Clean up any legacy per-view snow layers if present
    document.querySelectorAll('.xmas-snow-layer').forEach((el) => el.remove());

    // 2. Mount single unified global snowfall layer at document body root
    let snowLayer = document.body.querySelector('.xmas-global-snow-layer');
    if (!snowLayer) {
        snowLayer = createSnowLayer();
        document.body.appendChild(snowLayer);
    }

    // 2b. Add lightweight flying Santa & sleigh inside the global non-interactive overlay
    if (!snowLayer.querySelector('.xmas-santa-sleigh')) {
        const santa = document.createElement('div');
        santa.className = 'xmas-santa-sleigh';
        santa.setAttribute('aria-hidden', 'true');
        santa.innerHTML = createSantaSleighSvg();
        snowLayer.appendChild(santa);
    }

    // 3. Bottom snowdrift across main app views (.main-stage)
    const mainStage = document.querySelector('.main-stage');
    if (mainStage && !mainStage.querySelector('.xmas-snow-bank')) {
        mainStage.appendChild(createSnowBank());
    }

    // 4. Classic Christmas SVG accents across headers, nav rail, and modals
    decorateAppChrome();

    // 5. Screensaver snowdrift, corner pine garlands, greeting & wallpaper slideshow
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
        if (!screensaver.querySelector('.xmas-snow-bank')) {
            screensaver.appendChild(createSnowBank());
        }
        if (!screensaver.querySelector('.xmas-saver-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-saver-corner xmas-saver-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createSaverCornerSvg(false);
            screensaver.appendChild(tl);
        }
        if (!screensaver.querySelector('.xmas-saver-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-saver-corner xmas-saver-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createSaverCornerSvg(true);
            screensaver.appendChild(tr);
        }
        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock && !saverClock.querySelector('.xmas-saver-badge')) {
            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.innerHTML = `
                <span class="xmas-badge-holly">${createHollySvg(24, 16)}</span>
                <span>Merry Christmas</span>
                <span class="xmas-badge-holly">${createHollySvg(24, 16)}</span>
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
