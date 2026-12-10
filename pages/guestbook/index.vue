<template>
  <view class="gb-page">
    <view class="gb-header">
      <view class="gb-header-top">
        <view class="gb-header-left">
          <view class="gb-back-btn" @tap="goBack">
            <text class="gb-back-icon">‹</text>
          </view>
          <view @tap="onTitleTap">
            <text class="gb-title">留言板 (◕ᴗ◕✿)</text>
            <text class="gb-sub">一起聊聊光遇</text>
          </view>
        </view>
        <view class="gb-share-btn" @tap="onShareSite">
          <text class="gb-share-icon">&#8599;</text>
        </view>
      </view>
    </view>

    <view class="gb-list">
      <view v-if="loading" class="gb-state">加载中…</view>
      <view v-else-if="loadError" class="gb-state gb-error" @tap="loadMessages">
        {{ loadError }}，点我重试
      </view>
      <view v-else-if="!mainMessages.length" class="gb-state">
        还没有留言，来发第一条吧 (´･ω･`)
      </view>

      <view v-for="m in mainMessages" :key="m.id" class="gb-card" @tap="openReply(m.id)">
        <view class="gb-card-top">
          <text class="gb-nick">{{ m.nickname }}</text>
          <text class="gb-time">{{ formatTime(m.created_at) }}</text>
        </view>
        <text class="gb-content">{{ m.content }}</text>
        <text v-if="!cardHasReplyBox(m)" class="gb-reply-hint">点击留言可以回复喔 ovo</text>

        <view v-if="replyTree(m.id).length" class="gb-replies">
          <view
            v-for="r in replyTree(m.id)"
            :key="r.id"
            class="gb-reply-item"
            :class="{ 'gb-reply-active': replyTo === r.id }"
            :style="{ marginLeft: r._level * 32 + 'rpx' }"
            @tap.stop="openReply(r.id)"
          >
            <view class="gb-reply-top">
              <view class="gb-reply-nick-wrap">
                <text class="gb-reply-nick">{{ r.nickname }}</text>
                <text class="gb-reply-to">↳ 回复 @{{ r._replyTo }}</text>
              </view>
              <text class="gb-reply-time">{{ formatTime(r.created_at) }}</text>
            </view>
            <text class="gb-reply-content">{{ r.content }}</text>
          </view>
        </view>

        <view v-if="cardHasReplyBox(m)" class="gb-reply-compose" @tap.stop>
          <text class="gb-reply-target">正在回复 @{{ replyTargetNick() }}</text>
          <textarea
            class="gb-reply-textarea"
            v-model="replyContent"
            placeholder="回复这条留言…"
            :maxlength="500"
          />
          <view class="gb-reply-actions">
            <text class="gb-reply-cancel" @tap="closeReply">取消</text>
            <button
              class="gb-reply-send"
              :disabled="sendingReply || !replyContent.trim()"
              @tap="sendReply(m.id)"
            >
              {{ sendingReply ? '发送中…' : '发送回复' }}
            </button>
          </view>
          <text v-if="replyError" class="gb-send-error">{{ replyError }}</text>
        </view>
      </view>
    </view>

    <view class="gb-compose">
      <view class="gb-nick-row" @tap="openNicknameDialog">
        <text class="gb-nick-label">我的昵称</text>
        <text class="gb-nick-value">{{ myNickname }}</text>
        <text class="gb-nick-edit">修改 ›</text>
      </view>
      <textarea
        class="gb-textarea"
        v-model="content"
        placeholder="说点什么…（最多 500 字）"
        :maxlength="500"
      />
      <view class="gb-compose-row">
        <text class="gb-count">{{ content.length }}/500</text>
        <button
          class="gb-send"
          :disabled="sending || !content.trim()"
          @tap="sendMessage"
        >
          {{ sending ? '发送中… (´･ω･`)' : '发送 ✿' }}
        </button>
      </view>
      <text v-if="sendError" class="gb-send-error">{{ sendError }}</text>
    </view>

    <!-- 取昵称弹窗：首次进入必须取一个，绑定设备 -->
    <view v-if="nickDialogOpen" class="nd-mask" @tap.stop>
      <view class="nd-panel">
        <block v-if="nickMode === 'nick'">
          <text class="nd-title">取个昵称吧 (◕ᴗ◕✿)</text>
          <input
            class="nd-input"
            v-model="nickDraft"
            @input="onNickInput"
            placeholder="输入你的昵称"
            :maxlength="30"
          />
          <button class="nd-btn" :disabled="!nickDraft.trim()" @tap="saveNickname">
            确定
          </button>
        </block>
        <block v-else>
          <text class="nd-title">管理员验证</text>
          <text class="nd-tip">请输入管理员密码</text>
          <input
            class="nd-input"
            v-model="adminPassword"
            password
            placeholder="密码"
          />
          <button class="nd-btn" :disabled="adminLoading" @tap="adminLoginFromNick">
            {{ adminLoading ? '验证中…' : '进入' }}
          </button>
          <text v-if="adminError" class="ad-error">{{ adminError }}</text>
          <text class="nd-back" @tap="backToNick">返回取昵称</text>
        </block>
      </view>
    </view>

    <!-- 隐藏的管理面板：连点标题 8 下弹出，界面上没有任何提示 -->
    <view v-if="adminPanelOpen" class="ad-mask" @tap.stop>
      <view class="ad-panel">
        <view class="ad-head">
          <text class="ad-title">管理面板</text>
          <text class="ad-close" @tap="closeAdmin">×</text>
        </view>

        <view v-if="!adminUser" class="ad-login">
          <text class="ad-tip">管理员登录</text>
          <input class="ad-input" v-model="adminEmail" placeholder="管理员邮箱" />
          <input class="ad-input" v-model="adminPassword" placeholder="密码" password />
          <button class="ad-btn" :disabled="adminLoading" @tap="adminLogin">
            {{ adminLoading ? '登录中…' : '登录' }}
          </button>
          <text v-if="adminError" class="ad-error">{{ adminError }}</text>
        </view>

        <view v-else class="ad-body">
          <text class="ad-summary">共 {{ messages.length }} 条留言 · {{ adminGroups.length }} 个访客设备</text>
          <scroll-view scroll-y class="ad-list">
            <view v-for="g in adminGroups" :key="g.id" class="ad-group">
              <view class="ad-group-head">
                <text class="ad-gid">设备 {{ g.id === 'unknown' ? '未知' : g.id.slice(-8) }}</text>
                <text class="ad-gcount">{{ g.count }} 条</text>
              </view>
              <view v-for="m in g.items" :key="m.id" class="ad-item">
                <view class="ad-item-top">
                  <text class="ad-nick">{{ m.nickname }} · {{ formatTime(m.created_at) }}</text>
                  <text class="ad-del" @tap="deleteMessage(m.id, m.content)">删除</text>
                </view>
                <text class="ad-content">{{ m.content }}</text>
              </view>
            </view>
          </scroll-view>
          <text v-if="adminError" class="ad-error">{{ adminError }}</text>
          <text class="ad-logout" @tap="adminLogout">退出登录</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { supabase } from '../../utils/supabase.js'
import { shareSite } from '../../utils/share-site.js'
import { getVisitorId, getNickname, setNickname } from '../../utils/visitor.js'

function onShareSite() {
  shareSite()
}

function goBack() {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
  if (pages.length > 1) {
    uni.navigateBack()
  } else {
    uni.reLaunch({ url: '/pages/index/index' })
  }
}

const messages = ref([])
const loading = ref(true)
const loadError = ref('')
const sending = ref(false)
const sendError = ref('')
const content = ref('')

// 昵称绑定设备，首次进入必须取一个
const myNickname = ref('')
const nickDialogOpen = ref(false)
const nickDraft = ref('')
const nickMode = ref('nick') // nick=取昵称，admin=暗号触发的密码输入
let secretArmed = false // 只有手动改动过输入内容才检测暗号，自动填入的不算

function openNicknameDialog() {
  nickDraft.value = myNickname.value || ''
  nickMode.value = 'nick'
  adminError.value = ''
  secretArmed = false
  nickDialogOpen.value = true
}

function saveNickname() {
  const n = nickDraft.value.trim()
  if (!n) return
  setNickname(n)
  myNickname.value = n
  nickDialogOpen.value = false
}

function backToNick() {
  nickMode.value = 'nick'
  adminPassword.value = ''
  adminError.value = ''
  nickDraft.value = myNickname.value || ''
  secretArmed = false
}

// 暗号：昵称框里手动输入 root@sky.com，切换成管理员密码输入
function onNickInput(e) {
  const val = (e && e.detail ? e.detail.value : nickDraft.value) || ''
  if (val !== (myNickname.value || '')) secretArmed = true
  if (secretArmed && val.trim().toLowerCase().replace(/\s+/g, '') === 'root@sky.com') {
    nickMode.value = 'admin'
    adminEmail.value = 'root@sky.com'
    adminPassword.value = ''
    adminError.value = ''
  }
}

async function adminLoginFromNick() {
  if (!adminPassword.value) {
    adminError.value = '请输入密码'
    return
  }
  adminLoading.value = true
  adminError.value = ''
  const { data, error } = await supabase.auth.signInWithPassword({
    email: 'root@sky.com',
    password: adminPassword.value
  })
  adminLoading.value = false
  if (error) {
    adminError.value = '密码不对'
  } else {
    adminUser.value = data.user || null
    adminPassword.value = ''
    nickDialogOpen.value = false
    nickMode.value = 'nick'
    adminPanelOpen.value = true
  }
}

const replyTo = ref('')
const replyContent = ref('')
const sendingReply = ref(false)
const replyError = ref('')

// ---- 隐藏管理面板 ----
const adminPanelOpen = ref(false)
const adminUser = ref(null)
const adminEmail = ref('')
const adminPassword = ref('')
const adminError = ref('')
const adminLoading = ref(false)
let titleTaps = 0
let lastTitleTap = 0

function onTitleTap() {
  const now = Date.now()
  if (now - lastTitleTap > 2000) titleTaps = 0
  lastTitleTap = now
  titleTaps++
  if (titleTaps >= 8) {
    titleTaps = 0
    adminPanelOpen.value = true
    adminError.value = ''
    checkAdminSession()
  }
}

function closeAdmin() {
  adminPanelOpen.value = false
}

async function checkAdminSession() {
  const { data } = await supabase.auth.getUser()
  adminUser.value = data && data.user ? data.user : null
}

async function adminLogin() {
  if (!adminEmail.value.trim() || !adminPassword.value) {
    adminError.value = '请填写邮箱和密码'
    return
  }
  adminLoading.value = true
  adminError.value = ''
  const { data, error } = await supabase.auth.signInWithPassword({
    email: adminEmail.value.trim(),
    password: adminPassword.value
  })
  if (error) {
    adminError.value = '登录失败：' + error.message
  } else {
    adminUser.value = data.user || null
    adminPassword.value = ''
  }
  adminLoading.value = false
}

async function adminLogout() {
  await supabase.auth.signOut()
  adminUser.value = null
}

function deleteMessage(id, content) {
  const preview = (content || '').slice(0, 12) + ((content || '').length > 12 ? '…' : '')
  uni.showModal({
    title: '确认删除',
    content: '确定删除这条留言吗？\n「' + preview + '」\n删除后无法恢复。',
    confirmText: '删除',
    confirmColor: '#ff6b6b',
    success: async (res) => {
      if (!res.confirm) return
      const { error } = await supabase.from('messages').delete().eq('id', id)
      if (error) {
        adminError.value = '删除失败：' + error.message
      } else {
        adminError.value = ''
        uni.showToast({ icon: 'success', title: '已删除' })
        await loadMessages()
      }
    }
  })
}

// 按访客编号分组，方便看出是不是同一个人在刷屏
const adminGroups = computed(() => {
  const map = {}
  for (const m of messages.value) {
    const vid = m.visitor_id || 'unknown'
    if (!map[vid]) map[vid] = { id: vid, count: 0, items: [] }
    map[vid].count++
    map[vid].items.push(m)
  }
  return Object.values(map).sort((a, b) => b.count - a.count)
})

// 主留言（没有被回复的），最新在最上面
const mainMessages = computed(() =>
  messages.value
    .filter(m => !m.parent_id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
)

// 递归构建楼中楼：返回某条留言下所有层级的回复，每条带 _level 表示缩进层级
function replyTree(rootId) {
  const result = []
  const root = messages.value.find(m => m.id === rootId)
  function walk(parentId, level, parentNick) {
    const children = messages.value
      .filter(m => m.parent_id === parentId)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    for (const c of children) {
      result.push({ ...c, _level: level, _replyTo: parentNick })
      walk(c.id, level + 1, c.nickname)
    }
  }
  walk(rootId, 0, root ? root.nickname : '')
  return result
}

// 正在回复的那条留言的昵称（用于显示"正在回复 @谁"）
function replyTargetNick() {
  const target = messages.value.find(m => m.id === replyTo.value)
  return target ? target.nickname : (replyTo.value ? '匿名' : '')
}

// 回复框应该显示在哪个主留言卡片下：回复目标是主留言本身，或它的任意后代
function cardHasReplyBox(mainMsg) {
  if (replyTo.value === mainMsg.id) return true
  return replyTree(mainMsg.id).some(r => r.id === replyTo.value)
}

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const p = n => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function loadMessages() {
  loading.value = true
  loadError.value = ''
  let { data, error } = await supabase
    .from('messages')
    .select('id, content, nickname, created_at, parent_id, visitor_id')
    .order('created_at', { ascending: true })
    .limit(200)
  // SQL 还没跑（列不存在）时回退到基础列，保证页面先能显示
  if (error && /column|does not exist/i.test(error.message || '')) {
    const fb = await supabase
      .from('messages')
      .select('id, content, nickname, created_at')
      .order('created_at', { ascending: true })
      .limit(200)
    data = fb.data
    error = fb.error
  }
  if (error) {
    loadError.value = '加载失败'
  } else {
    messages.value = data || []
  }
  loading.value = false
}

async function sendMessage() {
  const text = content.value.trim()
  if (!text) return
  if (!myNickname.value) {
    openNicknameDialog()
    return
  }
  sending.value = true
  sendError.value = ''
  const { error } = await supabase.from('messages').insert({
    content: text,
    nickname: myNickname.value || '匿名',
    visitor_id: getVisitorId()
  })
  if (error) {
    sendError.value = '发送失败：' + error.message
  } else {
    content.value = ''
    await loadMessages()
  }
  sending.value = false
}

function openReply(id) {
  if (replyTo.value === id) {
    closeReply()
    return
  }
  replyTo.value = id
  replyNickname.value = ''
  replyContent.value = ''
  replyError.value = ''
}

function closeReply() {
  replyTo.value = ''
  replyContent.value = ''
  replyError.value = ''
}

async function sendReply(parentId) {
  const text = replyContent.value.trim()
  if (!text) return
  if (!myNickname.value) {
    openNicknameDialog()
    return
  }
  sendingReply.value = true
  replyError.value = ''
  const { error } = await supabase.from('messages').insert({
    content: text,
    nickname: myNickname.value || '匿名',
    parent_id: parentId,
    visitor_id: getVisitorId()
  })
  if (error) {
    if (/foreign key|parent_id/i.test(error.message || '')) {
      replyError.value = '这条留言已经被删除了，刷新一下页面吧 (´･ω･`)'
    } else {
      replyError.value = '发送失败：' + error.message
    }
  } else {
    closeReply()
    await loadMessages()
  }
  sendingReply.value = false
}

// 首次进入：读设备昵称，没有就强制取一个
myNickname.value = getNickname()
if (!myNickname.value) {
  nickDraft.value = ''
  nickDialogOpen.value = true
}

loadMessages()
</script>

<style scoped>
.gb-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 24rpx 24rpx 60rpx;
  background: #07090e;
  color: #e8eaf0;
}
.gb-header { padding: 16rpx 8rpx 28rpx; }
.gb-header-top { display: flex; justify-content: space-between; align-items: center; }
.gb-header-left { display: flex; align-items: center; gap: 12rpx; }
.gb-back-btn {
  width: 60rpx;
  height: 60rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.06);
}
.gb-back-icon { font-size: 44rpx; line-height: 1; color: #e8eaf0; }
.gb-title { display: block; font-size: 44rpx; font-weight: 600; }
.gb-sub { display: block; font-size: 24rpx; color: #8b90a0; margin-top: 8rpx; }
.gb-share-btn {
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
}
.gb-share-icon { font-size: 32rpx; color: #cfd6ff; line-height: 1; }
.gb-state { padding: 60rpx 0; text-align: center; color: #8b90a0; font-size: 28rpx; }
.gb-error { color: #ff8b8b; }
.gb-card {
  background: rgba(255, 255, 255, 0.06);
  border-radius: 20rpx;
  padding: 24rpx;
  margin-bottom: 20rpx;
}
.gb-card-top { display: flex; justify-content: space-between; align-items: center; }
.gb-nick { font-size: 28rpx; font-weight: 600; color: #cfd6ff; }
.gb-time { font-size: 22rpx; color: #8b90a0; }
.gb-content { display: block; font-size: 30rpx; line-height: 1.6; margin-top: 16rpx; word-break: break-all; }
.gb-reply-hint {
  display: block;
  margin-top: 14rpx;
  font-size: 22rpx;
  color: #6f7690;
}
.gb-replies {
  margin-top: 18rpx;
  padding-left: 20rpx;
  border-left: 3rpx solid rgba(154, 166, 255, 0.3);
}
.gb-reply-item {
  padding: 14rpx 16rpx;
  border-bottom: 1rpx solid rgba(255, 255, 255, 0.06);
  border-radius: 10rpx;
  transition: background 0.15s;
}
.gb-reply-active { background: rgba(154, 166, 255, 0.14); }
.gb-reply-top { display: flex; justify-content: space-between; align-items: center; }
.gb-reply-nick-wrap { display: flex; align-items: center; gap: 12rpx; flex-wrap: wrap; }
.gb-reply-nick { font-size: 26rpx; font-weight: 600; color: #cfd6ff; }
.gb-reply-to { font-size: 22rpx; color: #8b90a0; }
.gb-reply-time { font-size: 20rpx; color: #8b90a0; }
.gb-reply-content { display: block; font-size: 26rpx; line-height: 1.6; margin-top: 8rpx; word-break: break-all; }
.gb-reply-compose {
  margin-top: 18rpx;
  padding: 18rpx;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 14rpx;
}
.gb-reply-target { display: block; font-size: 24rpx; color: #9aa6ff; margin-bottom: 12rpx; }
.gb-reply-input {
  width: 100%;
  box-sizing: border-box;
  height: 72rpx;
  line-height: 72rpx;
  padding: 0 16rpx;
  background: rgba(255, 255, 255, 0.08);
  color: #e8eaf0;
  border-radius: 12rpx;
  font-size: 26rpx;
  margin-bottom: 12rpx;
}
.gb-reply-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 120rpx;
  line-height: 1.6;
  padding: 16rpx;
  background: rgba(255, 255, 255, 0.08);
  color: #e8eaf0;
  border-radius: 12rpx;
  font-size: 26rpx;
}
.gb-reply-actions { display: flex; justify-content: flex-end; align-items: center; gap: 20rpx; margin-top: 12rpx; }
.gb-reply-cancel { font-size: 26rpx; color: #8b90a0; }
.gb-reply-send {
  margin: 0;
  background: #6a7cff;
  color: #fff;
  font-size: 26rpx;
  border-radius: 999rpx;
  padding: 8rpx 32rpx;
  line-height: 1.8;
}
.gb-reply-send[disabled] { background: #3a3f52; color: #8b90a0; }
.gb-compose {
  margin-top: 24rpx;
  padding: 24rpx;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 20rpx;
}
.gb-nick-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 4rpx 4rpx 18rpx;
}
.gb-nick-label { font-size: 24rpx; color: #8b90a0; }
.gb-nick-value { font-size: 28rpx; font-weight: 600; color: #cfd6ff; flex: 1; }
.gb-nick-edit { font-size: 24rpx; color: #9aa6ff; }
.gb-textarea {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255, 255, 255, 0.08);
  color: #e8eaf0;
  border-radius: 14rpx;
  font-size: 28rpx;
  margin-bottom: 16rpx;
  min-height: 160rpx;
  line-height: 1.6;
  padding: 18rpx;
}
.gb-compose-row { display: flex; justify-content: space-between; align-items: center; }
.gb-count { font-size: 22rpx; color: #8b90a0; }
.gb-send {
  margin: 0;
  background: #6a7cff;
  color: #fff;
  font-size: 28rpx;
  border-radius: 999rpx;
  padding: 10rpx 48rpx;
  line-height: 1.8;
}
.gb-send[disabled] { background: #3a3f52; color: #8b90a0; }
.gb-send-error { display: block; color: #ff8b8b; font-size: 24rpx; margin-top: 16rpx; }

/* ---- 取昵称弹窗 ---- */
.nd-mask {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32rpx;
}
.nd-panel {
  width: 100%;
  box-sizing: border-box;
  background: #12151f;
  border: 1rpx solid rgba(255, 255, 255, 0.1);
  border-radius: 24rpx;
  padding: 40rpx 32rpx;
  display: flex;
  flex-direction: column;
}
.nd-title { font-size: 38rpx; font-weight: 600; text-align: center; }
.nd-tip { font-size: 24rpx; color: #8b90a0; text-align: center; margin: 16rpx 0 32rpx; line-height: 1.6; }
.nd-input {
  width: 100%;
  box-sizing: border-box;
  height: 84rpx;
  line-height: 84rpx;
  padding: 0 20rpx;
  background: rgba(255, 255, 255, 0.08);
  color: #e8eaf0;
  border-radius: 12rpx;
  font-size: 28rpx;
}
.nd-btn {
  margin: 24rpx 0 0;
  background: #6a7cff;
  color: #fff;
  font-size: 30rpx;
  border-radius: 999rpx;
  line-height: 2.4;
}
.nd-btn[disabled] { background: #3a3f52; color: #8b90a0; }
.nd-back { display: block; text-align: center; font-size: 24rpx; color: #8b90a0; margin-top: 24rpx; }

/* ---- 隐藏管理面板 ---- */
.ad-mask {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.75);
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32rpx;
}
.ad-panel {
  width: 100%;
  max-height: 80vh;
  box-sizing: border-box;
  background: #12151f;
  border: 1rpx solid rgba(255, 255, 255, 0.1);
  border-radius: 24rpx;
  padding: 28rpx;
  display: flex;
  flex-direction: column;
}
.ad-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20rpx; }
.ad-title { font-size: 34rpx; font-weight: 600; }
.ad-close { font-size: 48rpx; line-height: 1; color: #8b90a0; }
.ad-login { display: flex; flex-direction: column; }
.ad-tip { font-size: 26rpx; color: #8b90a0; margin-bottom: 16rpx; }
.ad-input {
  width: 100%;
  box-sizing: border-box;
  height: 80rpx;
  line-height: 80rpx;
  padding: 0 18rpx;
  background: rgba(255, 255, 255, 0.08);
  color: #e8eaf0;
  border-radius: 12rpx;
  font-size: 28rpx;
  margin-bottom: 16rpx;
}
.ad-btn {
  margin: 8rpx 0 0;
  background: #6a7cff;
  color: #fff;
  font-size: 28rpx;
  border-radius: 999rpx;
  line-height: 2.2;
}
.ad-btn[disabled] { background: #3a3f52; color: #8b90a0; }
.ad-error { display: block; color: #ff8b8b; font-size: 24rpx; margin-top: 16rpx; }
.ad-body { display: flex; flex-direction: column; }
.ad-summary { font-size: 24rpx; color: #8b90a0; margin-bottom: 16rpx; }
.ad-list { max-height: 56vh; }
.ad-group { margin-bottom: 22rpx; }
.ad-group-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10rpx; }
.ad-gid { font-size: 24rpx; font-weight: 600; color: #9aa6ff; }
.ad-gcount { font-size: 22rpx; color: #8b90a0; }
.ad-item {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 12rpx;
  padding: 16rpx;
  margin-bottom: 10rpx;
}
.ad-item-top { display: flex; justify-content: space-between; align-items: center; }
.ad-nick { font-size: 24rpx; color: #8b90a0; }
.ad-del { font-size: 24rpx; color: #ff8b8b; padding: 0 8rpx; }
.ad-content { display: block; font-size: 28rpx; line-height: 1.5; margin-top: 10rpx; word-break: break-all; }
.ad-logout { display: block; text-align: center; font-size: 24rpx; color: #8b90a0; margin-top: 20rpx; }
</style>
