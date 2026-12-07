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

function createMinimalStarCrestSvg(size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 2 L14.1 9.9 L22 12 L14.1 14.1 L12 22 L9.9 14.1 L2 12 L9.9 9.9 Z" fill="#E5C158"/>
        <path d="M12 5.5 L12 18.5 M5.5 12 L18.5 12" stroke="#FFF8EB" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
        <circle cx="12" cy="12" r="2" fill="#9E2A2B" stroke="#FFF8EB" stroke-width="0.8"/>
    </svg>`;
}

function createHeaderCrestSvg() {
    return `<svg width="52" height="22" viewBox="0 0 52 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M2 11 H15 M37 11 H50" stroke="#D4AF37" stroke-width="1" stroke-linecap="round" opacity="0.55"/>
        <path d="M26 2 L27.9 9.1 L35 11 L27.9 12.9 L26 20 L24.1 12.9 L17 11 L24.1 9.1 Z" fill="#E5C158"/>
        <path d="M21 6 L31 16 M31 6 L21 16" stroke="#D4AF37" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
        <circle cx="26" cy="11" r="2.1" fill="#9E2A2B" stroke="#FFF8EB" stroke-width="0.7"/>
    </svg>`;
}

function createStylizedCornerGarlandSvg(isRight = false, width = 148, height = 64) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-160, 0)"' : '';
    return `<svg width="${width}" height="${height}" viewBox="0 0 160 70" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <!-- Stylized Pine Bough -->
            <path d="M0 8 C38 11, 78 16, 134 4" stroke="#18472E" stroke-width="4.2" stroke-linecap="round"/>
            <path d="M10 9 C15 21, 8 28, 2 34 M28 11 C34 23, 27 30, 20 35 M48 13 C54 24, 47 30, 40 34 M72 12 C77 22, 71 27, 65 30 M98 10 C102 19, 96 24, 90 26 M122 6 C125 14, 120 18, 114 20" stroke="#246843" stroke-width="2" stroke-linecap="round"/>
            <!-- Subtle Gold Ribbon Sweep -->
            <path d="M4 13 C34 21, 74 9, 124 11" stroke="#E5C158" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>
            <!-- Hanging Faceted Ornament -->
            <line x1="22" y1="13" x2="22" y2="30" stroke="#D4AF37" stroke-width="1.1"/>
            <circle cx="22" cy="39" r="8.5" fill="#9E2A2B" stroke="#E5C158" stroke-width="1.3"/>
            <rect x="19.5" y="29" width="5" height="2.4" rx="0.9" fill="#E5C158"/>
            <path d="M18.5 36.5 A4.5 4.5 0 0 1 22.5 33.5" stroke="#FFD6D6" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
            <!-- Delicate Hanging Star -->
            <line x1="68" y1="12" x2="68" y2="23" stroke="#D4AF37" stroke-width="1"/>
            <path d="M68 23 L69.5 27.5 L74 29 L69.5 30.5 L68 35 L66.5 30.5 L62 29 L66.5 27.5 Z" fill="#E5C158"/>
            <!-- Holly Berry Cluster -->
            <circle cx="42" cy="14" r="2.6" fill="#B53338"/>
            <circle cx="46.5" cy="16.5" r="2.3" fill="#9E2A2B"/>
            <circle cx="92" cy="11" r="2.3" fill="#B53338"/>
        </g>
    </svg>`;
}

function createMinimalCornerCrestSvg() {
    return `<svg width="46" height="46" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M46 4 C34 4, 24 9, 16 17" stroke="#246843" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>
        <path d="M44 6 C38 11, 31 12, 25 13 M38 10 C35 16, 30 19, 25 21" stroke="#D4AF37" stroke-width="1" stroke-linecap="round" opacity="0.7"/>
        <path d="M35 15 L36.5 20.5 L42 22 L36.5 23.5 L35 29 L33.5 23.5 L28 22 L33.5 20.5 Z" fill="#E5C158" opacity="0.92"/>
        <circle cx="35" cy="22" r="1.8" fill="#9E2A2B"/>
        <circle cx="27" cy="12" r="2" fill="#B53338"/>
        <circle cx="30.5" cy="14" r="1.8" fill="#9E2A2B"/>
    </svg>`;
}

function decorateAppChrome() {
    // Clean up any legacy bottom nav stocking if present
    document.querySelectorAll('.xmas-nav-accent').forEach((el) => el.remove());

    // Top-left & top-right stylized pine & gold-ribbon corner garlands on .main-stage
    const mainStage = document.querySelector('.main-stage');
    if (mainStage) {
        if (!mainStage.querySelector('.xmas-stage-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-stage-corner xmas-stage-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createStylizedCornerGarlandSvg(false, 136, 56);
            mainStage.appendChild(tl);
        }
        if (!mainStage.querySelector('.xmas-stage-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-stage-corner xmas-stage-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createStylizedCornerGarlandSvg(true, 136, 56);
            mainStage.appendChild(tr);
        }
    }

    // Page headers minimalist holiday star/snowflake crest
    document.querySelectorAll('.page-header').forEach((header) => {
        if (header.querySelector('.xmas-header-ornament')) return;
        const hasRightButton = !!header.querySelector('.icon-btn-ghost');
        const ornament = document.createElement('span');
        ornament.className = `xmas-header-ornament ${hasRightButton ? 'xmas-header-ornament--inline' : 'xmas-header-ornament--right'}`;
        ornament.setAttribute('aria-hidden', 'true');
        ornament.innerHTML = createHeaderCrestSvg();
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

    // Modals, popovers & featured cards minimalist corner crest
    document.querySelectorAll('.modal-card, .conn-card, .critical-card, .wp-qr-card, .survey-card').forEach((card) => {
        if (card.querySelector('.xmas-card-corner-tr')) return;
        const corner = document.createElement('div');
        corner.className = 'xmas-card-corner-tr';
        corner.setAttribute('aria-hidden', 'true');
        corner.innerHTML = createMinimalCornerCrestSvg();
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

function createCardLightsSvg() {
    const bulbs = [
        { x: 24, y: 11, cls: 'xmas-bulb--red' },
        { x: 56, y: 8, cls: 'xmas-bulb--gold' },
        { x: 88, y: 12, cls: 'xmas-bulb--green' },
        { x: 120, y: 8, cls: 'xmas-bulb--warm' },
        { x: 152, y: 12, cls: 'xmas-bulb--red' },
        { x: 184, y: 8, cls: 'xmas-bulb--gold' },
        { x: 214, y: 10, cls: 'xmas-bulb--green' }
    ];
    const bulbMarkup = bulbs.map((b) => `
        <g transform="translate(${b.x}, ${b.y})">
            <circle class="xmas-bulb-halo ${b.cls}" cx="0" cy="7.5" r="9.5"/>
            <rect class="xmas-bulb-cap" x="-2.4" y="-1" width="4.8" height="3.5" rx="1"/>
            <path class="xmas-bulb ${b.cls}" d="M0 2.5 C-4.3 2.5, -5 8.5, 0 13 C5 8.5, 4.3 2.5, 0 2.5 Z"/>
        </g>
    `).join('');

    return `<svg viewBox="0 0 240 28" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <path class="xmas-lights-wire" d="M0,4 Q24,12 56,8 T120,8 T184,8 Q214,11 240,4" fill="none" stroke-width="1.6" stroke-linecap="round"/>
        ${bulbMarkup}
    </svg>`;
}

function decorateMemberCards() {
    document.querySelectorAll('#grid-container .member-card').forEach((card) => {
        if (card.querySelector('.xmas-card-lights')) return;
        const lights = document.createElement('div');
        lights.className = 'xmas-card-lights';
        lights.setAttribute('aria-hidden', 'true');
        lights.innerHTML = createCardLightsSvg();
        card.appendChild(lights);
    });
}

function initChristmasTheme() {
    // 1. Clean up any duplicate or legacy snow layers AND per-view snowdrifts
    document.querySelectorAll('.xmas-snow-layer, .xmas-snow-bank').forEach((el) => el.remove());
    const existingGlobal = document.querySelectorAll('.xmas-global-snow-layer');
    existingGlobal.forEach((el, idx) => {
        if (idx > 0 || el.parentElement !== document.body) {
            el.remove();
        }
    });

    // 2. Mount single unified global snowfall + bottom snowdrift overlay at document body root
    let snowLayer = document.body.querySelector('#xmas-global-snow-layer') || document.body.querySelector('.xmas-global-snow-layer');
    if (!snowLayer) {
        snowLayer = createSnowLayer();
        snowLayer.id = 'xmas-global-snow-layer';
        document.body.appendChild(snowLayer);
    }

    // 2b. Single unified bottom snowdrift inside the root overlay
    if (!snowLayer.querySelector('.xmas-snow-bank')) {
        snowLayer.appendChild(createSnowBank());
    }

    // 2c. Lightweight flying Santa & sleigh inside the global non-interactive overlay
    if (!snowLayer.querySelector('.xmas-santa-sleigh')) {
        const santa = document.createElement('div');
        santa.className = 'xmas-santa-sleigh';
        santa.setAttribute('aria-hidden', 'true');
        santa.innerHTML = createSantaSleighSvg();
        snowLayer.appendChild(santa);
    }

    // 3. Classic Christmas SVG accents across headers, top corners, and modals
    decorateAppChrome();

    // 4. State-driven Christmas string lights on member cards (kept in sync on re-renders)
    decorateMemberCards();
    const gridContainer = document.getElementById('grid-container');
    if (gridContainer && !gridContainer._xmasLightsObserved) {
        const gridObserver = new MutationObserver(() => decorateMemberCards());
        gridObserver.observe(gridContainer, { childList: true });
        gridContainer._xmasLightsObserved = true;
    }

    // 5. Screensaver corner pine garlands, greeting & wallpaper slideshow
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
        if (!screensaver.querySelector('.xmas-saver-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-saver-corner xmas-saver-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createStylizedCornerGarlandSvg(false, 188, 84);
            screensaver.appendChild(tl);
        }
        if (!screensaver.querySelector('.xmas-saver-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-saver-corner xmas-saver-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createStylizedCornerGarlandSvg(true, 188, 84);
            screensaver.appendChild(tr);
        }
        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock && !saverClock.querySelector('.xmas-saver-badge')) {
            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.innerHTML = `
                <span class="xmas-badge-holly">${createMinimalStarCrestSvg(16)}</span>
                <span>Merry Christmas</span>
                <span class="xmas-badge-holly">${createMinimalStarCrestSvg(16)}</span>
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
