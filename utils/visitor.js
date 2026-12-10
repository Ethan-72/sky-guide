// 访客编号：每台设备生成一个隐藏 ID，用来识别是不是同一个人反复留言
// 只存在本机浏览器里，换设备/清缓存会变，拿不到真实姓名

const KEY = 'sky_guest_visitor_id'
const NICK_KEY = 'sky_guest_nickname'

// 昵称：第一次进来取一次，之后跟着设备记住
export function getNickname() {
  try {
    return (uni.getStorageSync(NICK_KEY) || '').trim()
  } catch (e) {
    return ''
  }
}

export function setNickname(nick) {
  try {
    uni.setStorageSync(NICK_KEY, (nick || '').trim())
  } catch (e) {
    // 存储失败就只在本次生效
  }
}

export function getVisitorId() {
  let id = ''
  try {
    id = uni.getStorageSync(KEY) || ''
  } catch (e) {
    id = ''
  }
  if (!id) {
    id = 'v_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    try {
      uni.setStorageSync(KEY, id)
    } catch (e) {
      // 存储失败也没关系，只是这次的编号不会被记住
    }
  }
  return id
}
