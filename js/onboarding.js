import { t } from './i18n.js';
import { config, save } from './data.js';

let currentStep = 1;
const totalSteps = 9; 

let selectedSsid = '';
let isSsidLocked = false;
let isAlreadyConnected = false;

// ── TV Detection Routing State ──────────────────────────────────────────────
let detectionMethod = null; // 'ble' | 'wifi' | 'skipped'
let selectedTvDevice = null;
let tvScanPollInterval = null;

// ── BLE Smart Plug & Calibration State ──────────────────────────────────────
let selectedPlugMac = '';
let calibStage = 'INIT'; // 'INIT' -> 'SWITCH_PROMPT' -> 'DONE'
let calibratedPlugMac = null;
let firstCapturedType = null; // 'ON' or 'OFF'
let offBaselineWatt = null;
let onBaselineWatt = null;
let liveWattPollInterval = null;
let isCalibRunning = false; // Abort flag for the 30s sampling loop

// ── View 5D: Robust Sequential Calibration Engine ───────────────────────────

let calibPollTimer = null;
let calibTimeoutTimer = null;
let calibActiveDevice = null;
let wifiCalibStage = 'OFF_WAIT'; // 'OFF_WAIT' -> 'ON_WAIT' -> 'PROVING_ON' -> 'DONE'
let calibProvingTicks = 0;
const REQUIRED_PROVING_TICKS = 7; // ~8-10 seconds of verified consecutive signals

export function startTvCalibration(device) {
    if (!device) return;
    calibActiveDevice = device;
    wifiCalibStage = 'OFF_WAIT';
    calibProvingTicks = 0;

    // Set UI labels & Initial Step Instruction in the main header
    setCalibPrompt(
        "Turn the TV OFF (Standby)",
        `Press power on remote for <strong>${device.label || 'TV1'}</strong> (${device.ip}).`
    );

    resetCalibPill('chk-calib-off', 'Awaiting Standby (Turn TV OFF)...', 'power_settings_new');
    resetCalibPill('chk-calib-on', 'Pending prior step', 'tv');
    markCalibPillRunning('chk-calib-off');

    const prog = document.getElementById('calib-progress-container');
    if (prog) prog.style.display = 'none';

    const helpBox = document.getElementById('calib-help-box');
    if (helpBox) helpBox.style.display = 'none';

    // Reset success banner for fresh calibration run
    const succ = document.getElementById('calib-success-card');
    if (succ) succ.style.display = 'none';

    const btnProceed = document.getElementById('btn-calib-proceed');
    if (btnProceed) {
        btnProceed.disabled = true;
        btnProceed.setAttribute('disabled', 'true');
    }

    // Switch view to 5D
    const wifiView = document.getElementById('step-5-wifi-view');
    const calibView = document.getElementById('step-5d-calib-view');
    if (wifiView) wifiView.style.display = 'none';
    if (calibView) calibView.style.display = 'flex';

    // Start 30s timeout reminder
    clearTimeout(calibTimeoutTimer);
    calibTimeoutTimer = setTimeout(() => {
        const hb = document.getElementById('calib-help-box');
        if (hb && wifiCalibStage !== 'DONE') hb.style.display = 'flex';
    }, 30000);

    // Start verification polling
    startCalibrationPolling();
}

function startCalibrationPolling() {
    clearInterval(calibPollTimer);

    calibPollTimer = setInterval(async () => {
        if (!calibActiveDevice || wifiCalibStage === 'DONE') return;

        const res = await probeTvState(calibActiveDevice.ip, calibActiveDevice.tv_type);
        const isTvOn = res.is_on;

        // Stage 1: Waiting for TV to turn OFF / Standby
        if (wifiCalibStage === 'OFF_WAIT') {
            if (!isTvOn) {
                // TV is now OFF or in Standby!
                markCalibPillDone('chk-calib-off', 'Verified (Standby / Off)');
                wifiCalibStage = 'ON_WAIT';

                markCalibPillRunning('chk-calib-on');
                const onSub = document.getElementById('chk-calib-on-sub');
                if (onSub) onSub.innerText = 'Awaiting Power (Turn TV ON)...';

                setCalibPrompt(
                    "Now Turn the TV Back ON",
                    "Press the power button on your TV remote. We will verify the network port wakes up."
                );
            }
        }
        // Stage 2: Waiting for TV to turn back ON
        else if (wifiCalibStage === 'ON_WAIT') {
            if (isTvOn) {
                wifiCalibStage = 'PROVING_ON';
                calibProvingTicks = 0;
                const prog = document.getElementById('calib-progress-container');
                if (prog) prog.style.display = 'flex';
                setCalibPrompt(
                    "Confirming Stable Signal...",
                    "TV detected ON. Verifying continuous network activity..."
                );
            }
        }
        // Stage 3: Proving buffer (guards against false wakes)
        else if (wifiCalibStage === 'PROVING_ON') {
            if (isTvOn) {
                calibProvingTicks++;
                const pct = Math.min(100, Math.round((calibProvingTicks / REQUIRED_PROVING_TICKS) * 100));

                const fillEl = document.getElementById('calib-progress-fill');
                const pctEl = document.getElementById('calib-progress-pct');
                const lblEl = document.getElementById('calib-progress-label');

                if (fillEl) fillEl.style.width = `${pct}%`;
                if (pctEl) pctEl.innerText = `${pct}%`;
                if (lblEl) lblEl.innerText = `Confirming stable signal (${pct}%)...`;

                if (calibProvingTicks >= REQUIRED_PROVING_TICKS) {
                    wifiCalibStage = 'DONE';
                    clearInterval(calibPollTimer);
                    clearTimeout(calibTimeoutTimer);

                    markCalibPillDone('chk-calib-on', 'Verified (Port Responding)');
                    setCalibPrompt(
                        "✔ Verification Complete",
                        "TV lifecycle verified successfully. You can now proceed."
                    );

                    const prog = document.getElementById('calib-progress-container');
                    if (prog) prog.style.display = 'none';

                    const helpBox = document.getElementById('calib-help-box');
                    if (helpBox) helpBox.style.display = 'none';

                    // Reveal success banner upon completing both verification stages
                    const succ = document.getElementById('calib-success-card');
                    if (succ) succ.style.display = 'flex';

                    const btnProceed = document.getElementById('btn-calib-proceed');
                    if (btnProceed) {
                        btnProceed.disabled = false;
                        btnProceed.removeAttribute('disabled');
                    }
                }
            } else {
                // Port dropped prematurely during proving
                calibProvingTicks = 0;
                wifiCalibStage = 'ON_WAIT';

                const prog = document.getElementById('calib-progress-container');
                if (prog) prog.style.display = 'none';

                const succ = document.getElementById('calib-success-card');
                if (succ) succ.style.display = 'none';

                setCalibPrompt(
                    "Signal Interrupted",
                    "Keep TV powered on with screen active."
                );
            }
        }
    }, 1200);
}

function setCalibPrompt(main, desc) {
    const titleEl = document.getElementById('calib-header-title');
    const descEl = document.getElementById('calib-header-desc');
    if (titleEl) titleEl.innerText = main;
    if (descEl) descEl.innerHTML = desc;
}

function resetCalibPill(id, subText, iconName) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'calib-pill pending';
    const sub = document.getElementById(`${id}-sub`);
    if (sub) sub.innerText = subText;
    const status = document.getElementById(`${id}-status`);
    if (status) status.innerText = 'radio_button_unchecked';
}

function markCalibPillRunning(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'calib-pill running';
    const status = document.getElementById(`${id}-status`);
    if (status) status.innerText = 'sync';
}

function markCalibPillDone(id, subText) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'calib-pill done';
    const sub = document.getElementById(`${id}-sub`);
    if (sub) sub.innerText = subText;
    const status = document.getElementById(`${id}-status`);
    if (status) status.innerText = 'check_circle';
}

async function probeTvState(ip, tvType) {
    try {
        const resp = await fetch('/api/tv/calibrate_probe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ip: ip, tv_type: tvType })
        });
        if (!resp.ok) throw new Error("HTTP error");
        return await resp.json();
    } catch (e) {
        return { is_on: false, status: 'ERROR' };
    }
}

export function cancelCalibrationAndBack() {
    clearInterval(calibPollTimer);
    clearTimeout(calibTimeoutTimer);

    // 1. Reset Proceed button on calibration screen
    const calibBtn = document.getElementById('btn-calib-proceed');
    if (calibBtn) {
        calibBtn.classList.remove('loading');
        calibBtn.disabled = true;
        calibBtn.setAttribute('disabled', 'true');
    }

    // 2. Reset calibration indicators, pills, and timeout hints
    const succ = document.getElementById('calib-success-card');
    if (succ) succ.style.display = 'none';

    const prog = document.getElementById('calib-progress-container');
    if (prog) prog.style.display = 'none';

    const helpBox = document.getElementById('calib-help-box');
    if (helpBox) helpBox.style.display = 'none';

    const offPill = document.getElementById('chk-calib-off');
    if (offPill) {
        offPill.className = 'calib-pill pending';
        const sub = document.getElementById('chk-calib-off-sub');
        if (sub) sub.innerText = 'Awaiting Power State...';
    }

    const onPill = document.getElementById('chk-calib-on');
    if (onPill) {
        onPill.className = 'calib-pill pending';
        const sub = document.getElementById('chk-calib-on-sub');
        if (sub) sub.innerText = 'Awaiting Power State...';
    }

    // 3. Invalidate active selection so stale devices cannot proceed
    selectedTvDevice = null;
    calibActiveDevice = null;
    wifiCalibStage = 'OFF_WAIT';

    // 4. Clear visual selections in the list
    document.querySelectorAll('#onboard-tv-list .net-item').forEach(i => {
        i.classList.remove('selected');
        const icon = i.querySelector('.tv-check-icon');
        if (icon) icon.innerText = 'radio_button_unchecked';
    });

    // 5. Strictly disable the View 5C Proceed button
    const nextBtn = document.getElementById('btn-next-5-wifi');
    if (nextBtn) {
        nextBtn.classList.remove('loading');
        nextBtn.disabled = true;
        nextBtn.setAttribute('disabled', 'true');
    }

    // 6. Reset views (works seamlessly in both Onboarding and Settings sub-panel mount)
    const calibView = document.getElementById('step-5d-calib-view');
    const wifiView = document.getElementById('step-5-wifi-view');
    if (calibView) calibView.style.display = 'none';
    if (wifiView) {
        wifiView.style.display = 'flex';
        wifiView.style.flex = '1';
        wifiView.style.flexDirection = 'column';
    }
}

export async function completeCalibrationAndProceed() {
    clearInterval(calibPollTimer);
    clearTimeout(calibTimeoutTimer);

    const btnProceed = document.getElementById('btn-calib-proceed');
    if (btnProceed) {
        btnProceed.classList.add('loading');
        btnProceed.disabled = true;
    }

    try {
        if (calibActiveDevice && calibActiveDevice.id) {
            await fetch('/api/tv/calibrate_finalize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: calibActiveDevice.id })
            });
        }
    } catch (e) {
        console.error("Failed to prune stale TVs:", e);
    } finally {
        if (btnProceed) btnProceed.classList.remove('loading');
    }

    if (_isSettingsCalibMode) {
        closeTvCalibrationSettings();
        if (typeof window.showToast === 'function') {
            window.showToast("TV Calibrated Successfully");
        }
        return;
    }

    animateStep(5, 7);
    currentStep = 7;
    handleStepLogic(currentStep);
}


// ── Hidden Wi-Fi Tv Calibration Mode in Settings ───────────────────────────────
let _isSettingsCalibMode = false;

export function openTvCalibrationFromSettings() {
    _isSettingsCalibMode = true;

    // 1. Reveal the full onboarding overlay layer
    const layer = document.getElementById('onboarding-layer');
    if (layer) {
        layer.style.display = 'flex';
        layer.classList.remove('hidden');
    }

    // 2. Hide all wizard steps, activate Step 5
    document.querySelectorAll('#onboarding-layer .step').forEach(s => {
        s.classList.remove('active');
        s.style.display = 'none';
    });

    const step5 = document.getElementById('step-5');
    if (step5) {
        step5.classList.add('active');
        step5.style.display = 'flex';
    }

    // 3. Show View 5C (Wi-Fi TV Discovery) and hide other subviews
    const selectView = document.getElementById('step-5-select-view');
    const bleView = document.getElementById('step-5-ble-view');
    const wifiView = document.getElementById('step-5-wifi-view');
    const calibView = document.getElementById('step-5d-calib-view');

    if (selectView) { selectView.style.display = 'none'; selectView.classList.remove('active'); }
    if (bleView)    { bleView.style.display = 'none';    bleView.classList.remove('active'); }
    if (calibView)  { calibView.style.display = 'none';  calibView.classList.remove('active'); }
    if (wifiView) {
        wifiView.style.display = 'flex';
        wifiView.classList.add('active');
    }

    // 4. Invalidate old device selections & reset Proceed button
    selectedTvDevice = null;
    const nextBtn = document.getElementById('btn-next-5-wifi');
    if (nextBtn) {
        nextBtn.classList.remove('loading');
        nextBtn.disabled = true;
        nextBtn.setAttribute('disabled', 'true');
    }

    // 5. Trigger the subnet scan
    if (typeof startTvSubnetScan === 'function') {
        startTvSubnetScan();
    }
}

export function closeTvCalibrationSettings() {
    _isSettingsCalibMode = false;

    // 1. Terminate all scan and verification timers
    stopTvScanPolling();
    if (typeof calibPollTimer !== 'undefined') clearInterval(calibPollTimer);
    if (typeof calibTimeoutTimer !== 'undefined') clearTimeout(calibTimeoutTimer);

    // 2. Reset all step 5 sub-views visibility for clean state
    const selectView = document.getElementById('step-5-select-view');
    const bleView = document.getElementById('step-5-ble-view');
    const wifiView = document.getElementById('step-5-wifi-view');
    const calibView = document.getElementById('step-5d-calib-view');
    if (selectView) { selectView.style.display = 'none'; selectView.classList.remove('active'); }
    if (bleView)    { bleView.style.display = 'none';    bleView.classList.remove('active'); }
    if (wifiView)   { wifiView.style.display = 'none';   wifiView.classList.remove('active'); }
    if (calibView)  { calibView.style.display = 'none';  calibView.classList.remove('active'); }

    // 3. Hide onboarding overlay completely
    const layer = document.getElementById('onboarding-layer');
    if (layer) {
        layer.style.display = 'none';
        layer.classList.add('hidden');
    }

    // 4. Ensure Settings view & System Info panel are active and updated
    if (typeof window.navTo === 'function') {
        window.navTo('settings');
    }

    if (typeof window.openSetting === 'function') {
        window.openSetting('system');
    } else {
        const sysPanel = document.getElementById('set-system');
        if (sysPanel) sysPanel.classList.add('active');
    }

    if (typeof window.loadSystemInfo === 'function') {
        window.loadSystemInfo();
    }
}



// ── Smart Plug management from the technician page ───────────────────────────
let _plugSettingsMode = false;

function showPlugStep(step) {
    document.querySelectorAll('#onboarding-layer .step').forEach(s => {
        s.classList.remove('active', 'prev');
        s.style.display = 'none';
    });
    const el = document.getElementById(`step-${step}`);
    if (el) {
        el.style.display = 'flex';
        el.classList.add('active');
    }
    currentStep = step;
    if (step === 6) {
        const nextBtn = document.getElementById('btn-next-6');
        if (nextBtn) nextBtn.innerText = 'Finish';
        handleStepLogic(6);
    }
}

// step 5 = choose/replace the plug, step 6 = calibrate the paired plug
export function openPlugFromSettings(step) {
    _plugSettingsMode = true;
    detectionMethod = 'ble';
    calibStage = 'ON_READY';
    selectedPlugMac = '';
    const layer = document.getElementById('onboarding-layer');
    if (layer) {
        layer.style.display = 'flex';
        layer.classList.remove('hidden');
    }
    if (step === 5) {
        const pairBtn = document.getElementById('btn-next-5');
        if (pairBtn) pairBtn.disabled = true;
        selectDetectionMethod('ble');
    }
    showPlugStep(step);
}

function closePlugSettings() {
    _plugSettingsMode = false;
    stopCalibrationMonitor();
    detectionMethod = null;
    const nextBtn = document.getElementById('btn-next-6');
    if (nextBtn) nextBtn.innerText = 'Continue to Step 7';
    document.querySelectorAll('#onboarding-layer .step').forEach(s => { s.style.display = ''; });
    const bleView = document.getElementById('step-5-ble-view');
    if (bleView) bleView.style.display = 'none';
    closeTvCalibrationSettings();
}

// ── Step Navigation Engine ──────────────────────────────────────────────────

export async function nextStep() {
    if (_plugSettingsMode && currentStep === 6) {
        closePlugSettings();
        return;
    }
    if (!validateStep(currentStep)) return;

    if (currentStep === 2) {
        if (isAlreadyConnected) {
            animateStep(2, 4);
            currentStep = 4;
            handleStepLogic(currentStep);
            return;
        }

        const selected = document.querySelector('.net-item.selected');
        if (!selected) return;
        
        selectedSsid = selected.querySelector('.net-name').innerText;
        isSsidLocked = selected.dataset.locked === 'true';

        if (isSsidLocked) {
            animateStep(2, 3);
            currentStep = 3;
            handleStepLogic(currentStep);
            return;
        } else {
            animateStep(2, 4);
            currentStep = 4;
            handleStepLogic(currentStep);
            return;
        }
    }

    if (currentStep === 3) {
        const connected = await connectOnboardWifi();
        if (!connected) return;
    }

    if (currentStep === 5) {
        if (detectionMethod === 'wifi' || detectionMethod === 'skipped') {
            animateStep(5, 7);
            currentStep = 7;
            handleStepLogic(currentStep);
            return;
        }

        if (detectionMethod === 'ble') {
            if (!selectedPlugMac) return;
            const btn = document.getElementById('btn-next-5');
            if (btn) {
                btn.disabled = true;
                btn.classList.add('loading');
                btn.innerText = 'Pairing...';
            }
            try {
                const res = await fetch('/api/onboarding/ble/pair', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mac: selectedPlugMac })
                });
                const data = await res.json();
                if (!res.ok || data.success === false) {
                    throw new Error(data.error || 'Pairing failed');
                }
                // A different plug needs its own calibration
                if (calibratedPlugMac !== selectedPlugMac) {
                    calibratedPlugMac = selectedPlugMac;
                    calibStage = 'ON_READY';
                }
                // Mark the selected row with the Paired badge after API confirmation
                document.querySelectorAll('#onboard-ble-list .net-item.selected .net-signal').forEach(sig => {
                    if (!sig.querySelector('.onboard-wifi-badge')) {
                        sig.insertAdjacentHTML('beforeend', '<span class="onboard-wifi-badge">Paired</span>');
                    }
                });
            } catch (err) {
                console.error('BLE pair error:', err);
                if (window.showToast) window.showToast(err.message);
                if (btn) {
                    btn.disabled = false;
                    btn.classList.remove('loading');
                    btn.innerText = 'Pair & Continue';
                }
                return;
            }
            if (btn) {
                btn.disabled = false;
                btn.classList.remove('loading');
                btn.innerText = 'Pair & Continue';
            }
        }
    }

    if (_plugSettingsMode) {
        showPlugStep(6);
        return;
    }

    animateStep(currentStep, currentStep + 1);
    currentStep++;
    
    if (currentStep <= totalSteps) {
        handleStepLogic(currentStep);
    } else {
        completeSetup();
    }
}

export function prevStep() {
    if (_plugSettingsMode) {
        closePlugSettings();
        return;
    }
    if (currentStep <= 1) return;

    if (currentStep === 6) {
        stopCalibrationMonitor();
    }

    if (currentStep === 4) {
        if (isAlreadyConnected || !isSsidLocked) {
            animateStep(4, 2);
            currentStep = 2;
            return;
        }
    }

    if (currentStep === 7) {
        if (detectionMethod === 'wifi') {
            // 1. Reset all views inside Step 5
            const selectView = document.getElementById('step-5-select-view');
            const bleView = document.getElementById('step-5-ble-view');
            const wifiView = document.getElementById('step-5-wifi-view');
            const calibView = document.getElementById('step-5d-calib-view');

            if (selectView) selectView.style.display = 'none';
            if (bleView) bleView.style.display = 'none';
            if (calibView) calibView.style.display = 'none';
            if (wifiView) wifiView.style.display = 'flex'; // Explicitly restore View 5C

            // 2. Clear any lingering selection & disable Proceed
            selectedTvDevice = null;
            document.querySelectorAll('#onboard-tv-list .net-item').forEach(i => {
                i.classList.remove('selected');
                const icon = i.querySelector('.tv-check-icon');
                if (icon) icon.innerText = 'radio_button_unchecked';
            });

            const nextBtn = document.getElementById('btn-next-5-wifi');
            if (nextBtn) {
                nextBtn.classList.remove('loading');
                nextBtn.disabled = true;
                nextBtn.setAttribute('disabled', 'true');
            }

            const calibBtn = document.getElementById('btn-calib-proceed');
            if (calibBtn) {
                calibBtn.classList.remove('loading');
            }

            // 3. Animate transition from Step 7 back to Step 5
            animateStep(7, 5);
            currentStep = 5;

            // 4. Trigger subnet scan or refresh current discovery list
            startTvSubnetScan();
            return;
        }

        if (detectionMethod === 'skipped') {
            animateStep(7, 5);
            currentStep = 5;
            handleStepLogic(currentStep);
            return;
        }
    }

    animateStep(currentStep, currentStep - 1);
    currentStep--;
    handleStepLogic(currentStep);
}

function animateStep(from, to) {
    const fromEl = document.getElementById(`step-${from}`);
    const toEl = document.getElementById(`step-${to}`);
    
    if (fromEl) {
        fromEl.classList.remove('active');
        fromEl.classList.add('prev');
    }
    
    if (toEl) {
        toEl.classList.remove('prev');
        toEl.classList.add('active');
    }
}

export function selectNet(el) {
    document.querySelectorAll('#onboard-wifi-list .net-item').forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
    
    const nextBtn = document.getElementById('btn-next-2');
    if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.innerText = el.classList.contains('connected') ? 'Proceed' : 'Next';
    }

    const ssid = el.querySelector('.net-name').innerText;
    const targetHeader = document.getElementById('onboard-target-ssid');
    if (targetHeader) targetHeader.innerText = ssid;
    
    isAlreadyConnected = el.classList.contains('connected');
}

export async function refreshWifi() {
    const list = document.getElementById('onboard-wifi-list');
    if (!list) return;
    
    list.innerHTML = '<div class="wifi-skeleton">Searching for networks...</div>';
    list.style.pointerEvents = 'none';
    
    try {
        let currentSsid = '';
        try {
            const cr = await fetch('/api/wifi/current');
            const cd = await cr.json();
            if (cd.connected) currentSsid = cd.ssid;
        } catch(e) {}

        const r = await fetch('/api/wifi/networks');
        const data = await r.json();
        if (!data.success) throw new Error(data.error);

        let nets = data.networks || [];
        nets.sort((a, b) => {
            if (a.ssid === currentSsid) return -1;
            if (b.ssid === currentSsid) return 1;
            return b.signal - a.signal;
        });

        if (nets.length === 0 && !currentSsid) {
            list.innerHTML = '<div class="wifi-skeleton">No networks found.</div>';
            return;
        }

        list.innerHTML = nets.map(n => {
            const isCurr = n.ssid === currentSsid;
            return `
                <div class="net-item ${isCurr ? 'connected' : ''}" onclick="selectNet(this)" data-locked="${!n.open}">
                    <div class="net-signal">
                        <span class="material-symbols-rounded" style="${isCurr ? 'color:var(--primary)' : ''}">wifi</span>
                        <span class="net-name">${n.ssid}</span>
                        ${isCurr ? '<span class="onboard-wifi-badge">Connected</span>' : ''}
                    </div>
                    <span class="material-symbols-rounded">${isCurr ? 'check_circle' : (n.open ? 'lock_open' : 'lock')}</span>
                </div>
            `;
        }).join('');

        if (currentSsid) {
            const currEl = list.querySelector('.net-item.connected');
            if (currEl) selectNet(currEl);
        }
    } catch (e) {
        list.innerHTML = `<div class="wifi-skeleton">Error: ${e.message}</div>`;
    } finally {
        list.style.pointerEvents = 'all';
    }
}

export function toggleOnboardPass() {
    const input = document.getElementById('onboard-wifi-pass');
    const eye = document.getElementById('onboard-pass-eye');
    if (!input || !eye) return;
    
    if (input.type === 'password') {
        input.type = 'text';
        eye.innerText = 'visibility_off';
    } else {
        input.type = 'password';
        eye.innerText = 'visibility';
    }
}

async function connectOnboardWifi() {
    const pwd = document.getElementById('onboard-wifi-pass').value;
    const btn = document.getElementById('btn-next-3');

    if (btn) {
        btn.classList.add('loading');
        btn.disabled = true;
    }

    try {
        const r = await fetch('/api/wifi/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ssid: selectedSsid, password: pwd })
        });
        const d = await r.json();
        
        if (d.success) {
            return true;
        } else {
            if (window.showToast) window.showToast(d.error || "Failed to initiate connection");
            return false;
        }
    } catch (e) {
        if (window.showToast) window.showToast("Network error: " + e.message);
        return false;
    } finally {
        if (btn) {
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    }
}

function validateStep(step) {
    if (step === 2) return document.querySelector('#onboard-wifi-list .net-item.selected') !== null;
    if (step === 3) return document.getElementById('onboard-wifi-pass').value.length >= 8 || !isSsidLocked;
    if (step === 5) {
        if (detectionMethod === 'ble') return !!selectedPlugMac;
        if (detectionMethod === 'wifi') return !!selectedTvDevice;
        if (detectionMethod === 'skipped') return true;
        return false;
    }
    if (step === 6) {
        if (detectionMethod !== 'ble') return true;
        return calibStage === 'DONE';
    }
    if (step === 7) return document.getElementById('inp-hhid-digits').value.length === 4;
    if (step === 8) return document.getElementById('inp-otp').value.length === 4;
    return true;
}

async function handleStepLogic(step) {
    if (step === 2) {
        refreshWifi();
    }

    if (step === 4) {
        startConnectivityPolling();
    } else {
        stopConnectivityPolling();
    }

    if (step === 5) {
        if (!detectionMethod) {
            resetStep5Subviews();
        } else if (detectionMethod === 'wifi') {
            // Ensure View 5C is visible and refresh the discovery list cleanly
            const wifiView = document.getElementById('step-5-wifi-view');
            const calibView = document.getElementById('step-5d-calib-view');
            const selectView = document.getElementById('step-5-select-view');
            const bleView = document.getElementById('step-5-ble-view');

            if (selectView) selectView.style.display = 'none';
            if (bleView) bleView.style.display = 'none';
            if (calibView) calibView.style.display = 'none';
            if (wifiView) wifiView.style.display = 'flex';

            startTvSubnetScan();
        }
    }

    if (step === 6) {
        const bleContainer = document.getElementById('calib-ble-container');
        const title = document.getElementById('step-6-title');
        const desc = document.getElementById('step-6-desc');

        if (detectionMethod === 'ble') {
            if (bleContainer) bleContainer.style.display = 'flex';
            if (title) title.innerText = "TV Power Calibration";
            if (desc) desc.innerText = "Measure baseline electrical loads using the Bluetooth plug.";
            startCalibrationMonitor();
        } else {
            // Wi-Fi and Skipped flows bypass BLE calibration completely
            stopCalibrationMonitor();
            animateStep(6, 7);
            currentStep = 7;
            await handleStepLogic(7);
            return;
        }
    } else {
        stopCalibrationMonitor();
    }

    if (step === 9) {
        if (typeof window.finalizeSetup === 'function') {
            window.finalizeSetup();
        }
    }
}

let connInterval = null;
function startConnectivityPolling() {
    if (connInterval) clearInterval(connInterval);
    runConnectivityChecks();
    connInterval = setInterval(runConnectivityChecks, 2000);
}

function stopConnectivityPolling() {
    if (connInterval) {
        clearInterval(connInterval);
        connInterval = null;
    }
}

async function runConnectivityChecks() {
    try {
        const r = await fetch('/api/onboarding/connectivity');
        const d = await r.json();

        setCheckState('hw-wifi', d.wifi);
        setCheckState('hw-input', d.jack || d.hdmi);
        
        if (d.hdmi) {
            const videoEl = document.getElementById('hw-video');
            if (videoEl) {
                videoEl.style.display = 'flex';
                setCheckState('hw-video', d.video);
            }
        }

        const wifiOk = !!d.wifi;
        const inputOk = !!d.jack || (!!d.hdmi && !!d.video);
        const allOk = wifiOk && inputOk;

        const nextBtn = document.getElementById('btn-next-4');
        if (nextBtn) {
            nextBtn.disabled = !allOk;
        }
    } catch(e) {
        console.error("Connectivity check failed", e);
    }
}

function setCheckState(id, ok) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('pending', 'done', 'fail');
    el.classList.add(ok ? 'done' : 'pending');
}

// ── Step 5: Method Selection, BLE & Wi-Fi Handlers ─────────────────────────

function resetStep5Subviews() {
    stopTvScanPolling();
    const selectView = document.getElementById('step-5-select-view');
    const bleView = document.getElementById('step-5-ble-view');
    const wifiView = document.getElementById('step-5-wifi-view');
    const calibView = document.getElementById('step-5d-calib-view');

    if (selectView) selectView.style.display = 'block';
    if (bleView) bleView.style.display = 'none';
    if (wifiView) wifiView.style.display = 'none';
    if (calibView) calibView.style.display = 'none';

    detectionMethod = null;
    selectedTvDevice = null;
}

export function selectDetectionMethod(method) {
    detectionMethod = method;
    const selectView = document.getElementById('step-5-select-view');
    const bleView = document.getElementById('step-5-ble-view');
    const wifiView = document.getElementById('step-5-wifi-view');
    const calibView = document.getElementById('step-5d-calib-view');

    if (selectView) selectView.style.display = 'none';
    if (calibView) calibView.style.display = 'none';

    if (method === 'ble') {
        if (bleView) bleView.style.display = 'block';
        if (wifiView) wifiView.style.display = 'none';
        refreshBlePlugs();
    } else if (method === 'wifi') {
        if (wifiView) wifiView.style.display = 'flex';
        if (bleView) bleView.style.display = 'none';
        startTvSubnetScan();
    }
}

export function backToMethodSelection() {
    if (_plugSettingsMode) {
        closePlugSettings();
        return;
    }
    if (_isSettingsCalibMode) {
        closeTvCalibrationSettings();
        return;
    }
    resetStep5Subviews();
}

export function skipDetectionToStep7() {
    detectionMethod = 'skipped';
    animateStep(5, 7);
    currentStep = 7;
    handleStepLogic(currentStep);
}

// ── BLE Discovery & Selection ───────────────────────────────────────────────

// Bluetooth names come from any nearby device: never insert them as HTML
function escapeHtml(text) {
    const el = document.createElement('div');
    el.textContent = text;
    return el.innerHTML;
}

export async function refreshBlePlugs() {
    const list = document.getElementById('onboard-ble-list');
    if (!list) return;

    const btn = document.getElementById('btn-next-5');
    if (btn) btn.disabled = true;

    list.innerHTML = '<div class="wifi-skeleton">Searching for Smart Plugs...</div>';
    list.style.pointerEvents = 'none';

    try {
        const r = await fetch('/api/onboarding/ble/scan');
        const d = await r.json();
        const devices = d.devices || [];

        if (d.error && devices.length === 0) {
            list.innerHTML = `<div class="wifi-skeleton">${escapeHtml(d.error)}</div>`;
            return;
        }

        if (devices.length === 0) {
            list.innerHTML = '<div class="wifi-skeleton">No Smart Plugs found. Ensure plug is powered ON.</div>';
            return;
        }

        list.innerHTML = devices.map(dev => `
            <div class="net-item ${dev.is_paired ? 'selected' : ''}" onclick="selectPlug(this, '${dev.mac}')">
                <div class="net-signal">
                    <span class="material-symbols-rounded">${dev.is_plug ? 'power' : 'bluetooth'}</span>
                    <span class="net-name">${escapeHtml(dev.name)}</span>
                    <span style="font-size:12px; opacity:0.6; font-family:monospace;">${dev.mac}</span>
                    ${dev.is_paired ? '<span class="onboard-wifi-badge">Paired</span>' : ''}
                </div>
                <span class="material-symbols-rounded">${dev.is_paired ? 'check_circle' : 'radio_button_unchecked'}</span>
            </div>
        `).join('');

        if (d.paired_mac) {
            selectedPlugMac = d.paired_mac;
            if (btn) btn.disabled = false;
        }
    } catch (e) {
        list.innerHTML = `<div class="wifi-skeleton">Scan error: ${e.message}</div>`;
    } finally {
        list.style.pointerEvents = 'all';
    }
}

export function selectPlug(el, mac) {
    document.querySelectorAll('#onboard-ble-list .net-item').forEach(i => {
        i.classList.remove('selected');
        const icon = i.querySelector('.material-symbols-rounded:last-child');
        if (icon) icon.innerText = 'radio_button_unchecked';
    });

    el.classList.add('selected');
    const icon = el.querySelector('.material-symbols-rounded:last-child');
    if (icon) icon.innerText = 'check_circle';

    selectedPlugMac = mac;
    const btn = document.getElementById('btn-next-5');
    if (btn) {
        btn.disabled = false;
    }
}

// ── Wi-Fi Subnet Scan Engine ────────────────────────────────────────────────

export async function startTvSubnetScan() {
    const list = document.getElementById('onboard-tv-list');
    const refreshBtn = document.getElementById('btn-refresh-tv-scan');
    const nextBtn = document.getElementById('btn-next-5-wifi');

    // Invalidate state immediately upon triggering a scan
    selectedTvDevice = null;
    if (nextBtn) {
        nextBtn.disabled = true;
        nextBtn.setAttribute('disabled', 'true');
    }

    if (!list) return;

    list.innerHTML = '<div class="wifi-skeleton">Sweeping local subnet for TVs...</div>';
    if (refreshBtn) refreshBtn.classList.add('loading');

    try {
        await fetch('/api/tv/scan', { method: 'POST' });
        pollTvScanStatus();
    } catch (e) {
        list.innerHTML = `<div class="wifi-skeleton">Scan error: ${e.message}</div>`;
        if (refreshBtn) refreshBtn.classList.remove('loading');
    }
}

function pollTvScanStatus() {
    stopTvScanPolling();
    tvScanPollInterval = setInterval(async () => {
        try {
            const res = await fetch('/api/tv/scan/status');
            const data = await res.json();
            if (data.status === 'done') {
                stopTvScanPolling();
                const refreshBtn = document.getElementById('btn-refresh-tv-scan');
                if (refreshBtn) refreshBtn.classList.remove('loading');
                renderTvScanResults(data.candidates || []);
            } else if (data.status === 'error') {
                stopTvScanPolling();
                const refreshBtn = document.getElementById('btn-refresh-tv-scan');
                if (refreshBtn) refreshBtn.classList.remove('loading');
                showTvFallbackModal("Scan failed: " + (data.error || "Unknown network error"));
            }
        } catch (e) {
            console.error("Scan poll error", e);
        }
    }, 1500);
}

function stopTvScanPolling() {
    if (tvScanPollInterval) {
        clearInterval(tvScanPollInterval);
        tvScanPollInterval = null;
    }
}

export function renderTvScanResults(candidates) {
    const list = document.getElementById('onboard-tv-list');
    const countLabel = document.getElementById('tv-scan-count-label');
    const nextBtn = document.getElementById('btn-next-5-wifi');

    if (!list) return;

    // Reset Proceed button state whenever results render
    if (!selectedTvDevice && nextBtn) {
        nextBtn.disabled = true;
        nextBtn.setAttribute('disabled', 'true');
    }

    if (!candidates || candidates.length === 0) {
        list.innerHTML = '<div class="wifi-skeleton">No devices found. Ensure TV is ON and on the same Wi-Fi.</div>';
        if (countLabel) countLabel.innerText = "Discovered Devices (0)";
        return;
    }

    list.innerHTML = candidates.map(dev => {
        const isMonitorable = dev.monitorable;
        const devJson = JSON.stringify(dev).replace(/"/g, '&quot;');
        // Only select if user actively clicked this device during this specific session
        const isSelected = selectedTvDevice && (selectedTvDevice.ip === dev.ip);

        return `
            <div class="net-item tv-compact-item ${isSelected ? 'selected' : ''} ${isMonitorable ? 'monitorable-tv' : 'non-monitorable'}" 
                 onclick="selectTvDevice(this, ${devJson})">
                <div class="tv-item-left">
                    <span class="material-symbols-rounded tv-item-icon">${isMonitorable ? 'tv' : 'devices_other'}</span>
                    <span class="net-name">${dev.model || (isMonitorable ? 'Smart TV' : 'Network Device')}</span>
                    <span class="tv-brand-badge ${isMonitorable ? 'brand-known' : 'brand-generic'}">
                        ${isMonitorable ? (dev.tv_type || 'TV') : 'Other'}
                    </span>
                    <span class="tv-ip-inline">${dev.ip}</span>
                </div>
                <span class="material-symbols-rounded tv-check-icon">
                    ${isSelected ? 'check_circle' : 'radio_button_unchecked'}
                </span>
            </div>
        `;
    }).join('');
}

export function selectTvDevice(el, device) {
    // 1. Reset all items and their circle icons
    document.querySelectorAll('#onboard-tv-list .net-item').forEach(i => {
        i.classList.remove('selected');
        const icon = i.querySelector('.tv-check-icon');
        if (icon) icon.innerText = 'radio_button_unchecked';
    });

    // 2. Select clicked row and activate circle icon
    el.classList.add('selected');
    const activeIcon = el.querySelector('.tv-check-icon');
    if (activeIcon) activeIcon.innerText = 'check_circle';

    selectedTvDevice = device;
    const nextBtn = document.getElementById('btn-next-5-wifi');
    if (nextBtn) {
        nextBtn.disabled = !device.monitorable;
    }
}

export async function probeManualTvIp() {
    const inp = document.getElementById('tv-manual-ip-input') || document.getElementById('inp-manual-tv-ip');
    const ip = inp ? inp.value.trim() : '';
    if (!ip) return;

    const list = document.getElementById('onboard-tv-list');
    const prevHtml = list ? list.innerHTML : '';
    if (list) list.innerHTML = `<div class="wifi-skeleton">Probing ${ip}...</div>`;

    try {
        const r = await fetch('/api/tv/probe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ip })
        });
        const d = await r.json();

        if (d.success && d.monitorable) {
            selectedTvDevice = { id: d.id, ip: d.ip, tv_type: d.tv_type, mac: d.mac, model: `${d.tv_type} TV`, monitorable: true };
            const devJson = JSON.stringify(selectedTvDevice).replace(/"/g, '&quot;');
            if (list) {
                list.innerHTML = `
                    <div class="net-item tv-compact-item selected monitorable-tv" onclick="selectTvDevice(this, ${devJson})">
                        <div class="tv-item-left">
                            <span class="material-symbols-rounded tv-item-icon">tv</span>
                            <span class="net-name">${d.tv_type.toUpperCase()} TV</span>
                            <span class="tv-brand-badge brand-known">${d.tv_type}</span>
                            <span class="tv-ip-inline">${d.ip}</span>
                        </div>
                        <span class="material-symbols-rounded tv-check-icon">check_circle</span>
                    </div>
                `;
            }
            const nextBtn = document.getElementById('btn-next-5-wifi');
            if (nextBtn) nextBtn.disabled = false;
        } else {
            if (list) list.innerHTML = prevHtml || '<div class="wifi-skeleton">No monitorable TV found at that IP.</div>';
            showTvFallbackModal(d.message || "Device reachable but no monitorable TV port was found.");
        }
    } catch (e) {
        if (list) list.innerHTML = prevHtml || '<div class="wifi-skeleton">Probe failed.</div>';
        showTvFallbackModal("Probe error: " + e.message);
    }
}

export async function confirmTvSelectionAndProceed() {
    if (!selectedTvDevice) return;

    const btn = document.getElementById('btn-next-5-wifi');
    if (btn) {
        btn.classList.add('loading');
        btn.disabled = true;
    }

    try {
        const r = await fetch('/api/tv/label', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                id: selectedTvDevice.id, 
                mac: selectedTvDevice.mac, 
                ip: selectedTvDevice.ip, 
                label: 'TV1' 
            })
        });
        const d = await r.json();

        if (d.success) {
            // DIRECT TRANSITION: Launch View 5D Calibration Buffer Phase!
            startTvCalibration(selectedTvDevice);
        } else {
            showTvFallbackModal(d.error || "Failed to label device.");
        }
    } catch (e) {
        showTvFallbackModal("Error provisioning TV: " + e.message);
    } finally {
        if (btn) {
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    }
}

// ── Fallback Modal Actions ──────────────────────────────────────────────────

export function showTvFallbackModal(msg) {
    const el = document.getElementById('tv-fallback-modal');
    const msgEl = document.getElementById('tv-fallback-msg');
    if (msgEl && msg) msgEl.innerText = msg;

    const isPostOnboarding = Boolean(_isSettingsCalibMode || (config && config.onboardingCompleted));
    const bleBtn = document.getElementById('btn-modal-switch-ble');
    const skipBtn = document.getElementById('btn-modal-skip-step7');
    const closeBtn = document.getElementById('btn-modal-close-calib');

    if (bleBtn) bleBtn.style.display = isPostOnboarding ? 'none' : 'flex';
    if (skipBtn) skipBtn.style.display = isPostOnboarding ? 'none' : 'flex';
    if (closeBtn) closeBtn.style.display = isPostOnboarding ? 'flex' : 'none';

    if (el) el.style.display = 'flex';
}

export function hideTvFallbackModal() {
    const el = document.getElementById('tv-fallback-modal');
    if (el) el.style.display = 'none';
}

export function retryTvScanFromModal() {
    hideTvFallbackModal();
    startTvSubnetScan();
}

export function switchToBleFromModal() {
    hideTvFallbackModal();
    if (_isSettingsCalibMode || (config && config.onboardingCompleted)) return;
    selectDetectionMethod('ble');
}

export function skipFromModal() {
    hideTvFallbackModal();
    if (_isSettingsCalibMode || (config && config.onboardingCompleted)) return;
    skipDetectionToStep7();
}

// ── Step 6: Power Calibration (BLE Flow) ────────────────────────────────────

// The Wi-Fi TV page (5D) uses the same ids, so plug calibration looks only inside its own page
const plugEl = (id) => document.querySelector(`#calib-ble-container [id="${id}"]`);

function markCalibItemActive(elemId) {
    const el = plugEl(elemId);
    if (!el) return;
    
    el.className = 'calib-pill running';
    
    const spinner = el.querySelector('.chk-spinner');
    if (spinner) spinner.style.display = 'none';

    const statusIcon = plugEl(`${elemId}-status`);
    if (statusIcon) {
        statusIcon.style.display = 'block';
        statusIcon.innerText = 'radio_button_unchecked';
    }
}

export function startCalibrationMonitor() {
    stopCalibrationMonitor();
    
    if (calibStage !== 'DONE') {
        calibStage = 'ON_READY';
        offBaselineWatt = null;
        onBaselineWatt = null;
        isCalibRunning = false;

        resetCalibItem('chk-calib-on', 'tv', 'TV Active (ON) Load', 'Awaiting capture (30s test, High Vol)');
        resetCalibItem('chk-calib-off', 'tv_off', 'TV Standby (OFF) Load', 'Awaiting capture (30s test)');

        markCalibItemActive('chk-calib-on');

        const nextBtn = document.getElementById('btn-next-6');
        if (nextBtn) nextBtn.disabled = true;

        const prog = plugEl('calib-progress-container');
        if (prog) prog.style.display = 'none';

        const actionBtn = document.getElementById('btn-calib-action');
        if (actionBtn) {
            actionBtn.style.display = 'flex';
            setButtonState(actionBtn, true, "Capture TV ON Baseline (30s)");
            actionBtn.onclick = (e) => {
                e.preventDefault();
                if (!actionBtn.disabled && !isCalibRunning) {
                    triggerCalibrationStep();
                }
            };
        }

        updatePrompt("Measure Active Load", "Turn the TV ON and set volume to HIGH. Then tap below to begin.");
    }

    pollLiveWatt();
    liveWattPollInterval = setInterval(pollLiveWatt, 1000);
}

// Why live-watt is not connected -> what the installer should do
export const PLUG_REASONS = {
    connecting:   ["Connecting to Smart Plug...", "This can take up to 2 minutes."],
    updating:     ["Smart Plug is updating.", "Please wait and keep it powered ON."],
    no_key:       ["This plug's key is not on this meter yet.", "The meter needs its key update. Keep it online, or contact support."],
    auth_failed:  ["Smart Plug key not accepted.", "The key on this meter does not match this plug. Contact support."],
    service_down: ["Smart Plug service is not running.", "Go back and pair the plug again."],
    not_paired:   ["No Smart Plug paired.", "Go back and select your Smart Plug."],
    not_found:    ["Smart Plug not found.", "Please ensure the wall outlet switch is ON."]
};

export function stopCalibrationMonitor() {
    isCalibRunning = false;

    if (liveWattPollInterval) {
        clearInterval(liveWattPollInterval);
        liveWattPollInterval = null;
    }

    const prog = plugEl('calib-progress-container');
    if (prog) prog.style.display = 'none';

    fetch('/api/onboarding/ble/stop-monitor', { method: 'POST' }).catch(() => {});
}

function resetCalibItem(elemId, iconName, title, sub) {
    const el = plugEl(elemId);
    if (!el) return;
    el.className = 'calib-pill pending';
    const spinner = el.querySelector('.chk-spinner');
    if (spinner) spinner.style.display = 'none';
    const icon = el.querySelector('.calib-pill-icon');
    if (icon) {
        icon.style.display = 'block';
        icon.innerText = iconName;
    }
    const statusIcon = plugEl(`${elemId}-status`);
    if (statusIcon) {
        statusIcon.style.display = 'block';
        statusIcon.innerText = 'radio_button_unchecked';
    }
    const subEl = plugEl(`${elemId}-sub`);
    if (subEl) subEl.innerText = sub;
}

function markCalibItemRunning(elemId) {
    const el = plugEl(elemId);
    if (!el) return;
    el.className = 'calib-pill running';
    const spinner = el.querySelector('.chk-spinner');
    if (spinner) spinner.style.display = 'block';
    const statusIcon = plugEl(`${elemId}-status`);
    if (statusIcon) statusIcon.style.display = 'none';
}

function markCalibItemDone(elemId, iconName, measuredWatt) {
    const el = plugEl(elemId);
    if (!el) return;
    el.className = 'calib-pill done';
    const spinner = el.querySelector('.chk-spinner');
    if (spinner) spinner.style.display = 'none';
    const icon = el.querySelector('.calib-pill-icon');
    if (icon) {
        icon.style.display = 'block';
        icon.innerText = iconName;
    }
    const statusIcon = plugEl(`${elemId}-status`);
    if (statusIcon) {
        statusIcon.style.display = 'block';
        statusIcon.innerText = 'check_circle';
    }
    const subEl = plugEl(`${elemId}-sub`);
    if (subEl) subEl.innerText = `Captured: ${measuredWatt.toFixed(1)} W`;
}

function updatePrompt(mainText, detailText = '') {
    const promptEl = document.getElementById('calib-prompt-box');
    if (!promptEl) return;
    promptEl.innerHTML = `
        <div class="calib-prompt-main">${mainText}</div>
        <div class="calib-prompt-detail">${detailText}</div>
    `;
}

function setButtonState(btn, enabled, text) {
    if (!btn) return;
    btn.disabled = !enabled;
    if (enabled) {
        btn.removeAttribute('disabled');
    } else {
        btn.setAttribute('disabled', 'true');
    }
    btn.style.pointerEvents = 'auto';

    const textSpan = document.getElementById('btn-calib-text');
    if (textSpan && text) textSpan.innerText = text;
}

async function pollLiveWatt() {
    try {
        const r = await fetch('/api/onboarding/ble/live-watt');
        if (!r.ok) return;
        const d = await r.json();

        const wattEl = document.getElementById('calib-live-watt');
        const actionBtn = document.getElementById('btn-calib-action');

        const liveWatt = (typeof d.watt === 'number') ? d.watt : 0.0;
        
        if (wattEl) wattEl.innerText = `${liveWatt.toFixed(1)} W`;

        if (isCalibRunning || calibStage === 'ABORTED' || calibStage === 'DONE') return;

        if (!d.connected) {
            const [msg, hint] = PLUG_REASONS[d.reason] || PLUG_REASONS.not_found;
            updatePrompt(msg, hint);
            if (actionBtn) {
                actionBtn.style.display = 'flex';
                setButtonState(actionBtn, false, (d.reason === 'connecting' || d.reason === 'updating') ? "Please wait..." : "Plug Disconnected");
            }
            return;
        }

        if (actionBtn && actionBtn.disabled) {
            if (calibStage === 'ON_READY') {
                updatePrompt("Measure Active Load", "Turn the TV ON and set volume to HIGH. Then tap below.");
                setButtonState(actionBtn, true, "Capture TV ON Baseline (30s)");
            } else if (calibStage === 'OFF_READY') {
                updatePrompt("Measure Standby Load", "Ensure TV is turned OFF (Standby), then tap below to begin.");
                setButtonState(actionBtn, true, "Capture TV OFF Baseline (30s)");
            }
        }
    } catch (err) {
        console.error("[Calibration] pollLiveWatt error:", err);
    }
}

export async function triggerCalibrationStep() {
    const actionBtn = document.getElementById('btn-calib-action');
    const promptBox = document.getElementById('calib-prompt-box');
    const progContainer = plugEl('calib-progress-container');
    const progBar = plugEl('calib-progress-bar');
    const progLabel = plugEl('calib-progress-label');

    if (calibStage === 'ABORTED') {
        if (promptBox) promptBox.classList.remove('aborted');
        calibStage = (onBaselineWatt !== null) ? 'OFF_READY' : 'ON_READY';
        if (actionBtn) {
            actionBtn.style.display = 'flex';
            if (calibStage === 'ON_READY') {
                markCalibItemActive('chk-calib-on');
                setButtonState(actionBtn, true, "Capture TV ON Baseline (30s)");
                updatePrompt("Measure Active Load", "Turn the TV ON and set volume to HIGH. Then tap below.");
            } else {
                markCalibItemActive('chk-calib-off');
                setButtonState(actionBtn, true, "Capture TV OFF Baseline (30s)");
                updatePrompt("Measure Standby Load", "Ensure TV is turned OFF (Standby), then tap below to begin.");
            }
        }
        pollLiveWatt();
        return;
    }

    if (actionBtn) {
        setButtonState(actionBtn, false);
        actionBtn.style.display = 'none';
    }

    if (progContainer) progContainer.style.display = 'flex';
    if (progBar) progBar.style.width = '0%';

    const targetType = (calibStage === 'OFF_READY') ? 'OFF' : 'ON';
    const currentChkId = (targetType === 'OFF') ? 'chk-calib-off' : 'chk-calib-on';

    markCalibItemRunning(currentChkId);
    updatePrompt(
        `Measuring ${targetType} Baseline...`, 
        targetType === 'OFF' ? "Keep TV in standby mode." : "Keep TV ON with volume set to HIGH."
    );

    isCalibRunning = true;
    const totalSeconds = 30;
    const updateIntervalMs = 100;
    const totalStepsCount = (totalSeconds * 1000) / updateIntervalMs;
    let stepCount = 0;
    let samples = [];

    while (stepCount <= totalStepsCount) {
        if (!isCalibRunning) {
            if (progContainer) progContainer.style.display = 'none';
            resetCalibItem(currentChkId, targetType === 'OFF' ? 'tv_off' : 'tv', `${targetType} Load`, 'Cancelled');
            return;
        }

        const pct = (stepCount / totalStepsCount) * 100;
        if (progBar) progBar.style.width = `${pct}%`;
        const remainingSec = Math.max(0, Math.ceil(totalSeconds - (stepCount * (updateIntervalMs / 1000))));
        if (progLabel) progLabel.innerText = `Sampling ${targetType} (${remainingSec}s remaining)`;

        if (stepCount % 10 === 0) {
            try {
                const r = await fetch('/api/onboarding/ble/live-watt');
                if (r.ok) {
                    const d = await r.json();
                    if (d.connected && typeof d.watt === 'number') {
                        const currentW = d.watt;
                        samples.push(currentW);

                        const wattEl = document.getElementById('calib-live-watt');
                        if (wattEl) wattEl.innerText = `${currentW.toFixed(1)} W`;
                    }
                }
            } catch (_) {}
        }

        stepCount++;
        await new Promise(r => setTimeout(r, updateIntervalMs));
    }

    isCalibRunning = false;
    if (progContainer) progContainer.style.display = 'none';

    const avg = samples.length ? (samples.reduce((a, b) => a + b, 0) / samples.length) : 0;

    if (calibStage === 'ON_READY') {
        onBaselineWatt = avg;
        markCalibItemDone('chk-calib-on', 'tv', avg);

        calibStage = 'OFF_READY';
        markCalibItemActive('chk-calib-off');

        updatePrompt("Measure Standby Load", "Now, <strong>turn the TV OFF (Standby)</strong>. Tap below when ready.");

        if (actionBtn) {
            actionBtn.style.display = 'flex';
            setButtonState(actionBtn, true, "Capture TV OFF Baseline (30s)");
        }
    } else if (calibStage === 'OFF_READY') {
        offBaselineWatt = avg;
        markCalibItemDone('chk-calib-off', 'tv_off', avg);

        if ((onBaselineWatt - offBaselineWatt) < 3.0) {
            calibStage = 'ON_READY';
            offBaselineWatt = null;
            onBaselineWatt = null;
            resetCalibItem('chk-calib-on', 'tv', 'TV Active (ON) Load', 'Awaiting capture (30s test, High Volume)');
            resetCalibItem('chk-calib-off', 'tv_off', 'TV Standby (OFF) Load', 'Awaiting capture (30s test)');
            markCalibItemActive('chk-calib-on');

            updatePrompt("Calibration Invalid", "Insufficient difference between ON and OFF baselines. Please ensure the TV was turned OFF and retry.");
            if (actionBtn) {
                actionBtn.style.display = 'flex';
                setButtonState(actionBtn, true, "Capture TV ON Baseline (30s)");
            }
            return;
        }

        if (actionBtn) actionBtn.style.display = 'none';

        try {
            const r = await fetch('/api/onboarding/ble/calibrate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ on_baseline: onBaselineWatt, off_baseline: offBaselineWatt })
            });
            const d = await r.json();
            if (!r.ok || !d.success) throw new Error(d.error || 'Save failed');
        } catch (err) {
            console.error("Failed to commit calibration thresholds:", err);
            // Not saved: let the installer capture the OFF load again
            calibStage = 'OFF_READY';
            offBaselineWatt = null;
            resetCalibItem('chk-calib-off', 'tv_off', 'TV Standby (OFF) Load', 'Awaiting capture (30s test)');
            markCalibItemActive('chk-calib-off');
            updatePrompt("Calibration Not Saved", `${err.message}. Please capture the TV OFF load again.`);
            if (actionBtn) {
                actionBtn.style.display = 'flex';
                setButtonState(actionBtn, true, "Capture TV OFF Baseline (30s)");
            }
            return;
        }

        calibStage = 'DONE';
        if (liveWattPollInterval) {
            clearInterval(liveWattPollInterval);
            liveWattPollInterval = null;
        }

        updatePrompt(
            "✔ Calibration Complete",
            `Active: ${onBaselineWatt.toFixed(1)} W  |  Standby: ${offBaselineWatt.toFixed(1)} W`
        );

        const nextBtn = document.getElementById('btn-next-6');
        if (nextBtn) {
            nextBtn.disabled = false;
            nextBtn.removeAttribute('disabled');
        }
    }
}

window.finalizeSetup = async () => {
    const log = document.getElementById('install-log');
    const hhid = document.getElementById('inp-hhid-digits').value;
    const retryBtn = document.getElementById('retry-finalize-btn');

    if (retryBtn) retryBtn.style.display = 'none';

    try {
        if (log) log.innerText = `Fetching members for HH${hhid}...`;
        
        const r = await fetch('/api/onboarding/finalize', { method: 'POST' });
        const d = await r.json();

        if (d.success) {
            if (log) log.innerText = `Successfully synced ${d.member_count} members.`;
            if (window.loadMembers) await window.loadMembers();
            setTimeout(completeSetup, 2000);
        } else {
            if (log) log.innerText = `Cloud request error: ${d.error || 'Timed out'}`;
            if (retryBtn) retryBtn.style.display = 'flex';
        }
    } catch(e) {
        if (log) log.innerText = `Network error: ${e.message}`;
        if (retryBtn) retryBtn.style.display = 'flex';
    }
};

export function completeSetup() {
    config.onboardingCompleted = true;
    
    const layer = document.getElementById('onboarding-layer');
    if (layer) {
        layer.classList.add('hidden');
        setTimeout(() => layer.style.display = 'none', 600);
    }
    
    if (window.loadMembers) {
        window.loadMembers().then(() => {
            if (window.renderGrid) window.renderGrid();
        });
    }
}

export async function checkOnboardingStatus() {
    const layer = document.getElementById('onboarding-layer');
    if (!layer) return;

    const hhidWrapper = document.querySelector('.hhid-input-wrapper');
    if (hhidWrapper) {
        hhidWrapper.onclick = () => {
            const inp = document.getElementById('inp-hhid-digits');
            if (inp) inp.focus();
        };
    }

    try {
        const r = await fetch('/api/onboarding/status');
        const d = await r.json();
        
        if (d.installed) {
            config.onboardingCompleted = true;
            layer.style.display = 'none';
            return true;
        }
    } catch(e) {
        console.warn("Could not check onboarding status on disk", e);
    }

    if (config.onboardingCompleted === false) {
        layer.style.display = 'flex';
        layer.classList.remove('hidden');
        return false;
    }

    layer.style.display = 'none';
    layer.classList.add('hidden');
    return true;
}

window.submitHHID = async () => {
    const digits = document.getElementById('inp-hhid-digits').value;
    const btn = document.getElementById('btn-next-7');
    const meter_id = config.meter_id || 'M123456';

    if (btn) btn.classList.add('loading');

    try {
        const r = await fetch('/api/onboarding/initiate-assignment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ meter_id: meter_id, hhid: digits })
        });
        const d = await r.json();
        if (d.success) {
            nextStep();
        } else {
            if (window.showToast) window.showToast(d.message || d.error || "Failed to initiate assignment");
        }
    } catch(e) {
        if (window.showToast) window.showToast("Network error: " + e.message);
    } finally {
        if (btn) btn.classList.remove('loading');
    }
};

window.submitOTP = async () => {
    const otp = document.getElementById('inp-otp').value;
    const digits = document.getElementById('inp-hhid-digits').value;
    const btn = document.getElementById('btn-next-8');
    const meter_id = config.meter_id || 'M123456';

    if (btn) btn.classList.add('loading');

    try {
        const r = await fetch('/api/onboarding/verify-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ meter_id: meter_id, hhid: digits, otp: otp })
        });
        const d = await r.json();
        if (d.success) {
            nextStep();
        } else {
            if (window.showToast) window.showToast(d.message || d.error || "Invalid OTP");
        }
    } catch(e) {
        if (window.showToast) window.showToast("Network error: " + e.message);
    } finally {
        if (btn) btn.classList.remove('loading');
    }
};

window.toggleOnboardInfo = async () => {
    const el = document.getElementById('onboard-info-popover');
    if (!el) return;
    
    const isActive = el.classList.toggle('active');
    if (isActive) {
        try {
            const r = await fetch('/api/system/status');
            const d = await r.json();
            
            document.getElementById('onboard-info-id').innerText = d.meter_id || '...';
            
            const netSec = document.getElementById('onboard-info-net-section');
            if (d.internet) {
                netSec.style.display = 'block';
                document.getElementById('onboard-info-ip').innerText = d.ip_address || '...';
                
                try {
                    const wr = await fetch('/api/wifi/current');
                    const wd = await wr.json();
                    document.getElementById('onboard-info-ssid').innerText = wd.ssid || 'Not connected';
                } catch {
                    document.getElementById('onboard-info-ssid').innerText = 'Unknown';
                }
            } else {
                netSec.style.display = 'none';
            }
        } catch (e) {
            console.error("Failed to load onboard info", e);
        }
    }
};

// ── Expose Handlers Explicitly to Window ──────────────────────────────────────
window.nextStep = nextStep;
window.prevStep = prevStep;
window.selectNet = selectNet;
window.refreshWifi = refreshWifi;
window.toggleOnboardPass = toggleOnboardPass;
window.refreshBlePlugs = refreshBlePlugs;
window.selectPlug = selectPlug;
window.triggerCalibrationStep = triggerCalibrationStep;

// Expose Step 5 & TV Detection handlers
window.selectDetectionMethod = selectDetectionMethod;
window.backToMethodSelection = backToMethodSelection;
window.skipDetectionToStep7 = skipDetectionToStep7;
window.startTvSubnetScan = startTvSubnetScan;
window.probeManualTvIp = probeManualTvIp;
window.confirmTvSelectionAndProceed = confirmTvSelectionAndProceed;
window.selectTvDevice = selectTvDevice;
window.showTvFallbackModal = showTvFallbackModal;
window.hideTvFallbackModal = hideTvFallbackModal;
window.retryTvScanFromModal = retryTvScanFromModal;
window.switchToBleFromModal = switchToBleFromModal;
window.skipFromModal = skipFromModal;

// Expose View 5D Calibration handlers
window.startTvCalibration = startTvCalibration;
window.cancelCalibrationAndBack = cancelCalibrationAndBack;
window.completeCalibrationAndProceed = completeCalibrationAndProceed;

// Expose System Info TV Calibration handlers
window.openTvCalibrationFromSettings = openTvCalibrationFromSettings;
window.openPlugFromSettings = openPlugFromSettings;
window.PLUG_REASONS = PLUG_REASONS;
window.closeTvCalibrationSettings = closeTvCalibrationSettings;