"""
5etools GitHub Release Checker & Compendium Updater (Hardened)
Checks https://github.com/5etools-mirror-3/5etools-src/releases/latest,
strictly allowlists GitHub HTTPS download hosts/redirects, enforces zip-size and
decompression-bomb caps, compiles only the required data/*.json files into
compendium_cache.json, and writes cache + metadata atomically.
"""

from __future__ import annotations

import datetime
import json
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

GITHUB_LATEST_API = "https://api.github.com/repos/5etools-mirror-3/5etools-src/releases/latest"
USER_AGENT = "EstarianFoundrySheet/1.3"

ALLOWED_DOWNLOAD_HOSTS = frozenset({
    "api.github.com",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "codeload.github.com",
})

MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024      # 150 MB max release zip
MAX_ZIP_MEMBER_BYTES = 25 * 1024 * 1024     # 25 MB max single JSON entry
MAX_ZIP_TOTAL_BYTES = 120 * 1024 * 1024     # 120 MB max cumulative decompressed JSON

CORE_SOURCES = {
    "XPHB", "XDMG", "XMM", "EFA", "FRHoF", "LOR",
    "PHB", "DMG", "XGE", "TCE", "ERLW", "FTD", "MPMM",
    "SCC", "AAG", "BMT", "SCAG", "EGW", "GGR", "VRGR",
    "WBtW", "SatO", "DSotDQ", "BGG", "AI", "IDRotF", "TDCSR",
}
EDITION_2024_SOURCES = {"XPHB", "XDMG", "XMM", "EFA", "FRHoF", "LOR"}
CORE_CLASS_FILES = {
    "class-artificer.json", "class-barbarian.json", "class-bard.json",
    "class-cleric.json", "class-druid.json", "class-fighter.json",
    "class-monk.json", "class-paladin.json", "class-ranger.json",
    "class-rogue.json", "class-sorcerer.json", "class-warlock.json",
    "class-wizard.json",
}
SCHOOL_MAP = {
    "A": "Abjuration", "C": "Conjuration", "D": "Divination", "E": "Enchantment",
    "V": "Evocation", "I": "Illusion", "N": "Necromancy", "T": "Transmutation",
}
DMG_TYPE_MAP = {
    "A": "Acid", "B": "Bludgeoning", "C": "Cold", "F": "Fire", "O": "Force",
    "L": "Lightning", "N": "Necrotic", "P": "Piercing", "I": "Poison",
    "Y": "Psychic", "R": "Radiant", "S": "Slashing", "T": "Thunder",
}
PROP_MAP = {
    "A": "Ammunition", "AF": "Ammunition (Futuristic)", "BF": "Burst Fire",
    "F": "Finesse", "H": "Heavy", "L": "Light", "LD": "Loading", "R": "Reach",
    "RLD": "Reload", "S": "Special", "T": "Thrown", "2H": "Two-Handed",
    "V": "Versatile", "Vst": "Vestige",
}
ITEM_TYPE_MAP = {
    "M": "weapon", "R": "weapon", "A": "consumable", "AF": "consumable",
    "LA": "equipment", "MA": "equipment", "HA": "equipment", "S": "equipment",
    "P": "consumable", "SC": "consumable", "FD": "consumable",
    "AT": "tool", "T": "tool", "INS": "tool", "GS": "tool",
    "G": "loot", "SCF": "equipment", "WD": "equipment", "RD": "equipment",
    "RG": "equipment", "W": "equipment", "$": "loot", "EXP": "consumable",
    "TG": "loot", "MNT": "loot", "TAH": "loot", "VEH": "loot", "SHP": "loot", "AIR": "loot",
}
OPT_TYPE_MAP = {
    "AI": "Artificer Plan / Infusion",
    "EI": "Eldritch Invocation",
    "MM": "Metamagic",
    "MV": "Maneuver",
    "MV:B": "Battle Master Maneuver",
    "FS:F": "Fighting Style",
    "FS:P": "Fighting Style",
    "FS:R": "Fighting Style",
    "FS:B": "Fighting Style",
    "RN": "Rune",
    "PB": "Pact Boon",
    "AS": "Arcane Shot",
    "ED": "Elemental Discipline",
    "OTH": "Optional Feature",
}

TAG_RE = re.compile(r"\{@([a-zA-Z0-9]+)(?:\s+([^{}]*))?\}")
DICE_RE = re.compile(r"\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b")


def validate_github_url(url: str) -> str:
    """Strictly allow only HTTPS URLs pointing to official GitHub release hosts."""
    parsed = urllib.parse.urlparse(url or "")
    if parsed.scheme != "https":
        raise ValueError(f"Blocked non-HTTPS URL scheme: {parsed.scheme!r}")
    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_DOWNLOAD_HOSTS:
        raise ValueError(f"Blocked untrusted download host: {host!r}")
    if parsed.username or parsed.password:
        raise ValueError("Blocked URL containing credentials")
    if host == "github.com" and not parsed.path.startswith("/5etools-mirror-3/5etools-src/"):
        raise ValueError(f"Blocked non-5etools GitHub path: {parsed.path!r}")
    if host == "api.github.com" and not parsed.path.startswith("/repos/5etools-mirror-3/5etools-src/"):
        raise ValueError(f"Blocked non-5etools GitHub API path: {parsed.path!r}")
    return url


class _StrictGitHubRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        resolved = urllib.parse.urljoin(req.full_url, newurl)
        validate_github_url(resolved)
        return super().redirect_request(req, fp, code, msg, headers, resolved)


_GITHUB_OPENER = urllib.request.build_opener(_StrictGitHubRedirectHandler())


def _safe_github_urlopen(url: str, headers: dict[str, str], timeout: int):
    validate_github_url(url)
    req = urllib.request.Request(url, headers=headers)
    return _GITHUB_OPENER.open(req, timeout=timeout)


def clean_5e_text(val: object) -> str:
    if val is None:
        return ""
    s = str(val)
    s = re.sub(r"\{=baseName(?:/[a-z])?\}", "weapon", s, flags=re.I)
    s = re.sub(r"\{=dmgType\}", "weapon", s, flags=re.I)
    s = re.sub(r"\{=[a-zA-Z0-9_/]+\}", "item", s)

    def repl(m: re.Match[str]) -> str:
        t = m.group(1).lower()
        body = m.group(2) or ""
        parts = [p.strip() for p in body.split("|")]
        if t == "h":
            return "Hit: "
        if t == "m":
            return "Miss: "
        if t == "acttrigger":
            return "Trigger: "
        if t == "actresponse":
            return "Response: "
        if t in ("atk", "atkr"):
            codes = re.sub(r"\s+", "", body).split(",")
            lbls = []
            for c in codes:
                if c in ("mw", "m"):
                    lbls.append("Melee Attack")
                elif c in ("rw", "r"):
                    lbls.append("Ranged Attack")
                elif c == "ms":
                    lbls.append("Melee Spell Attack")
                elif c == "rs":
                    lbls.append("Ranged Spell Attack")
                else:
                    lbls.append(c.upper())
            return f"{' or '.join(lbls)}: "
        if t == "hit":
            p0 = parts[0]
            return f"{'' if p0.startswith(('+', '-')) else '+'}{p0}"
        if t == "hityourspellattack":
            return parts[0] or "your spell attack modifier"
        if t == "dc":
            return f"DC {parts[0]}"
        if t == "dcyourspellsave":
            return "your Spell Save DC"
        if t == "recharge":
            return f"(Recharge {parts[0]}–6)" if parts[0] else "(Recharge 6)"
        if t == "chance":
            return f"{parts[0]}%"
        if t in ("dice", "damage", "d20"):
            return parts[1] if len(parts) > 1 and parts[1] else parts[0]
        if t in ("scaledice", "scaledamage"):
            return parts[2] if len(parts) > 2 and parts[2] else parts[0]
        if t == "filter":
            return parts[0]
        if t in ("i", "b", "u", "s", "note", "footnote", "highlight"):
            return parts[0]
        if len(parts) > 2 and parts[2]:
            return parts[2]
        return parts[0]

    for _ in range(8):
        nxt = TAG_RE.sub(repl, s)
        if nxt == s:
            break
        s = nxt
    s = re.sub(r"\s+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def flatten_entries(entries: object) -> str:
    if not entries:
        return ""
    if isinstance(entries, str):
        return clean_5e_text(entries)
    if not isinstance(entries, list):
        entries = [entries]
    out: list[str] = []
    for e in entries:
        if isinstance(e, str):
            out.append(clean_5e_text(e))
        elif isinstance(e, dict):
            et = e.get("type")
            if et == "list" and isinstance(e.get("items"), list):
                for it in e["items"]:
                    if isinstance(it, str):
                        out.append(f"• {clean_5e_text(it)}")
                    elif isinstance(it, dict):
                        head = f"{clean_5e_text(it['name'])}: " if it.get("name") else ""
                        body = clean_5e_text(it["entry"]) if it.get("entry") else flatten_entries(it.get("entries"))
                        out.append(f"• {head}{body}")
            elif et == "table" and isinstance(e.get("rows"), list):
                cap = f"{clean_5e_text(e['caption'])}:\n" if e.get("caption") else ""
                hdrs = " | ".join(clean_5e_text(c) for c in e.get("colLabels", [])) if isinstance(e.get("colLabels"), list) else ""
                rows = []
                for r in e["rows"]:
                    cells = r if isinstance(r, list) else (r.get("row", []) if isinstance(r, dict) else [])
                    rows.append(" | ".join(clean_5e_text(c.get("entry") if isinstance(c, dict) else c) for c in cells))
                out.append(f"{cap}{hdrs + chr(10) if hdrs else ''}{chr(10).join(rows)}")
            elif et == "quote":
                body = flatten_entries(e.get("entries"))
                by = f" — {clean_5e_text(e['by'])}" if e.get("by") else ""
                out.append(f'"{body}"{by}')
            else:
                head = f"{clean_5e_text(e['name'])}. " if e.get("name") else ""
                body = flatten_entries(e.get("entries")) if e.get("entries") else clean_5e_text(e.get("entry", ""))
                txt = f"{head}{body}".strip()
                if txt:
                    out.append(txt)
    return "\n\n".join(x for x in out if x)


def slug_id(prefix: str, *parts: object) -> str:
    raw = "_".join(str(p) for p in parts)
    return f"{prefix}_{re.sub(r'[^a-z0-9]+', '_', raw.lower()).strip('_')}"


def _read_zip_json_safe(zf: zipfile.ZipFile, member: str, budget: list[int]) -> dict:
    info = zf.getinfo(member)
    if info.file_size > MAX_ZIP_MEMBER_BYTES:
        raise ValueError(f"Zip entry {member} exceeds max allowed size ({info.file_size} bytes)")
    with zf.open(member) as f:
        data = f.read(MAX_ZIP_MEMBER_BYTES + 1)
    if len(data) > MAX_ZIP_MEMBER_BYTES:
        raise ValueError(f"Zip entry {member} exceeded decompressed safety cap")
    budget[0] += len(data)
    if budget[0] > MAX_ZIP_TOTAL_BYTES:
        raise ValueError("Total decompressed JSON size exceeded safety cap (possible zip bomb)")
    return json.loads(data.decode("utf-8"))


def compile_compendium_from_zip(zip_path: Path, tag_name: str, progress_cb=None) -> dict:
    def report(pct: int, msg: str) -> None:
        if progress_cb:
            progress_cb(pct, msg)

    budget = [0]
    with zipfile.ZipFile(zip_path, "r") as zf:
        names = zf.namelist()
        data_files: dict[str, str] = {}
        for n in names:
            norm = n.replace("\\", "/")
            if ".." in norm.split("/"):
                continue
            if "/data/" in norm:
                rel = norm.split("/data/", 1)[1]
            elif norm.startswith("data/"):
                rel = norm[5:]
            else:
                continue
            if rel.endswith(".json"):
                data_files[rel] = n

        report(82, "Compiling spells & class lists...")
        lookup = {}
        if "generated/gendata-spell-source-lookup.json" in data_files:
            lookup = _read_zip_json_safe(zf, data_files["generated/gendata-spell-source-lookup.json"], budget)

        spells = []
        for rel, member in sorted(data_files.items()):
            if not (rel.startswith("spells/spells-") and rel.endswith(".json")):
                continue
            d = _read_zip_json_safe(zf, member, budget)
            for sp in d.get("spell", []):
                src = sp.get("source", "")
                if src not in CORE_SOURCES:
                    continue
                t0 = (sp.get("time") or [{}])[0]
                u_map = {"action": "Action", "bonus": "Bonus Action", "reaction": "Reaction", "minute": "Minute", "hour": "Hour", "special": "Special"}
                unit = u_map.get(t0.get("unit", "action"), t0.get("unit", "Action"))
                num = t0.get("number", 1)
                casting_time = "Special" if unit == "Special" else f"{num} {unit}{'s' if num > 1 and not unit.endswith('s') else ''}"

                rng = sp.get("range") or {}
                dist = rng.get("distance") or {}
                if rng.get("type") == "special":
                    range_txt = "Special"
                elif rng.get("type") == "point":
                    dt = dist.get("type", "self")
                    if dt in ("self", "touch", "sight", "unlimited"):
                        range_txt = dt.capitalize()
                    else:
                        range_txt = f"{dist.get('amount', '')} {'ft.' if dt == 'feet' else dt.capitalize()}".strip()
                else:
                    shape = str(rng.get("type", "Self")).capitalize()
                    dt = dist.get("type", "feet")
                    range_txt = f"Self ({dist.get('amount', '')} {'ft.' if dt == 'feet' else dt} {shape})".replace("  ", " ")

                d0 = (sp.get("duration") or [{}])[0]
                conc = bool(d0.get("concentration"))
                dt = d0.get("type", "instant")
                if dt == "instant":
                    dur_txt = "Instantaneous"
                elif dt == "permanent":
                    dur_txt = "Until dispelled"
                elif dt == "timed" and d0.get("duration"):
                    dn = d0["duration"].get("amount", 1)
                    du = d0["duration"].get("type", "minute")
                    dur_txt = f"{'Conc., up to ' if conc else ''}{dn} {du}{'s' if dn > 1 else ''}"
                else:
                    dur_txt = "Special"

                comp = sp.get("components") or {}
                c_parts = [c for c, k in (("V", "v"), ("S", "s"), ("M", "m")) if comp.get(k)]
                m_val = comp.get("m")
                mat = clean_5e_text(m_val if isinstance(m_val, str) else (m_val.get("text", "") if isinstance(m_val, dict) else ""))

                body = flatten_entries(sp.get("entries"))
                higher = f"\n\n{flatten_entries(sp.get('entriesHigherLevel'))}" if sp.get("entriesHigherLevel") else ""
                full_desc = f"{body}{higher}".strip()
                saves = [str(x)[:3].upper() for x in (sp.get("savingThrow") or [])]
                sp_atk = sp.get("spellAttack") or []
                dmg_types = sp.get("damageInflict") or []
                dice_m = DICE_RE.search(body)

                classes = set()
                lu_entry = lookup.get(src.lower(), {}).get(str(sp.get("name", "")).lower(), {})
                for cls_src, cls_obj in (lu_entry.get("class") or {}).items():
                    if cls_src in CORE_SOURCES and isinstance(cls_obj, dict):
                        classes.update(cls_obj.keys())

                spells.append({
                    "id": slug_id("sp", sp["name"], src),
                    "name": sp["name"],
                    "source": src,
                    "ed": "2024" if src in EDITION_2024_SOURCES else "2014",
                    "level": sp.get("level", 0),
                    "school": SCHOOL_MAP.get(sp.get("school", ""), sp.get("school", "Evocation")),
                    "castingTime": casting_time,
                    "range": range_txt,
                    "components": ", ".join(c_parts),
                    "material": mat,
                    "duration": dur_txt,
                    "concentration": conc,
                    "ritual": bool((sp.get("meta") or {}).get("ritual")),
                    "classes": sorted(classes),
                    "attackType": ("msak" if "M" in sp_atk else "rsak") if sp_atk else ("save" if saves else "util"),
                    "saveAbility": saves[0] if saves else "",
                    "damageFormula": re.sub(r"\s+", "", dice_m.group(1)) if dice_m else "",
                    "damageType": str(dmg_types[0]).capitalize() if dmg_types else "",
                    "description": full_desc,
                })
        spells.sort(key=lambda x: (x["level"], x["name"], 0 if x["ed"] == "2024" else 1))

        report(87, "Compiling items, magic items & variants...")
        items_raw = _read_zip_json_safe(zf, data_files["items.json"], budget).get("item", []) if "items.json" in data_files else []
        base_raw = _read_zip_json_safe(zf, data_files["items-base.json"], budget).get("baseitem", []) if "items-base.json" in data_files else []
        mv_raw = _read_zip_json_safe(zf, data_files["magicvariants.json"], budget).get("magicvariant", []) if "magicvariants.json" in data_files else []

        def convert_item(it: dict, is_mv: bool = False) -> dict | None:
            inh = it.get("inherits", {}) if is_mv else {}
            src = (inh.get("source") if is_mv else it.get("source")) or it.get("source", "")
            if src not in CORE_SOURCES:
                return None
            merged = {**inh, "name": re.sub(r"\s*\(\*\)\s*$", "", it.get("name", "")), "source": src} if is_mv else it
            raw_t = str(merged.get("type", "")).split("|")[0]
            if merged.get("containerCapacity") or re.search(r"bag of holding|backpack|pouch|chest|sack|quiver|haversack|portable hole", merged.get("name", ""), re.I):
                itype = "container"
            elif raw_t in ITEM_TYPE_MAP:
                itype = ITEM_TYPE_MAP[raw_t]
            elif merged.get("weapon") or merged.get("dmg1"):
                itype = "weapon"
            elif merged.get("armor") or merged.get("ac") or merged.get("wondrous"):
                itype = "equipment"
            else:
                itype = "loot"

            props = [PROP_MAP.get(str(p).split("|")[0], str(p).split("|")[0]) for p in (merged.get("property") or []) if isinstance(p, str)]
            mastery = [str(m).split("|")[0] for m in (merged.get("mastery") or []) if isinstance(m, str)]
            dmg_type = DMG_TYPE_MAP.get(merged.get("dmgType", ""), "")
            desc = flatten_entries(merged.get("entries") or it.get("entries"))

            armor = None
            if raw_t in ("LA", "MA", "HA", "S") or merged.get("ac") or merged.get("bonusAc"):
                b_str = re.sub(r"[^-\d]", "", str(merged.get("bonusAc", "")))
                bonus_ac = int(b_str) if b_str else 0
                is_sh = raw_t == "S" or bool(re.search(r"shield", merged.get("name", ""), re.I))
                armor = {
                    "kind": "shield" if is_sh else ("light" if raw_t == "LA" else ("medium" if raw_t == "MA" else ("heavy" if raw_t == "HA" else "bonus"))),
                    "base": merged.get("ac") or (2 if is_sh else 0),
                    "dexCap": 2 if raw_t == "MA" else (0 if raw_t == "HA" else None),
                    "bonus": bonus_ac,
                    "stealthDisadvantage": bool(merged.get("stealth")),
                }

            bw_str = re.sub(r"[^-\d]", "", str(merged.get("bonusWeapon", "")))
            bonus_wpn = int(bw_str) if bw_str else 0
            req_attune = bool(merged.get("reqAttune"))
            attune_note = clean_5e_text(merged["reqAttune"]) if isinstance(merged.get("reqAttune"), str) else ""
            rarity = str(merged.get("rarity", "none")).lower()
            if rarity in ("none", "unknown", "unknown (magic)"):
                rarity = "common"

            out_it = {
                "id": slug_id("it", merged["name"], src),
                "name": merged["name"],
                "source": src,
                "ed": "2024" if src in EDITION_2024_SOURCES else "2014",
                "type": itype,
                "rarity": rarity,
                "isMagic": bool(merged.get("wondrous") or (str(merged.get("rarity", "none")).lower() not in ("none", "unknown")) or is_mv or bonus_wpn or merged.get("bonusAc") or req_attune),
                "weight": merged.get("weight", 0) if isinstance(merged.get("weight"), (int, float)) else 0,
                "valueGp": round(merged["value"] / 100, 2) if isinstance(merged.get("value"), (int, float)) else 0,
                "reqAttune": req_attune,
                "attuneNote": attune_note,
                "damage": merged.get("dmg1", ""),
                "versatileDamage": merged.get("dmg2", ""),
                "damageType": dmg_type,
                "range": merged.get("range", ""),
                "bonusWeapon": bonus_wpn,
                "properties": props,
                "mastery": mastery,
                "charges": merged.get("charges", 0) if isinstance(merged.get("charges"), int) else 0,
                "description": desc or (f"{merged.get('dmg1')} {dmg_type} weapon. {', '.join(props)}" if itype == "weapon" and merged.get("dmg1") else ""),
            }
            if armor is not None:
                out_it["armor"] = armor
            return out_it

        items = []
        seen_items: set[str] = set()
        for src_list, is_mv in ((base_raw, False), (items_raw, False), (mv_raw, True)):
            for raw_it in src_list:
                obj = convert_item(raw_it, is_mv)
                if not obj:
                    continue
                k = f"{obj['name'].lower()}|{obj['source']}"
                if k in seen_items:
                    continue
                seen_items.add(k)
                items.append(obj)
        items.sort(key=lambda x: (x["name"], 0 if x["ed"] == "2024" else 1))

        report(92, "Compiling feats, optional features, species, backgrounds & classes...")
        cat_map = {"O": "Origin", "G": "General", "FS": "Fighting Style", "FS:P": "Fighting Style", "FS:R": "Fighting Style", "EB": "Epic Boon"}
        feats_raw = _read_zip_json_safe(zf, data_files["feats.json"], budget).get("feat", []) if "feats.json" in data_files else []
        feats = [
            {
                "id": slug_id("ft", f["name"], f["source"]),
                "name": f["name"],
                "source": f["source"],
                "ed": "2024" if f["source"] in EDITION_2024_SOURCES else "2014",
                "category": cat_map.get(f.get("category", ""), "Feat"),
                "description": flatten_entries(f.get("entries")),
            }
            for f in feats_raw
            if f.get("source") in CORE_SOURCES
        ]
        feats.sort(key=lambda x: (x["name"], 0 if x["ed"] == "2024" else 1))

        opt_raw = _read_zip_json_safe(zf, data_files["optionalfeatures.json"], budget).get("optionalfeature", []) if "optionalfeatures.json" in data_files else []
        opt_features = [
            {
                "id": slug_id("op", o["name"], o["source"]),
                "name": o["name"],
                "source": o["source"],
                "ed": "2024" if o["source"] in EDITION_2024_SOURCES else "2014",
                "featureTypes": [OPT_TYPE_MAP.get(c, c) for c in (o.get("featureType") or [])],
                "description": flatten_entries(o.get("entries")),
            }
            for o in opt_raw
            if o.get("source") in CORE_SOURCES
        ]
        opt_features.sort(key=lambda x: (x["name"], 0 if x["ed"] == "2024" else 1))

        class_features = []
        seen_cf: set[str] = set()
        for rel, member in sorted(data_files.items()):
            if not rel.startswith("class/"):
                continue
            fname = rel.split("/", 1)[1]
            if fname not in CORE_CLASS_FILES:
                continue
            cd = _read_zip_json_safe(zf, member, budget)
            for cf in cd.get("classFeature", []):
                if cf.get("source") not in CORE_SOURCES:
                    continue
                cid = slug_id("cf", cf.get("className"), cf.get("level", 1), cf.get("name"), cf.get("source"))
                desc = flatten_entries(cf.get("entries"))
                if not desc or cid in seen_cf:
                    continue
                seen_cf.add(cid)
                class_features.append({
                    "id": cid,
                    "name": cf["name"],
                    "className": cf.get("className", ""),
                    "subclassName": "",
                    "level": cf.get("level", 1),
                    "source": cf["source"],
                    "ed": "2024" if cf["source"] in EDITION_2024_SOURCES else "2014",
                    "description": desc,
                })
            for scf in cd.get("subclassFeature", []):
                if scf.get("source") not in CORE_SOURCES:
                    continue
                cid = slug_id("scf", scf.get("className"), scf.get("subclassShortName"), scf.get("level", 3), scf.get("name"), scf.get("source"))
                desc = flatten_entries(scf.get("entries"))
                if not desc or cid in seen_cf:
                    continue
                seen_cf.add(cid)
                class_features.append({
                    "id": cid,
                    "name": scf["name"],
                    "className": scf.get("className", ""),
                    "subclassName": scf.get("subclassShortName", ""),
                    "level": scf.get("level", 3),
                    "source": scf["source"],
                    "ed": "2024" if scf["source"] in EDITION_2024_SOURCES else "2014",
                    "description": desc,
                })
        class_features.sort(key=lambda x: (x["className"], x["level"], x["name"]))

        races_raw = _read_zip_json_safe(zf, data_files["races.json"], budget).get("race", []) if "races.json" in data_files else []
        species = [
            {
                "id": slug_id("sp_race", r["name"], r["source"]),
                "name": r["name"],
                "source": r["source"],
                "ed": "2024" if r["source"] in EDITION_2024_SOURCES else "2014",
                "size": "/".join(r["size"]) if isinstance(r.get("size"), list) else "M",
                "speed": r["speed"] if isinstance(r.get("speed"), int) else (r.get("speed", {}).get("walk", 30) if isinstance(r.get("speed"), dict) else 30),
                "darkvision": r.get("darkvision", 0),
                "description": flatten_entries(r.get("entries")),
            }
            for r in races_raw
            if r.get("source") in CORE_SOURCES
        ]
        species.sort(key=lambda x: (x["name"], 0 if x["ed"] == "2024" else 1))

        bgs_raw = _read_zip_json_safe(zf, data_files["backgrounds.json"], budget).get("background", []) if "backgrounds.json" in data_files else []
        backgrounds = [
            {
                "id": slug_id("bg", b["name"], b["source"]),
                "name": b["name"],
                "source": b["source"],
                "ed": "2024" if b["source"] in EDITION_2024_SOURCES else "2014",
                "description": flatten_entries(b.get("entries")),
            }
            for b in bgs_raw
            if b.get("source") in CORE_SOURCES
        ]
        backgrounds.sort(key=lambda x: (x["name"], 0 if x["ed"] == "2024" else 1))

        return {
            "meta": {
                "builtAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "source": f"5etools-src {tag_name}",
                "version": tag_name,
            },
            "spells": spells,
            "items": items,
            "feats": feats,
            "optionalFeatures": opt_features,
            "classFeatures": class_features,
            "species": species,
            "backgrounds": backgrounds,
        }


class CompendiumUpdater:
    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.cache_file = data_dir / "compendium_cache.json"
        self.meta_file = data_dir / "compendium_meta.json"
        self._lock = threading.Lock()
        self.status: dict = {
            "state": "idle",
            "percent": 0,
            "message": "",
            "version": "",
            "counts": {},
            "error": "",
        }

    def get_installed_meta(self) -> dict:
        if self.meta_file.exists():
            try:
                return json.loads(self.meta_file.read_text(encoding="utf-8"))
            except Exception:
                pass
        return {"version": "Bundled (Local Plutonium)", "updatedAt": "", "counts": {}}

    def check_latest_release(self) -> dict:
        installed = self.get_installed_meta()
        try:
            with _safe_github_urlopen(
                GITHUB_LATEST_API,
                headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"},
                timeout=15,
            ) as resp:
                rel = json.loads(resp.read(2 * 1024 * 1024).decode("utf-8"))
        except Exception as exc:
            return {"ok": False, "error": str(exc), "installedVersion": installed.get("version", "Bundled")}

        tag = str(rel.get("tag_name") or rel.get("name") or "")[:40]
        assets = rel.get("assets") or []
        zip_asset = next((a for a in assets if str(a.get("name", "")).lower().endswith(".zip")), None)
        download_url = str(zip_asset["browser_download_url"] if zip_asset else rel.get("zipball_url", ""))
        validate_github_url(download_url)

        asset_name = str(zip_asset["name"] if zip_asset else f"5etools-{tag}.zip")
        asset_size_mb = round((zip_asset.get("size", 0) / (1024 * 1024)), 2) if zip_asset else 0
        installed_ver = installed.get("version", "Bundled")

        return {
            "ok": True,
            "installedVersion": installed_ver,
            "latestVersion": tag,
            "publishedAt": rel.get("published_at", ""),
            "releaseUrl": rel.get("html_url", "https://github.com/5etools-mirror-3/5etools-src/releases"),
            "assetName": asset_name,
            "assetSizeMb": asset_size_mb,
            "updateAvailable": bool(tag and installed_ver != tag),
        }

    def start_update(self) -> dict:
        """Always resolves the official GitHub release URL server-side (never accepts client URLs)."""
        with self._lock:
            if self.status["state"] in ("downloading", "compiling"):
                return dict(self.status)

        try:
            with _safe_github_urlopen(
                GITHUB_LATEST_API,
                headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"},
                timeout=15,
            ) as resp:
                rel = json.loads(resp.read(2 * 1024 * 1024).decode("utf-8"))
            tag_name = str(rel.get("tag_name") or rel.get("name") or "latest")[:40]
            assets = rel.get("assets") or []
            zip_asset = next((a for a in assets if str(a.get("name", "")).lower().endswith(".zip")), None)
            download_url = str(zip_asset["browser_download_url"] if zip_asset else rel.get("zipball_url", ""))
            validate_github_url(download_url)
        except Exception as exc:
            err_state = {"state": "error", "percent": 0, "message": f"Release lookup failed: {exc}", "version": "", "counts": {}, "error": str(exc)}
            self._set_status(**err_state)
            return err_state

        with self._lock:
            self.status = {
                "state": "downloading",
                "percent": 1,
                "message": f"Starting download of 5etools {tag_name}...",
                "version": tag_name,
                "counts": {},
                "error": "",
            }

        t = threading.Thread(
            target=self._run_update,
            args=(download_url, tag_name),
            daemon=True,
        )
        t.start()
        return self.get_status()

    def get_status(self) -> dict:
        with self._lock:
            return dict(self.status)

    def _set_status(self, **kwargs) -> None:
        with self._lock:
            self.status.update(kwargs)

    def _run_update(self, download_url: str, tag_name: str) -> None:
        tmp_zip = self.data_dir / ".tmp_5etools_release.zip"
        try:
            with _safe_github_urlopen(download_url, headers={"User-Agent": USER_AGENT}, timeout=60) as resp:
                total = int(resp.headers.get("Content-Length", "0") or 0)
                if total > MAX_DOWNLOAD_BYTES:
                    raise ValueError(f"Release zip too large ({total} bytes > {MAX_DOWNLOAD_BYTES} limit)")
                downloaded = 0
                with tmp_zip.open("wb") as out:
                    while True:
                        chunk = resp.read(256 * 1024)
                        if not chunk:
                            break
                        downloaded += len(chunk)
                        if downloaded > MAX_DOWNLOAD_BYTES:
                            raise ValueError("Download exceeded 150 MB safety limit")
                        out.write(chunk)
                        if total > 0:
                            pct = min(80, max(1, int((downloaded / total) * 80)))
                            msg = f"Downloading 5etools {tag_name} ({downloaded / 1048576:.1f} / {total / 1048576:.1f} MB)..."
                        else:
                            pct = 40
                            msg = f"Downloading 5etools {tag_name} ({downloaded / 1048576:.1f} MB)..."
                        self._set_status(state="downloading", percent=pct, message=msg)

            self._set_status(state="compiling", percent=81, message="Extracting & compiling 5etools data...")
            compendium = compile_compendium_from_zip(
                tmp_zip,
                tag_name,
                progress_cb=lambda p, m: self._set_status(state="compiling", percent=p, message=m),
            )

            self._set_status(state="compiling", percent=97, message="Saving updated offline compendium cache...")
            tmp_cache = self.cache_file.with_suffix(".tmp")
            tmp_cache.write_text(json.dumps(compendium, ensure_ascii=False), encoding="utf-8")
            tmp_cache.replace(self.cache_file)

            counts = {
                "spells": len(compendium["spells"]),
                "items": len(compendium["items"]),
                "feats": len(compendium["feats"]),
                "optionalFeatures": len(compendium["optionalFeatures"]),
                "classFeatures": len(compendium["classFeatures"]),
                "species": len(compendium["species"]),
                "backgrounds": len(compendium["backgrounds"]),
            }
            meta = {
                "version": tag_name,
                "updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "counts": counts,
            }
            tmp_meta = self.meta_file.with_suffix(".tmp")
            tmp_meta.write_text(json.dumps(meta, indent=2), encoding="utf-8")
            tmp_meta.replace(self.meta_file)

            total_entries = sum(counts.values())
            self._set_status(
                state="done",
                percent=100,
                message=f"Updated to 5etools {tag_name} ({total_entries:,} entries loaded!)",
                version=tag_name,
                counts=counts,
                error="",
            )
        except Exception as exc:
            self._set_status(state="error", message=f"Update failed: {exc}", error=str(exc))
        finally:
            tmp_zip.unlink(missing_ok=True)
