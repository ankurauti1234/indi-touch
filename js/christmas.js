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

function createGeoSnowflakeSvg(size = 18, color = 'currentColor') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="2.5" x2="12" y2="21.5"/>
            <line x1="3.8" y1="7.25" x2="20.2" y2="16.75"/>
            <line x1="20.2" y1="7.25" x2="3.8" y2="16.75"/>
            <path d="M9.5 5 L12 7.2 L14.5 5 M9.5 19 L12 16.8 L14.5 19"/>
            <path d="M5.4 9.5 L7.6 9.5 L7.6 7 M16.4 17 L16.4 14.5 L18.6 14.5"/>
            <path d="M18.6 9.5 L16.4 9.5 L16.4 7 M7.6 17 L7.6 14.5 L5.4 14.5"/>
        </g>
    </svg>`;
}

function createHeaderCrestSvg() {
    return `<svg width="64" height="20" viewBox="0 0 64 20" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="2" y1="10" x2="18" y2="10" stroke="currentColor" stroke-width="1.2" opacity="0.45"/>
        <line x1="46" y1="10" x2="62" y2="10" stroke="currentColor" stroke-width="1.2" opacity="0.45"/>
        <g stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
            <line x1="32" y1="2.5" x2="32" y2="17.5"/>
            <line x1="25.5" y1="6.25" x2="38.5" y2="13.75"/>
            <line x1="38.5" y1="6.25" x2="25.5" y2="13.75"/>
        </g>
        <circle cx="21" cy="10" r="1.4" fill="#9E2A2B"/>
        <circle cx="43" cy="10" r="1.4" fill="#9E2A2B"/>
    </svg>`;
}

function createCornerFiligreeSvg(isRight = false, width = 128, height = 56) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-128, 0)"' : '';
    return `<svg width="${width}" height="${height}" viewBox="0 0 128 56" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <!-- Art-Deco / Nordic Fine-Line Corner Bracket -->
            <path d="M10 46 V10 H92" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.58"/>
            <path d="M16 34 V16 H58" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.36"/>
            <path d="M10 10 L20 20" stroke="#9E2A2B" stroke-width="1.5" stroke-linecap="round" opacity="0.72"/>
            <!-- Large 6-point Geometric Snowflake -->
            <g transform="translate(34, 24)" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.62">
                <line x1="0" y1="-8" x2="0" y2="8"/>
                <line x1="-6.9" y1="-4" x2="6.9" y2="4"/>
                <line x1="6.9" y1="-4" x2="-6.9" y2="4"/>
            </g>
            <!-- Small Accent Star -->
            <g transform="translate(72, 20)" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.45">
                <line x1="0" y1="-4.5" x2="0" y2="4.5"/>
                <line x1="-3.9" y1="-2.25" x2="3.9" y2="2.25"/>
                <line x1="3.9" y1="-2.25" x2="-3.9" y2="2.25"/>
            </g>
            <circle cx="104" cy="10" r="1.6" fill="currentColor" opacity="0.45"/>
        </g>
    </svg>`;
}

function createCardFiligreeSvg() {
    return `<svg width="44" height="44" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 8 H36 V32" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.48"/>
        <path d="M22 12 H32 V22" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.28"/>
        <g transform="translate(24, 20)" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.58">
            <line x1="0" y1="-5" x2="0" y2="5"/>
            <line x1="-4.3" y1="-2.5" x2="4.3" y2="2.5"/>
            <line x1="4.3" y1="-2.5" x2="-4.3" y2="2.5"/>
        </g>
    </svg>`;
}

function createSaverDividerSvg() {
    return `<svg width="240" height="16" viewBox="0 0 240 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="8" y1="8" x2="104" y2="8" stroke="currentColor" stroke-width="1.2" opacity="0.45"/>
        <line x1="136" y1="8" x2="232" y2="8" stroke="currentColor" stroke-width="1.2" opacity="0.45"/>
        <g transform="translate(120, 8)" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.85">
            <line x1="0" y1="-5.5" x2="0" y2="5.5"/>
            <line x1="-4.8" y1="-2.75" x2="4.8" y2="2.75"/>
            <line x1="4.8" y1="-2.75" x2="-4.8" y2="2.75"/>
        </g>
    </svg>`;
}

function decorateAppChrome() {
    // Clean up any legacy bottom nav stocking if present
    document.querySelectorAll('.xmas-nav-accent').forEach((el) => el.remove());

    // Top-left & top-right geometric filigree corners on .main-stage
    const mainStage = document.querySelector('.main-stage');
    if (mainStage) {
        if (!mainStage.querySelector('.xmas-stage-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-stage-corner xmas-stage-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createCornerFiligreeSvg(false, 120, 52);
            mainStage.appendChild(tl);
        }
        if (!mainStage.querySelector('.xmas-stage-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-stage-corner xmas-stage-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createCornerFiligreeSvg(true, 120, 52);
            mainStage.appendChild(tr);
        }
    }

    // Page headers minimalist geometric snowflake crest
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

    // Modals, popovers & featured cards minimalist corner filigree
    document.querySelectorAll('.modal-card, .conn-card, .critical-card, .wp-qr-card, .survey-card').forEach((card) => {
        if (card.querySelector('.xmas-card-corner-tr')) return;
        const corner = document.createElement('div');
        corner.className = 'xmas-card-corner-tr';
        corner.setAttribute('aria-hidden', 'true');
        corner.innerHTML = createCardFiligreeSvg();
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

    // 5. Screensaver corner filigree borders, divider & greeting
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
        if (!screensaver.querySelector('.xmas-saver-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-saver-corner xmas-saver-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createCornerFiligreeSvg(false, 152, 68);
            screensaver.appendChild(tl);
        }
        if (!screensaver.querySelector('.xmas-saver-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-saver-corner xmas-saver-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createCornerFiligreeSvg(true, 152, 68);
            screensaver.appendChild(tr);
        }
        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock && !saverClock.querySelector('.xmas-saver-badge')) {
            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.innerHTML = `
                <span class="xmas-badge-holly">${createGeoSnowflakeSvg(15)}</span>
                <span class="xmas-saver-greeting">Merry Christmas</span>
                <span class="xmas-badge-holly">${createGeoSnowflakeSvg(15)}</span>
            `;
            saverClock.insertBefore(badge, saverClock.firstChild);

            if (!saverClock.querySelector('.xmas-saver-divider')) {
                const divider = document.createElement('div');
                divider.className = 'xmas-saver-divider';
                divider.setAttribute('aria-hidden', 'true');
                divider.innerHTML = createSaverDividerSvg();
                badge.insertAdjacentElement('afterend', divider);
            }
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChristmasTheme);
} else {
    initChristmasTheme();
}
