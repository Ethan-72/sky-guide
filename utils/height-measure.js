/**
 * 光遇身高测量核心模块
 * ------------------------------------------------------------------
 * 从 sky-height 项目移植，并改造为 uni-app 可用的纯函数模块。
 * 职责：
 *   1. 二维码原始数据解析（Base64url → LZ77 → UTF-8 → JSON）
 *   2. 身高计算（当前 / 最高 / 最矮）
 *   3. 穿搭槽位解析（10 槽位 + 染色颜色 + 中文名 + 图标）
 *   4. 历史记录的本地持久化（uni.setStorageSync，兼容 H5 / 小程序）
 *
 * 与页面完全解耦，不依赖任何 DOM / window，方便单测与多端复用。
 */

import { ITEMS_DB } from './sky-items.js';
import { NAMES_CN } from './sky-names-cn.js';
import { DYES_DB } from './sky-dyes.js';

/* ================= 常量 ================= */

export const OUTFIT_SLOTS = [
	'body', 'wing', 'hair', 'mask', 'neck', 'feet', 'horn', 'face', 'prop', 'hat'
];

export const SLOT_CN = {
	body: '裤子', wing: '斗篷', hair: '发型', mask: '面具',
	neck: '项链', feet: '鞋子', horn: '耳饰', face: '面饰',
	prop: '背饰', hat: '头饰'
};

export const LAST_RESULT_KEY = 'sky_height_last_result';
export const HISTORY_KEY = 'sky_height_history';
export const DARK_MODE_KEY = 'sky_dark_mode';

/** 物品图标 CDN 前缀（复用 sky-height 的图标库，避免本地塞 1300+ 图片） */
export const ICON_BASE = 'https://cdn.jsdelivr.net/gh/naxida521/sky-height@main/icons/';

/**
 * 统计上报接口基地址
 * ------------------------------------------------------------------
 * 本地 H5 预览（localhost / 127.0.0.1）默认连接本地统计服务 3001；
 * 线上环境默认关闭统计，部署服务器后可在此改成你的后端地址，例如
 *   return 'https://api.example.com';
 * 后端用 server/ 目录里的服务（默认端口 3001）。
 */
function resolveStatsApiBase() {
	// #ifdef H5
	try {
		const host = window.location.hostname;
		if (host === 'localhost' || host === '127.0.0.1') {
			return 'http://127.0.0.1:3001';
		}
	} catch (e) { /* ignore */ }
	// #endif
	return '';
}

export const STATS_API_BASE = resolveStatsApiBase();
/** 后台地址（供 README / 页面跳转提示使用） */
export const ADMIN_URL = STATS_API_BASE ? STATS_API_BASE + '/admin' : '';

/* ================= Base64url + LZ77 ================= */

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64url 字符串 → Uint8Array */
export function decodeBase64Url(str) {
	const len = str.length;
	const out = [];
	for (let i = 0; i < len; i += 4) {
		const q = [0, 0, 0, 0];
		let pad = 0;
		for (let j = 0; j < 4; j++) {
			if (i + j < len) q[j] = B64URL_ALPHABET.indexOf(str[i + j]);
			else pad++;
		}
		const b0 = (q[0] << 2 | q[1] >> 4) & 255;
		const b1 = ((q[1] & 15) << 4 | q[2] >> 2) & 255;
		const b2 = ((q[2] & 3) << 6 | q[3]) & 255;
		if (pad < 3) out.push(b0);
		if (pad < 2) out.push(b1);
		if (pad < 1) out.push(b2);
	}
	return new Uint8Array(out);
}

/** LZ77/LZ4 风格解压 → Uint8Array */
export function lz77Decompress(data) {
	const len = data.length;
	let pos = 0;
	const out = [];
	while (pos < len) {
		const token = data[pos];
		let literalLen = token >> 4 & 15;
		let matchLen = token & 15;
		pos++;
		if (literalLen === 15) {
			let ext = 0;
			for (;;) {
				const b = data[pos++];
				ext += b;
				if (b !== 255) break;
			}
			literalLen += ext;
		}
		for (let i = 0; i < literalLen; i++) out.push(data[pos++]);
		if (pos >= len) break;
		const matchOffset = data[pos] | data[pos + 1] << 8;
		pos += 2;
		matchLen += 4;
		if ((token & 15) === 15) {
			let ext = 0;
			for (;;) {
				const b = data[pos++];
				ext += b;
				if (b !== 255) break;
			}
			matchLen += ext;
		}
		let srcPos = out.length - matchOffset;
		for (let i = 0; i < matchLen; i++) out.push(out[srcPos++]);
	}
	return new Uint8Array(out);
}

/** UTF-8 解码（uni 多端兼容：TextDecoder 不可用时用解码库或手写回退） */
function decodeUtf8(bytes) {
	// #ifdef H5
	if (typeof TextDecoder !== 'undefined') {
		return new TextDecoder().decode(bytes);
	}
	// #endif
	// 回退：手写 UTF-8 解码
	let out = '';
	let i = 0;
	while (i < bytes.length) {
		const b = bytes[i++];
		if (b < 0x80) {
			out += String.fromCharCode(b);
		} else if (b >= 0xC0 && b < 0xE0) {
			out += String.fromCharCode(((b & 0x1F) << 6) | (bytes[i++] & 0x3F));
		} else if (b >= 0xE0 && b < 0xF0) {
			out += String.fromCharCode(((b & 0x0F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F));
		} else if (b >= 0xF0) {
			const cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3F) << 12) |
				((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
			const u = cp - 0x10000;
			out += String.fromCharCode(0xD800 + (u >> 10), 0xDC00 + (u & 0x3FF));
		}
	}
	return out;
}

/* ================= 身高计算 ================= */

/** 核心公式：当前 = 7.6 - 8.3 * scale - 3 * height */
export function calculateStats(height, scale) {
	const current = 7.6 - 8.3 * scale - 3 * height;
	if (current < -1 || current > 15) return { error: '数值超出范围' };
	return {
		current,
		tallest: 7.6 - 8.3 * scale - 3 * 2.0,   // 数值更小 = 更高
		shortest: 7.6 - 8.3 * scale - 3 * -2.0, // 数值更大 = 更矮
		scale,
		height
	};
}

/**
 * 解析二维码内容并计算身高
 * @param {string} rawData 二维码原文（URL 或原始数据）
 * @returns {{error?:string, current?:number, tallest?:number, shortest?:number, scale?:number, height?:number, parsedData?:object, decodedText?:string}}
 */
export function decodeAndCalculate(rawData) {
	try {
		if (!rawData || typeof rawData !== 'string') return { error: '解析失败：数据为空' };

		let dataStr = rawData;
		// 提取 o= 参数：支持 sky.thatg.co/o=XXX、majiangla.space/sky#o=XXX
		const oIndex = dataStr.indexOf('o=');
		if (oIndex >= 0) {
			dataStr = dataStr.slice(oIndex + 2);
			const ampIdx = dataStr.indexOf('&');
			const hashIdx = dataStr.indexOf('#');
			if (ampIdx >= 0) dataStr = dataStr.slice(0, ampIdx);
			if (hashIdx >= 0) dataStr = dataStr.slice(0, hashIdx);
		}
		dataStr = dataStr.trim();
		if (!dataStr) return { error: '解析失败：数据为空' };

		const compressed = decodeBase64Url(dataStr);
		let text = null;
		let data = null;

		// 方案 A：LZ77 解压 → UTF-8
		try {
			const decompressed = lz77Decompress(compressed);
			const t = decodeUtf8(decompressed);
			if (t.charAt(0) === '{' || t.charAt(0) === '[') text = t;
		} catch (e) { /* 尝试方案 B */ }

		// 方案 B：未压缩的 Base64url JSON
		if (!text) {
			try {
				const t = decodeUtf8(compressed);
				if (t.charAt(0) === '{' || t.charAt(0) === '[') text = t;
			} catch (e) { /* ignore */ }
		}

		if (!text) return { error: '解析失败：数据格式无法识别' };

		// 修复缩写格式中 h 键冲突（第一个 h 是发型，第二个 h 是身高）
		if (/"h"\s*:\s*[\[\{]/.test(text)) {
			text = text.replace(/"h"\s*:\s*([\[\{])/, '"hr": $1');
		}

		try {
			data = JSON.parse(text);
		} catch (e) {
			return { error: '解析失败：JSON 解析错误' };
		}

		const scale = typeof data.s === 'number' ? data.s : data.scale;
		const height = typeof data.h === 'number' ? data.h : data.height;
		if (typeof scale !== 'number' || typeof height !== 'number') {
			return { error: '数据中未找到身高字段 (h/s 或 height/scale)' };
		}

		const result = calculateStats(height, scale);
		result.decodedText = text;
		result.parsedData = data;
		return result;
	} catch (e) {
		return { error: '解析失败: ' + (e.message || '未知错误') };
	}
}

/* ================= 穿搭解析 ================= */

function hsvToRgb(h, s, v) {
	s /= 100; v /= 100;
	h = (h % 360 + 360) % 360;
	const c = v * s;
	const x = c * (1 - Math.abs(h / 60 % 2 - 1));
	const m = v - c;
	let r = 0, g = 0, b = 0;
	if (h < 60) { r = c; g = x; }
	else if (h < 120) { r = x; g = c; }
	else if (h < 180) { g = c; b = x; }
	else if (h < 240) { g = x; b = c; }
	else if (h < 300) { r = x; b = c; }
	else { r = c; b = x; }
	return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function parseDye(str) {
	if (!str) return null;
	const m = /\(([^,]*),([^)]*)\)/.exec(str);
	if (!m) return null;
	const p = m[1].trim();
	const s = m[2].trim();
	return (!p && !s) ? null : { p, s };
}

function colorNameToRgb(name) {
	const hsv = DYES_DB[name];
	if (!hsv) return null;
	const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
	return 'rgb(' + r + ',' + g + ',' + b + ')';
}

const SLOT_KEY_MAP = {
	b: 'body', w: 'wing', m: 'mask', n: 'neck',
	f: 'feet', ho: 'horn', fa: 'face', p: 'prop', ht: 'hat',
	ms: 'mask', mn: 'mask', hto: 'hat', hr: 'hair',
	hn: 'horn', fc: 'face',
	body: 'body', wing: 'wing', hair: 'hair', mask: 'mask',
	neck: 'neck', feet: 'feet', horn: 'horn', face: 'face',
	prop: 'prop', hat: 'hat'
};

/** 从 JSON 对象提取穿搭列表 */
export function extractOutfit(data) {
	const result = [];
	const foundSlots = new Set();
	if (!data || typeof data !== 'object') return result;

	for (const key in data) {
		if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
		if (key === 's' || key === 'scale' || key === 'h' || key === 'height') continue;

		const slotName = SLOT_KEY_MAP[key];
		if (!slotName || foundSlots.has(slotName)) continue;

		const item = data[key];
		if (!item || typeof item !== 'object') continue;
		foundSlots.add(slotName);

		let itemId = 0;
		let dyeStr = '-';
		if (Array.isArray(item) && item.length >= 1) {
			itemId = item[0] >>> 0;
			dyeStr = (item.length >= 5 && item[4]) ? item[4] : '-';
		} else {
			itemId = (item.id || 0) >>> 0;
			dyeStr = item.dye || '-';
		}

		const info = ITEMS_DB[itemId] || null;
		const dyes = [];
		const dye = parseDye(dyeStr);
		if (dye && dye.p && dye.p !== 'none') {
			const dyeKey = (dye.s && dye.s !== 'none') ? dye.p + '_' + dye.s : dye.p;
			const rgb = colorNameToRgb(dyeKey) || colorNameToRgb(dye.p) || '';
			if (rgb) dyes.push({ rgb, bg: rgb });
		}

		const iconId = info && info.i ? info.i : '';
		const enName = info ? info.n : '未知物品';
		const cnName = (iconId && NAMES_CN[iconId]) ? NAMES_CN[iconId] : '';
		result.push({
			cn: SLOT_CN[slotName] || slotName,
			slot: slotName,
			id: iconId,
			icon: iconId ? ICON_BASE + iconId + '.png' : '',
			iconFail: false,
			name: cnName || enName,
			nameEn: enName,
			nameCn: cnName,
			dyes
		});
	}
	return result;
}

/** 从对象或 JSON 字符串提取穿搭 */
export function tryExtractOutfit(input) {
	if (input && typeof input === 'object' && !Array.isArray(input)) return extractOutfit(input);
	if (typeof input === 'string') {
		try {
			const data = JSON.parse(input);
			if (data && typeof data === 'object') return extractOutfit(data);
		} catch (e) {
			try {
				const start = input.indexOf('{');
				const end = input.lastIndexOf('}');
				if (start >= 0 && end > start) {
					const data = JSON.parse(input.substring(start, end + 1));
					if (data && typeof data === 'object') return extractOutfit(data);
				}
			} catch (e2) { /* ignore */ }
		}
	}
	return [];
}

/**
 * 一次性解析：二维码原文 → 完整结果（含穿搭）
 * @returns {{ok:boolean, error?:string, result?:object}}
 */
export function measureFromRaw(rawData) {
	const calc = decodeAndCalculate(rawData);
	if (calc.error) return { ok: false, error: calc.error };

	let outfit = [];
	if (calc.parsedData) outfit = tryExtractOutfit(calc.parsedData);
	else if (calc.decodedText) outfit = tryExtractOutfit(calc.decodedText);

	return {
		ok: true,
		result: {
			scale: calc.scale,
			height: calc.height,
			cur: calc.current,
			hi: calc.tallest,
			lo: calc.shortest,
			outfit,
			decodedText: calc.decodedText
		}
	};
}

/* ================= 本地存储（多端） ================= */

function storageGet(key, fallback) {
	try {
		const v = uni.getStorageSync(key);
		if (v === '' || v === undefined || v === null) return fallback;
		return typeof v === 'string' ? JSON.parse(v) : v;
	} catch (e) {
		return fallback;
	}
}

function storageSet(key, value) {
	try { uni.setStorageSync(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
}

export function loadLastResult() {
	const data = storageGet(LAST_RESULT_KEY, null);
	if (data && typeof data.scale === 'number' && typeof data.height === 'number') return data;
	return null;
}

export function saveLastResult(result) {
	if (!result) return;
	const clean = Object.assign({}, result, {
		outfit: (result.outfit || []).map(n => {
			const o = Object.assign({}, n);
			delete o.iconFail;
			delete o.decodedText;
			return o;
		})
	});
	delete clean.decodedText;
	storageSet(LAST_RESULT_KEY, clean);
}

export function loadHistory() {
	const raw = storageGet(HISTORY_KEY, []);
	if (!Array.isArray(raw)) return [];
	if (raw.length && raw[0].records) {
		const flat = [];
		for (const entry of raw) {
			for (const rec of entry.records) {
				flat.push({
					id: rec.t + '',
					t: rec.t,
					scale: entry.scale,
					height: rec.height,
					hi: entry.hi,
					lo: entry.lo,
					cur: rec.cur
				});
			}
		}
		flat.sort((a, b) => b.cur - a.cur);
		storageSet(HISTORY_KEY, flat);
		return flat;
	}
	return raw;
}

export function saveHistoryRecord(scale, height, hi, lo, cur) {
	const list = loadHistory();
	list.push({ id: Date.now() + '', t: Date.now(), scale, height, hi, lo, cur });
	list.sort((a, b) => b.cur - a.cur);
	storageSet(HISTORY_KEY, list);
	return list;
}

export function deleteHistoryItem(index) {
	const list = loadHistory();
	list.splice(index, 1);
	storageSet(HISTORY_KEY, list);
	return list;
}

export function clearHistory() {
	try { uni.removeStorageSync(HISTORY_KEY); } catch (e) { /* ignore */ }
	return [];
}

/* ================= 统计上报（可选后端） ================= */

export function trackVisit(path) {
	// 后端未接入时静默失败，不影响主流程
	if (!STATS_API_BASE) return;
	try {
		uni.request({
			url: STATS_API_BASE + '/api/track',
			method: 'POST',
			header: { 'Content-Type': 'application/json' },
			data: { path: path || '/' },
			fail: () => {}
		});
	} catch (e) { /* ignore */ }
}

export function trackScan(scale, height, cur, hi, lo) {
	if (!STATS_API_BASE) return;
	try {
		uni.request({
			url: STATS_API_BASE + '/api/track/scan',
			method: 'POST',
			header: { 'Content-Type': 'application/json' },
			data: { scale, height, cur, hi, lo },
			fail: () => {}
		});
	} catch (e) { /* ignore */ }
}

/* ================= 展示辅助 ================= */

export function formatNum(n, decimals) {
	if (typeof n !== 'number') return '--';
	return n.toFixed(decimals == null ? 2 : decimals);
}

export function formatTime(ts) {
	const d = new Date(ts);
	const p = (x) => String(x).padStart(2, '0');
	return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/** 身高标签（数值越小 = 越高） */
export function heightTag(cur) {
	if (cur < 2) return '极高型';
	if (cur < 4) return '高个型';
	if (cur < 6) return '偏高型';
	if (cur < 8) return '标准型';
	if (cur < 10) return '偏矮型';
	if (cur < 12) return '矮人型';
	return '极矮型';
}
