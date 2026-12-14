/**
 * Unified App-Wide Christmas Theme Overlay
 * - Single global GPU-accelerated snowfall + bottom snowdrift (#xmas-global-snow-layer)
 * - Flying Santa & sleigh fly-by
 * - State-driven Christmas string lights on member cards
 * - Detailed multi-layered inline SVG decorations & festive typography
 */

const FLAKE_COUNT = 16;
const SLIDESHOW_INTERVAL_MS = 30000;

function svgToDataUri(svg) {
    return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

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
        const sizePx = tier === 0 ? 5 : tier === 1 ? 7 : 9;
        const opacity = tier === 0 ? 0.36 : tier === 1 ? 0.54 : 0.72;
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

        incoming.onload = () => {
            if (typeof incoming.decode === 'function') {
                incoming.decode().then(reveal).catch(reveal);
            } else {
                reveal();
            }
        };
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

/* ── 1. CLEAN TOP-EDGE GOLD HAIRLINE & DELICATE SNOWFLAKE/STAR TRIM (18px) ─── */
function createStageTopTrimSvg() {
    const stars = [
        { x: 64, y: 9, r: 4.2, type: 'star', o: 0.58 },
        { x: 148, y: 10, r: 3.2, type: 'dot', o: 0.45 },
        { x: 236, y: 9, r: 4.5, type: 'flake', o: 0.55 },
        { x: 332, y: 10, r: 3.6, type: 'star', o: 0.5 },
        { x: 428, y: 9, r: 4.5, type: 'flake', o: 0.55 },
        { x: 532, y: 9, r: 4.5, type: 'flake', o: 0.55 },
        { x: 628, y: 10, r: 3.6, type: 'star', o: 0.5 },
        { x: 724, y: 9, r: 4.5, type: 'flake', o: 0.55 },
        { x: 812, y: 10, r: 3.2, type: 'dot', o: 0.45 },
        { x: 896, y: 9, r: 4.2, type: 'star', o: 0.58 }
    ].map((s) => {
        if (s.type === 'flake') {
            return `<g transform="translate(${s.x}, ${s.y})" stroke="#E5C158" stroke-width="1.2" stroke-linecap="round" opacity="${s.o}">
                <line x1="0" y1="-${s.r}" x2="0" y2="${s.r}"/>
                <line x1="-${(s.r * 0.86).toFixed(1)}" y1="-${(s.r * 0.5).toFixed(1)}" x2="${(s.r * 0.86).toFixed(1)}" y2="${(s.r * 0.5).toFixed(1)}"/>
                <line x1="${(s.r * 0.86).toFixed(1)}" y1="-${(s.r * 0.5).toFixed(1)}" x2="-${(s.r * 0.86).toFixed(1)}" y2="${(s.r * 0.5).toFixed(1)}"/>
            </g>`;
        }
        if (s.type === 'star') {
            return `<path d="M${s.x} ${s.y - s.r} L${s.x + 1.1} ${s.y - 1.1} L${s.x + s.r} ${s.y} L${s.x + 1.1} ${s.y + 1.1} L${s.x} ${s.y + s.r} L${s.x - 1.1} ${s.y + 1.1} L${s.x - s.r} ${s.y} L${s.x - 1.1} ${s.y - 1.1} Z" fill="#E5C158" opacity="${s.o}"/>`;
        }
        return `<circle cx="${s.x}" cy="${s.y}" r="1.6" fill="#B53338" opacity="${s.o + 0.15}"/>`;
    }).join('');

    return `<svg width="100%" height="18" viewBox="0 0 960 18" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="xmasTopRule" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#D4AF37" stop-opacity="0.1"/>
                <stop offset="20%" stop-color="#D4AF37" stop-opacity="0.55"/>
                <stop offset="50%" stop-color="#E5C158" stop-opacity="0.75"/>
                <stop offset="80%" stop-color="#D4AF37" stop-opacity="0.55"/>
                <stop offset="100%" stop-color="#D4AF37" stop-opacity="0.1"/>
            </linearGradient>
        </defs>
        <line x1="0" y1="1.5" x2="960" y2="1.5" stroke="url(#xmasTopRule)" stroke-width="1.5"/>
        ${stars}
    </svg>`;
}

/* ── 2. SUBTLE SNOW-DUSTED PINE & STAR MOTIF FOR SIDEBAR EMPTY SPACE ─────── */
function createRailPineStarSvg() {
    return `<svg width="46" height="44" viewBox="0 0 46 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Minimalist Pine Silhouette -->
        <path d="M23 7 L31 19 H26.5 L34 29 H28.5 L36 37 H10 L17.5 29 H12 L19.5 19 H15 Z" fill="#1B4D32" stroke="#D4AF37" stroke-width="1" stroke-linejoin="round"/>
        <!-- Subtle Snow Dusting -->
        <path d="M18.5 14 L23 7 L27.5 14 C25.5 15.5, 20.5 15.5, 18.5 14 Z" fill="#FFFDF8" opacity="0.82"/>
        <!-- Top Star -->
        <path d="M23 1.5 L24.2 5 L27.8 5.2 L25 7.4 L25.9 10.8 L23 8.8 L20.1 10.8 L21 7.4 L18.2 5.2 L21.8 5 Z" fill="#E5C158"/>
        <!-- Tiny Warm Garland Dots -->
        <circle cx="20" cy="24" r="1.4" fill="#FF6B73"/>
        <circle cx="26" cy="26" r="1.4" fill="#FFE58F"/>
        <circle cx="22" cy="33" r="1.4" fill="#FFE58F"/>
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

/* ── 7. MINIMALIST GOLD HAIRLINE & STAR ACCENT AROUND GREETING ─────────────── */
function createGreetingFlourishSvg(isRight = false) {
    const transform = isRight ? 'transform="scale(-1, 1) translate(-28, 0)"' : '';
    return `<svg width="28" height="12" viewBox="0 0 28 12" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g ${transform}>
            <line x1="2" y1="6" x2="17" y2="6" stroke="#E5C158" stroke-width="1.1" stroke-linecap="round" opacity="0.6"/>
            <path d="M23 2 L24.1 4.9 L27 6 L24.1 7.1 L23 10 L21.9 7.1 L19 6 L21.9 4.9 Z" fill="#E5C158" opacity="0.9"/>
        </g>
    </svg>`;
}

function decorateAppChrome() {
    // Clean up any overlapping/awkwardly placed decorations
    document.querySelectorAll('.xmas-nav-accent, .xmas-header-ornament, .xmas-stage-corner, .xmas-header-baubles, .xmas-title-emblem').forEach((el) => el.remove());

    // 1. Slim 18px top-edge gold hairline & star trim cached as single CSS background texture
    const mainStage = document.querySelector('.main-stage');
    if (mainStage && !mainStage.querySelector('.xmas-stage-top-trim')) {
        const trim = document.createElement('div');
        trim.className = 'xmas-stage-top-trim';
        trim.setAttribute('aria-hidden', 'true');
        trim.style.backgroundImage = svgToDataUri(createStageTopTrimSvg());
        mainStage.appendChild(trim);
    }

    // 2. Interactive snow-dusted pine & star trigger positioned cleanly above Away Mode button in .bottom-rail
    const navRail = document.querySelector('.nav-rail');
    if (navRail && !navRail.querySelector('.xmas-rail-footer')) {
        const footer = document.createElement('button');
        footer.type = 'button';
        footer.className = 'xmas-rail-footer';
        footer.setAttribute('aria-label', 'Play Frost & Fog Wipe');
        footer.innerHTML = createRailPineStarSvg();
        footer.addEventListener('click', (e) => {
            e.stopPropagation();
            startFrostWipeGame();
        });
        const bottomRail = navRail.querySelector('.bottom-rail');
        if (bottomRail) {
            bottomRail.insertBefore(footer, bottomRail.firstChild);
        } else {
            navRail.appendChild(footer);
        }
    }

    // 3. Minimal corner snowflake accents tucked into outer corners of modals & featured cards
    document.querySelectorAll('.modal-card, .conn-card, .critical-card, .wp-qr-card, .survey-card').forEach((card) => {
        if (card.querySelector('.xmas-card-corner-tr')) return;
        const corner = document.createElement('div');
        corner.className = 'xmas-card-corner-tr';
        corner.setAttribute('aria-hidden', 'true');
        corner.innerHTML = createCrystalSnowflakeSvg(32);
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
    const team = [
        { x: 98, y: 24, scale: 0.9, coat: '#8C5B35', leg: '#6B4324', rudolph: false },
        { x: 112, y: 15, scale: 0.88, coat: '#7A4E2D', leg: '#5E3A20', rudolph: false },
        { x: 146, y: 24, scale: 0.92, coat: '#8C5B35', leg: '#6B4324', rudolph: false },
        { x: 162, y: 14, scale: 0.9, coat: '#7A4E2D', leg: '#5E3A20', rudolph: false },
        { x: 196, y: 23, scale: 0.94, coat: '#8C5B35', leg: '#6B4324', rudolph: false },
        { x: 212, y: 13, scale: 0.92, coat: '#7A4E2D', leg: '#5E3A20', rudolph: false },
        { x: 246, y: 22, scale: 0.96, coat: '#8C5B35', leg: '#6B4324', rudolph: false },
        { x: 264, y: 12, scale: 0.94, coat: '#7A4E2D', leg: '#5E3A20', rudolph: false },
        { x: 312, y: 10, scale: 1.0, coat: '#7A4E2D', leg: '#5E3A20', rudolph: true }
    ].map((d) => `
        <g transform="translate(${d.x}, ${d.y}) scale(${d.scale})">
            <ellipse cx="22" cy="22" rx="11" ry="5.2" fill="${d.coat}"/>
            <path d="M29 19 L35 9 L41 11 L36 20 Z" fill="${d.coat}"/>
            ${d.rudolph ? '<circle cx="42" cy="11" r="2.3" fill="#FF3B30"/>' : ''}
            <path d="M34 9 L31 2 M34 6 L37 3 M36 9 L39 2" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M14 25 L9 34 M19 26 L18 35 M27 25 L31 33 M30 24 L36 30" stroke="${d.leg}" stroke-width="1.9" stroke-linecap="round"/>
        </g>
    `).join('');

    return `<svg width="340" height="64" viewBox="0 0 380 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Reins connecting sleigh to all 9 reindeer -->
        <path d="M62 42 C135 38, 225 28, 330 23" stroke="#E5C158" stroke-width="1.15" opacity="0.82"/>
        <path d="M62 46 C140 42, 232 34, 326 29" stroke="#E5C158" stroke-width="1" opacity="0.65"/>
        ${team}
        <!-- Sleigh Runners -->
        <path d="M10 58 H64 C72 58, 77 53, 76 47" stroke="#E5C158" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M24 58 L26 50 M52 58 L52 50" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>
        <!-- Gift Sack -->
        <circle cx="24" cy="38" r="9.5" fill="#1F5E3B" stroke="#D4AF37" stroke-width="1.1"/>
        <path d="M20 29 L28 29" stroke="#E5C158" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Santa -->
        <circle cx="44" cy="35" r="6" fill="#B53338"/>
        <circle cx="45" cy="26.5" r="4.2" fill="#FAD7B8"/>
        <path d="M41 27 C41 31, 48 31, 49 27 Z" fill="#FFFDF8"/>
        <path d="M40.5 25 C42 18, 48 18, 49 25 Z" fill="#B53338"/>
        <circle cx="41" cy="19.5" r="1.6" fill="#FFFDF8"/>
        <!-- Sleigh Body -->
        <path d="M14 36 C16 48, 24 52, 38 52 H60 C66 52, 70 46, 68 40 C63 42, 56 41, 51 41 H32 C24 41, 19 39, 14 36 Z" fill="#9E2A2B" stroke="#E5C158" stroke-width="1.4"/>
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

function createSaverSantaHatSvg() {
    return `<svg viewBox="0 0 120 82" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M24 56 C28 24, 52 8, 78 12 C94 14, 102 26, 98 40 C92 31, 84 28, 76 31 C78 40, 82 48, 86 56 Z" fill="#C22732" stroke="#751219" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M36 52 C40 30, 56 17, 75 18" stroke="#E04852" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
        <circle cx="99" cy="40" r="10.5" fill="#FFFDF8" stroke="#DFD8CA" stroke-width="1.2"/>
        <circle cx="96" cy="37" r="3.5" fill="#FFFFFF" opacity="0.8"/>
        <path d="M16 56 C12 56, 10 62, 13 67 C16 71, 23 71, 28 70 C34 72, 41 72, 47 70 C54 72, 62 72, 68 70 C75 72, 83 71, 88 68 C93 64, 92 56, 86 55 C74 52, 34 52, 16 56 Z" fill="#FFFDF8" stroke="#DFD8CA" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M22 61 C40 59, 66 59, 82 61" stroke="#EAE4D7" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>
    </svg>`;
}

function decorateSaverMembers() {
    const container = document.getElementById('saver-active-members');
    if (!container) return;

    container.querySelectorAll('.saver-member-item').forEach((item) => {
        const avatar = item.querySelector('img.saver-member-avatar');
        if (!avatar) return;

        let wrap = item.querySelector('.xmas-saver-avatar-wrap');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.className = 'xmas-saver-avatar-wrap';
            avatar.parentNode.insertBefore(wrap, avatar);
            wrap.appendChild(avatar);
        }

        if (!wrap.querySelector('.xmas-saver-santa-hat')) {
            const hat = document.createElement('div');
            hat.className = 'xmas-saver-santa-hat';
            hat.setAttribute('aria-hidden', 'true');
            hat.innerHTML = createSaverSantaHatSvg();
            wrap.appendChild(hat);
        }
    });
}

function decorateMemberCards() {
    const grid = document.getElementById('grid-container');
    const cards = document.querySelectorAll('#grid-container .member-card');
    if (grid) {
        const rows = parseInt(grid.style.getPropertyValue('--rows') || '1', 10);
        grid.classList.toggle('xmas-grid-compact', rows >= 2 || cards.length > 3);
    }
    cards.forEach((card) => {
        if (!card.querySelector('.xmas-card-lights')) {
            const lights = document.createElement('div');
            lights.className = 'xmas-card-lights';
            lights.setAttribute('aria-hidden', 'true');
            lights.innerHTML = createCardLightsSvg();
            card.appendChild(lights);
        }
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

    // 4. State-driven Christmas string lights on member cards (guarded observer)
    decorateMemberCards();
    const gridContainer = document.getElementById('grid-container');
    if (gridContainer && !gridContainer._xmasLightsObserved) {
        const gridObserver = new MutationObserver(() => {
            const rows = parseInt(gridContainer.style.getPropertyValue('--rows') || '1', 10);
            const isCompact = rows >= 2 || gridContainer.children.length > 3;
            gridContainer.classList.toggle('xmas-grid-compact', isCompact);
            if (Array.from(gridContainer.children).every((c) => c.querySelector('.xmas-card-lights'))) {
                return;
            }
            decorateMemberCards();
        });
        gridObserver.observe(gridContainer, { childList: true });
        gridContainer._xmasLightsObserved = true;
    }

    // 5. Screensaver: Top pine & fairy-light garland (cached CSS texture), North Star cluster, greeting & slideshow
    const screensaver = document.getElementById('screensaver');
    if (screensaver) {
        initScreensaverSlideshow(screensaver);
        document.querySelectorAll('.xmas-saver-corner').forEach((el) => el.remove());

        if (!screensaver.querySelector('.xmas-saver-top-garland')) {
            const garland = document.createElement('div');
            garland.className = 'xmas-saver-top-garland';
            garland.setAttribute('aria-hidden', 'true');
            garland.style.backgroundImage = svgToDataUri(createSaverTopGarlandSvg());
            screensaver.appendChild(garland);
        }

        if (!screensaver.querySelector('.xmas-saver-top-header')) {
            const topHeader = document.createElement('div');
            topHeader.className = 'xmas-saver-top-header';
            topHeader.setAttribute('aria-hidden', 'true');

            const northStar = document.createElement('div');
            northStar.className = 'xmas-north-star';
            northStar.innerHTML = createNorthStarClusterSvg();

            const badge = document.createElement('div');
            badge.className = 'xmas-saver-badge';
            badge.innerHTML = `
                <span class="xmas-badge-holly">${createGreetingFlourishSvg(false)}</span>
                <span class="xmas-saver-greeting">Merry Christmas</span>
                <span class="xmas-badge-holly">${createGreetingFlourishSvg(true)}</span>
            `;

            topHeader.appendChild(northStar);
            topHeader.appendChild(badge);
            screensaver.appendChild(topHeader);
        }

        decorateSaverMembers();
        const saverMembers = document.getElementById('saver-active-members');
        if (saverMembers && !saverMembers._xmasHatsObserved) {
            const saverMembersObserver = new MutationObserver(() => decorateSaverMembers());
            saverMembersObserver.observe(saverMembers, { childList: true });
            saverMembers._xmasHatsObserved = true;
        }
    }

    // 6. Pause background snowfall/Santa animations only when #tv-off-overlay or Away overlay is visible (and screensaver is not active)
    syncOverlayAnimationPause();
    const lockObserver = new MutationObserver(syncOverlayAnimationPause);
    ['tv-off-overlay', 'away-lock-overlay', 'away-mode-overlay', 'screensaver'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) lockObserver.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    });

    // 7. One-time spotlight coachmark for the bottom-left Christmas tree
    scheduleTreeCoachmark();
}

/* ── 10. FROST & FOG WIPE MINI-GAME (LAZY-CREATED, ZERO IDLE OVERHEAD) ────── */
let _activeFrostCleanup = null;
window.isFrostGameActive = false;

function isSystemOverlayBlocking() {
    const tvOff = document.getElementById('tv-off-overlay');
    if (tvOff && tvOff.style.display !== 'none' && getComputedStyle(tvOff).display !== 'none') return true;

    const saver = document.getElementById('screensaver');
    if (saver && saver.classList.contains('active')) return true;

    const onboard = document.getElementById('onboarding-layer');
    if (onboard && !onboard.classList.contains('hidden') && onboard.style.display !== 'none' && getComputedStyle(onboard).display !== 'none') return true;

    return false;
}

function createCompletionCrestSvg() {
    return `<svg width="160" height="40" viewBox="0 0 160 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="8" y1="22" x2="54" y2="22" stroke="#E5C158" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
        <line x1="106" y1="22" x2="152" y2="22" stroke="#E5C158" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
        <!-- Left Holly -->
        <path d="M72 22 C65 13, 56 14, 54 19 C58 20, 59 24, 56 27 C63 28, 68 25, 72 22 Z" fill="#1F6E43" stroke="#103821" stroke-width="1"/>
        <!-- Right Holly -->
        <path d="M88 22 C95 13, 104 14, 106 19 C102 20, 101 24, 104 27 C97 28, 92 25, 88 22 Z" fill="#288753" stroke="#103821" stroke-width="1"/>
        <!-- Center 8-Point Gold Star -->
        <path d="M80 4 L82.6 15.4 L94 18 L82.6 20.6 L80 32 L77.4 20.6 L66 18 L77.4 15.4 Z" fill="#FFD700" stroke="#9A7422" stroke-width="0.8"/>
        <!-- Berries -->
        <circle cx="75.5" cy="24" r="2.8" fill="#E03843"/>
        <circle cx="84.5" cy="24" r="2.8" fill="#E03843"/>
        <circle cx="80" cy="26.5" r="3" fill="#C92A35"/>
        <circle cx="79" cy="25.5" r="0.8" fill="#FFFFFF"/>
    </svg>`;
}

function hasPlayedFrostGame() {
    try {
        return localStorage.getItem('christmasTreeGamePlayed') === '1';
    } catch {
        return false;
    }
}

function startFrostWipeGame() {
    if (_activeFrostCleanup || isSystemOverlayBlocking()) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;

    try {
        localStorage.setItem('christmasTreeGamePlayed', '1');
    } catch {
        // Ignore storage restrictions
    }

    // Mark active, pause screensaver timer, and hide any currently open non-critical popups
    window.isFrostGameActive = true;
    document.body.classList.add('frost-game-active');
    if (typeof window.resetIdle === 'function') window.resetIdle();
    const criticalPopover = document.getElementById('critical-popover');
    if (criticalPopover) criticalPopover.classList.remove('active');
    const stillWatching = document.getElementById('still-watching-popover');
    if (stillWatching) stillWatching.classList.remove('visible');

    const overlay = document.createElement('div');
    overlay.id = 'xmas-frost-overlay';

    // Single 2D HTML5 Canvas (DPR 1 for fast Raspberry Pi 4B rendering)
    const canvas = document.createElement('canvas');
    canvas.className = 'xmas-frost-canvas';
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Light translucent misty condensation layer (member cards remain dimly visible underneath)
    ctx.fillStyle = 'rgba(225, 240, 255, 0.48)';
    ctx.fillRect(0, 0, width, height);

    const edgeGrad = ctx.createRadialGradient(
        width * 0.5, height * 0.5, Math.min(width, height) * 0.25,
        width * 0.5, height * 0.5, Math.max(width, height) * 0.72
    );
    edgeGrad.addColorStop(0, 'rgba(240, 248, 255, 0.02)');
    edgeGrad.addColorStop(1, 'rgba(185, 218, 242, 0.34)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle crystalline frost flecks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 120; i++) {
        const fx = Math.random() * width;
        const fy = Math.random() * height;
        const r = 2.5 + Math.random() * 6.5;
        ctx.beginPath();
        ctx.moveTo(fx - r, fy);
        ctx.lineTo(fx + r, fy);
        ctx.moveTo(fx, fy - r);
        ctx.lineTo(fx, fy + r);
        ctx.stroke();
    }

    // Pre-build soft radial-gradient erase brush sprite for fast destination-out stamps
    const brushRadius = 46;
    const brushSize = brushRadius * 2;
    const brushCanvas = document.createElement('canvas');
    brushCanvas.width = brushSize;
    brushCanvas.height = brushSize;
    const bCtx = brushCanvas.getContext('2d');
    const bGrad = bCtx.createRadialGradient(brushRadius, brushRadius, 6, brushRadius, brushRadius, brushRadius);
    bGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    bGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.75)');
    bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, 0, brushSize, brushSize);

    // Minimal HUD: Hint & Close/Melt button
    const hint = document.createElement('div');
    hint.className = 'xmas-frost-hint';
    hint.textContent = 'Wipe the frost to clear!';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'xmas-frost-close';
    closeBtn.textContent = 'Close / Melt';

    overlay.appendChild(canvas);
    overlay.appendChild(hint);
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);

    requestAnimationFrame(() => overlay.classList.add('is-visible'));

    const INACTIVITY_MS = 6000;
    const CLEAR_THRESHOLD = 0.82;
    const GRID_COLS = 20;
    const GRID_ROWS = 12;
    const cellW = width / GRID_COLS;
    const cellH = height / GRID_ROWS;
    const clearedGrid = new Uint8Array(GRID_COLS * GRID_ROWS);
    let clearedCount = 0;

    let isDrawing = false;
    let lastX = null;
    let lastY = null;
    let lastMoveTs = 0;
    let hintHidden = false;
    let melting = false;
    let inactivityTimer = null;

    function resetInactivityTimer() {
        if (inactivityTimer !== null) clearTimeout(inactivityTimer);
        inactivityTimer = setTimeout(() => meltAndClose(false), INACTIVITY_MS);
    }

    function markClearedAt(x, y) {
        const reach = brushRadius * 0.82;
        const minC = Math.max(0, Math.floor((x - reach) / cellW));
        const maxC = Math.min(GRID_COLS - 1, Math.floor((x + reach) / cellW));
        const minR = Math.max(0, Math.floor((y - reach) / cellH));
        const maxR = Math.min(GRID_ROWS - 1, Math.floor((y + reach) / cellH));

        for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
                const idx = r * GRID_COLS + c;
                if (!clearedGrid[idx]) {
                    clearedGrid[idx] = 1;
                    clearedCount++;
                }
            }
        }

        if (clearedCount / clearedGrid.length >= CLEAR_THRESHOLD) {
            meltAndClose(true);
        }
    }

    function stampBrush(x, y) {
        ctx.globalCompositeOperation = 'destination-out';
        if (lastX !== null && lastY !== null) {
            const dist = Math.hypot(x - lastX, y - lastY);
            const steps = Math.min(12, Math.max(1, Math.floor(dist / 16)));
            for (let s = 1; s <= steps; s++) {
                const ix = lastX + ((x - lastX) * s) / steps;
                const iy = lastY + ((y - lastY) * s) / steps;
                ctx.drawImage(brushCanvas, ix - brushRadius, iy - brushRadius);
                markClearedAt(ix, iy);
                if (melting) break;
            }
        } else {
            ctx.drawImage(brushCanvas, x - brushRadius, y - brushRadius);
            markClearedAt(x, y);
        }
        lastX = x;
        lastY = y;
    }

    function onPointerDown(e) {
        if (melting || e.target === closeBtn) return;
        isDrawing = true;
        if (!hintHidden) {
            hintHidden = true;
            hint.classList.add('is-hidden');
        }
        lastX = null;
        lastY = null;
        stampBrush(e.clientX, e.clientY);
        if (!melting) resetInactivityTimer();
        if (typeof window.resetIdle === 'function') window.resetIdle();
    }

    function onPointerMove(e) {
        if (!isDrawing || melting) return;
        resetInactivityTimer();
        const now = performance.now();
        if (now - lastMoveTs < 16) return;
        lastMoveTs = now;
        if (typeof window.resetIdle === 'function') window.resetIdle();
        stampBrush(e.clientX, e.clientY);
    }

    function onPointerUp() {
        isDrawing = false;
        lastX = null;
        lastY = null;
    }

    // Watch system priority overlays (TV-OFF, Screensaver, Onboarding) for immediate cancel
    const priorityObserver = new MutationObserver(() => {
        if (isSystemOverlayBlocking()) {
            cleanup(true);
        }
    });
    ['tv-off-overlay', 'screensaver', 'onboarding-layer'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) priorityObserver.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    });

    let finishTimer = null;
    let fadeTimer = null;

    function cleanup(immediate = false) {
        if (inactivityTimer !== null) {
            clearTimeout(inactivityTimer);
            inactivityTimer = null;
        }
        if (finishTimer !== null) {
            clearTimeout(finishTimer);
            finishTimer = null;
        }
        if (fadeTimer !== null) {
            clearTimeout(fadeTimer);
            fadeTimer = null;
        }
        priorityObserver.disconnect();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        _activeFrostCleanup = null;
        if (immediate) {
            window.isFrostGameActive = false;
            document.body.classList.remove('frost-game-active');
            overlay.remove();
            if (typeof window.resetIdle === 'function') window.resetIdle();
        }
    }

    function meltAndClose(celebrate = false) {
        if (melting) return;
        melting = true;
        cleanup(false);
        overlay.classList.add('is-melting');

        if (celebrate) {
            const completeBadge = document.createElement('div');
            completeBadge.className = 'xmas-frost-complete';
            completeBadge.innerHTML = `
                <div class="xmas-frost-complete-crest">${createCompletionCrestSvg()}</div>
                <div class="xmas-frost-complete-row">
                    <span class="xmas-frost-complete-sparkle">${createCrystalSnowflakeSvg(28)}</span>
                    <div class="xmas-frost-complete-title">Merry Christmas!</div>
                    <span class="xmas-frost-complete-sparkle">${createCrystalSnowflakeSvg(28)}</span>
                </div>
            `;
            overlay.appendChild(completeBadge);
            requestAnimationFrame(() => completeBadge.classList.add('is-shown'));

            fadeTimer = setTimeout(() => {
                completeBadge.classList.add('is-fading');
            }, 2200);

            finishTimer = setTimeout(() => {
                window.isFrostGameActive = false;
                document.body.classList.remove('frost-game-active');
                overlay.remove();
                if (typeof window.resetIdle === 'function') window.resetIdle();
                if (typeof window.checkActiveMemberReminder === 'function') window.checkActiveMemberReminder();
            }, 2620);
        } else {
            finishTimer = setTimeout(() => {
                window.isFrostGameActive = false;
                document.body.classList.remove('frost-game-active');
                overlay.remove();
                if (typeof window.resetIdle === 'function') window.resetIdle();
                if (typeof window.checkActiveMemberReminder === 'function') window.checkActiveMemberReminder();
            }, 520);
        }
    }

    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        meltAndClose(false);
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    _activeFrostCleanup = () => cleanup(true);
    resetInactivityTimer();
}

/* ── 11. SPOTLIGHT COACHMARK FOR CHRISTMAS TREE (TESTING MODE) ─────────────── */
window.isChristmasCoachmarkActive = false;

function isCoachmarkBlocked() {
    if (window.isFrostGameActive || isSystemOverlayBlocking()) return true;

    const homeView = document.getElementById('view-home');
    if (!homeView || !homeView.classList.contains('active')) return true;

    const modal = document.getElementById('modal-overlay');
    if (modal && modal.classList.contains('active')) return true;

    const critical = document.getElementById('critical-popover');
    if (critical && critical.classList.contains('active') && !window.isChristmasCoachmarkActive) return true;

    const stillWatching = document.getElementById('still-watching-popover');
    if (stillWatching && stillWatching.classList.contains('visible')) return true;

    const loader = document.getElementById('app-loading');
    if (loader && !loader.classList.contains('fade-out') && getComputedStyle(loader).display !== 'none') return true;

    return false;
}

function showTreeCoachmark() {
    if (hasPlayedFrostGame() || document.getElementById('xmas-tree-coachmark') || isCoachmarkBlocked()) {
        window.isChristmasCoachmarkActive = false;
        document.body.classList.remove('xmas-coachmark-active');
        return;
    }

    const treeBtn = document.querySelector('.nav-rail .xmas-rail-footer');
    if (!treeBtn) {
        window.isChristmasCoachmarkActive = false;
        document.body.classList.remove('xmas-coachmark-active');
        return;
    }

    const rect = treeBtn.getBoundingClientRect();
    if (!rect.width || !rect.height) {
        window.isChristmasCoachmarkActive = false;
        document.body.classList.remove('xmas-coachmark-active');
        return;
    }

    window.isChristmasCoachmarkActive = true;
    document.body.classList.add('xmas-coachmark-active');
    if (typeof window.resetIdle === 'function') window.resetIdle();

    const pad = 10;
    const size = Math.max(rect.width, rect.height) + pad * 2;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const root = document.createElement('div');
    root.id = 'xmas-tree-coachmark';

    const backdrop = document.createElement('div');
    backdrop.className = 'xmas-coach-backdrop';

    const cutout = document.createElement('div');
    cutout.className = 'xmas-coach-cutout';
    cutout.style.width = `${size}px`;
    cutout.style.height = `${size}px`;
    cutout.style.left = `${cx - size / 2}px`;
    cutout.style.top = `${cy - size / 2}px`;

    const pulse = document.createElement('div');
    pulse.className = 'xmas-coach-pulse';
    pulse.style.width = `${size}px`;
    pulse.style.height = `${size}px`;
    pulse.style.left = `${cx - size / 2}px`;
    pulse.style.top = `${cy - size / 2}px`;

    const callout = document.createElement('div');
    callout.className = 'xmas-coach-callout';
    callout.style.left = `${cx + size / 2 + 14}px`;
    callout.style.top = `${cy}px`;
    callout.innerHTML = `
        <svg width="24" height="16" viewBox="0 0 24 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M22 8 H4 M9 3 L3 8 L9 13" stroke="#E5C158" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Tap the tree for a surprise!</span>
    `;

    root.appendChild(backdrop);
    root.appendChild(cutout);
    root.appendChild(pulse);
    root.appendChild(callout);
    document.body.appendChild(root);

    requestAnimationFrame(() => root.classList.add('is-visible'));

    let dismissed = false;
    let autoTimer = null;
    let removeTimer = null;

    const safetyObserver = new MutationObserver(() => {
        if (isCoachmarkBlocked()) {
            destroy(true, false);
        }
    });
    ['tv-off-overlay', 'screensaver', 'onboarding-layer', 'modal-overlay', 'view-home'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) safetyObserver.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    });

    function destroy(immediate = false, triggerDeferred = true) {
        if (dismissed) return;
        dismissed = true;
        if (autoTimer !== null) {
            clearTimeout(autoTimer);
            autoTimer = null;
        }
        if (removeTimer !== null) {
            clearTimeout(removeTimer);
            removeTimer = null;
        }
        safetyObserver.disconnect();
        backdrop.removeEventListener('click', onBackdropClick);
        cutout.removeEventListener('click', onTreeCutoutClick);

        window.isChristmasCoachmarkActive = false;
        document.body.classList.remove('xmas-coachmark-active');
        if (typeof window.resetIdle === 'function') window.resetIdle();

        if (immediate) {
            root.remove();
            if (triggerDeferred && typeof window.checkActiveMemberReminder === 'function') {
                window.checkActiveMemberReminder();
            }
        } else {
            root.classList.add('is-fading');
            removeTimer = setTimeout(() => {
                root.remove();
                if (triggerDeferred && typeof window.checkActiveMemberReminder === 'function') {
                    window.checkActiveMemberReminder();
                }
            }, 310);
        }
    }

    function onBackdropClick(e) {
        e.stopPropagation();
        destroy(false, true);
    }

    function onTreeCutoutClick(e) {
        e.stopPropagation();
        // Set frost flag before clearing coachmark flag so deferred popups stay held
        window.isFrostGameActive = true;
        document.body.classList.add('frost-game-active');
        destroy(true, false);
        window.isFrostGameActive = false; // startFrostWipeGame sets it cleanly
        startFrostWipeGame();
    }

    backdrop.addEventListener('click', onBackdropClick);
    cutout.addEventListener('click', onTreeCutoutClick);
    autoTimer = setTimeout(() => destroy(false, true), 7000);
}

function syncOverlayAnimationPause() {
    const saver = document.getElementById('screensaver');
    if (saver && saver.classList.contains('active')) {
        document.body.classList.remove('xmas-lock-paused');
        return;
    }

    const tvOff = document.getElementById('tv-off-overlay');
    const awayLock = document.getElementById('away-lock-overlay');
    const awayModal = document.getElementById('away-mode-overlay');

    const isTvOffVisible = !!(tvOff && tvOff.style.display !== 'none' && getComputedStyle(tvOff).display !== 'none');
    const isAwayLockVisible = !!(awayLock && awayLock.style.display !== 'none' && getComputedStyle(awayLock).display !== 'none');
    const isAwayModalActive = !!(awayModal && awayModal.classList.contains('active'));

    document.body.classList.toggle('xmas-lock-paused', isTvOffVisible || isAwayLockVisible || isAwayModalActive);
}

function scheduleTreeCoachmark() {
    if (hasPlayedFrostGame()) return;

    let timer = null;
    let checkObserver = null;

    const trySchedule = () => {
        if (hasPlayedFrostGame()) {
            if (checkObserver) checkObserver.disconnect();
            return;
        }
        if (!isCoachmarkBlocked()) {
            if (checkObserver) checkObserver.disconnect();
            if (timer === null) {
                window.isChristmasCoachmarkActive = true;
                document.body.classList.add('xmas-coachmark-active');
                timer = setTimeout(() => {
                    timer = null;
                    showTreeCoachmark();
                }, 2500);
            }
        }
    };

    trySchedule();

    if (timer === null) {
        checkObserver = new MutationObserver(trySchedule);
        ['app-loading', 'onboarding-layer', 'view-home'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) checkObserver.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initChristmasTheme);
} else {
    initChristmasTheme();
}
