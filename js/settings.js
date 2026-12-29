import { renderGuestList } from './guest.js';
import { renderGrid } from './grid.js';
import { config, memberData, updateSetting } from './data.js';
import { applyRemoteMode, isRemoteMode } from './remote.js';
import { t } from './i18n.js';

let currentAvatarStyle = 'local'; // Default

export function openSetting(id) {
    // FIX: Clear ALL active settings panels before opening a new one to prevent overlap
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));

    const panel = document.getElementById('set-' + id);
    if (panel) {
        panel.classList.add('active');
        // Reset scroll position to avoid stuck touch compositor offsets
        const scrollArea = panel.querySelector('.settings-scroll-area, .list-group');
        if (scrollArea) scrollArea.scrollTop = 0;
    }
    
    // Trigger specific logic when opening panels
    if (id === 'connectivity') loadWifiList();
    if (id === 'members')      loadMemberSettings();
    if (id === 'location')     loadLocationSettings();
    if (id === 'display')      initDisplaySettings();
    if (id === 'sys-info')     loadSystemInfo();
    if (id === 'system')       loadSystemInfo();
    if (id === 'power')        _initPowerPanel();
    if (id === 'wallpaper')    loadWallpaperSettings();
    if (id === 'avatars' || id === 'avatar') _initAvatarPanel();
}

function _initPowerPanel() {
    // Highlight current screen timeout chip accurately
    const currentMs = (config && config.screenTimeout) || 300000;
    
    document.querySelectorAll('#set-power .chip').forEach(c => {
        const text = c.innerText.trim().toLowerCase();
        let chipMs = 0;
        
        if (text.endsWith('s')) {
            chipMs = parseFloat(text) * 1000;
        } else if (text.endsWith('m')) {
            chipMs = parseFloat(text) * 60 * 1000;
        } else {
            chipMs = parseFloat(text) * 60 * 1000;
        }

        // Match within 500ms tolerance
        if (Math.abs(chipMs - currentMs) < 500) {
            c.classList.add('selected');
        } else {
            c.classList.remove('selected');
        }
    });
}

function initDisplaySettings() {
    // Sync theme switch state
    const body = document.body;
    const themeSwitch = document.getElementById('theme-switch');
    if (themeSwitch) {
        if (body.classList.contains('light-mode')) themeSwitch.classList.add('on');
        else themeSwitch.classList.remove('on');
    }

    // Sync remote switch state
    const remoteSwitch = document.getElementById('remote-switch');
    if (remoteSwitch) {
        if (config.remoteMode) remoteSwitch.classList.add('on');
        else remoteSwitch.classList.remove('on');
    }

    // Sync animation switch state
    const animSwitch = document.getElementById('anim-switch');
    if (animSwitch) {
        if (config.reduceAnimations) animSwitch.classList.add('on');
        else animSwitch.classList.remove('on');
    }
}

export function closeSetting() {
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
    const main = document.getElementById('set-main');
    if (main) main.classList.add('active');
}

export function toggleTheme() {
    const body = document.body;
    body.classList.toggle('light-mode');
    const isLight = body.classList.contains('light-mode');
    updateSetting('theme', isLight ? 'light' : 'dark');
    
    const switchEl = document.getElementById('theme-switch');
    if (switchEl) {
        if (isLight) switchEl.classList.add('on');
        else switchEl.classList.remove('on');
    }
}

export function toggleRemoteMode() {
    const newVal = !config.remoteMode;
    updateSetting('remoteMode', newVal);
    applyRemoteMode(newVal);

    const remoteSwitch = document.getElementById('remote-switch');
    if (remoteSwitch) {
        if (newVal) remoteSwitch.classList.add('on');
        else remoteSwitch.classList.remove('on');
    }

    if (window.showToast) window.showToast(newVal ? 'Remote Mode enabled' : 'Remote Mode disabled');
}

export function toggleAnimations() {
    const newVal = !config.reduceAnimations;
    updateSetting('reduceAnimations', newVal);
    
    if (newVal) document.body.classList.add('reduce-animations');
    else document.body.classList.remove('reduce-animations');

    const animSwitch = document.getElementById('anim-switch');
    if (animSwitch) {
        if (newVal) animSwitch.classList.add('on');
        else animSwitch.classList.remove('on');
    }

    if (window.showToast) window.showToast(newVal ? 'Animations Reduced' : 'Animations Restored');
}

function _initAvatarPanel() {
    const activeStyle = config.avatarStyle || 'local';
    document.querySelectorAll('#set-avatars .avatar-option').forEach(opt => {
        opt.classList.remove('selected');
    });

    const target = document.getElementById(`avat-${activeStyle}`);
    if (target) {
        target.classList.add('selected');
    }
}

export async function selectAvatarStyle(style) {
    config.avatarStyle = style;
    await updateSetting('avatarStyle', style);

    // Update UI selected indicators in settings
    document.querySelectorAll('#set-avatars .avatar-option').forEach(opt => {
        opt.classList.remove('selected');
    });
    const target = document.getElementById(`avat-${style}`);
    if (target) {
        target.classList.add('selected');
    }

    renderGrid();
    renderGuestList();
    renderScreensaverMembers();
}
window.selectAvatarStyle = selectAvatarStyle;


// ── WIFI (real API) ──────────────────────────────────────────────────────────
let _currentSsid = null;
let _currentInternetOk = true;

async function loadWifiList() {
    const list = document.getElementById('available-wifi-list');
    const currEl = document.getElementById('curr-net-name');
    if (!list) return;
    list.innerHTML = '<div class="wifi-skeleton">Scanning for networks...</div>';

    // Show currently connected network first
    try {
        const cr = await fetch('/api/wifi/current');
        const cd = await cr.json();
        
        const sysR = await fetch('/api/system/status');
        const sysD = await sysR.json();
        
        _currentSsid = cd.connected ? cd.ssid : null;
        _currentInternetOk = sysD.internet !== false; // Default true if property doesn't exist
        
        if (currEl) currEl.innerText = _currentSsid || t('Not connected');
        const statusEl = document.getElementById('curr-net-status');
        if (statusEl) {
            if (_currentSsid) {
                if (!_currentInternetOk) {
                    statusEl.innerText = t('Connected, No Internet') || 'Connected, No Internet';
                    statusEl.style.color = '#FFB866'; // Warning orange
                } else {
                    statusEl.innerText = t('connected_high_sig') || 'Connected \u2022 High Signal';
                    statusEl.style.color = ''; // Reset
                }
            } else {
                statusEl.innerText = t('Disconnected');
                statusEl.style.color = '';
            }
        }
    } catch { 
        if (currEl) currEl.innerText = t('Not connected');
        const statusEl = document.getElementById('curr-net-status');
        if (statusEl) {
            statusEl.innerText = t('Disconnected');
            statusEl.style.color = '';
        }
    }

    // Scan available + saved networks
    try {
        const r = await fetch('/api/wifi/networks');
        const data = await r.json();
        if (!data.success) throw new Error(data.error);

        const networks = data.networks || [];
        if (networks.length === 0) {
            list.innerHTML = `<div class="wifi-skeleton">${t('No networks found.')}</div>`;
            return;
        }

        list.innerHTML = networks.map(net => {
            const isCurr = net.ssid === _currentSsid;
            const pwd = net.password || ''; // Assuming API might return password for saved nets
            return `
                <div class="wifi-item ${isCurr ? 'connected' : ''}" onclick="window._connectToWifi('${net.ssid.replace(/'/g, "\\'")}', ${net.open}, ${net.saved}, '${pwd.replace(/'/g, "\\'")}')">
                    <span class="material-symbols-rounded" style="color:${isCurr?(_currentInternetOk ? '#64d29a' : '#FFB866'):'inherit'}">
                        ${net.open ? 'wifi' : 'wifi_lock'}
                    </span>
                    <div style="flex:1">
                        <div style="font-weight:500">${net.ssid}</div>
                        ${net.saved ? `<span class="wifi-badge saved">${t('Saved')}</span>` : ''}
                        ${isCurr ? `<span class="wifi-badge connected" ${!_currentInternetOk ? 'style="background:rgba(255,184,102,0.15); color:#FFB866"' : ''}>${_currentInternetOk ? t('Connected') : (t('No Internet') || 'No Internet')}</span>` : ''}
                    </div>
                    <div style="opacity:0.6; font-size:12px">${net.signal}%</div>
                </div>
            `;
        }).join('');
    } catch (e) {
        list.innerHTML = `<div class="wifi-skeleton">Error: ${e.message}</div>`;
    }
}

window.handleWifiClick = function(ssid, open, saved, savedPwd) {
    if (saved && savedPwd) {
        // Auto-reconnect with saved password
        _doConnect(ssid, savedPwd);
    } else if (open) {
        _doConnect(ssid, '');
    } else {
        _showPasswordDialog(ssid);
    }
};

window._connectToWifi = function(ssid, open, saved, savedPwd) {
    if (ssid === _currentSsid) {
        if (window.showToast) window.showToast(`Already connected to ${ssid}`);
        return;
    }

    if (open) {
        _doConnect(ssid, '');
    } else {
        // Use the unified prompt from ui.js
        if (window.showPasswordPrompt) {
            window.showPasswordPrompt(ssid, savedPwd || '');
        } else {
            // Fallback if ui.js not loaded or prompt not available
            const pwd = prompt(`Enter password for ${ssid}`, savedPwd || '');
            if (pwd !== null) _doConnect(ssid, pwd);
        }
    }
};

// Removed _showPasswordDialog and _submitWifiPwd as they are unified in ui.js

window.connectToWifi = _doConnect;
async function _doConnect(ssid, password) {
    const currEl = document.getElementById('curr-net-name');
    const listEl = document.getElementById('available-wifi-list');
    
    if (currEl) currEl.innerText = 'Connecting to ' + ssid + '...';
    if (listEl) listEl.innerHTML = `<div class="wifi-skeleton">Connecting to <b>${ssid}</b>...</div>`;
    if (window.showToast) window.showToast('Connecting to ' + ssid + '...');
    
    try {
        const r = await fetch('/api/wifi/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ssid, password })
        });
        const d = await r.json();
        if (d.success) {
            _currentSsid = ssid;
            if (currEl) currEl.innerText = ssid;
            // Let loadWifiList figure out the internet state when it fires
            if (window.showToast) window.showToast(t('Connected') + ' ' + ssid);
            if (window.setWifiState) window.setWifiState(true);
            setTimeout(loadWifiList, 1000);
        } else {
            if (currEl) currEl.innerText = _currentSsid || 'Not connected';
            if (window.showToast) window.showToast('Failed: ' + (d.error || 'Unknown error'));
            loadWifiList();
        }
    } catch(e) {
        if (currEl) currEl.innerText = _currentSsid || 'Not connected';
        if (window.showToast) window.showToast('Error: ' + e.message);
        loadWifiList();
    }
}

// LOCATION SETTINGS
const cities = [
    "Yerevan",
    "Gyumri",
    "Vanadzor",
    "Vagharshapat",
    "Abovyan",
    "Kapan",
    "Hrazdan",
    "Armavir"
];

function loadLocationSettings() {
    const list = document.getElementById('location-list');
    if (!list) return;

    const currentCity = config.location;

    // Add "Auto" option at the top
    const autoSelected = currentCity === 'auto';
    const autoHtml = `
        <div class="list-item" onclick="selectLocation('auto')">
            <div class="item-content">
                <h4 data-i18n="auto">Auto</h4>
                <p style="font-size:12px; opacity:0.6">${config.autoLocation || ''}</p>
            </div>
            ${autoSelected ? '<span class="material-symbols-rounded">check</span>' : ''}
        </div>
        <hr style="opacity:0.05; margin: 8px 0">
    `;

    list.innerHTML = autoHtml + cities.map(city => {
        const selected = city === currentCity;
        return `
            <div class="list-item" onclick="selectLocation('${city}')">
                <div class="item-content">
                    <h4>${city}</h4>
                </div>
                ${selected ? '<span class="material-symbols-rounded">check</span>' : ''}
            </div>
        `;
    }).join('');
}

window.selectLocation = async function(city) {
    const txt = document.getElementById('current-location-text');
    
    if (city === 'auto') {
        if(txt) txt.innerText = t('detecting') || 'Detecting...';
        
        try {
            // Real Internet Location Detection
            const r = await fetch('https://ipapi.co/json/');
            const d = await r.json();
            const detectedCity = d.city || "Unknown";
            
            updateSetting('location', 'auto');
            updateSetting('autoLocation', detectedCity);
            if(txt) txt.innerText = "Auto (" + detectedCity + ")";
        } catch (e) {
            console.warn("Auto-location fetch failed", e);
            updateSetting('location', 'auto');
            if(txt) txt.innerText = "Auto";
        }
    } else {
        updateSetting('location', city);
        if(txt) txt.innerText = city;
    }

    // Refresh list to show checkmark
    loadLocationSettings();

    // Update screensaver
    if (window.initLocation) window.initLocation();
}


import { showModal } from './ui.js';

window.confirmPower = function (action) {
    const msg = action === 'shutdown'
        ? 'Are you sure you want to shut down the system?'
        : 'Are you sure you want to reboot the system?';
    const title = action === 'shutdown' ? 'Shut Down' : 'Reboot';

    showModal(title, msg, [
        { text: 'Cancel', primary: false },
        {
            text: action === 'shutdown' ? 'Shut Down' : 'Reboot',
            primary: true,
            callback: async () => {
                let seconds = 3;
                const overlay = document.createElement('div');
                overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.95);backdrop-filter:blur(10px);z-index:999999999;display:flex;align-items:center;justify-content:center;color:#fff;font-family:inherit";
                
                const updateOverlay = () => {
                    const progress = (seconds / 3) * 283; // 2*PI*45 approx 283
                    overlay.innerHTML = `
                        <div style="text-align:center; display:flex; flex-direction:column; align-items:center; gap:24px">
                            <div style="position:relative; width:100px; height:100px">
                                <svg viewBox="0 0 100 100" style="transform: rotate(-90deg); width:100px; height:100px">
                                    <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="4"/>
                                    <circle cx="50" cy="50" r="45" fill="none" stroke="var(--primary)" stroke-width="4" 
                                            stroke-dasharray="283" stroke-dashoffset="${283 - progress}" 
                                            style="transition: stroke-dashoffset 1s linear"/>
                                </svg>
                                <span class="material-symbols-rounded" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); font-size:40px; color:var(--primary)">
                                    ${action === 'shutdown' ? 'power_settings_new' : 'restart_alt'}
                                </span>
                            </div>
                            <div>
                                <h1 style="font-size:24px; font-weight:400; margin:0">${action === 'shutdown' ? 'Shutting Down' : 'Rebooting'}</h1>
                                <p style="font-size:16px; opacity:0.6; margin:8px 0 0">System will ${action === 'shutdown' ? 'power off' : 'restart'} in ${seconds}s</p>
                            </div>
                        </div>
                    `;
                };

                document.body.appendChild(overlay);
                updateOverlay();

                const timer = setInterval(async () => {
                    seconds--;
                    if (seconds <= 0) {
                        clearInterval(timer);
                        overlay.innerHTML = `<h1 style="font-size:20px; font-weight:400; opacity:0.8">${action === 'shutdown' ? 'Shutdown Initiated' : 'Reboot Initiated'}</h1>`;
                        try {
                            const route = action === 'shutdown' ? 'shutdown' : 'reboot';
                            await fetch('/api/system/' + route, { method: 'POST' });
                        } catch { /* device will go down */ }
                    } else {
                        updateOverlay();
                    }
                }, 1000);
            }
        }
    ]);
};

window.selectTimeout = function(minutes, el) {
    const parent = el.parentElement;
    if (parent) parent.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
    el.classList.add('selected');
    const ms = Math.round(minutes * 60 * 1000);

    config.screenTimeout = ms;
    updateSetting('screenTimeout', ms);

    if (window.setScreensaverTimeout) window.setScreensaverTimeout(ms);
};

window.selectBrightness = function(level, el) {
    const parent = el.parentElement;
    if (parent) parent.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
    el.classList.add('selected');
    // Map percentage to 20–255
    const raw = Math.round(20 + (level / 100) * 235);
    fetch('/api/system/brightness', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brightness: raw })
    }).then(r => r.json()).then(d => {
        if (d.success) {
            updateSetting('brightness', raw);
            if (window.showToast) window.showToast(`Brightness: ${level}%`);
        } else {
            if (window.showToast) window.showToast('Brightness change failed');
        }
    }).catch(() => { if (window.showToast) window.showToast('Brightness update error'); });
};

// ── MEMBER SETTINGS ───────────────────────────────────────────────────────────
let _memberDebounceTimer = null;

function loadMemberSettings() {
    const list = document.getElementById('member-settings-list');
    if (!list) return;

    list.innerHTML = memberData.map((m, index) => `
        <div class="list-item" style="cursor:default">
            <div class="icon-box"><span class="material-symbols-rounded">person</span></div>
            <div class="item-content" style="flex:1">
                <div style="display:flex;align-items:center;justify-content:space-between">
                    <input type="text" class="input-box member-name-input"
                        id="member-input-${index}"
                        value="${m.name}"
                        maxlength="24"
                        placeholder="Name cannot be empty"
                        style="width:60%;height:40px;font-size:18px"
                        data-index="${index}"
                        onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}"
                        oninput="onMemberInput(${index}, this)"
                        onblur="onMemberBlur(${index}, this)">
                    <span style="font-size:14px;color:var(--text-sub);opacity:0.8">${m.gender}, ${m.age}</span>
                </div>
            </div>
        </div>
    `).join('');
}

window.onMemberInput = function (index, inputEl) {
    const rawVal = inputEl.value;
    const sanitized = rawVal.replace(/[^\p{L}\p{N} ]/gu, '');

    if (rawVal !== sanitized) {
        inputEl.value = sanitized;
    }

    const trimmed = sanitized.trim();

    if (!trimmed) {
        inputEl.style.borderColor = '#ff5c5c';
        inputEl.style.outline = '1px solid #ff5c5c';
        clearTimeout(_memberDebounceTimer);
        return;
    }

    inputEl.style.borderColor = '';
    inputEl.style.outline = '';

    // Update state object only (do NOT call renderGrid() on every keystroke)
    if (memberData[index]) {
        memberData[index].name = trimmed;
    }

    // Debounce both API save and background grid redraw
    clearTimeout(_memberDebounceTimer);
    _memberDebounceTimer = setTimeout(() => {
        saveMemberName(index, trimmed);
        if (typeof renderGrid === 'function') renderGrid();
    }, 500);
};

window.onMemberBlur = function (index, inputEl) {
    clearTimeout(_memberDebounceTimer);
    const cleaned = inputEl.value.replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

    if (!cleaned) {
        const fallbackName = `M${index + 1}`;
        inputEl.value = fallbackName;
        inputEl.style.borderColor = '';
        inputEl.style.outline = '';
        if (memberData[index]) memberData[index].name = fallbackName;
        saveMemberName(index, fallbackName);
        if (typeof renderGrid === 'function') renderGrid();
        return;
    }

    inputEl.value = cleaned;
    if (memberData[index]) memberData[index].name = cleaned;
    saveMemberName(index, cleaned);
    if (typeof renderGrid === 'function') renderGrid();
};

async function saveMemberName(index, newName) {
    if (!memberData[index]) return;

    try {
        const res = await fetch('/api/members/rename', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ index, name: newName })
        });
        const d = await res.json();
        if (!d.success && window.showToast) {
            window.showToast('Failed to save name');
        }
    } catch (e) {
        console.error('Member rename failed', e);
        if (window.showToast) window.showToast('Network error saving name');
    }
}

// ── SYSTEM INFO (real device data) ───────────────────────────────────────────
function plugSettingsHtml(p, tvSource = 'none') {
    const btn = (label, action, id = '') => `<button type="button" class="btn-back" ${id ? `id="${id}"` : ''} style="flex:1; min-height:44px; font-family:inherit" onclick="${action}">${label}</button>`;
    let badge = 'Not Paired', color = 'inherit', detail = 'No Smart Plug on this meter';
    if (p.paired && !p.calibrated) {
        badge = 'Paired (Not Calibrated)';
        color = '#fbbf24';
        if (p.connected) {
            detail = `${p.serial || p.mac} • ${Number(p.watt).toFixed(0)} W • v${p.fw_ver} • Needs calibration`;
        } else {
            detail = ((window.PLUG_REASONS || {})[p.reason] || ['Smart Plug not found.'])[0] + ' • Needs calibration';
        }
    } else if (tvSource === 'wifi') {
        badge = 'Inactive';
        color = 'inherit';
        detail = 'Inactive (Switch to Smart Plug)';
    } else if (tvSource === 'ble' && p.calibrated && p.connected) {
        badge = 'Active';
        color = '#4ade80';
        const tv = p.tv_on === true ? ' • TV ON' : (p.tv_on === false ? ' • TV OFF' : '');
        detail = `${p.serial || p.mac} • ${Number(p.watt).toFixed(0)} W • v${p.fw_ver}${tv}`;
    } else if (tvSource === 'ble' && p.calibrated) {
        badge = 'Active (Offline)';
        color = '#f87171';
        detail = ((window.PLUG_REASONS || {})[p.reason] || ['Smart Plug not found.'])[0];
    }
    const pairAction = tvSource === 'wifi'
        ? "switchToSmartPlugFromSettings(this, 5)"
        : "openPlugFromSettings(5)";
    return `
        <div class="info-row" style="padding:12px 14px; display:flex; align-items:center; justify-content:space-between">
            <div style="display:flex; align-items:center; gap:12px">
                <span class="material-symbols-rounded" style="font-size:22px; color:var(--primary)">power</span>
                <div>
                    <div style="font-weight:500; font-size:14px">Bluetooth Smart Plug</div>
                    <div id="sys-plug-detail" style="font-size:12px; opacity:0.6; margin-top:2px">${detail}</div>
                </div>
            </div>
            <span id="sys-plug-badge" style="font-size:13px; font-weight:600; color:${color}">${badge}</span>
        </div>
        <div style="display:flex; gap:10px; padding:4px 14px 14px">
            ${btn(p.paired ? 'Replace' : 'Pair Smart Plug', pairAction)}
            ${p.paired ? btn('Calibrate', 'openPlugFromSettings(6)') + btn('Remove', 'removeSmartPlug(this)', 'btn-plug-remove') : ''}
        </div>`;
}

// First tap warns about decalibrating the active method; second tap within 5 s proceeds
window.switchToWifiTvFromSettings = function(rowEl) {
    if (rowEl && rowEl.dataset.armed !== '1') {
        rowEl.dataset.armed = '1';
        const statusEl = rowEl.querySelector('.hw-grid-status');
        const prevText = statusEl ? statusEl.innerText : '';
        if (statusEl) statusEl.innerText = 'Tap again to switch';
        if (window.showToast) window.showToast('Switching to Wi-Fi TV will decalibrate the Smart Plug. Tap again to continue.');
        setTimeout(() => {
            if (rowEl.isConnected) {
                rowEl.dataset.armed = '';
                if (statusEl) statusEl.innerText = prevText;
            }
        }, 5000);
        return;
    }
    if (typeof window.openTvCalibrationFromSettings === 'function') {
        window.openTvCalibrationFromSettings();
    }
};

window.switchToSmartPlugFromSettings = function(btn, step) {
    if (btn && btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        const prevText = btn.innerText;
        btn.innerText = 'Tap again to switch';
        if (window.showToast) window.showToast('Switching to Smart Plug will decalibrate Wi-Fi TV. Tap again to continue.');
        setTimeout(() => {
            if (btn.isConnected && !btn.disabled) {
                btn.dataset.armed = '';
                btn.innerText = prevText;
            }
        }, 5000);
        return;
    }
    if (typeof window.openPlugFromSettings === 'function') {
        window.openPlugFromSettings(step);
    }
};

// First tap asks, second tap within 5 seconds removes
window.removeSmartPlug = async function(btn) {
    if (btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        btn.innerText = 'Tap again to remove';
        setTimeout(() => {
            if (btn.isConnected && !btn.disabled) {
                btn.dataset.armed = '';
                btn.innerText = 'Remove';
            }
        }, 5000);
        return;
    }
    btn.disabled = true;
    btn.innerText = 'Removing...';
    try {
        const r = await fetch('/api/onboarding/ble/unpair', { method: 'POST' });
        const d = await r.json();
        if (!r.ok || !d.success) throw new Error(d.error || 'Could not remove the Smart Plug');
        if (window.showToast) window.showToast('Smart Plug removed');
    } catch (e) {
        if (window.showToast) window.showToast(e.message);
    }
    loadSystemInfo();
};

export async function loadSystemInfo() {
    try {
        const r = await fetch('/api/system/status');
        const d = await r.json();
        const el = document.getElementById('sys-info-content');
        if (!el) return;

        const tvSource = d.tv_source || 'none';

        // Fetch calibrated TV device details from /api/tv/list and live state from /api/tv/status
        let tvStatusText = 'Not Configured';
        let tvDetail = 'Tap to scan and calibrate TV';
        let tvBadgeClass = 'hw-warn';
        if (tvSource === 'ble') {
            tvStatusText = 'Inactive';
            tvDetail = 'Inactive (Switch to Wi-Fi TV)';
            tvBadgeClass = 'hw-warn';
        } else {
            try {
                const [listRes, statusRes] = await Promise.all([
                    fetch('/api/tv/list'),
                    fetch('/api/tv/status').catch(() => null)
                ]);
                const listData = await listRes.json();
                const statusData = statusRes ? await statusRes.json() : {};

                const devices = Array.isArray(listData) ? listData : (listData.devices || listData.tvs || []);
                const activeTv =
                    devices.find(dev => dev.label && String(dev.label).trim() !== '') ||
                    devices.find(dev => dev.monitorable) ||
                    devices[0];

                if (tvSource === 'wifi' && activeTv && (activeTv.ip || activeTv.mac || activeTv.label)) {
                    const tvLabel = activeTv.label || activeTv.model || 'TV1';
                    const tvType = activeTv.tv_type ? ` • ${activeTv.tv_type.toUpperCase()}` : '';
                    const liveState = (statusData.states && statusData.states[tvLabel]) ? ` • ${statusData.states[tvLabel]}` : '';
                    tvStatusText = 'Active';
                    tvDetail = `${tvLabel}${tvType} (${activeTv.ip || 'No IP'})${liveState}`;
                    tvBadgeClass = 'hw-ok';
                }
            } catch (_) {}
        }

        let plug = { paired: false };
        try {
            const pr = await fetch('/api/onboarding/ble/status');
            if (pr.ok) plug = await pr.json();
        } catch (_) {}

        const wifiClickAction = tvSource === 'ble'
            ? 'window.switchToWifiTvFromSettings(this)'
            : 'window.openTvCalibrationFromSettings()';

        el.innerHTML = `
            <div class="info-group">
                <div class="info-row" style="background:rgba(255,255,255,0.03); border-radius:12px; margin-bottom:12px">
                    <span class="info-label">${t('Device Identifier')}</span>
                    <span class="info-value" style="font-family:monospace; font-size:18px">${d.meter_id}</span>
                </div>

                <div class="info-row">
                    <span class="info-label">${t('Local IP Address')}</span>
                    <span class="info-value">${d.ip_address}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">${t('MAC Address')}</span>
                    <span class="info-value">${d.mac_address}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">${t('Software Version')}</span>
                    <span class="info-value">v5.2.0-stable</span>
                </div>
            </div>

            <div style="margin:20px 0 10px 4px; font-size:12px; text-transform:uppercase; color:var(--primary); letter-spacing:1px; opacity:0.8">${t('sw_versions')}</div>
            <div class="info-group" style="margin-bottom: 20px">
                ${Object.entries(d.sw_versions || {}).map(([key, ver]) => `
                    <div class="info-row" style="padding: 10px 0">
                        <span class="info-label" style="text-transform: capitalize">${key.replace('_', ' ')}</span>
                        <span class="info-value" style="opacity: 0.8">${ver}</span>
                    </div>
                `).join('')}
                ${!d.sw_versions || Object.keys(d.sw_versions).length === 0 ? '<p style="opacity:0.4; font-size:13px; padding: 10px 0">No detailed version data available.</p>' : ''}
            </div>

            <div style="margin:20px 0 10px 4px; font-size:12px; text-transform:uppercase; color:var(--primary); letter-spacing:1px; opacity:0.8">Hardware Status</div>

            <div class="hw-grid">
                <div class="hw-grid-item ${d.wifi ? 'hw-ok' : 'hw-err'}">
                    <span class="material-symbols-rounded">wifi</span>
                    <span class="hw-grid-label">WiFi Module</span>
                    <span class="hw-grid-status">${d.wifi ? 'Connected' : 'Disconnected'}</span>
                </div>
                <div class="hw-grid-item ${d.gsm ? 'hw-ok' : 'hw-err'}">
                    <span class="material-symbols-rounded">cell_tower</span>
                    <span class="hw-grid-label">GSM Modem</span>
                    <span class="hw-grid-status">${d.gsm ? 'Ready' : 'Not detected'}</span>
                </div>
                <div class="hw-grid-item ${d.usb_jack ? 'hw-ok' : 'hw-err'}">
                    <span class="material-symbols-rounded">usb</span>
                    <span class="hw-grid-label">USB Audio</span>
                    <span class="hw-grid-status">${d.usb_jack ? 'Connected' : 'Missing'}</span>
                </div>
                <div class="hw-grid-item ${d.hdmi_vcc ? 'hw-ok' : 'hw-err'}">
                    <span class="material-symbols-rounded">tv</span>
                    <span class="hw-grid-label">HDMI VCC</span>
                    <span class="hw-grid-status">${d.hdmi_vcc ? 'Signal' : 'No Signal'}</span>
                </div>
                <div class="hw-grid-item ${d.video_detection ? 'hw-ok' : 'hw-err'}">
                    <span class="material-symbols-rounded">smart_toy</span>
                    <span class="hw-grid-label">Video AI</span>
                    <span class="hw-grid-status">${d.video_detection ? 'Running' : 'Stopped'}</span>
                </div>
            </div>

            <!-- TV Calibration Section -->
            <div style="margin:20px 0 10px 4px; font-size:12px; text-transform:uppercase; color:var(--primary); letter-spacing:1px; opacity:0.8">TV Power Calibration</div>
            <div class="info-group">
                <div class="info-row" onclick="${wifiClickAction}" style="cursor:pointer; padding: 12px 14px; display:flex; align-items:center; justify-content:space-between">
                    <div style="display:flex; align-items:center; gap:12px">
                        <span class="material-symbols-rounded" style="font-size:22px; color:var(--primary)">tv</span>
                        <div>
                            <div style="font-weight:500; font-size:14px">Wi-Fi TV Tracking</div>
                            <div style="font-size:12px; opacity:0.6; margin-top:2px">${tvDetail}</div>
                        </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px">
                        <span class="hw-grid-status ${tvBadgeClass}">${tvStatusText}</span>
                        <span class="material-symbols-rounded chevron" style="opacity:0.5">chevron_right</span>
                    </div>
                </div>
                ${plugSettingsHtml(plug, tvSource)}
            </div>
        `;
    } catch(e) {
        const el = document.getElementById('sys-info-content');
        if (el) el.innerHTML = '<div class="wifi-skeleton">Could not load system info.</div>';
    }
}

// ── Global exports for HTML onclick handlers ──────────────────────────────────
window.loadWifiList   = () => loadWifiList();
window.loadSystemInfo = () => loadSystemInfo();
window.refreshConnectivityUI = () => {
    const main = document.getElementById('set-connectivity');
    if (main && main.classList.contains('active')) {
        loadWifiList();
    }
};

// ── WALLPAPER SETTINGS ────────────────────────────────────────────────────────
async function loadWallpaperSettings() {
    try {
        const r = await fetch('/api/wallpaper/status');
        const d = await r.json();

        const noImg = document.getElementById('wp-no-image');
        const hasImg = document.getElementById('wp-has-image');
        const thumb = document.getElementById('wp-thumb');
        const sizeInfo = document.getElementById('wp-size-info');
        const resetBtn = document.getElementById('wp-reset-btn');
        const statusText = document.getElementById('wallpaper-status-text');
        const titleText = document.getElementById('wp-title-text');

        if (d.hasWallpaper) {
            if (noImg) noImg.style.display = 'none';
            if (hasImg) hasImg.style.display = 'flex';
            if (thumb) thumb.src = d.url;
            if (sizeInfo) sizeInfo.textContent = `${d.sizeKB} KB • ${d.ext.replace('.', '').toUpperCase()} ${t('Active')}`;
            if (resetBtn) resetBtn.style.display = 'flex';
            if (statusText) statusText.textContent = t('active_bg');
            if (titleText) titleText.textContent = t('active_bg');
        } else {
            if (noImg) noImg.style.display = 'flex';
            if (hasImg) hasImg.style.display = 'none';
            if (resetBtn) resetBtn.style.display = 'none';
            if (sizeInfo) sizeInfo.textContent = t('no_custom_image_uploaded');
            if (statusText) statusText.textContent = t('using_sys_default');
            if (titleText) titleText.textContent = t('sys_default');
        }

        // QR Code
        const qrImg = document.getElementById('wp-qr-image');
        const urlEl = document.getElementById('wp-qr-url');
        if (qrImg) {
            const sr = await fetch('/api/system/status');
            const sd = await sr.json();
            const ip = sd.ip_address || window.location.hostname;
            const port = window.location.port ? `:${window.location.port}` : '';
            const uploadUrl = `http://${ip}${port}/upload`;

            qrImg.src = `/api/wallpaper/qr?content=${encodeURIComponent(uploadUrl)}`;
            if (urlEl) urlEl.textContent = uploadUrl;
        }
    } catch (e) {
        console.error('Failed to load wallpaper settings', e);
    }
}

window.resetWallpaper = async function() {
    try {
        const r = await fetch('/api/wallpaper/reset', { method: 'POST' });
        const d = await r.json();
        if (d.success) {
            if (window.showToast) window.showToast('Wallpaper removed');
            loadWallpaperSettings(); // Refresh panel
            // Update screensaver immediately
            if (window.refreshWallpaperOnScreensaver) window.refreshWallpaperOnScreensaver();
        }
    } catch (e) {
        if (window.showToast) window.showToast('Error: ' + e.message);
    }
};


export async function loadTvSystemInfo() {
  const badge = document.getElementById('sys-tv-detection-badge');
  const targetLabel = document.getElementById('sys-tv-target-label');
  const targetDetail = document.getElementById('sys-tv-target-detail');
  const tvIcon = document.getElementById('sys-tv-icon');

  try {
    const res = await fetch('/api/tv/status');
    const data = await res.json();

    if (data.active_device) {
      if (badge) {
        badge.innerText = 'Wi-Fi Active';
        badge.style.background = 'rgba(100, 210, 154, 0.2)';
        badge.style.color = '#64d29a';
      }
      if (targetLabel) targetLabel.innerText = data.active_device.label || data.active_device.model || 'Calibrated Wi-Fi TV';
      if (targetDetail) targetDetail.innerText = `IP: ${data.active_device.ip || 'N/A'} • Port: ${data.active_device.port || 'Auto'}`;
      if (tvIcon) tvIcon.innerText = 'tv';
    } else if (config.bleAvailable && config.blePlugConnected) {
      if (badge) {
        badge.innerText = 'BLE Smart Plug';
        badge.style.background = 'rgba(74, 144, 226, 0.2)';
        badge.style.color = '#4A90E2';
      }
      if (targetLabel) targetLabel.innerText = 'Smart Plug Detection';
      if (targetDetail) targetDetail.innerText = 'Tracking via Bluetooth Smart Plug load';
      if (tvIcon) tvIcon.innerText = 'power';
    } else {
      if (badge) {
        badge.innerText = 'Unconfigured';
        badge.style.background = 'rgba(255, 184, 102, 0.2)';
        badge.style.color = '#FFB866';
      }
      if (targetLabel) targetLabel.innerText = 'No TV Calibrated';
      if (targetDetail) targetDetail.innerText = 'Tap Configure to scan and calibrate field TV';
      if (tvIcon) tvIcon.innerText = 'tv_off';
    }
  } catch (err) {
    if (badge) badge.innerText = 'Error';
    if (targetDetail) targetDetail.innerText = 'Unable to query TV status';
  }
}