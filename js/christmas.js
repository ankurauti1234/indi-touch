/**
 * Unified App-Wide Christmas Theme Overlay
 * - Single global GPU-accelerated snowfall + bottom snowdrift (#xmas-global-snow-layer)
 * - Flying Santa & sleigh fly-by
 * - State-driven Christmas string lights on member cards
 * - Detailed multi-layered inline SVG decorations & festive typography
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

        const leftPct = ((i + 0.5) / FLAKE_COUNT) * 100 + ((i % 3) - 1) * 1.4;
        const clampedLeft = Math.max(1, Math.min(99, leftPct));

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
        incoming.onerror = () => {};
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

/* ── 1. DETAILED MULTI-LAYERED CORNER GARLAND (TOP-LEFT & TOP-RIGHT) ──────── */
function createCornerGarlandSvg(isRight = false) {
    const uid = isRight ? 'r' : 'l';
    const transform = isRight ? 'transform="scale(-1, 1) translate(-106, 0)"' : '';
    return `<svg width="106" height="70" viewBox="0 0 106 70" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="xmasBow${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#F7DF8E"/>
                <stop offset="55%" stop-color="#D4AF37"/>
                <stop offset="100%" stop-color="#9A7422"/>
            </linearGradient>
            <radialGradient id="xmasBerry${uid}" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stop-color="#FF6B73"/>
                <stop offset="55%" stop-color="#C92A35"/>
                <stop offset="100%" stop-color="#7A1219"/>
            </radialGradient>
        </defs>
        <g ${transform}>
            <!-- Layered Pine Needles (Back, Mid, Highlight) -->
            <path d="M2 5 C26 7, 56 12, 98 3" stroke="#133824" stroke-width="5" stroke-linecap="round"/>
            <path d="M6 12 C12 24, 6 35, 2 44 M14 10 C22 22, 16 33, 10 42 M26 10 C34 22, 28 32, 21 39 M40 10 C47 21, 41 29, 34 35 M56 9 C62 19, 57 26, 50 31 M74 7 C79 16, 74 22, 68 25 M90 4 C93 12, 89 17, 83 19" stroke="#184D31" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M4 6 C14 14, 10 24, 4 32 M18 7 C27 16, 23 25, 16 32 M32 7 C40 15, 36 23, 29 29 M48 7 C55 15, 51 21, 44 26 M65 6 C71 13, 67 19, 61 22 M82 4 C86 10, 83 15, 78 17" stroke="#28764C" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M10 4 C18 9, 17 16, 12 22 M24 5 C31 11, 29 18, 24 23 M42 5 C48 11, 46 16, 41 20" stroke="#3B9362" stroke-width="1" stroke-linecap="round" opacity="0.8"/>

            <!-- Tucked Gold Ribbon Bow -->
            <path d="M18 14 C8 7, 4 17, 15 18 Z" fill="url(#xmasBow${uid})" stroke="#8D691B" stroke-width="0.8" stroke-linejoin="round"/>
            <path d="M22 14 C32 7, 36 17, 25 18 Z" fill="url(#xmasBow${uid})" stroke="#8D691B" stroke-width="0.8" stroke-linejoin="round"/>
            <path d="M17 18 L12 31 L16 29 L19 19 Z" fill="url(#xmasBow${uid})"/>
            <path d="M23 18 L28 31 L24 29 L21 19 Z" fill="url(#xmasBow${uid})"/>
            <circle cx="20" cy="16" r="2.8" fill="#F7DF8E" stroke="#8D691B" stroke-width="0.8"/>

            <!-- 3 Glossy Red Holly Berries with White Specular Highlight -->
            <circle cx="48" cy="13" r="3.8" fill="url(#xmasBerry${uid})"/>
            <circle cx="46.8" cy="11.8" r="1.1" fill="#FFFFFF" opacity="0.88"/>
            <circle cx="54.5" cy="15.5" r="3.5" fill="url(#xmasBerry${uid})"/>
            <circle cx="53.4" cy="14.3" r="1" fill="#FFFFFF" opacity="0.88"/>
            <circle cx="49.5" cy="19.5" r="3.4" fill="url(#xmasBerry${uid})"/>
            <circle cx="48.4" cy="18.3" r="1" fill="#FFFFFF" opacity="0.88"/>
        </g>
    </svg>`;
}

/* ── 2. HANGING GLASS BAUBLES FOR TOP HEADER BAR (28px, 44px, 34px) ──────── */
function createHeaderBaublesSvg() {
    return `<svg width="94" height="72" viewBox="0 0 94 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <radialGradient id="xmasBaubleRed" cx="35%" cy="32%" r="65%">
                <stop offset="0%" stop-color="#FF7A82"/>
                <stop offset="48%" stop-color="#C92A35"/>
                <stop offset="100%" stop-color="#6B1018"/>
            </radialGradient>
            <radialGradient id="xmasBaubleGold" cx="35%" cy="32%" r="65%">
                <stop offset="0%" stop-color="#FFF2B2"/>
                <stop offset="48%" stop-color="#D9B143"/>
                <stop offset="100%" stop-color="#7D5A14"/>
            </radialGradient>
            <radialGradient id="xmasBaubleGreen" cx="35%" cy="32%" r="65%">
                <stop offset="0%" stop-color="#6EE7B7"/>
                <stop offset="48%" stop-color="#1D7A52"/>
                <stop offset="100%" stop-color="#0C3825"/>
            </radialGradient>
        </defs>
        <!-- Bauble 1: Crimson Red (28px string) -->
        <line x1="18" y1="0" x2="18" y2="28" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="15.2" y="27" width="5.6" height="3.2" rx="1" fill="#E5C158" stroke="#9A7422" stroke-width="0.6"/>
        <circle cx="18" cy="39" r="9.2" fill="url(#xmasBaubleRed)" stroke="#E5C158" stroke-width="0.9"/>
        <path d="M13.5 36.5 A5.5 5.5 0 0 1 18.5 32.5" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" opacity="0.68"/>

        <!-- Bauble 2: Warm Gold (44px string) -->
        <line x1="47" y1="0" x2="47" y2="44" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="44" y="43" width="6" height="3.4" rx="1" fill="#FFF2B2" stroke="#9A7422" stroke-width="0.6"/>
        <circle cx="47" cy="56.5" r="10.5" fill="url(#xmasBaubleGold)" stroke="#FFF2B2" stroke-width="0.9"/>
        <path d="M42 53.5 A6 6 0 0 1 47.5 49" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.72"/>

        <!-- Bauble 3: Emerald Green (34px string) -->
        <line x1="76" y1="0" x2="76" y2="34" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="73.2" y="33" width="5.6" height="3.2" rx="1" fill="#E5C158" stroke="#9A7422" stroke-width="0.6"/>
        <circle cx="76" cy="45" r="9.2" fill="url(#xmasBaubleGreen)" stroke="#E5C158" stroke-width="0.9"/>
        <path d="M71.5 42.5 A5.5 5.5 0 0 1 76.5 38.5" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/>
    </svg>`;
}

/* ── 3. 20px CROSSED CANDY-CANE + HOLLY EMLEM FOR SECTION / PAGE TITLES ──── */
function createTitleCandyHollySvg() {
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Crossed Candy Canes -->
        <path d="M7 20 L14 6.5 C15 4.3, 18.2 5.4, 17.5 8" stroke="#FFFDF8" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M7 20 L14 6.5 C15 4.3, 18.2 5.4, 17.5 8" stroke="#C92A35" stroke-width="2.8" stroke-dasharray="2.4 2.4" stroke-linecap="round"/>
        <path d="M17 20 L10 6.5 C9 4.3, 5.8 5.4, 6.5 8" stroke="#FFFDF8" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M17 20 L10 6.5 C9 4.3, 5.8 5.4, 6.5 8" stroke="#C92A35" stroke-width="2.8" stroke-dasharray="2.4 2.4" stroke-linecap="round"/>
        <!-- Symmetrical Holly Leaves & Berries -->
        <path d="M12 13 C8.5 9.5, 4.5 10.5, 4 13.5 C6 14, 6.5 16, 5 17.5 C8 18, 10.5 16, 12 13 Z" fill="#1F6E43" stroke="#113D24" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M12 13 C15.5 9.5, 19.5 10.5, 20 13.5 C18 14, 17.5 16, 19 17.5 C16 18, 13.5 16, 12 13 Z" fill="#288753" stroke="#113D24" stroke-width="0.8" stroke-linejoin="round"/>
        <circle cx="12" cy="13" r="2" fill="#D9323D"/>
        <circle cx="10.2" cy="15.2" r="1.7" fill="#A61E27"/>
        <circle cx="13.8" cy="15.2" r="1.7" fill="#A61E27"/>
        <circle cx="11.5" cy="12.3" r="0.6" fill="#FFFFFF"/>
    </svg>`;
}

/* ── 4. 6-BRANCH CRYSTALLINE SNOWFLAKE WITH V-BARBS (OPACITY 0.45) ────────── */
function createCrystalSnowflakeSvg(size = 44) {
    const branches = [0, 60, 120, 180, 240, 300].map((deg) => `
        <g transform="rotate(${deg} 24 24)">
            <line x1="24" y1="24" x2="24" y2="4"/>
            <path d="M20 9.5 L24 13.5 L28 9.5"/>
            <path d="M21 15 L24 18 L27 15"/>
        </g>
    `).join('');
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            ${branches}
            <polygon points="24,19.5 27.9,21.75 27.9,26.25 24,28.5 20.1,26.25 20.1,21.75" fill="none"/>
        </g>
    </svg>`;
}

/* ── 5. SCREENSAVER FULL TOP-EDGE PINE & FAIRY-LIGHT GARLAND ──────────────── */
function createSaverTopGarlandSvg() {
    // Fairy lights distributed along the swooping pine garland
    const lights = [
        [72, 18], [136, 25], [206, 21], [278, 13], [352, 16], [428, 22],
        [512, 15], [596, 22], [672, 16], [746, 13], [818, 21], [888, 25], [952, 18]
    ].map(([x, y]) => `
        <circle cx="${x}" cy="${y}" r="5.5" fill="#FFE58F" opacity="0.32"/>
        <circle cx="${x}" cy="${y}" r="2.2" fill="#FFF7D6"/>
    `).join('');

    return `<svg width="100%" height="96" viewBox="0 0 1024 96" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="xmasTopBell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#FFF2B2"/>
                <stop offset="55%" stop-color="#D4AF37"/>
                <stop offset="100%" stop-color="#8D691B"/>
            </linearGradient>
        </defs>
        <!-- Continuous Swooping Evergreen Pine Garland -->
        <path d="M0 10 Q128 36 256 12 Q384 30 512 12 Q640 30 768 12 Q896 36 1024 10" stroke="#133824" stroke-width="7" stroke-linecap="round" fill="none"/>
        <path d="M0 10 Q128 36 256 12 Q384 30 512 12 Q640 30 768 12 Q896 36 1024 10" stroke="#1F5E3B" stroke-width="3.6" stroke-dasharray="6 4" stroke-linecap="round" fill="none"/>
        <path d="M0 13 Q128 39 256 15 Q384 33 512 15 Q640 33 768 15 Q896 39 1024 13" stroke="#2D7D51" stroke-width="2" stroke-dasharray="3 5" stroke-linecap="round" fill="none"/>

        <!-- Tiny Warm Fairy-Light Dots -->
        ${lights}

        <!-- Left Edge Hanging Ornaments / Gold Bell (2 items) -->
        <line x1="48" y1="18" x2="48" y2="42" stroke="#D4AF37" stroke-width="1.3" stroke-linecap="round"/>
        <circle cx="48" cy="52" r="9.5" fill="#C92A35" stroke="#E5C158" stroke-width="1.2"/>
        <rect x="45" y="40.5" width="6" height="3" rx="1" fill="#E5C158"/>
        <path d="M43.5 49.5 A5.5 5.5 0 0 1 48.5 45.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>

        <line x1="112" y1="24" x2="112" y2="40" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M112 40 C106 40, 103.5 46, 102.5 52 H121.5 C120.5 46, 118 40, 112 40 Z" fill="url(#xmasTopBell)" stroke="#9A7422" stroke-width="1"/>
        <circle cx="112" cy="54" r="2.2" fill="#9A7422"/>

        <!-- Right Edge Hanging Ornaments / Gold Bell (2 items) -->
        <line x1="912" y1="24" x2="912" y2="40" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M912 40 C906 40, 903.5 46, 902.5 52 H921.5 C920.5 46, 918 40, 912 40 Z" fill="url(#xmasTopBell)" stroke="#9A7422" stroke-width="1"/>
        <circle cx="912" cy="54" r="2.2" fill="#9A7422"/>

        <line x1="976" y1="18" x2="976" y2="42" stroke="#D4AF37" stroke-width="1.3" stroke-linecap="round"/>
        <circle cx="976" cy="52" r="9.5" fill="#1D7A52" stroke="#E5C158" stroke-width="1.2"/>
        <rect x="973" y="40.5" width="6" height="3" rx="1" fill="#E5C158"/>
        <path d="M971.5 49.5 A5.5 5.5 0 0 1 976.5 45.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
    </svg>`;
}

/* ── 6. 8-POINT BETHLEHEM / NORTH STAR + SPARKLE CLUSTER ──────────────────── */
function createNorthStarClusterSvg() {
    return `<svg width="110" height="34" viewBox="0 0 110 34" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <radialGradient id="xmasNorthGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#FFE89E" stop-opacity="0.55"/>
                <stop offset="100%" stop-color="#FFE89E" stop-opacity="0"/>
            </radialGradient>
        </defs>
        <circle cx="55" cy="17" r="16" fill="url(#xmasNorthGlow)"/>
        <!-- Left Twinkling 4-Point Star -->
        <path d="M22 10 L23.4 15.6 L29 17 L23.4 18.4 L22 24 L20.6 18.4 L15 17 L20.6 15.6 Z" fill="#E5C158" opacity="0.85"/>
        <circle cx="9" cy="14" r="1.4" fill="#FFF7D6" opacity="0.7"/>
        <!-- Radiant 8-Point North Star -->
        <path d="M55 2 L57.4 13.6 L69 17 L57.4 20.4 L55 32 L52.6 20.4 L41 17 L52.6 13.6 Z" fill="#FFF5CC"/>
        <path d="M46.5 8.5 L55 15 L63.5 8.5 L57 17 L63.5 25.5 L55 19 L46.5 25.5 L53 17 Z" fill="#D4AF37" opacity="0.9"/>
        <circle cx="55" cy="17" r="2.2" fill="#FFFFFF"/>
        <!-- Right Twinkling 4-Point Star -->
        <path d="M88 10 L89.4 15.6 L95 17 L89.4 18.4 L88 24 L86.6 18.4 L81 17 L86.6 15.6 Z" fill="#E5C158" opacity="0.85"/>
        <circle cx="101" cy="14" r="1.4" fill="#FFF7D6" opacity="0.7"/>
    </svg>`;
}

/* ── 7. SYMMETRICAL HOLLY + BERRY + GOLD SWIRL FLOURISH AROUND GREETING ───── */
function createGreetingFlourishSvg(isRight = false) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-42, 0)"' : '';
    return `<svg width="42" height="22" viewBox="0 0 42 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <path d="M2 14 C10 14, 14 7, 21 9" stroke="#E5C158" stroke-width="1.3" stroke-linecap="round"/>
            <path d="M8 14 C6 18, 12 20, 15 16" stroke="#E5C158" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
            <path d="M22 11 C25 4, 32 4, 35 8 C32 9, 32 12, 34 14 C29 15, 25 13, 22 11 Z" fill="#247A4B" stroke="#124026" stroke-width="0.9" stroke-linejoin="round"/>
            <path d="M23 12 C26 17, 31 19, 35 16" stroke="#1F6B41" stroke-width="1.2" stroke-linecap="round"/>
            <circle cx="36.5" cy="10.5" r="2.4" fill="#D9323D"/>
            <circle cx="39" cy="13.5" r="2.2" fill="#9E2A2B"/>
            <circle cx="35.8" cy="9.8" r="0.7" fill="#FFFFFF"/>
        </g>
    </svg>`;
}

function decorateAppChrome() {
    // Clean up any legacy decorations before applying upgraded ones
    document.querySelectorAll('.xmas-nav-accent, .xmas-header-ornament').forEach((el) => el.remove());

    // 1. Top-left & top-right detailed pine + berry + bow corner garlands on .main-stage
    const mainStage = document.querySelector('.main-stage');
    if (mainStage) {
        if (!mainStage.querySelector('.xmas-stage-corner--tl')) {
            const tl = document.createElement('div');
            tl.className = 'xmas-stage-corner xmas-stage-corner--tl';
            tl.setAttribute('aria-hidden', 'true');
            tl.innerHTML = createCornerGarlandSvg(false);
            mainStage.appendChild(tl);
        }
        if (!mainStage.querySelector('.xmas-stage-corner--tr')) {
            const tr = document.createElement('div');
            tr.className = 'xmas-stage-corner xmas-stage-corner--tr';
            tr.setAttribute('aria-hidden', 'true');
            tr.innerHTML = createCornerGarlandSvg(true);
            mainStage.appendChild(tr);
        }
    }

    // 2. Page headers: 20px crossed candy-cane + holly emblem + 3 hanging glass baubles on right
    document.querySelectorAll('.page-header').forEach((header) => {
        const title = header.querySelector('.page-title');
        if (title && !title.querySelector('.xmas-title-emblem')) {
            const emblem = document.createElement('span');
            emblem.className = 'xmas-title-emblem';
            emblem.setAttribute('aria-hidden', 'true');
            emblem.innerHTML = createTitleCandyHollySvg();
            title.appendChild(emblem);
        }
        if (!header.querySelector('.xmas-header-baubles')) {
            const hasRightBtn = !!header.querySelector('.icon-btn-ghost');
            const baubles = document.createElement('div');
            baubles.className = `xmas-header-baubles ${hasRightBtn ? 'xmas-header-baubles--offset' : ''}`;
            baubles.setAttribute('aria-hidden', 'true');
            baubles.innerHTML = createHeaderBaublesSvg();
            header.appendChild(baubles);
        }
    });

    // 3. Frosted 6-branch crystalline snowflakes on modals, settings panels & container cards
    document.querySelectorAll('.modal-card, .conn-card, .critical-card, .wp-qr-card, .wp-preview-card, .survey-card, .info-card, .settings-panel').forEach((card) => {
        if (card.querySelector('.xmas-card-corner-tr')) return;
        const corner = document.createElement('div');
        corner.className = 'xmas-card-corner-tr';
        corner.setAttribute('aria-hidden', 'true');
        corner.innerHTML = createCrystalSnowflakeSvg(card.classList.contains('settings-panel') ? 54 : 42);
        card.appendChild(corner);
    });

    // 4. Festive Gold Ribbon / Star Dividers in modals & sidebar
    document.querySelectorAll('.modal-card .modal-title').forEach((titleEl) => {
        if (titleEl.nextElementSibling && titleEl.nextElementSibling.classList.contains('xmas-star-divider')) return;
        const div = document.createElement('div');
        div.className = 'xmas-star-divider';
        div.setAttribute('aria-hidden', 'true');
        div.innerHTML = '<span>✦</span>';
        titleEl.insertAdjacentElement('afterend', div);
    });

    const statusRail = document.querySelector('.nav-rail .status-rail');
    if (statusRail && (!statusRail.nextElementSibling || !statusRail.nextElementSibling.classList.contains('xmas-star-divider'))) {
        const div = document.createElement('div');
        div.className = 'xmas-star-divider xmas-star-divider--rail';
        div.setAttribute('aria-hidden', 'true');
        div.innerHTML = '<span>✦</span>';
        statusRail.insertAdjacentElement('afterend', div);
    }
}

function createSantaSleighSvg() {
    return `<svg width="200" height="62" viewBox="0 0 220 68" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M62 42 C92 38, 126 32, 168 29" stroke="#E5C158" stroke-width="1.2" opacity="0.85"/>
        <path d="M62 45 C95 42, 130 37, 174 34" stroke="#E5C158" stroke-width="1" opacity="0.7"/>
        <g transform="translate(154, 14)">
            <ellipse cx="22" cy="22" rx="11" ry="5.5" fill="#7A4E2D"/>
            <path d="M29 19 L35 9 L41 11 L36 20 Z" fill="#7A4E2D"/>
            <circle cx="41.5" cy="11" r="2" fill="#E53935"/>
            <path d="M34 9 L31 2 M34 6 L37 3 M36 9 L39 2" stroke="#D4AF37" stroke-width="1.3" stroke-linecap="round"/>
            <path d="M14 25 L9 34 M19 26 L18 35 M27 25 L31 33 M30 24 L36 30" stroke="#5E3A20" stroke-width="2" stroke-linecap="round"/>
        </g>
        <g transform="translate(110, 20)">
            <ellipse cx="22" cy="22" rx="10.5" ry="5" fill="#8C5B35"/>
            <path d="M28 19 L34 10 L39 12 L35 20 Z" fill="#8C5B35"/>
            <path d="M33 10 L30 3 M35 10 L38 4" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M14 25 L10 34 M19 26 L18 35 M27 25 L31 33" stroke="#6B4324" stroke-width="1.9" stroke-linecap="round"/>
        </g>
        <path d="M10 56 H64 C72 56, 77 51, 76 45" stroke="#E5C158" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M24 56 L26 48 M52 56 L52 48" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>
        <circle cx="24" cy="36" r="9.5" fill="#1F5E3B" stroke="#D4AF37" stroke-width="1.1"/>
        <path d="M20 27 L28 27" stroke="#E5C158" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="44" cy="33" r="6" fill="#B53338"/>
        <circle cx="45" cy="24.5" r="4.2" fill="#FAD7B8"/>
        <path d="M41 25 C41 29, 48 29, 49 25 Z" fill="#FFFDF8"/>
        <path d="M40.5 23 C42 16, 48 16, 49 23 Z" fill="#B53338"/>
        <circle cx="41" cy="17.5" r="1.6" fill="#FFFDF8"/>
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
    // 1. Clean up any duplicate or legacy snow layers & per-view snowdrifts
    document.querySelectorAll('.xmas-snow-layer, .xmas-snow-bank').forEach((el) => el.remove());
    const existingGlobal = document.querySelectorAll('.xmas-global-snow-layer');
    existingGlobal.forEach((el, idx) => {
        if (idx > 0 || el.parentElement !== document.body) {
            el.remove();
        }
    });

    // 2. Single unified global snowfall + bottom snowdrift overlay at body root
    let snowLayer = document.body.querySelector('#xmas-global-snow-layer') || document.body.querySelector('.xmas-global-snow-layer');
    if (!snowLayer) {
        snowLayer = createSnowLayer();
        snowLayer.id = 'xmas-global-snow-layer';
        document.body.appendChild(snowLayer);
    }

    if (!snowLayer.querySelector('.xmas-snow-bank')) {
        snowLayer.appendChild(createSnowBank());
    }

    if (!snowLayer.querySelector('.xmas-santa-sleigh')) {
        const santa = document.createElement('div');
        santa.className = 'xmas-santa-sleigh';
        santa.setAttribute('aria-hidden', 'true');
        santa.innerHTML = createSantaSleighSvg();
        snowLayer.appendChild(santa);
    }

    // 3. Main UI & Modal decorations
    decorateAppChrome();

    // 4. State-driven Christmas string lights on member cards
    decorateMemberCards();
    const gridContainer = document.getElementById('grid-container');
    if (gridContainer && !gridContainer._xmasLightsObserved) {
        const gridObserver = new MutationObserver(() => decorateMemberCards());
        gridObserver.observe(gridContainer, { childList: true });
        gridContainer._xmasLightsObserved = true;
    }

    // 5. Screensaver: Top pine & fairy-light garland, North Star cluster, Holly greeting & slideshow
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
        document.querySelectorAll('.xmas-saver-corner').forEach((el) => el.remove());

        if (!screensaver.querySelector('.xmas-saver-top-garland')) {
            const garland = document.createElement('div');
            garland.className = 'xmas-saver-top-garland';
            garland.setAttribute('aria-hidden', 'true');
            garland.innerHTML = createSaverTopGarlandSvg();
            screensaver.appendChild(garland);
        }

        const saverClock = screensaver.querySelector('.saver-clock');
        if (saverClock) {
            if (!saverClock.querySelector('.xmas-north-star')) {
                const northStar = document.createElement('div');
                northStar.className = 'xmas-north-star';
                northStar.setAttribute('aria-hidden', 'true');
                northStar.innerHTML = createNorthStarClusterSvg();
                saverClock.insertBefore(northStar, saverClock.firstChild);
            }

            if (!saverClock.querySelector('.xmas-saver-badge')) {
                const badge = document.createElement('div');
                badge.className = 'xmas-saver-badge';
                badge.setAttribute('aria-hidden', 'true');
                badge.innerHTML = `
                    <span class="xmas-badge-holly">${createGreetingFlourishSvg(false)}</span>
                    <span class="xmas-saver-greeting">Merry Christmas</span>
                    <span class="xmas-badge-holly">${createGreetingFlourishSvg(true)}</span>
                `;
                const starEl = saverClock.querySelector('.xmas-north-star');
                if (starEl) {
                    starEl.insertAdjacentElement('afterend', badge);
                } else {
                    saverClock.insertBefore(badge, saverClock.firstChild);
                }
            }
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChristmasTheme);
} else {
    initChristmasTheme();
}
