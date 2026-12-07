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

function createHollySvg(width = 38, height = 24) {
    return `<svg width="${width}" height="${height}" viewBox="0 0 44 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M19 15 C12 5, 3 5, 1 11 C5 12, 6 17, 3 21 C10 22, 15 19, 19 15 Z" fill="#1F5E3B" stroke="#123822" stroke-width="1"/>
        <path d="M25 15 C32 5, 41 5, 43 11 C39 12, 38 17, 41 21 C34 22, 29 19, 25 15 Z" fill="#277349" stroke="#123822" stroke-width="1"/>
        <path d="M8 12.5 L17 15 M36 12.5 L27 15" stroke="#D4AF37" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
        <circle cx="22" cy="13.5" r="3.5" fill="#C9353B"/>
        <circle cx="18.5" cy="18.2" r="3" fill="#9E2A2B"/>
        <circle cx="25.5" cy="18.2" r="3" fill="#9E2A2B"/>
        <circle cx="21" cy="12.3" r="1" fill="#FFD6D6"/>
    </svg>`;
}

function createHeaderFestiveSvg() {
    return `<svg width="62" height="28" viewBox="0 0 66 30" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Candy Cane -->
        <path d="M14 25 V11 C14 6.5, 21 6.5, 21 11" stroke="#FFFDF8" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M14 25 V11 C14 6.5, 21 6.5, 21 11" stroke="#B53338" stroke-width="3.6" stroke-dasharray="3 3" stroke-linecap="round"/>
        <!-- Pine & Holly -->
        <path d="M36 16 C30 7, 22 7, 20 13 C24 14, 25 18, 22 21 C28 22, 33 19, 36 16 Z" fill="#1F5E3B" stroke="#123822" stroke-width="1"/>
        <path d="M40 16 C46 7, 54 7, 56 13 C52 14, 51 18, 54 21 C48 22, 43 19, 40 16 Z" fill="#277349" stroke="#123822" stroke-width="1"/>
        <circle cx="38" cy="15" r="3.4" fill="#C9353B"/>
        <circle cx="34.8" cy="19.2" r="2.8" fill="#9E2A2B"/>
        <circle cx="41.2" cy="19.2" r="2.8" fill="#9E2A2B"/>
        <!-- Mini Gold Star -->
        <path d="M60 6 L61.3 9.4 L64.8 9.6 L62.1 11.8 L63 15.2 L60 13.3 L57 15.2 L57.9 11.8 L55.2 9.6 L58.7 9.4 Z" fill="#E5C158"/>
    </svg>`;
}

function createStageCornerSvg(isRight = false) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-136, 0)"' : '';
    return `<svg width="136" height="54" viewBox="0 0 136 54" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <path d="M0 7 C30 9, 64 13, 108 3" stroke="#16422A" stroke-width="3.8" stroke-linecap="round"/>
            <path d="M10 8 C15 18, 8 25, 3 30 M28 10 C33 20, 26 26, 20 30 M48 11 C53 20, 46 25, 40 28 M70 9 C75 18, 69 22, 63 25 M92 6 C96 14, 90 18, 84 20" stroke="#246B44" stroke-width="2" stroke-linecap="round"/>
            <line x1="16" y1="11" x2="16" y2="27" stroke="#D4AF37" stroke-width="1.2"/>
            <circle cx="16" cy="34" r="7" fill="#B53338" stroke="#E5C158" stroke-width="1.2"/>
            <rect x="14" y="25.5" width="4" height="2.2" rx="0.8" fill="#E5C158"/>
            <circle cx="14" cy="31.5" r="1.6" fill="#FFD6D6" opacity="0.65"/>
            <line x1="60" y1="10" x2="60" y2="20" stroke="#D4AF37" stroke-width="1.1"/>
            <path d="M60 20 C56 20, 54.5 24, 54 28 H66 C65.5 24, 64 20, 60 20 Z" fill="#E5C158" stroke="#B68D40" stroke-width="0.9"/>
            <circle cx="60" cy="29.5" r="1.6" fill="#B68D40"/>
            <circle cx="34" cy="11" r="2.4" fill="#C9353B"/>
            <circle cx="38" cy="13.2" r="2.1" fill="#9E2A2B"/>
            <circle cx="80" cy="10" r="2.2" fill="#C9353B"/>
        </g>
    </svg>`;
}

function createCornerOrnamentSvg() {
    return `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M62 5 C46 5, 34 11, 24 22" stroke="#194D31" stroke-width="3" stroke-linecap="round"/>
        <path d="M58 8 C48 15, 38 16, 30 18 M53 13 C50 23, 42 28, 35 31 M42 10 C35 10, 29 14, 24 19" stroke="#277349" stroke-width="1.9" stroke-linecap="round"/>
        <line x1="48" y1="15" x2="48" y2="30" stroke="#D4AF37" stroke-width="1.3"/>
        <circle cx="48" cy="38" r="8" fill="#B53338" stroke="#E5C158" stroke-width="1.3"/>
        <rect x="45.5" y="28.5" width="5" height="2.6" rx="0.9" fill="#E5C158"/>
        <circle cx="45.5" cy="35.5" r="2" fill="#FFD6D6" opacity="0.65"/>
        <line x1="33" y1="16" x2="33" y2="25" stroke="#D4AF37" stroke-width="1.1"/>
        <path d="M33 25 C29.5 25, 28 28.5, 27.5 32 H38.5 C38 28.5, 36.5 25, 33 25 Z" fill="#E5C158" stroke="#B68D40" stroke-width="0.9"/>
        <circle cx="35" cy="16" r="2.6" fill="#C9353B"/>
        <circle cx="39.5" cy="18.5" r="2.3" fill="#9E2A2B"/>
    </svg>`;
}

function createSaverCornerSvg(isRight = false) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-188, 0)"' : '';
    return `<svg width="188" height="114" viewBox="0 0 188 114" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <path d="M0 12 C42 15, 88 22, 148 5" stroke="#16422A" stroke-width="5" stroke-linecap="round"/>
            <path d="M14 13 C22 28, 12 38, 4 46 M38 16 C46 31, 36 41, 28 48 M66 18 C74 33, 64 41, 56 46 M96 15 C103 29, 95 37, 87 41 M126 10 C131 23, 124 30, 116 33" stroke="#246B44" stroke-width="2.6" stroke-linecap="round"/>
            <!-- Crimson Glass Bauble -->
            <line x1="44" y1="18" x2="44" y2="42" stroke="#D4AF37" stroke-width="1.4"/>
            <circle cx="44" cy="53" r="11" fill="#B53338" stroke="#E5C158" stroke-width="1.4"/>
            <rect x="41" y="40" width="6" height="3.2" rx="1" fill="#E5C158"/>
            <circle cx="40.5" cy="49.5" r="2.7" fill="#FFD6D6" opacity="0.65"/>
            <!-- Gold Jingle Bell -->
            <line x1="98" y1="16" x2="98" y2="33" stroke="#D4AF37" stroke-width="1.3"/>
            <path d="M98 33 C92 33, 89.5 39, 88.5 45 H107.5 C106.5 39, 104 33, 98 33 Z" fill="#E5C158" stroke="#B68D40" stroke-width="1.1"/>
            <circle cx="98" cy="47" r="2.3" fill="#B68D40"/>
            <!-- Secondary Emerald Bauble -->
            <line x1="138" y1="8" x2="138" y2="24" stroke="#D4AF37" stroke-width="1.2"/>
            <circle cx="138" cy="31" r="7" fill="#1F5E3B" stroke="#E5C158" stroke-width="1.2"/>
            <rect x="136" y="22.5" width="4" height="2.2" rx="0.8" fill="#E5C158"/>
            <!-- Holly Berries -->
            <circle cx="26" cy="17" r="3.2" fill="#C9353B"/>
            <circle cx="31" cy="20" r="2.8" fill="#9E2A2B"/>
            <circle cx="78" cy="19" r="3" fill="#C9353B"/>
            <circle cx="82.5" cy="21.5" r="2.6" fill="#9E2A2B"/>
        </g>
    </svg>`;
}

function decorateAppChrome() {
    // Clean up any legacy bottom nav stocking if present
    document.querySelectorAll('.xmas-nav-accent').forEach((el) => el.remove());

    // Top-left & top-right pine garland corners on .main-stage
    const mainStage = document.querySelector('.main-stage');
    if (mainStage) {
        if (!mainStage.querySelector('.xmas-stage-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-stage-corner xmas-stage-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createStageCornerSvg(false);
            mainStage.appendChild(tl);
        }
        if (!mainStage.querySelector('.xmas-stage-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-stage-corner xmas-stage-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createStageCornerSvg(true);
            mainStage.appendChild(tr);
        }
    }

    // Page headers festive candy-cane + holly + gold star sprig
    document.querySelectorAll('.page-header').forEach((header) => {
        if (header.querySelector('.xmas-header-ornament')) return;
        const hasRightButton = !!header.querySelector('.icon-btn-ghost');
        const ornament = document.createElement('span');
        ornament.className = `xmas-header-ornament ${hasRightButton ? 'xmas-header-ornament--inline' : 'xmas-header-ornament--right'}`;
        ornament.setAttribute('aria-hidden', 'true');
        ornament.innerHTML = createHeaderFestiveSvg();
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

    // Modals, popovers & featured cards top-right pine, bell & ornament trim
    document.querySelectorAll('.modal-card, .conn-card, .critical-card, .wp-qr-card, .survey-card').forEach((card) => {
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
            <circle class="xmas-bulb-halo ${b.cls}" cx="0" cy="6" r="7.5"/>
            <rect class="xmas-bulb-cap" x="-2" y="-1" width="4" height="3" rx="0.8"/>
            <path class="xmas-bulb ${b.cls}" d="M0 2 C-3.2 2, -3.8 6.5, 0 10 C3.8 6.5, 3.2 2, 0 2 Z"/>
        </g>
    `).join('');

    return `<svg viewBox="0 0 240 24" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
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
    // 1. Clean up any duplicate or legacy snow layers so strictly ONE root overlay exists
    document.querySelectorAll('.xmas-snow-layer').forEach((el) => el.remove());
    const existingGlobal = document.querySelectorAll('.xmas-global-snow-layer');
    existingGlobal.forEach((el, idx) => {
        if (idx > 0 || el.parentElement !== document.body) {
            el.remove();
        }
    });

    // 2. Mount single unified global snowfall layer at document body root
    let snowLayer = document.body.querySelector('#xmas-global-snow-layer') || document.body.querySelector('.xmas-global-snow-layer');
    if (!snowLayer) {
        snowLayer = createSnowLayer();
        snowLayer.id = 'xmas-global-snow-layer';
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

    // 4b. State-driven Christmas string lights on member cards (kept in sync on re-renders)
    decorateMemberCards();
    const gridContainer = document.getElementById('grid-container');
    if (gridContainer && !gridContainer._xmasLightsObserved) {
        const gridObserver = new MutationObserver(() => decorateMemberCards());
        gridObserver.observe(gridContainer, { childList: true });
        gridContainer._xmasLightsObserved = true;
    }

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
