<template>
	<view class="page" :class="[theme === 'dark' ? 'theme-dark' : 'theme-light', 'phase-' + phase, glassMode === 'clear' ? 'glass-clear' : 'glass-frost']">
		<!-- 背景光斑 -->
		<view class="blob blob-1"></view>
		<view class="blob blob-2"></view>
		<view class="blob blob-3"></view>

		<view class="content">
			<!-- 顶栏 -->
			<view class="topbar">
				<view class="back" hover-class="back-hover" @click.stop="goBack"><text class="back-icon">‹</text></view>
				<view class="brand">
					<view class="brand-dot"></view>
					<text class="brand-text">身高测量</text>
				</view>
				<view class="topbar-right">
					<view class="seg" @click="toggleTheme">
						<view class="seg-thumb" :class="{ 'seg-thumb-dark': theme === 'dark' }"></view>
						<view class="seg-item"><text class="seg-txt" :class="{ 'seg-txt-on': theme === 'light' }">日</text></view>
						<view class="seg-item"><text class="seg-txt" :class="{ 'seg-txt-on': theme === 'dark' }">夜</text></view>
					</view>
					<view class="history-btn" @click="showHistoryPanel = true">
						<text class="history-icon">◷</text>
						<text class="history-badge" v-if="history.length">{{ history.length }}</text>
					</view>
					<view class="history-btn" @click="goRank">
						<text class="history-icon">&#9733;</text>
					</view>
					<view class="share-btn" @click="onShareSite">
						<text class="share-icon">&#8599;</text>
					</view>
				</view>
			</view>

			<!-- Hero -->
			<view class="hero">
				<text class="hero-title">光遇身高测量</text>
				<text class="hero-sub">扫描外观二维码，本地解析身高与穿搭 · 数据不上传</text>
			</view>

			<!-- 状态提示 -->
			<view class="status glass" v-if="statusText" :class="{ 'status-err': statusError, 'status-ok': statusSuccess }">
				<text class="status-txt">{{ statusText }}</text>
			</view>

			<!-- 操作区 -->
			<view class="action-grid">
				<view class="action-card glass" @click="onScan">
					<view class="action-icon action-icon-scan"><text>▣</text></view>
					<text class="action-name">扫码测量</text>
					<text class="action-desc">{{ cameraActive ? '扫描中…' : '摄像头识别二维码' }}</text>
				</view>
				<view class="action-card glass" @click="onPickImage">
					<view class="action-icon action-icon-img"><text>▧</text></view>
					<text class="action-name">相册识别</text>
					<text class="action-desc">上传二维码截图</text>
				</view>
				<view class="action-card glass" @click="showManual = true">
					<view class="action-icon action-icon-edit"><text>✎</text></view>
					<text class="action-name">手动输入</text>
					<text class="action-desc">粘贴二维码链接</text>
				</view>
			</view>

			<!-- 摄像头预览（H5） -->
			<!-- #ifdef H5 -->
			<view class="camera glass" v-if="cameraActive">
				<view class="camera-stage" id="height-camera-stage"></view>
				<view class="camera-mask">
					<view class="camera-frame"><text class="camera-corner tl"></text><text class="camera-corner tr"></text><text class="camera-corner bl"></text><text class="camera-corner br"></text></view>
				</view>
				<view class="camera-actions">
					<view class="cam-btn" @click="switchCamera"><text>⇄</text> 切换镜头</view>
					<view class="cam-btn cam-btn-stop" @click="stopCamera"><text>■</text> 关闭</view>
				</view>
			</view>
			<!-- #endif -->

			<!-- 测量进度 -->
			<view class="progress glass" v-if="scanProgress">
				<text class="progress-txt">{{ scanProgress }}</text>
			</view>

			<!-- 结果区 -->
			<block v-if="result">
				<view class="section">
					<text class="section-title">测量结果</text>
					<text class="section-hint">{{ formatTime(result.t) }}</text>
				</view>

				<!-- 当前身高主卡 -->
				<view class="result-card glass">
					<view class="result-main">
						<text class="result-label">当前身高（数值越小越高）</text>
						<text class="result-value">{{ formatNum(result.cur, 7) }}</text>
						<view class="result-tag" :class="heightTagClass"><text>{{ heightTagText }}</text></view>
					</view>
					<view class="height-bar">
						<view class="height-bar-track"></view>
						<view class="height-bar-thumb" :style="{ left: heightBarPercent + '%' }"></view>
						<view class="height-bar-ends">
							<text>高 {{ formatNum(result.hi, 4) }}</text>
							<text>矮 {{ formatNum(result.lo, 4) }}</text>
						</view>
					</view>
					<view class="result-grid">
						<view class="result-cell">
							<text class="cell-label">最高可达</text>
							<text class="cell-value">{{ formatNum(result.hi, 7) }}</text>
						</view>
						<view class="result-cell">
							<text class="cell-label">最矮可达</text>
							<text class="cell-value">{{ formatNum(result.lo, 7) }}</text>
						</view>
						<view class="result-cell">
							<text class="cell-label">体型比例</text>
							<text class="cell-value">{{ formatNum(result.scale, 4) }}</text>
						</view>
						<view class="result-cell">
							<text class="cell-label">身高参数</text>
							<text class="cell-value">{{ formatNum(result.height, 4) }}</text>
						</view>
					</view>
				</view>

				<!-- 穿搭展示 -->
				<view class="section" v-if="result.outfit && result.outfit.length">
					<text class="section-title">当前穿戴</text>
					<text class="section-hint">{{ result.outfit.length }} 件</text>
				</view>
				<view class="outfit-grid" v-if="result.outfit && result.outfit.length">
					<view class="outfit-item glass" v-for="(item, idx) in result.outfit" :key="item.slot + idx" @click="showOutfitDetail(item)">
						<view class="outfit-thumb">
							<image v-if="item.icon && !item.iconFail" class="outfit-img" :src="item.icon" mode="aspectFit" @error="onIconError(idx)"></image>
							<text v-else class="outfit-ph">{{ item.cn.charAt(0) }}</text>
							<view class="dye-dots" v-if="item.dyes && item.dyes.length">
								<view class="dye-dot" v-for="(d, di) in item.dyes" :key="di" :style="{ background: d.bg }"></view>
							</view>
						</view>
						<text class="outfit-slot">{{ item.cn }}</text>
						<text class="outfit-name">{{ item.name }}</text>
					</view>
				</view>

				<!-- 操作按钮 -->
				<view class="result-actions">
					<view class="pill-btn" @click="copyResult"><text>复制结果</text></view>
					<view class="pill-btn pill-primary" v-if="canShare" @click="shareResult"><text>分享</text></view>
				</view>
			</block>

			<!-- 空状态 -->
			<view class="empty glass" v-else>
				<view class="empty-icon"><text>尺</text></view>
				<text class="empty-title">还没有测量记录</text>
				<text class="empty-desc">选择上方任一方式开始测量你的光遇身高</text>
			</view>

			<!-- 数据概览 -->
			<view class="section" v-if="history.length">
				<text class="section-title">数据概览</text>
			</view>
			<view class="stats-grid glass" v-if="history.length">
				<view class="stat-cell">
					<text class="stat-value">{{ stats.count }}</text>
					<text class="stat-label">测量次数</text>
				</view>
				<view class="stat-cell">
					<text class="stat-value">{{ formatNum(stats.avg, 2) }}</text>
					<text class="stat-label">平均身高</text>
				</view>
				<view class="stat-cell">
					<text class="stat-value">{{ formatNum(stats.tallest, 2) }}</text>
					<text class="stat-label">最高记录</text>
				</view>
			</view>

			<view class="footer"><text>本地解析 · 不上传任何数据</text></view>
		</view>

		<!-- 手动输入弹层 -->
		<view class="mask" v-if="showManual" @click="showManual = false">
			<view class="sheet glass" @click.stop>
				<view class="sheet-grip"></view>
				<text class="sheet-title">手动输入二维码内容</text>
				<textarea class="manual-input" v-model="manualText" placeholder="粘贴二维码链接或 o= 后面的数据" placeholder-style="color:var(--text-faint)" />
				<view class="sheet-actions">
					<view class="pill-btn" @click="showManual = false"><text>取消</text></view>
					<view class="pill-btn pill-primary" @click="onManualSubmit"><text>解析</text></view>
				</view>
			</view>
		</view>

		<!-- 历史记录弹层 -->
		<view class="mask" v-if="showHistoryPanel" @click="showHistoryPanel = false">
			<view class="sheet glass sheet-tall" @click.stop>
				<view class="sheet-grip"></view>
				<view class="sheet-head">
					<text class="sheet-title">历史记录</text>
					<text class="sheet-clear" v-if="history.length" @click="onClearHistory">清空</text>
				</view>
				<scroll-view class="history-list" scroll-y v-if="history.length">
					<view class="history-item" v-for="(h, idx) in history" :key="h.id">
						<view class="history-info">
							<text class="history-cur">{{ formatNum(h.cur, 4) }}</text>
							<text class="history-time">{{ formatTime(h.t) }}</text>
						</view>
						<view class="history-del" @click="onDeleteHistory(idx)"><text>✕</text></view>
					</view>
				</scroll-view>
				<view class="history-empty" v-else><text>暂无历史记录</text></view>
			</view>
		</view>

		<!-- 穿搭详情弹层 -->
		<view class="mask" v-if="showOutfitDialog" @click="showOutfitDialog = false">
			<view class="sheet glass" @click.stop>
				<view class="sheet-grip"></view>
				<text class="sheet-title">{{ selectedOutfit && selectedOutfit.cn }}</text>
				<view class="outfit-detail" v-if="selectedOutfit">
					<image v-if="selectedOutfit.icon && !selectedOutfit.iconFail" class="detail-img" :src="selectedOutfit.icon" mode="aspectFit"></image>
					<text class="detail-name">{{ selectedOutfit.name }}</text>
					<text class="detail-en" v-if="selectedOutfit.nameEn && selectedOutfit.nameEn !== selectedOutfit.name">{{ selectedOutfit.nameEn }}</text>
					<view class="detail-dyes" v-if="selectedOutfit.dyes && selectedOutfit.dyes.length">
						<view class="detail-dye" v-for="(d, di) in selectedOutfit.dyes" :key="di" :style="{ background: d.bg }"></view>
						<text class="detail-dye-txt">染色</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 复制成功提示 -->
		<view class="toast" v-if="showCopyToast"><text>已复制到剪贴板</text></view>
	</view>
</template>

<script>
import {
	measureFromRaw,
	loadLastResult, saveLastResult,
	loadHistory, saveHistoryRecord, deleteHistoryItem, clearHistory,
	trackVisit, trackScan,
	formatNum, formatTime, heightTag,
	DARK_MODE_KEY
} from '@/utils/height-measure.js';
import { shareSite } from '@/utils/share-site.js';

export default {
	data() {
		return {
			theme: 'dark',
			glassMode: 'frost',
			phase: 'night',
			result: null,
			history: [],
			statusText: '',
			statusError: false,
			statusSuccess: false,
			scanProgress: '',
			cameraActive: false,
			cameraLoading: false,
			facingMode: 'environment',
			showManual: false,
			manualText: '',
			showHistoryPanel: false,
			showOutfitDialog: false,
			selectedOutfit: null,
			showCopyToast: false,
			canShare: false,
			// 内部
			_scanStream: null,
			_video: null,
			_canvas: null,
			_ctx: null,
			_tickId: null,
			_jsQR: null,
			_jsQRPromise: null
		};
	},
	computed: {
		stats() {
			if (!this.history.length) return { count: 0, avg: 0, tallest: 0 };
			const vals = this.history.map(h => h.cur);
			const sum = vals.reduce((a, b) => a + b, 0);
			return { count: vals.length, avg: sum / vals.length, tallest: Math.min(...vals) };
		},
		heightTagText() {
			return this.result ? heightTag(this.result.cur) : '';
		},
		heightTagClass() {
			if (!this.result) return '';
			if (this.result.cur < 4) return 'tag-tall';
			if (this.result.cur < 8) return 'tag-mid';
			return 'tag-short';
		},
		heightBarPercent() {
			if (!this.result) return 50;
			const { hi, lo, cur } = this.result;
			if (lo === hi) return 50;
			const pct = ((cur - hi) / (lo - hi)) * 100;
			return Math.max(2, Math.min(98, pct));
		}
	},
	onLoad() {
		this.initTheme();
		this.result = loadLastResult();
		if (this.result && !this.result.t) this.result.t = Date.now();
		this.history = loadHistory();
		// #ifdef H5
		this.canShare = typeof navigator !== 'undefined' && !!navigator.share;
		// #endif
		trackVisit('/pages/height/index');
		// #ifdef H5
		// 空闲时预取扫码库，点「扫码」时就不用等下载了
		try {
			const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
			idle(() => this.ensureJsQR());
		} catch (e) { /* ignore */ }
		// #endif
	},
	onUnload() {
		this.stopCamera();
	},
	methods: {
		/* ---------- 主题 ---------- */
		initTheme() {
			try {
				const saved = uni.getStorageSync(DARK_MODE_KEY);
				this.theme = saved === 'light' ? 'light' : 'dark';
			} catch (e) { this.theme = 'dark'; }
			try {
				const gm = uni.getStorageSync('sky_guide_glass_mode');
				if (gm === 'clear' || gm === 'frost') this.glassMode = gm;
			} catch (e) { /* ignore */ }
			this.updatePhase();
		},
		updatePhase() {
			const h = new Date().getHours();
			if (h >= 5 && h < 8) this.phase = 'dawn';
			else if (h >= 8 && h < 17) this.phase = 'day';
			else if (h >= 17 && h < 19) this.phase = 'dusk';
			else this.phase = 'night';
		},
		toggleTheme() {
			this.theme = this.theme === 'dark' ? 'light' : 'dark';
			try { uni.setStorageSync(DARK_MODE_KEY, this.theme); } catch (e) { /* ignore */ }
		},
		onShareSite() {
			shareSite();
		},
		goRank() {
			uni.navigateTo({ url: '/pages/rank/index' });
		},
		goBack() {
			// #ifdef H5
			// H5 下直接链接进来时没有上一页，uni.navigateBack 会静默失败（按钮看起来是坏的），
			// 所以这里不再依赖页面栈返回值：能取到栈且栈深>1 就用浏览器后退，否则直接回首页
			let depth = 0;
			try {
				const st = (typeof getCurrentPages === 'function') ? getCurrentPages() : null;
				depth = st && st.length ? st.length : 0;
			} catch (e) { depth = 0; }
			if (depth > 1) {
				try { window.history.back(); } catch (e) { /* ignore */ }
				setTimeout(() => {
					let hash = '';
					try { hash = String(window.location.hash || ''); } catch (e) { hash = ''; }
					if (hash.indexOf('/pages/height/index') !== -1) this.forceHome();
				}, 360);
				return;
			}
			this.forceHome();
			return;
			// #endif
			// #ifndef H5
			uni.navigateBack({ delta: 1, fail: () => this.goHome() });
			// #endif
		},
		forceHome() {
			const land = () => {
				// #ifdef H5
				try {
					if (String(window.location.hash || '').indexOf('/pages/index/index') === -1) {
						window.location.replace(window.location.pathname + window.location.search + '#/pages/index/index');
					}
				} catch (e) { /* ignore */ }
				// #endif
			};
			try {
				uni.reLaunch({ url: '/pages/index/index', success: land, fail: land });
			} catch (e) { land(); }
			// #ifdef H5
			// uni.reLaunch 万一既不成功也不回调（H5 偶发），这里强制兜底一次
			setTimeout(land, 320);
			// #endif
		},
		goHome() {
			uni.reLaunch({
				url: '/pages/index/index',
				fail: () => {
					// #ifdef H5
					try { window.location.href = window.location.pathname; } catch (e) { /* ignore */ }
					// #endif
				}
			});
		},

		/* ---------- 状态 ---------- */
		setStatus(text, isError) {
			this.statusText = text;
			this.statusError = !!isError;
			this.statusSuccess = !isError && !!text;
		},

		/* ---------- 解析结果 ---------- */
		applyRaw(raw) {
			const parsed = measureFromRaw(raw);
			if (!parsed.ok) {
				this.setStatus('解析失败：' + parsed.error, true);
				return false;
			}
			const r = Object.assign({ t: Date.now() }, parsed.result);
			this.result = r;
			saveLastResult(r);
			this.history = saveHistoryRecord(r.scale, r.height, r.hi, r.lo, r.cur);
			this.setStatus('解析成功！当前身高 ' + formatNum(r.cur, 4), false);
			trackScan(r.scale, r.height, r.cur, r.hi, r.lo);
			this.stopCamera();
			return true;
		},

		/* ---------- 扫码入口 ---------- */
		onScan() {
			// #ifdef MP-WEIXIN || APP
			uni.scanCode({
				onlyFromCamera: false,
				success: (res) => this.applyRaw(res.result),
				fail: () => this.setStatus('扫码已取消', false)
			});
			// #endif
			// #ifdef H5
			if (this.cameraActive) { this.stopCamera(); return; }
			this.startCamera();
			// #endif
		},

		/* ---------- 图片识别 ---------- */
		onPickImage() {
			// #ifdef H5
			this.pickImageH5();
			// #endif
			// #ifndef H5
			uni.chooseImage({
				count: 1,
				success: (res) => this.decodeImage(res.tempFilePaths[0])
			});
			// #endif
		},

		// H5：用隐藏 input 选图
		pickImageH5() {
			// #ifdef H5
			let input = document.getElementById('height-file-input');
			if (!input) {
				input = document.createElement('input');
				input.type = 'file';
				input.id = 'height-file-input';
				input.accept = 'image/*';
				input.style.display = 'none';
				input.addEventListener('change', (e) => {
					const file = e.target.files[0];
					if (file) this.decodeImageFile(file);
					input.value = '';
				});
				document.body.appendChild(input);
			}
			input.click();
			// #endif
		},

		decodeImageFile(file) {
			// #ifdef H5
			this.scanProgress = '正在识别图片…';
			const reader = new FileReader();
			reader.onload = (e) => {
				const img = new Image();
				img.onload = () => this.decodeImageElement(img);
				img.onerror = () => { this.scanProgress = ''; this.setStatus('图片加载失败', true); };
				img.src = e.target.result;
			};
			reader.onerror = () => { this.scanProgress = ''; this.setStatus('图片读取失败', true); };
			reader.readAsDataURL(file);
			// #endif
		},

		decodeImage(src) {
			// #ifndef H5
			this.scanProgress = '正在识别图片…';
			// 小程序端：借助 canvas 取像素后调用 jsQR（若不可用则提示用扫码）
			this.scanProgress = '';
			this.setStatus('小程序端请使用「扫码测量」或「手动输入」', false);
			// #endif
		},

		decodeImageElement(img) {
			// #ifdef H5
			this.ensureJsQR().then(ok => {
				if (!ok) { this.scanProgress = ''; this.setStatus('扫码库加载失败，请检查网络', true); return; }
				this.runImageScan(img);
			});
			// #endif
		},

		// 分步识别：每次只做一次解码，中间让出主线程，界面不会冻结
		async runImageScan(img) {
			// #ifdef H5
			const sleep = (ms) => new Promise(r => setTimeout(r, ms));
			const w = img.naturalWidth || img.width;
			const h = img.naturalHeight || img.height;
			if (!w || !h) { this.scanProgress = ''; this.setStatus('图片无效，请换一张', true); return; }

			// 原图可能几千万像素，先按最长边 1200 收紧，小图才允许放大
			const MAX = 1200;
			const tune = Math.min(1, MAX / Math.max(w, h));
			let factors = [1, 0.75, 0.5, 0.25].map(s => tune * s);
			if (Math.max(w, h) < 600) factors = [1.5, 1, 0.75].map(s => Math.min(s, MAX / Math.max(w, h)));

			const variants = ['raw', 'contrast', 'binarize'];
			for (let i = 0; i < factors.length; i++) {
				const f = factors[i];
				const cw = Math.max(1, Math.round(w * f));
				const ch = Math.max(1, Math.round(h * f));
				if (cw < 40 || ch < 40) continue;

				this.scanProgress = '正在识别图片…（' + (i + 1) + '/' + factors.length + '）';
				await sleep(16);

				const canvas = document.createElement('canvas');
				canvas.width = cw;
				canvas.height = ch;
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				ctx.drawImage(img, 0, 0, cw, ch);
				let src;
				try {
					src = ctx.getImageData(0, 0, cw, ch);
				} catch (e) { continue; }

				for (const v of variants) {
					await sleep(0);
					let im = src;
					try {
						if (v === 'contrast') im = this.preprocess(src, 50, 0);
						else if (v === 'binarize') im = this.binarize(src, 128);
					} catch (e) { continue; }
					let code = null;
					try {
						code = this._jsQR(im.data, im.width, im.height, { inversionAttempts: 'attemptBoth' });
					} catch (e) { continue; }
					if (code && code.data) {
						this.scanProgress = '';
						this.applyRaw(code.data);
						return;
					}
				}
			}
			this.scanProgress = '';
			this.setStatus('没识别到二维码，请上传更清晰的截图', true);
			// #endif
		},

		preprocess(imageData, contrast, brightness) {
			// #ifdef H5
			const data = new Uint8ClampedArray(imageData.data);
			const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
			for (let i = 0; i < data.length; i += 4) {
				let gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
				gray = factor * (gray - 128) + 128 + brightness;
				gray = Math.max(0, Math.min(255, gray));
				data[i] = data[i + 1] = data[i + 2] = gray;
			}
			return new ImageData(data, imageData.width, imageData.height);
			// #endif
		},

		binarize(imageData, threshold) {
			// #ifdef H5
			const data = new Uint8ClampedArray(imageData.data);
			for (let i = 0; i < data.length; i += 4) {
				const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
				const v = gray > threshold ? 255 : 0;
				data[i] = data[i + 1] = data[i + 2] = v;
			}
			return new ImageData(data, imageData.width, imageData.height);
			// #endif
		},

		/* ---------- 摄像头 ---------- */
		ensureJsQR() {
			// #ifdef H5
			if (this._jsQR) return Promise.resolve(true);
			if (window.jsQR) { this._jsQR = window.jsQR; return Promise.resolve(true); }
			if (this._jsQRPromise) return this._jsQRPromise;
			// 优先用打包进本地的 jsQR（随页面一起加载，无需额外网络等待）
			this._jsQRPromise = import('jsqr')
				.then(mod => {
					const fn = mod && (mod.default || mod);
					if (typeof fn === 'function') { this._jsQR = fn; return true; }
					return this.loadJsQRFromCdn();
				})
				.catch(() => this.loadJsQRFromCdn());
			return this._jsQRPromise;
			// #endif
			// #ifndef H5
			return Promise.resolve(false);
			// #endif
		},

		// 兜底：本地模块异常时才走 CDN
		loadJsQRFromCdn() {
			// #ifdef H5
			const urls = [
				'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
				'https://unpkg.com/jsqr@1.4.0/dist/jsQR.js'
			];
			return new Promise(resolve => {
				let i = 0;
				const next = () => {
					if (i >= urls.length) { resolve(false); return; }
					const s = document.createElement('script');
					s.src = urls[i++];
					s.onload = () => {
						if (window.jsQR) { this._jsQR = window.jsQR; resolve(true); }
						else next();
					};
					s.onerror = next;
					document.head.appendChild(s);
				};
				next();
			});
			// #endif
			// #ifndef H5
			return Promise.resolve(false);
			// #endif
		},

		startCamera() {
			// #ifdef H5
			this.cameraLoading = true;
			this.setStatus('正在加载扫码库…', false);
			this.ensureJsQR().then(ok => {
				if (!ok) { this.setStatus('扫码库加载失败，请检查网络', true); this.cameraLoading = false; return; }
				if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
					this.setStatus('当前浏览器不支持摄像头，请用相册识别', true);
					this.cameraLoading = false;
					return;
				}
				navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facingMode } })
					.then(stream => {
						this._scanStream = stream;
						this.cameraActive = true;
						this.cameraLoading = false;
						this.setStatus('摄像头已开启，对准二维码', false);
						this.$nextTick(() => this.startScanLoop());
					})
					.catch(() => {
						this.setStatus('无法访问摄像头，请检查权限或用相册识别', true);
						this.cameraLoading = false;
					});
			});
			// #endif
		},

		startScanLoop() {
			// #ifdef H5
			const stage = document.getElementById('height-camera-stage');
			if (!stage) return;
			const video = document.createElement('video');
			video.srcObject = this._scanStream;
			video.setAttribute('playsinline', 'true');
			video.setAttribute('muted', 'true');
			video.muted = true;
			video.style.width = '100%';
			video.style.height = '100%';
			video.style.objectFit = 'cover';
			stage.innerHTML = '';
			stage.appendChild(video);
			this._video = video;
			const p = video.play();
			if (p && p.catch) p.catch(() => {});

			const canvas = document.createElement('canvas');
			this._canvas = canvas;
			this._ctx = canvas.getContext('2d', { willReadFrequently: true });

			// 关键优化：识别把画面降到短边 400px（原来直接用 1080p 全帧，
			// jsQR 单帧要几百毫秒到一秒，主线程被完全占满 → 画面卡死）
			const TARGET_SHORT_SIDE = 400;
			// 约 4~5 次/秒即可，留出渲染时间
			const INTERVAL = 220;

			const step = () => {
				if (!this.cameraActive) return;
				this._tickId = setTimeout(step, INTERVAL);
				if (video.readyState < 2) return;
				const vw = video.videoWidth;
				const vh = video.videoHeight;
				if (!vw || !vh) return;
				const short = Math.min(vw, vh);
				const ratio = short > TARGET_SHORT_SIDE ? short / TARGET_SHORT_SIDE : 1;
				const cw = Math.max(1, Math.round(vw / ratio));
				const ch = Math.max(1, Math.round(vh / ratio));
				if (canvas.width !== cw || canvas.height !== ch) {
					canvas.width = cw;
					canvas.height = ch;
				}
				try {
					this._ctx.drawImage(video, 0, 0, cw, ch);
				} catch (e) { return; }
				let im;
				try {
					im = this._ctx.getImageData(0, 0, cw, ch);
				} catch (e) { return; }
				let code = null;
				try {
					code = this._jsQR(im.data, im.width, im.height, { inversionAttempts: 'attemptBoth' });
				} catch (e) { return; }
				if (code && code.data) {
					if (this._tickId) { clearTimeout(this._tickId); this._tickId = null; }
					this.applyRaw(code.data);
				}
			};
			step();
			// #endif
		},

		stopCamera() {
			// #ifdef H5
			this.cameraActive = false;
			if (this._tickId) {
				clearTimeout(this._tickId);
				cancelAnimationFrame(this._tickId);
				this._tickId = null;
			}
			if (this._scanStream) {
				try { this._scanStream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ }
				this._scanStream = null;
			}
			if (this._video) { try { this._video.pause(); } catch (e) { /* ignore */ } this._video = null; }
			const stage = document.getElementById('height-camera-stage');
			if (stage) stage.innerHTML = '';
			// #endif
		},

		switchCamera() {
			this.stopCamera();
			this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
			setTimeout(() => this.startCamera(), 200);
		},

		/* ---------- 手动输入 ---------- */
		onManualSubmit() {
			const text = this.manualText.trim();
			if (!text) { this.setStatus('请输入二维码内容', true); return; }
			if (this.applyRaw(text)) this.showManual = false;
		},

		/* ---------- 历史 ---------- */
		onDeleteHistory(idx) {
			this.history = deleteHistoryItem(idx);
		},
		onClearHistory() {
			uni.showModal({
				title: '清空历史',
				content: '确定要清空全部测量记录吗？',
				success: (res) => {
					if (res.confirm) { this.history = clearHistory(); }
				}
			});
		},

		/* ---------- 穿搭 ---------- */
		onIconError(idx) {
			const item = this.result && this.result.outfit && this.result.outfit[idx];
			if (item) item.iconFail = true;
		},
		showOutfitDetail(item) {
			this.selectedOutfit = item;
			this.showOutfitDialog = true;
		},

		/* ---------- 复制 / 分享 ---------- */
		copyResult() {
			if (!this.result) return;
			const r = this.result;
			const text = [
				'光遇身高测量',
				'当前身高：' + formatNum(r.cur, 7) + '（' + heightTag(r.cur) + '）',
				'最高可达：' + formatNum(r.hi, 7),
				'最矮可达：' + formatNum(r.lo, 7),
				'体型比例：' + formatNum(r.scale, 4) + ' / 身高参数：' + formatNum(r.height, 4)
			].join('\n');
			// #ifdef H5
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(text).then(() => this.showToast()).catch(() => this.fallbackCopy(text));
			} else {
				this.fallbackCopy(text);
			}
			// #endif
			// #ifndef H5
			uni.setClipboardData({ data: text, success: () => this.showToast() });
			// #endif
		},
		fallbackCopy(text) {
			// #ifdef H5
			const ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try { document.execCommand('copy'); this.showToast(); } catch (e) { /* ignore */ }
			document.body.removeChild(ta);
			// #endif
		},
		showToast() {
			this.showCopyToast = true;
			setTimeout(() => { this.showCopyToast = false; }, 1800);
		},
		shareResult() {
			// #ifdef H5
			if (!navigator.share || !this.result) return;
			const r = this.result;
			navigator.share({
				title: '光遇身高测量',
				text: '我的光遇身高是 ' + formatNum(r.cur, 7) + '（' + heightTag(r.cur) + '），来测测你的！',
				url: window.location.href
			}).catch(() => {});
			// #endif
		},

		formatNum, formatTime
	}
};
</script>

<style scoped>
/* ================= 复用 sky-guide 主题变量（与首页一致） ================= */
.theme-dark {
	--bg: #08090C;
	--bg-grad: radial-gradient(120% 80% at 12% -10%, #171B2B 0%, rgba(8, 9, 12, 0) 55%),
		radial-gradient(100% 70% at 92% 8%, #1A1630 0%, rgba(8, 9, 12, 0) 52%),
		linear-gradient(180deg, #0A0B10 0%, #07080B 100%);
	--text: #F2F4F8;
	--text-dim: rgba(242, 244, 248, 0.62);
	--text-faint: rgba(242, 244, 248, 0.38);
	--glass-bg: rgba(255, 255, 255, 0.075);
	--glass-bg-2: rgba(255, 255, 255, 0.035);
	--glass-bd: rgba(255, 255, 255, 0.18);
	--glass-hl: rgba(255, 255, 255, 0.55);
	--glass-hl-btm: rgba(255, 255, 255, 0.14);
	--glass-rim: rgba(255, 255, 255, 0.06);
	--blur: 36px;
	--line: rgba(255, 255, 255, 0.055);
	--accent: #7FD6FF;
	--accent-2: #B49BFF;
	--blob-a: rgba(96, 128, 255, 0.50);
	--blob-b: rgba(156, 92, 232, 0.42);
	--blob-c: rgba(0, 188, 214, 0.30);
	--shadow: 0 14px 38px rgba(0, 0, 0, 0.34), 0 3px 10px rgba(0, 0, 0, 0.20);
	--seg-bg: rgba(255, 255, 255, 0.07);
	--seg-thumb: rgba(255, 255, 255, 0.16);
	--seg-thumb-dark: rgba(255, 255, 255, 0.16);
	--seg-txt-on: #F2F4F8;
	--ok: #6EE7A8;
	--err: #FF8095;
}
.theme-light {
	--bg: #EDF1F7;
	--bg-grad: radial-gradient(120% 80% at 10% -12%, #DCE6FA 0%, rgba(237, 241, 247, 0) 58%),
		radial-gradient(100% 70% at 95% 6%, #EBE2FB 0%, rgba(237, 241, 247, 0) 55%),
		linear-gradient(180deg, #F3F6FB 0%, #E8EDF6 100%);
	--text: #0B0D12;
	--text-dim: rgba(11, 13, 18, 0.58);
	--text-faint: rgba(11, 13, 18, 0.38);
	--glass-bg: rgba(255, 255, 255, 0.66);
	--glass-bg-2: rgba(255, 255, 255, 0.46);
	--glass-bd: rgba(255, 255, 255, 0.92);
	--glass-hl: rgba(255, 255, 255, 1);
	--glass-hl-btm: rgba(255, 255, 255, 0.55);
	--glass-rim: rgba(255, 255, 255, 0.65);
	--blur: 30px;
	--line: rgba(11, 13, 18, 0.055);
	--accent: #0A84FF;
	--accent-2: #7B5CFF;
	--blob-a: rgba(120, 170, 255, 0.42);
	--blob-b: rgba(178, 140, 255, 0.34);
	--blob-c: rgba(110, 214, 214, 0.28);
	--shadow: 0 14px 34px rgba(22, 34, 56, 0.10), 0 3px 8px rgba(22, 34, 56, 0.06);
	--seg-bg: rgba(255, 255, 255, 0.55);
	--seg-thumb: rgba(255, 255, 255, 0.95);
	--seg-thumb-dark: rgba(10, 132, 255, 1);
	--seg-txt-on: #0B0D12;
	--ok: #1A9E63;
	--err: #E0344F;
}

/* 透明玻璃（设置里切换，与首页共用同一个开关） */
.page.glass-clear.theme-dark {
	--glass-bg: rgba(255, 255, 255, 0.006);
	--glass-bg-2: rgba(255, 255, 255, 0.003);
	--glass-bd: rgba(255, 255, 255, 0.08);
	--glass-hl: rgba(255, 255, 255, 0.24);
	--glass-hl-btm: rgba(255, 255, 255, 0.05);
	--glass-rim: rgba(255, 255, 255, 0.03);
	--blur: 2px;
	--shadow: 0 8px 22px rgba(0, 0, 0, 0.12);
}

.page.glass-clear.theme-light {
	--glass-bg: rgba(255, 255, 255, 0.08);
	--glass-bg-2: rgba(255, 255, 255, 0.04);
	--glass-bd: rgba(255, 255, 255, 0.32);
	--glass-hl: rgba(255, 255, 255, 0.55);
	--glass-hl-btm: rgba(255, 255, 255, 0.14);
	--glass-rim: rgba(255, 255, 255, 0.20);
	--blur: 3px;
	--shadow: 0 8px 20px rgba(22, 34, 56, 0.04);
}

/* 透明玻璃：连反光和饱和度也收掉，避免“看起来很透但实际发白” */
.glass-clear .glass {
	-webkit-backdrop-filter: blur(var(--blur)) saturate(125%);
	backdrop-filter: blur(var(--blur)) saturate(125%);
}

.page {
	position: relative;
	min-height: 100vh;
	background-color: var(--bg);
	background-image: var(--bg-grad);
	background-size: cover;
	color: var(--text);
	overflow: hidden;
	transition: background-color 0.45s ease, color 0.45s ease;
}
/* 光斑：这些色块是毛玻璃的“底料”，必须保持大半径柔化，卡片后面才有可模糊的颜色变化。
   用固定尺寸 + transform 让浏览器把它单独合成一层，代价远低于全屏重绘。 */
.blob { position: fixed; border-radius: 50%; pointer-events: none; z-index: 0; opacity: 0.95; filter: blur(70px); transform: translate3d(0, 0, 0); will-change: transform; }
.blob-1 { top: -240rpx; left: -180rpx; width: 680rpx; height: 680rpx; background-image: radial-gradient(circle at 50% 50%, var(--blob-a) 0%, rgba(0,0,0,0) 68%); }
.blob-2 { top: 300rpx; right: -260rpx; width: 620rpx; height: 620rpx; background-image: radial-gradient(circle at 50% 50%, var(--blob-b) 0%, rgba(0,0,0,0) 70%); }
.blob-3 { bottom: -180rpx; left: 40rpx; width: 560rpx; height: 560rpx; background-image: radial-gradient(circle at 50% 50%, var(--blob-c) 0%, rgba(0,0,0,0) 70%); }
.content { position: relative; z-index: 1; padding: calc(var(--status-bar-height, 20px) + 16rpx) 32rpx calc(56rpx + env(safe-area-inset-bottom)); }

.glass {
	position: relative;
	border-radius: 24rpx;
	border: 1rpx solid var(--glass-bd);
	background-color: var(--glass-bg);
	background-image: linear-gradient(168deg, var(--glass-bg-2) 0%, rgba(255,255,255,0) 48%);
	backdrop-filter: blur(var(--blur)) saturate(180%);
	-webkit-backdrop-filter: blur(var(--blur)) saturate(180%);
	box-shadow: var(--shadow), inset 0 1rpx 0 var(--glass-hl), inset 0 -1rpx 0 var(--glass-hl-btm), inset 0 0 0 1rpx var(--glass-rim);
}

/* 顶栏 */
.topbar { position: relative; z-index: 20; display: flex; align-items: center; justify-content: space-between; margin-bottom: 28rpx; }
.back { position: relative; z-index: 21; width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--seg-bg); cursor: pointer; pointer-events: auto; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 0.15s ease, background-color 0.15s ease; }
.back:active, .back-hover { transform: scale(0.92); background: var(--glass-bd); }
.back-icon { font-size: 48rpx; line-height: 1; color: var(--text); margin-top: -8rpx; }
.brand { display: flex; align-items: center; gap: 12rpx; }
.brand-dot { width: 14rpx; height: 14rpx; border-radius: 50%; background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 0 16rpx var(--accent); }
.brand-text { font-size: 30rpx; font-weight: 700; letter-spacing: 1rpx; }
.topbar-right { display: flex; align-items: center; gap: 16rpx; }
.seg { position: relative; display: flex; width: 120rpx; height: 56rpx; border-radius: 28rpx; background: var(--seg-bg); align-items: center; }
.seg-thumb { position: absolute; top: 4rpx; left: 4rpx; width: 56rpx; height: 48rpx; border-radius: 24rpx; background: var(--seg-thumb); transition: left 0.28s cubic-bezier(0.2,0.8,0.2,1), background 0.28s; }
.seg-thumb-dark { left: 60rpx; }
.seg-item { flex: 1; text-align: center; z-index: 1; }
.seg-txt { font-size: 24rpx; color: var(--text-faint); }
.seg-txt-on { color: var(--seg-txt-on); font-weight: 700; }
.history-btn { position: relative; width: 64rpx; height: 64rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--seg-bg); }
.share-btn { width: 64rpx; height: 64rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--seg-bg); }
.share-icon { font-size: 30rpx; color: var(--text); line-height: 1; }
.history-icon { font-size: 34rpx; color: var(--text); }
.history-badge { position: absolute; top: -4rpx; right: -4rpx; min-width: 28rpx; height: 28rpx; padding: 0 6rpx; border-radius: 14rpx; background: var(--accent); color: #06121B; font-size: 18rpx; line-height: 28rpx; text-align: center; font-weight: 700; }

/* Hero */
.hero { margin: 8rpx 0 28rpx; }
.hero-title { display: block; font-size: 52rpx; font-weight: 800; letter-spacing: 1rpx; }
.hero-sub { display: block; margin-top: 10rpx; font-size: 24rpx; color: var(--text-dim); }

/* 状态 */
.status { padding: 20rpx 24rpx; margin-bottom: 24rpx; }
.status-txt { font-size: 26rpx; color: var(--text); }
.status-err .status-txt { color: var(--err); }
.status-ok .status-txt { color: var(--ok); }

/* 操作卡片 */
.action-grid { display: flex; gap: 16rpx; margin-bottom: 28rpx; }
.action-card { flex: 1; min-width: 0; padding: 28rpx 12rpx; display: flex; flex-direction: column; align-items: center; gap: 8rpx; }
.action-icon { width: 72rpx; height: 72rpx; border-radius: 22rpx; display: flex; align-items: center; justify-content: center; font-size: 40rpx; margin-bottom: 6rpx; }
.action-icon-scan { background: linear-gradient(135deg, rgba(127,214,255,0.25), rgba(169,160,255,0.25)); color: var(--accent); }
.action-icon-img { background: linear-gradient(135deg, rgba(169,160,255,0.25), rgba(255,179,209,0.25)); color: var(--accent-2); }
.action-icon-edit { background: linear-gradient(135deg, rgba(110,231,168,0.22), rgba(127,214,255,0.22)); color: var(--ok); }
.action-name { font-size: 26rpx; font-weight: 700; white-space: nowrap; }
.action-desc { font-size: 20rpx; color: var(--text-faint); max-width: 100%; text-align: center; line-height: 1.35; }

/* 摄像头 */
.camera { margin-bottom: 24rpx; overflow: hidden; }
.camera-stage { width: 100%; height: 520rpx; background: #000; }
.camera-mask { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.camera-frame { position: relative; width: 420rpx; height: 420rpx; border: 2rpx solid rgba(255,255,255,0.35); border-radius: 20rpx; }
.camera-corner { position: absolute; width: 40rpx; height: 40rpx; border-color: var(--accent); border-style: solid; }
.camera-corner.tl { top: -2rpx; left: -2rpx; border-width: 4rpx 0 0 4rpx; border-radius: 8rpx 0 0 0; }
.camera-corner.tr { top: -2rpx; right: -2rpx; border-width: 4rpx 4rpx 0 0; border-radius: 0 8rpx 0 0; }
.camera-corner.bl { bottom: -2rpx; left: -2rpx; border-width: 0 0 4rpx 4rpx; border-radius: 0 0 0 8rpx; }
.camera-corner.br { bottom: -2rpx; right: -2rpx; border-width: 0 4rpx 4rpx 0; border-radius: 0 0 8rpx 0; }
.camera-actions { display: flex; gap: 16rpx; padding: 20rpx; }
.cam-btn { flex: 1; text-align: center; padding: 18rpx; border-radius: 16rpx; background: var(--seg-bg); font-size: 24rpx; }
.cam-btn-stop { color: var(--err); }

.progress { padding: 18rpx 24rpx; margin-bottom: 20rpx; }
.progress-txt { font-size: 24rpx; color: var(--accent); }

/* 分区 */
.section { display: flex; align-items: baseline; justify-content: space-between; margin: 32rpx 4rpx 18rpx; }
.section-title { font-size: 30rpx; font-weight: 700; }
.section-hint { font-size: 22rpx; color: var(--text-faint); }

/* 结果卡 */
.result-card { padding: 32rpx 28rpx; }
.result-main { display: flex; flex-direction: column; align-items: center; gap: 10rpx; }
.result-label { font-size: 22rpx; color: var(--text-dim); }
.result-value { font-size: 84rpx; font-weight: 800; letter-spacing: -2rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); -webkit-background-clip: text; background-clip: text; color: transparent; line-height: 1.15; }
.result-tag { padding: 8rpx 24rpx; border-radius: 20rpx; font-size: 22rpx; font-weight: 700; background: var(--seg-bg); }
.tag-tall { color: var(--ok); }
.tag-mid { color: var(--accent); }
.tag-short { color: var(--accent-2); }
.height-bar { margin-top: 32rpx; position: relative; height: 60rpx; }
.height-bar-track { position: absolute; top: 12rpx; left: 0; right: 0; height: 12rpx; border-radius: 6rpx; background: linear-gradient(90deg, var(--ok) 0%, var(--accent) 50%, var(--accent-2) 100%); opacity: 0.75; }
.height-bar-thumb { position: absolute; top: 4rpx; width: 28rpx; height: 28rpx; margin-left: -14rpx; border-radius: 50%; background: var(--text); box-shadow: 0 0 0 4rpx var(--glass-bg), 0 2rpx 10rpx rgba(0,0,0,0.3); transition: left 0.4s ease; }
.height-bar-ends { position: absolute; top: 34rpx; left: 0; right: 0; display: flex; justify-content: space-between; font-size: 20rpx; color: var(--text-faint); }
.result-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16rpx; margin-top: 28rpx; }
.result-cell { padding: 20rpx; border-radius: 18rpx; background: var(--seg-bg); display: flex; flex-direction: column; gap: 8rpx; }
.cell-label { font-size: 20rpx; color: var(--text-faint); }
.cell-value { font-size: 30rpx; font-weight: 700; }

/* 穿搭 */
.outfit-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14rpx; }
.outfit-item { padding: 14rpx 6rpx; display: flex; flex-direction: column; align-items: center; gap: 6rpx; }
.outfit-thumb { position: relative; width: 84rpx; height: 84rpx; border-radius: 16rpx; background: var(--seg-bg); display: flex; align-items: center; justify-content: center; overflow: visible; }
.outfit-img { width: 76rpx; height: 76rpx; }
.outfit-ph { font-size: 36rpx; color: var(--text-faint); font-weight: 700; }
.dye-dots { position: absolute; bottom: -6rpx; right: -6rpx; display: flex; gap: 2rpx; }
.dye-dot { width: 18rpx; height: 18rpx; border-radius: 50%; border: 2rpx solid var(--bg); }
.outfit-slot { font-size: 18rpx; color: var(--text-faint); }
.outfit-name { font-size: 18rpx; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }

/* 操作按钮 */
.result-actions { display: flex; gap: 16rpx; margin-top: 28rpx; }
.pill-btn { flex: 1; text-align: center; padding: 22rpx; border-radius: 999rpx; background: var(--seg-bg); font-size: 26rpx; font-weight: 600; }
.pill-primary { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: #06121B; }

/* 空状态 */
.empty { padding: 72rpx 32rpx; display: flex; flex-direction: column; align-items: center; gap: 14rpx; }
.empty-icon { width: 110rpx; height: 110rpx; border-radius: 32rpx; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, rgba(127,214,255,0.2), rgba(169,160,255,0.2)); font-size: 52rpx; font-weight: 800; color: var(--accent); margin-bottom: 10rpx; }
.empty-title { font-size: 30rpx; font-weight: 700; }
.empty-desc { font-size: 23rpx; color: var(--text-dim); text-align: center; }

/* 统计 */
.stats-grid { display: flex; padding: 28rpx 12rpx; }
.stat-cell { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8rpx; }
.stat-value { font-size: 38rpx; font-weight: 800; color: var(--accent); }
.stat-label { font-size: 20rpx; color: var(--text-faint); }

.footer { text-align: center; margin-top: 40rpx; font-size: 20rpx; color: var(--text-faint); }

/* 弹层 */
.mask { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,0.5); display: flex; align-items: flex-end; backdrop-filter: blur(6rpx); }
.sheet { width: 100%; padding: 20rpx 32rpx calc(48rpx + env(safe-area-inset-bottom)); border-radius: 32rpx 32rpx 0 0; }
.sheet-tall { max-height: 78vh; }
.sheet-grip { width: 72rpx; height: 8rpx; border-radius: 4rpx; background: var(--glass-bd); margin: 0 auto 24rpx; }
.sheet-title { font-size: 32rpx; font-weight: 700; }
.sheet-head { display: flex; justify-content: space-between; align-items: center; }
.sheet-clear { font-size: 24rpx; color: var(--err); }
.manual-input { width: 100%; min-height: 200rpx; margin: 24rpx 0; padding: 20rpx; box-sizing: border-box; border-radius: 18rpx; background: var(--seg-bg); color: var(--text); font-size: 26rpx; }
.sheet-actions { display: flex; gap: 16rpx; }
.history-list { max-height: 60vh; margin-top: 20rpx; }
.history-item { display: flex; align-items: center; justify-content: space-between; padding: 22rpx 8rpx; border-bottom: 1rpx solid var(--line); }
.history-info { display: flex; flex-direction: column; gap: 6rpx; }
.history-cur { font-size: 32rpx; font-weight: 700; }
.history-time { font-size: 20rpx; color: var(--text-faint); }
.history-del { width: 56rpx; height: 56rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--seg-bg); color: var(--text-dim); }
.history-empty { padding: 80rpx 0; text-align: center; color: var(--text-faint); font-size: 26rpx; }
.outfit-detail { display: flex; flex-direction: column; align-items: center; gap: 14rpx; margin-top: 28rpx; }
.detail-img { width: 240rpx; height: 240rpx; }
.detail-name { font-size: 34rpx; font-weight: 700; }
.detail-en { font-size: 22rpx; color: var(--text-faint); }
.detail-dyes { display: flex; align-items: center; gap: 10rpx; margin-top: 10rpx; }
.detail-dye { width: 40rpx; height: 40rpx; border-radius: 50%; border: 2rpx solid var(--glass-bd); }
.detail-dye-txt { font-size: 22rpx; color: var(--text-dim); }
.toast { position: fixed; left: 50%; bottom: 120rpx; transform: translateX(-50%); z-index: 100; padding: 18rpx 36rpx; border-radius: 999rpx; background: rgba(0,0,0,0.78); color: #fff; font-size: 26rpx; }
</style>
