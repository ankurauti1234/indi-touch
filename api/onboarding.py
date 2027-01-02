#!/usr/bin/env python3
# api/onboarding.py — Onboarding flow: installation check, hhid, OTP, finalize, BLE plug pairing & calibration

import json
import os
import re
import sqlite3
import subprocess
import time
import requests as http_requests
from flask import Blueprint, jsonify, request

from .config import (
    METER_ID, SYSTEM_FILES, INITIATE_URL, VERIFY_URL, MEMBERS_URL,
    load_hhid, save_hhid, is_installation_done, set_installation_done, set_current_state,
)
from .db import save_members_data

onboarding_bp = Blueprint("onboarding", __name__)

TIMEOUT = 30  # seconds for external HTTP calls

TV_MONITOR_DB = os.environ.get("TV_MONITOR_DB", "/var/lib/apm/tv-monitor.db")
METER_CONFIG_FILE = os.environ.get("METER_CONFIG", "/var/lib/apm/meter_config.json")
TV_CALIBRATION_FILE = "/var/lib/apm/tv_calibration.json"

# ble-plug-monitor.service (smartplug_gatt_client.py) is the ONLY process that talks
# to the plug. The UI chooses the plug, restarts the service and reads its status file.
PLUG_SERVICE = "ble-plug-monitor.service"
PLUG_STATUS_FILE = os.environ.get("PLUG_STATUS", "/var/lib/smartplug/status.json")
PINNED_MAC_FILE = os.environ.get("PINNED_MAC_FILE", "/var/lib/smartplug/pinned_mac.txt")
PLUG_NAME_REGEX = re.compile(r"^ISP\d{4}$")
MAC_REGEX = re.compile(r"^[0-9A-F]{2}(:[0-9A-F]{2}){5}$")
STATUS_FRESH_S = 30        # a live session rewrites status.json about every 5s
CONNECT_GRACE_S = 120      # normal time for the service to restart, scan and log in
TV_OFF_HOLD_S = 120        # keep the last TV OFF through a short Bluetooth drop
OTA_MAX_S = 15 * 60        # status.json is not rewritten while plug firmware transfers


def _write_atomic(path, text):
    """Survives a power cut: readers see the old file or the new one, never half."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def _read_json(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _norm_mac(value):
    return str(value or "").upper().strip()


def get_paired_mac():
    """The plug the service will use. Same order as smartplug_gatt_client.py."""
    mac = _norm_mac(_read_json(METER_CONFIG_FILE).get("ble_mac"))
    if mac:
        return mac
    try:
        with open(PINNED_MAC_FILE, "r") as f:
            return _norm_mac(f.read()) or None
    except OSError:
        return None


def _plug_updating(st, now):
    try:
        updated_at = float(st.get("updated_at") or 0)
    except (TypeError, ValueError):
        return False
    return bool(st.get("connected")
                and str(st.get("ota_status", "")).startswith("updating")
                and abs(now - updated_at) < OTA_MAX_S)


def plug_tv_state():
    """TV state from the Smart Plug: True, False, or None when the plug cannot say.

    A TV-OFF removes all declared viewers, so OFF is only trusted from a calibrated
    plug with a live connection. A plug that is missing, new, updating or not
    calibrated never counts as TV OFF. A short Bluetooth drop keeps the last OFF."""
    now = time.time()
    st = _read_json(PLUG_STATUS_FILE)
    paired = get_paired_mac()
    tv_on = st.get("tv_on")
    if paired and st.get("power_lost") is True and _norm_mac(st.get("pinned_mac")) == paired:
        try:
            return False if abs(now - float(st.get("updated_at") or 0)) < TV_OFF_HOLD_S else None
        except (TypeError, ValueError):
            return None
    if _plug_updating(st, now):
        return None
    if not paired or not st.get("tv_calibrated") or not isinstance(tv_on, bool):
        return None
    if _norm_mac(st.get("pinned_mac")) != paired:
        return None
    try:
        age = abs(now - float(st.get("tv_seen_at") or 0))
    except (TypeError, ValueError):
        return None
    if st.get("connected") and age < STATUS_FRESH_S:
        return tv_on
    return False if (tv_on is False and age < TV_OFF_HOLD_S) else None


def deactivate_wifi_tv():
    """Clear calibrated Wi-Fi TV entries and reset monitor state for mutual exclusivity."""
    try:
        with sqlite3.connect("/var/lib/meter.db", timeout=2) as conn:
            conn.execute("DELETE FROM tv_devices")
            conn.commit()
    except Exception as e:
        print(f"[MUTEX] deactivate_wifi_tv db error: {e}")

    try:
        _write_atomic("/var/lib/tv_monitor_state.json", "{}")
    except Exception as e:
        print(f"[MUTEX] deactivate_wifi_tv state error: {e}")


def deactivate_ble_plug():
    """Clear BLE Smart Plug config/calibration and stop service for mutual exclusivity."""
    try:
        if os.path.exists(PINNED_MAC_FILE):
            os.remove(PINNED_MAC_FILE)
    except Exception as e:
        print(f"[MUTEX] deactivate_ble_plug pinned_mac error: {e}")

    try:
        cfg = _read_json(METER_CONFIG_FILE)
        changed = False
        for k in ("ble_mac", "paired_mac_address"):
            if k in cfg:
                cfg.pop(k, None)
                changed = True
        if changed:
            _write_atomic(METER_CONFIG_FILE, json.dumps(cfg, indent=4))
    except Exception as e:
        print(f"[MUTEX] deactivate_ble_plug meter_config error: {e}")

    try:
        if os.path.exists(TV_CALIBRATION_FILE):
            os.remove(TV_CALIBRATION_FILE)
    except Exception as e:
        print(f"[MUTEX] deactivate_ble_plug calibration error: {e}")

    try:
        subprocess.run(
            ["sudo", "systemctl", "disable", "--now", PLUG_SERVICE],
            capture_output=True,
            text=True,
            timeout=30,
        )
    except Exception as e:
        print(f"[MUTEX] deactivate_ble_plug service error: {e}")


def _restart_plug_service():
    """Enable at boot and restart. --no-block: stopping can take a while mid-scan."""
    for cmd in (["systemctl", "enable", PLUG_SERVICE],
                ["systemctl", "restart", "--no-block", PLUG_SERVICE]):
        r = subprocess.run(["sudo"] + cmd, capture_output=True, text=True, timeout=20)
        if r.returncode != 0:
            print(f"[BLE] {' '.join(cmd)} failed: {r.stderr.strip()}")
            return False
    return True


# ── Existing Routes ───────────────────────────────────────────────────────────

@onboarding_bp.route("/status", methods=["GET"])
def onboarding_status():
    return jsonify({
        "installed": is_installation_done(),
        "meter_id":  METER_ID,
    })


@onboarding_bp.route("/mark_done", methods=["POST"])
def onboarding_mark_done():
    set_installation_done()
    return jsonify({"success": True})


@onboarding_bp.route("/check_installation", methods=["GET"])
def check_installation():
    return jsonify({
        "installed": is_installation_done(),
        "meter_id":  METER_ID,
    })


@onboarding_bp.route("/initiate-assignment", methods=["POST"])
def initiate_assignment():
    """Step 4: Send HHID to cloud to initiate OTP.
    HH is hardcoded, user sends 4 digits.
    """
    digits = (request.get_json(force=True) or {}).get("hhid", "").strip()
    if not digits or len(digits) != 4 or not digits.isdigit():
        return jsonify({"success": False, "error": "4-digit HHID required"}), 400

    hhid = f"HH{digits}"
    save_hhid(hhid)
    set_current_state("hhid_input")
    
    print(f"[ONBOARD] Initiating assignment for METER:{METER_ID}, HHID:{hhid}")
    try:
        resp = http_requests.post(INITIATE_URL, json={"meter_id": METER_ID, "hhid": hhid}, timeout=TIMEOUT)
        print(f"[ONBOARD] Cloud Response: {resp.status_code}\n{resp.text}")
        data = resp.json()
        set_current_state("otp_verification")
        return jsonify({"success": data.get("success", False), "message": data.get("message")})
    except http_requests.Timeout:
        return jsonify({"success": False, "error": "Request timed out"}), 504
    except http_requests.ConnectionError:
        return jsonify({"success": False, "error": "No internet connection"}), 503
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@onboarding_bp.route("/verify-otp", methods=["POST"])
def verify_otp():
    """Step 2: Verify OTP with cloud."""
    data = request.get_json(force=True) or {}
    hhid = data.get("hhid") or load_hhid()
    otp  = data.get("otp", "").strip()
    if not hhid or not otp:
        return jsonify({"success": False, "error": "hhid and otp required"}), 400

    print(f"[ONBOARD] Verifying OTP for METER:{METER_ID}, HHID:{hhid}, OTP:{otp}")
    try:
        resp = http_requests.post(VERIFY_URL, json={"meter_id": METER_ID, "hhid": hhid, "otp": otp}, timeout=TIMEOUT)
        print(f"[ONBOARD] Cloud Response: {resp.status_code}\n{resp.text}")
        result = resp.json()
        if result.get("success"):
            save_hhid(hhid)
            set_current_state("input_source_detection")
        return jsonify({"success": result.get("success", False), "message": result.get("message")})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@onboarding_bp.route("/connectivity", methods=["GET"])
def connectivity():
    """Check WiFi, Jack, HDMI, and Video Detection status."""
    return jsonify({
        "success": True,
        "wifi":    os.path.exists(SYSTEM_FILES["wifi_up"]),
        "jack":    os.path.exists(SYSTEM_FILES["jack_status"]),
        "hdmi":    os.path.exists(SYSTEM_FILES["hdmi_input"]),
        "video":   os.path.exists(SYSTEM_FILES["video_detection"])
    })


@onboarding_bp.route("/input_sources", methods=["GET"])
def input_sources():
    """Legacy/Simplified detect for backward compatibility."""
    sources = []
    if os.path.exists(SYSTEM_FILES["jack_status"]):
        sources.append("line_in")
    if os.path.exists(SYSTEM_FILES["hdmi_input"]):
        sources.append("HDMI")
    return jsonify({"success": bool(sources), "sources": sources})


@onboarding_bp.route("/finalize", methods=["POST"])
def finalize():
    """Step 3/9: Fetch members from cloud, save to DB, mark installation done, and start production monitor."""
    hhid = load_hhid()
    if not hhid:
        return jsonify({"success": False, "error": "HHID not set"}), 400

    from .config import get_meter_id
    mid = get_meter_id()
    members = []

    try:
        url = f"{MEMBERS_URL}?meterid={mid}&hhid={hhid}"
        print(f"[ONBOARD] Finalizing: GET {url}")
        
        resp = http_requests.get(url, timeout=TIMEOUT)
        print(f"[ONBOARD] Cloud Status: {resp.status_code}")
        
        try:
            data = resp.json()
            print(f"[ONBOARD] Cloud Data: {data}")
        except Exception as je:
            print(f"[ONBOARD] JSON Parse Error: {je}")
            print(f"[ONBOARD] Raw Body: {resp.text[:500]}")
            return jsonify({"success": False, "error": "Invalid cloud response format"}), 502

        if data.get("success"):
            raw_members = data.get("members", [])
            for m in raw_members:
                if all(k in m for k in ["member_code", "dob", "gender"]):
                    members.append({
                        "member_code": m["member_code"],
                        "name":        m.get("name", m["member_code"]),
                        "dob":         m["dob"],
                        "gender":      m["gender"],
                        "created_at":  m.get("created_at"),
                        "avatar_url":  m.get("avatar_url"),
                        "active":      False,
                    })
            
            save_members_data({"meter_id": mid, "hhid": hhid, "members": members})
            print(f"[ONBOARD] Saved {len(members)} members to DB.")

        # Mark installation complete on disk
        set_installation_done()
        set_current_state("main")

        # The service was started at pairing; make sure it is up. Without a paired plug
        # it must stay off, or it would connect to any smart plug in range.
        if get_paired_mac():
            try:
                subprocess.run(["sudo", "systemctl", "enable", "--now", PLUG_SERVICE], check=False)
            except Exception as se:
                print(f"[ONBOARD] Failed to start {PLUG_SERVICE}: {se}")

        return jsonify({
            "success": data.get("success", False), 
            "member_count": len(members),
            "message": data.get("message", "Success")
        })

    except http_requests.Timeout:
        return jsonify({"success": False, "error": "Cloud request timed out"}), 504
    except Exception as e:
        print(f"[ONBOARD] Finalize Error: {e}")
        return jsonify({"success": False, "error": f"Internal error: {str(e)}"}), 500


# ── BLE SMART PLUG: DISCOVERY, PAIRING & LIVE TELEMETRY ──────────────────────

def _discover(seconds=5.0):
    import asyncio
    from bleak import BleakScanner

    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(BleakScanner.discover(timeout=seconds, return_adv=True))
    finally:
        loop.close()


def _bluetooth_on():
    """A new meter can have Bluetooth stopped or soft-blocked."""
    for cmd in (["rfkill", "unblock", "bluetooth"],
                ["systemctl", "start", "bluetooth.service"],
                ["bluetoothctl", "power", "on"]):
        try:
            subprocess.run(["sudo"] + cmd, capture_output=True, timeout=10)
        except Exception as e:
            print(f"[BLE-SCAN] {' '.join(cmd)}: {e}")
    time.sleep(2)


@onboarding_bp.route("/ble/scan", methods=["GET"])
def ble_scan():
    """Nearby Bluetooth devices. Smart Plugs (ISP0001...) first, strongest signal first."""
    paired_mac = get_paired_mac()
    error = None
    found = {}
    try:
        try:
            found = _discover()
        except Exception as e:
            print(f"[BLE-SCAN] {e} - switching Bluetooth on and retrying")
            _bluetooth_on()
            found = _discover()
    except Exception as e:
        print(f"[BLE-SCAN] Error: {e}")
        error = "Bluetooth is not working on this meter"

    devices = []
    for mac_raw, (dev, adv) in found.items():
        mac = _norm_mac(mac_raw)
        name = (adv.local_name or dev.name or "").strip()
        named = bool(name) and name.replace("-", ":").upper() != mac
        devices.append({
            "name": name if named else f"Bluetooth Device ({mac})",
            "mac": mac,
            "rssi": adv.rssi if adv.rssi is not None else -100,
            "is_plug": bool(PLUG_NAME_REGEX.match(name)),
            "is_paired": mac == paired_mac,
            "_named": named,
        })
    devices.sort(key=lambda d: (not d["is_paired"], not d["is_plug"], not d["_named"], -d["rssi"]))
    for d in devices:
        d.pop("_named")

    # A connected plug stops advertising, so the scan alone would not show it
    if paired_mac and not any(d["mac"] == paired_mac for d in devices):
        devices.insert(0, {"name": "Paired SmartPlug", "mac": paired_mac, "rssi": None,
                           "is_plug": True, "is_paired": True})

    out = {"success": error is None, "devices": devices, "paired_mac": paired_mac}
    if error:
        out["error"] = error
    return jsonify(out)


def _plug_event(name, **details):
    """Type 24 event to Indirex. Never blocks the installer."""
    try:
        from .collector_service import send_event
        send_event(24, {"event": name, **details})
    except Exception as e:
        print(f"[BLE-EVENT] {name} not sent: {e}")


@onboarding_bp.route("/ble/pair", methods=["POST"])
def ble_pair():
    """Makes the chosen plug the meter's plug and restarts the service on it."""
    data = request.get_json(force=True) or {}
    mac = _norm_mac(data.get("mac"))
    if not MAC_REGEX.match(mac):
        return jsonify({"success": False, "error": "Valid plug MAC address required"}), 400

    now = time.time()
    st = _read_json(PLUG_STATUS_FILE)
    if _plug_updating(st, now):
        return jsonify({"success": False,
                        "error": "Smart Plug is updating. Try again in a few minutes."}), 409

    # Already connected to this plug: nothing to restart
    try:
        updated_at = float(st.get("updated_at") or 0)
    except (TypeError, ValueError):
        updated_at = 0.0
    if (get_paired_mac() == mac and st.get("connected") and _norm_mac(st.get("mac")) == mac
            and abs(now - updated_at) < STATUS_FRESH_S):
        return jsonify({"success": True, "paired_mac": mac})

    old_mac = get_paired_mac()
    cfg = _read_json(METER_CONFIG_FILE)
    cfg["ble_mac"] = mac               # read by the service
    cfg["paired_mac_address"] = mac    # read by the service's manual "ota" command
    cfg["paired_at"] = int(now)
    try:
        if old_mac and _norm_mac(old_mac) != _norm_mac(mac):
            try:
                os.remove(TV_CALIBRATION_FILE)
            except FileNotFoundError:
                pass
        _write_atomic(PINNED_MAC_FILE, mac + "\n")
        _write_atomic(METER_CONFIG_FILE, json.dumps(cfg, indent=4))
        started = _restart_plug_service()
    except Exception as e:
        print(f"[BLE-PAIR] Error: {e}")
        return jsonify({"success": False, "error": "Could not save the Smart Plug"}), 500
    if not started:
        return jsonify({"success": False, "error": "Could not start the Smart Plug service"}), 500

    print(f"[BLE-PAIR] Paired {mac}")
    if old_mac != mac:
        _plug_event("plug_paired", mac=mac, replaced_mac=old_mac or None)
    return jsonify({"success": True, "paired_mac": mac})


@onboarding_bp.route("/ble/live-watt", methods=["GET"])
def ble_live_watt():
    """Live wattage of the paired plug, from the service's status file.
    When not connected, "reason" is: not_paired, updating, no_key, auth_failed,
    connecting, service_down or not_found."""
    def _safe_float(val, default=0.0):
        try:
            return float(val or 0)
        except (TypeError, ValueError):
            return default

    now = time.time()
    st = _read_json(PLUG_STATUS_FILE)
    paired = get_paired_mac()
    age = abs(now - _safe_float(st.get("updated_at")))
    out = {"connected": False, "watt": 0.0, "state": "DISCONNECTED", "mac": paired}

    if not paired:
        out["reason"] = "not_paired"
    elif _plug_updating(st, now):
        out["reason"] = "updating"
    elif st.get("connected") and _norm_mac(st.get("mac")) == paired and age < STATUS_FRESH_S:
        w = _safe_float(st.get("watts"))
        out.update(connected=True, watt=w, state="ON" if w >= 10.0 else "OFF")
    elif (st.get("link_error") in ("auth_failed", "no_key") and _norm_mac(st.get("link_error_mac")) == paired
            and age < CONNECT_GRACE_S):
        out["reason"] = st["link_error"]
    elif abs(now - _safe_float(_read_json(METER_CONFIG_FILE).get("paired_at"))) < CONNECT_GRACE_S:
        out["reason"] = "connecting"
    elif age >= CONNECT_GRACE_S:
        out["reason"] = "service_down"
    else:
        out["reason"] = "not_found"
    return jsonify(out)


@onboarding_bp.route("/ble/status", methods=["GET"])
def ble_status():
    """Everything the technician page shows about the plug."""
    out = ble_live_watt().get_json()
    st = _read_json(PLUG_STATUS_FILE)
    out["paired"] = bool(out["mac"])
    serial = str(st.get("serial") or "").split("_", 1)[0]
    out["serial"] = serial if out["connected"] and PLUG_NAME_REGEX.match(serial) else None
    out["fw_ver"] = st.get("fw_ver") if out["connected"] else None
    cal = _read_json(TV_CALIBRATION_FILE)
    out["calibrated"] = bool(out["paired"] and _norm_mac(cal.get("plug_mac")) == out["mac"])
    out["tv_on"] = plug_tv_state()
    return jsonify(out)


@onboarding_bp.route("/ble/unpair", methods=["POST"])
def ble_unpair():
    """Removes the plug from this meter. The service must be fully stopped first,
    otherwise it could save the old plug again while shutting down."""
    if _plug_updating(_read_json(PLUG_STATUS_FILE), time.time()):
        return jsonify({"success": False,
                        "error": "Smart Plug is updating. Try again in a few minutes."}), 409
    old_mac, tv_on = get_paired_mac(), plug_tv_state()
    try:
        r = subprocess.run(["sudo", "systemctl", "disable", "--now", PLUG_SERVICE],
                           capture_output=True, text=True, timeout=120)
        if r.returncode != 0:
            raise RuntimeError(r.stderr.strip())
        cfg = _read_json(METER_CONFIG_FILE)
        for k in ("ble_mac", "paired_mac_address", "paired_at"):
            cfg.pop(k, None)
        _write_atomic(METER_CONFIG_FILE, json.dumps(cfg, indent=4))
        for f in (PINNED_MAC_FILE, TV_CALIBRATION_FILE, PLUG_STATUS_FILE):
            if os.path.exists(f):
                os.remove(f)
    except Exception as e:
        print(f"[BLE-UNPAIR] Error: {e}")
        return jsonify({"success": False, "error": "Could not remove the Smart Plug"}), 500
    print("[BLE-UNPAIR] Smart Plug removed")
    if old_mac:
        _plug_event("plug_removed", mac=old_mac, tv_on=tv_on)
    return jsonify({"success": True})


@onboarding_bp.route("/ble/calibrate", methods=["POST"])
def ble_calibrate():
    """Saves ON/OFF thresholds; the service applies them within seconds, no restart."""
    data = request.get_json(force=True) or {}
    try:
        on_baseline = float(data["on_baseline"])
        off_baseline = float(data["off_baseline"])
    except (KeyError, TypeError, ValueError):
        return jsonify({"success": False, "error": "ON and OFF readings required"}), 400
    gap = on_baseline - off_baseline
    if not (off_baseline >= 0 and 3.0 <= gap < 10000):
        return jsonify({"success": False, "error": "ON and OFF readings are too close"}), 400

    plug_mac = get_paired_mac()
    if not plug_mac:
        return jsonify({"success": False, "error": "No Smart Plug paired"}), 400

    # Both thresholds always sit between the two measured loads
    off_threshold = off_baseline + min(3.0, gap / 3.0)
    on_threshold = (on_baseline + off_baseline) / 2.0

    quality = "good" if (on_baseline - off_baseline) >= 12.0 else "marginal"
    calibrated_at = int(time.time())

    cal = {
        "plug_mac": plug_mac,
        "on_threshold_low": round(on_threshold, 1),
        "off_threshold_high": round(off_threshold, 1),
        "ambiguous_seconds": 30,
        "confirm_seconds": 5,
        "quality": quality,
        "calibrated_at": calibrated_at,
        "on_max_w": on_baseline,
        "off_max_w": off_baseline
    }

    # 1. Save to persistent JSON config
    try:
        _write_atomic(TV_CALIBRATION_FILE, json.dumps(cal, indent=4))
        print(f"[CALIBRATE] Saved {TV_CALIBRATION_FILE}: ON={cal['on_threshold_low']}W, OFF={cal['off_threshold_high']}W")
    except Exception as e:
        print(f"[CALIBRATE] Error saving JSON: {e}")
        return jsonify({"success": False, "error": "Could not save the calibration"}), 500

    # 2. Insert into SQLite calibration table for daemon pickup
    if os.path.exists(TV_MONITOR_DB):
        try:
            with sqlite3.connect(TV_MONITOR_DB) as conn:
                conn.execute(
                    """
                    INSERT INTO calibration (
                        calibrated_at, plug_id, on_threshold_low, off_threshold_high,
                        ambiguous_seconds, confirm_seconds, quality, on_max_seen, off_min_seen
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        calibrated_at, plug_mac, cal["on_threshold_low"], cal["off_threshold_high"],
                        30, 5, quality, on_baseline, off_baseline
                    )
                )
                conn.commit()
            print(f"[CALIBRATE] Inserted calibration record into {TV_MONITOR_DB}")
        except Exception as e:
            print(f"[CALIBRATE] SQLite insert error: {e}")

    deactivate_wifi_tv()
    _plug_event("plug_calibrated", mac=plug_mac, on_w=on_baseline, off_w=off_baseline,
                on_above_w=cal["on_threshold_low"], off_below_w=cal["off_threshold_high"])
    return jsonify({"success": True, "calibration": cal})

@onboarding_bp.route("/ble/stop-monitor", methods=["POST"])
def ble_stop_monitor():
    """Kept for the UI, which calls it on leaving calibration. The service keeps running."""
    return jsonify({"success": True})