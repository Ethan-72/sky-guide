/**
 * 分享本网站
 * ------------------------------------------------------------------
 * 手机：支持 navigator.share 时弹出系统分享面板（微信/QQ/系统分享等）
 * 电脑：不支持系统分享时，把链接复制到剪贴板并提示
 */
const SHARE_URL = 'https://ethan-72.github.io/sky-guide/'
const SHARE_TITLE = 'Sky Guide · 光遇每日任务攻略'
const SHARE_TEXT = '每日任务、攻略图、留言板，光遇小伙伴看过来～'

export function shareSite() {
  // 手机：优先用系统分享面板
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    navigator
      .share({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL })
      .catch(() => {
        // 用户取消分享，静默处理，不报错
      })
    return
  }

  // 电脑：复制链接
  copyText(SHARE_URL).then(ok => {
    uni.showToast({
      title: ok ? '链接已复制，发给朋友吧' : '复制失败，请手动复制',
      icon: 'none',
      duration: 2200
    })
  })
}

function copyText(text) {
  return new Promise(resolve => {
    // #ifdef H5
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard
        .writeText(text)
        .then(() => resolve(true))
        .catch(() => resolve(fallbackCopy(text)))
      return
    }
    resolve(fallbackCopy(text))
    // #endif
  })
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch (e) {
    return false
  }
}
