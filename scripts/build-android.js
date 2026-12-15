/**
 * 内置 H5（Android assets/www）构建脚本
 * ------------------------------------------------------------------
 * 和 build-pages.js（GitHub Pages，base=/sky-guide/）的区别：
 *  · base 必须是 './'：端上走 file:///android_asset/www/index.html，绝对路径会全部 404
 *  · 接口地址必须用绝对地址 https://api.t1qq.com/api（file:// 下没有 /api 代理）
 *  · 强制清空 VITE_API_KEY：Android 的密钥由原生 JS 桥在运行时注入，
 *    产物里一旦写入明文密钥就会随 assets/www 提交进仓库（历史事故）
 *
 * 用法：npm run build:android
 *       SKY_GUIDE_ASSETS=<目标目录> 可覆盖同步目标
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist', 'build', 'h5');
const target =
	process.env.SKY_GUIDE_ASSETS ||
	path.resolve(root, '..', 'sky-guide-android', 'app', 'src', 'main', 'assets', 'www');

const env = {
	...process.env,
	NODE_ENV: 'production',
	UNI_PLATFORM: 'h5',
	H5_BASE: './',
	VITE_API_BASE: process.env.VITE_API_BASE || 'https://api.t1qq.com/api',
	// 密钥不进产物：Android 走原生注入
	VITE_API_KEY: ''
};

console.log('[build:android] base=./  api=', env.VITE_API_BASE);
console.log('[build:android] VITE_API_KEY 已强制置空（密钥由原生 SkyNativeBridge 运行时注入）');

const r = spawnSync(process.execPath, [path.join(__dirname, 'run-uni.js'), 'build'], {
	cwd: root,
	stdio: 'inherit',
	env
});

if (r.status !== 0) {
	console.error('[build:android] H5 构建失败，退出码', r.status);
	process.exit(r.status || 1);
}

const indexHtml = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtml)) {
	console.error('[build:android] 未找到构建产物：', indexHtml);
	process.exit(1);
}

// 产物自检：资源必须走相对路径，且不得含明文密钥
const html = fs.readFileSync(indexHtml, 'utf8');
const badAbs = /(?:src|href)="\/(?!\/)/.test(html);
if (badAbs) {
	console.error('[build:android] 产物中包含绝对根路径资源引用，file:// 下会 404');
	process.exit(1);
}

/**
 * 同步到 Android 仓库：先清空目标目录再整体拷贝，避免上一版残留的 hash 文件被打包。
 */
if (!fs.existsSync(target)) {
	console.error('[build:android] 未找到 Android assets 目录：', target);
	process.exit(1);
}

for (const name of fs.readdirSync(target)) {
	fs.rmSync(path.join(target, name), { recursive: true, force: true });
}
fs.cpSync(distDir, target, { recursive: true });

const leaked = [];
const walk = dir => {
	for (const name of fs.readdirSync(dir)) {
		const p = path.join(dir, name);
		const st = fs.statSync(p);
		if (st.isDirectory()) walk(p);
		else if (/\.(js|html|css|json)$/.test(name)) {
			const text = fs.readFileSync(p, 'utf8');
			if (/t1qq[\s\S]{0,80}key=[A-Za-z0-9]{8,}/.test(text)) leaked.push(p);
		}
	}
};
walk(target);

if (leaked.length) {
	console.error('[build:android] 产物疑似含明文密钥，已中断：', leaked.join(', '));
	process.exit(1);
}

console.log('[build:android] 已同步到', target);
