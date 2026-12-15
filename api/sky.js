/**
 * 光遇数据接口层
 * ------------------------------------------------------------------
 * 所有 uni.request 集中在这里，页面只处理业务状态。
 *  · 密钥不再写死：由构建时注入的 VITE_API_KEY 提供（见 .env.example、scripts/build-pages.js）
 *  · 内置串行队列：任意时刻只有一个请求在飞，且相邻请求间隔 >= REQUEST_GAP，
 *    避免首屏并发把接口打到 429
 */

/* 有代理时走 /api，纯静态托管（生产构建）自动用绝对地址。
   注意：prod 下即使漏传 VITE_API_BASE 也必须走绝对地址，
   否则 GitHub Pages 上 /api/... 会全部 404（历史事故，切勿改回）。 */
const _ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const _PROD = !!(_ENV.PROD || (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production'));
export const API_BASE = String(_ENV.VITE_API_BASE || (_PROD ? 'https://api.t1qq.com/api' : '') || '/api');

/** 静态资源基路径：Pages 子目录部署为 /sky-guide/，本地为 / */
export const STATIC_BASE = String((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');

/**
 * 第三方接口密钥的取值顺序：
 *   ① 运行时注入（Android 原生 WebView 通过 JS 桥下发，密钥只存在 local.properties / BuildConfig）
 *   ② 构建期注入（网页版 GitHub Pages 走 .env 里的 VITE_API_KEY）
 *   ③ 都没有 → 空字符串，此时请求会明确报「缺少接口密钥」，不再静默发出 ?key= 的空参数请求
 * 这样 Android 的 assets/www 产物里永远不会出现明文密钥，仓库也就不会被提交泄密。
 */
function readRuntimeKey() {
	try {
		if (typeof window === 'undefined' || !window) return '';
		const w = window;
		if (w.__SKY_API_KEY__) return String(w.__SKY_API_KEY__).trim();
		const native = w.SkyNative;
		if (native) {
			if (typeof native.getApiKey === 'function') return String(native.getApiKey() || '').trim();
			if (typeof native.apiKey === 'string') return native.apiKey.trim();
		}
	} catch (e) {}
	return '';
}

const RUNTIME_KEY = readRuntimeKey();

/** 第三方接口密钥：运行时注入优先，其次构建期注入，源码与仓库中不出现明文 */
let API_KEY = String(RUNTIME_KEY || (_ENV && _ENV.VITE_API_KEY) || '').trim();

/** 密钥来源：native / env / remote / none，端上排查季蜡图加载失败时直接看这个值 */
export let API_KEY_SOURCE = RUNTIME_KEY ? 'native' : (API_KEY ? 'env' : 'none');

/** 是否有可用密钥；为空时接口层直接返回缺 key，不再打出无效请求 */
export function hasApiKey() {
	return !!API_KEY;
}

/* ==========================================================
   密钥远程兜底（Android 内嵌页专用场景）
   ----------------------------------------------------------
   线上 Pages 构建时由 GitHub Secret 注入 VITE_API_KEY；而 APK 里的 assets/www
   是按「产物不含明文密钥」构建的，key 只能由原生 SkyNative 桥在运行时下发。
   一旦本地打包漏配 local.properties 的 WEB_API_KEY，桥只能返回空串，
   页面就会满屏「缺少接口密钥 / 长图加载失败」。
   这里补最后一层：native/env 都拿不到时，向 Supabase 的 app_config 表取一次
   运行时配置（表只开放 select，RLS 只允许读单行），拿到后缓存到本模块与
   window.__SKY_API_KEY__。仓库里依然没有任何明文密钥。
   ========================================================== */
const RUNTIME_CONFIG_URL =
	'https://tnuqpcwcrqqsqkmortwt.supabase.co/rest/v1/app_config?select=value&key=eq.web_api_key';
const RUNTIME_CONFIG_ANON = 'sb_publishable_FqlEbv7mPfFV0-rI926wTA_Hb8w6sIn';
let _keyPending = null;

/**
 * 确保密钥就绪：幂等，只有一个在途请求。
 * 接口层每个 fetch* 开头都会 await 一次，拿不到也不抛错，交由调用方展示缺 key。
 */
export function ensureApiKey() {
	if (API_KEY) return Promise.resolve(API_KEY);
	if (_keyPending) return _keyPending;
	_keyPending = new Promise(resolve => {
		uni.request({
			url: RUNTIME_CONFIG_URL,
			method: 'GET',
			header: { apikey: RUNTIME_CONFIG_ANON, Authorization: 'Bearer ' + RUNTIME_CONFIG_ANON },
			timeout: 8000,
			success: res => {
				try {
					const rows = Array.isArray(res.data) ? res.data : [];
					const v = rows[0] && rows[0].value ? String(rows[0].value).trim() : '';
					if (v) {
						API_KEY = v;
						API_KEY_SOURCE = 'remote';
						try { if (typeof window !== 'undefined') window.__SKY_API_KEY__ = v; } catch (e) { /* ignore */ }
					}
				} catch (e) { /* 配置缺失按缺 key 处理 */ }
				resolve(API_KEY);
			},
			fail: () => resolve(API_KEY)
		});
	});
	return _keyPending;
}

/** 明日任务接口：固定绝对地址，不参与 /api 代理（CORS: *） */
export const MR_API = 'https://api.qmkjcm.cn/api/gy_mr_rw/';

/* 各接口地址 */
export const URLS = {
	tasks: API_BASE + '/sky/gyrw',
	poster: API_BASE + '/sky/sc/scrw',
	jl: API_BASE + '/sky/sc/lzwz'
};

/* 攻略图 / 攻略文字接口 */
export const GUIDE_API = {
	jl: { img: API_BASE + '/sky/sc/scjl', text: API_BASE + '/sky/sc/lzwz' },
	hs: { json: API_BASE + '/sky/gytq' },
	fk: { img: API_BASE + '/sky/sc/scfk' },
	mf: { img: API_BASE + '/sky/mf/magic', text: API_BASE + '/sky/mf/mf' }
};

/** 给地址补上 key 参数 */
export function withKey(url) {
	return url + (url.indexOf('?') > -1 ? '&' : '?') + 'key=' + API_KEY;
}

/* ==========================================================
   串行请求队列：控速防限流
   ========================================================== */
const REQUEST_GAP = 600; // 相邻请求最小间隔（ms）
let chain = Promise.resolve();
let lastAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * 把一次请求排进队列：真正执行时若距上次请求不足 REQUEST_GAP 会先等待。
 * @param {Function} task 返回 Promise 的工厂函数
 */
export function enqueue(task) {
	const run = chain.then(async () => {
		const wait = REQUEST_GAP - (Date.now() - lastAt);
		if (wait > 0) await sleep(wait);
		lastAt = Date.now();
		return task();
	});
	// 队列本身不因单次失败中断
	chain = run.then(() => undefined, () => undefined);
	return run;
}

/** 单次 uni.request 的 Promise 包装，永不 reject */
function request(opts) {
	return new Promise(resolve => {
		uni.request(
			Object.assign({}, opts, {
				success: res => resolve({ ok: true, res }),
				fail: err => resolve({ ok: false, err })
			})
		);
	});
}

/* ==========================================================
   通用解析工具
   ========================================================== */

/** 接口偶尔返回 text/json，统一解析一次 */
export function safeJson(data) {
	if (!data) return null;
	if (typeof data === 'object' && !(data instanceof ArrayBuffer)) return data;
	if (typeof data === 'string') {
		try {
			return JSON.parse(data);
		} catch (e) {
			return null;
		}
	}
	return null;
}

/** 清理任务文本里的 #r 等控制符和多余空白 */
export function cleanTaskText(text) {
	return String(text || '')
		.replace(/#[a-zA-Z]/g, '')
		.replace(/[\r\n]+/g, ' ')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

/** 季蜡位置格式化：lzwz 返回「雨林1」→「雨林（图1）」 */
export function formatJl(raw) {
	if (!raw) return '';
	const m = /^(.+?)(\d+)$/.exec(raw);
	if (m) return m[1].trim() + '（图' + m[2] + '）';
	return raw;
}

/** 根据接口返回的 code / msg 生成更准确的错误提示 */
export function apiErrMsg(body) {
	const code = body && body.code;
	const msg = String((body && body.msg) || '');
	if (code === 403 || /密钥|key/i.test(msg)) return '接口密钥失效，需更新 key';
	if (code === 429 || /频率|频繁/.test(msg)) return '请求太频繁，请稍后再试';
	return '数据格式异常';
}

/** 从任意 JSON 结构中取出第一个 http(s) 图片地址 */
export function pickImageUrl(body) {
	if (!body) return '';
	if (typeof body === 'string') {
		return /^https?:\/\//.test(body) ? body : '';
	}
	if (typeof body !== 'object') return '';

	const keys = ['img', 'pic', 'image', 'imgUrl', 'imgurl', 'pimg', 'url', 'data', 'result'];
	for (let i = 0; i < keys.length; i++) {
		const v = body[keys[i]];
		if (typeof v === 'string' && /^https?:\/\//.test(v)) return v;
		if (v && typeof v === 'object') {
			const inner = pickImageUrl(v);
			if (inner) return inner;
		}
	}
	return '';
}

/* ==========================================================
   业务接口
   ========================================================== */

/** 本地日期 → YYYY-MM-DD（倾慕 MR_API 的 date 格式） */
function todayISO() {
	const t = new Date();
	return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
}

/**
 * 备用任务源：倾慕 gy_mr_rw（CORS 全开），按今天日期取任务。
 * 主接口 t1qq 挂掉/超时时兜底，避免整页「暂无数据」。
 * → { ok, tasks }
 */
async function fetchTasksFallback() {
	const r = await enqueue(() => request({ url: MR_API, method: 'GET', timeout: 12000 }));
	if (!r.ok) return { ok: false };
	const body = safeJson(r.res.data);
	const list = body && body.data && body.data.task_list;
	if (!Array.isArray(list) || !list.length) return { ok: false };

	const today = todayISO();
	const tasks = list
		.filter(item => item && item.date === today && item.quest_cn)
		.map((item, i) => ({
			id: i + 1,
			text: cleanTaskText(item.quest_cn),
			from: ''
		}));
	return tasks.length ? { ok: true, tasks } : { ok: false };
}

/**
 * 今日任务文字
 * → { ok, tasks, reason }
 */
export async function fetchTasks() {
	await ensureApiKey();
	const r = await enqueue(() =>
		request({
			url: URLS.tasks,
			method: 'GET',
			data: { key: API_KEY },
			timeout: 10000
		})
	);
	if (r.ok) {
		const body = safeJson(r.res.data);
		const rw = body && body.rw;
		if (Array.isArray(rw) && rw.length) {
			// ① 抹掉 #r 等格式控制符 ② 第 5 项「今日季节蜡烛所在地图」改到标题下方单独展示
			const tasks = rw
				.map((item, i) => ({
					id: i + 1,
					text: cleanTaskText(item.text),
					from: item.type || '每日任务'
				}))
				.filter(t => !/季节蜡烛|季蜡/.test(t.text));
			return { ok: true, tasks };
		}
	}

	// 主接口不可用（404/502/超时/格式异常）→ 倾慕接口兜底
	const fb = await fetchTasksFallback();
	if (fb.ok) return fb;
	return { ok: false, reason: r.ok ? apiErrMsg(safeJson(r.res.data)) : '网络异常' };
}

/**
 * 今日攻略长图：scrw 返回 image/png 流，URL 本身即图片地址；兼容将来改返回 JSON
 * → { ok, url }
 */
export async function fetchPosterUrl() {
	await ensureApiKey();
	const url = withKey(URLS.poster);
	const r = await enqueue(() =>
		request({
			url,
			method: 'GET',
			responseType: 'arraybuffer', // 返回二进制图片，避免被当文本解析
			timeout: 20000
		})
	);
	if (!r.ok) return { ok: false };

	const header = r.res.header || {};
	const ct = header['content-type'] || header['Content-Type'] || '';
	if (ct.indexOf('image') > -1) return { ok: true, url };

	const real = pickImageUrl(safeJson(r.res.data) || r.res.data);
	return real ? { ok: true, url: real } : { ok: false };
}

/**
 * 明日任务：接口一次返回今天+明天，按日期分组后交给页面
 * → { ok, grouped }
 */
export async function fetchTomorrow() {
	await ensureApiKey();
	const r = await enqueue(() => request({ url: MR_API, method: 'GET', timeout: 12000 }));
	if (!r.ok) return { ok: false };

	const body = safeJson(r.res.data);
	const list = body && body.data && body.data.task_list;
	if (!Array.isArray(list) || !list.length) return { ok: false };

	const grouped = {};
	list.forEach(item => {
		if (!item || !item.date || !item.quest_cn) return;
		(grouped[item.date] = grouped[item.date] || []).push({
			text: cleanTaskText(item.quest_cn),
			from: ''
		});
	});
	return { ok: true, grouped };
}

/**
 * 今日季蜡位置
 * → { ok, text }
 */
export async function fetchJinLa() {
	await ensureApiKey();
	if (!API_KEY) return { ok: false, missingKey: true, reason: '缺少接口密钥（native/env 均未注入）' };
	const r = await enqueue(() =>
		request({
			url: URLS.jl,
			method: 'GET',
			data: { key: API_KEY, type: 'json' },
			timeout: 10000
		})
	);
	if (!r.ok) return { ok: false };

	const body = safeJson(r.res.data) || {};
	const raw = body.jlwz && body.jlwz.text ? String(body.jlwz.text).trim() : '';
	return raw ? { ok: true, text: formatJl(raw) } : { ok: false };
}

/**
 * 红石天气：{ data: [jpg, gif] }，gif 是点赞贴纸，必须过滤
 * → { ok, image, empty }
 */
export async function fetchGuideJson(url) {
	await ensureApiKey();
	if (!API_KEY) return { ok: false, missingKey: true, reason: '缺少接口密钥（native/env 均未注入）' };
	const r = await enqueue(() =>
		request({ url, method: 'GET', data: { key: API_KEY }, timeout: 12000 })
	);
	if (!r.ok) return { ok: false, reason: '网络异常，请重试' };

	const body = safeJson(r.res.data) || {};
	const list = Array.isArray(body.data) ? body.data : [];
	const all = list.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u));
	// 优先 jpg/png/webp；只剩 gif 说明当天只返回了表情贴纸
	const usable = all.filter(u => !/\.gif(\?|$)/i.test(u));

	if (usable.length) return { ok: true, image: usable[0] };
	if (all.length) return { ok: false, empty: true, reason: '接口只返回了贴纸图' };
	return { ok: false, reason: '接口返回内容为空' };
}

/**
 * 攻略卡片副标题：文字接口只有几百字节，先拿到就能显示「雨林1」「烟花魔法」
 * → { jl, dl, magic }
 */
export async function fetchGuideTexts() {
	await ensureApiKey();
	const out = { jl: '', dl: '', magic: '' };

	const a = await enqueue(() =>
		request({ url: GUIDE_API.jl.text, method: 'GET', data: { key: API_KEY }, timeout: 10000 })
	);
	if (a.ok) {
		const b = safeJson(a.res.data) || {};
		out.jl = b.jlwz && b.jlwz.text ? b.jlwz.text : '';
		out.dl = b.dlwz && b.dlwz.text ? b.dlwz.text : '';
	}

	const c = await enqueue(() =>
		request({ url: GUIDE_API.mf.text, method: 'GET', data: { key: API_KEY }, timeout: 10000 })
	);
	if (c.ok) {
		const b = safeJson(c.res.data) || {};
		out.magic = b.magic && b.magic[0] && b.magic[0].text ? b.magic[0].text : '';
	}

	return out;
}

/**
 * 日程家具：源接口没有 CORS 头，浏览器不能直连，
 * 改读 GitHub Actions 每天抓好的静态快照。
 * → { ok, text, image, date, updateTime }
 */
export async function fetchSchedule() {
	await ensureApiKey();
	const r = await enqueue(() =>
		request({ url: STATIC_BASE + '/static/data/schedule.json', method: 'GET', timeout: 10000 })
	);
	if (!r.ok) return { ok: false, reason: '网络异常' };

	const body = safeJson(r.res.data) || {};
	const date = String(body.date || '');
	const image = String(body.image || body.tcurl || '');
	const updateTime = String(body.update_time || '');

	// 接口明确表示今天没有内容：照常展示提示，不算失败
	if (body.status && body.status !== 'normal') {
		return { ok: true, text: '今日暂无日程', image, date, updateTime };
	}

	const text = String(body.text || '').trim();
	if (!text) return { ok: false, reason: '日程数据为空' };
	return { ok: true, text, image, date, updateTime };
}

/** 从日程文字里摘出「本周家具」那一行，用作卡片副标题 */
export function pickFurnitureLine(text) {
	const lines = String(text || '').split(/\r?\n/);
	return lines.find(line => line.indexOf('本周家具') > -1) || '';
}

/** 本地日期 → YYYYMMDD，与快照 date 字段同一格式 */
function todayKey() {
	const t = new Date();
	return '' + t.getFullYear() + ('0' + (t.getMonth() + 1)).slice(-2) + ('0' + t.getDate()).slice(-2);
}

/**
 * 复刻先祖：t1qq /sky/sc/scfk 的数据严重滞后
 * （游戏里当天有复刻时，它仍在返回「先祖复刻时间已过」的占位图），
 * 只有当天的倾慕 text_detail.fx 是准的，由 GitHub Actions 抓成静态快照。
 *
 * 快照来源优先级：
 *   1) 线上 GitHub Pages 绝对地址（每天更新，且带 CORS: *，Android WebView 亦可读）
 *   2) 本地打包的相对路径（离线兜底，可能是构建当天的旧数据）
 * 只有 date === 今天且 available 才认，避免过期快照顶着「今日有复刻」。
 *
 * → { ok, ended, image, text, date }
 *   ended=true 表示确认今天没有复刻（快照过期/明确无数据），卡片应标「本期已结束」
 */
export async function fetchFuxian() {
	await ensureApiKey();
	const candidates = [
		'https://ethan-72.github.io/sky-guide/static/data/fuxian.json',
		STATIC_BASE + '/static/data/fuxian.json'
	];
	let body = null;
	for (const url of candidates) {
		const r = await enqueue(() => request({ url, method: 'GET', timeout: 10000 }));
		if (!r.ok) continue;
		const b = safeJson(r.res.data);
		if (b) { body = b; break; }
	}
	if (!body) return { ok: false, reason: '网络异常' };

	const date = String(body.date || '');
	const image = String(body.image || '');
	const text = String(body.text || '').trim();

	// 快照不是今天：数据过期，不能据此说「今日有复刻」
	if (date !== todayKey()) return { ok: true, ended: true, date };
	// 今天但明确无复刻
	if (!body.available || !image || !text) return { ok: true, ended: true, date };

	return { ok: true, ended: false, image, text, date };
}
