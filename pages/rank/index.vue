<template>
  <view class="rk-page">
    <view class="rk-header">
      <view class="rk-header-top">
        <view class="rk-header-left">
          <view class="rk-back-btn" @tap="goBack">
            <text class="rk-back-icon">‹</text>
          </view>
          <view>
            <text class="rk-title">全服排行榜</text>
            <text class="rk-sub">光遇身高 · 数值越小越高</text>
          </view>
        </view>
        <view class="rk-share-btn" @tap="onShareSite">
          <text class="rk-share-icon">&#8599;</text>
        </view>
      </view>
      <view class="rk-rule">
        <text>越高越靠前 · 第 1 名是身高数值最小的人</text>
      </view>
    </view>

    <!-- 榜单 -->
    <view class="rk-list">
      <view v-if="loading" class="rk-state">加载中…</view>
      <view v-else-if="loadError" class="rk-state rk-error" @tap="loadScores">
        {{ loadError }}，点我重试
      </view>
      <view v-else-if="!rows.length" class="rk-state">
        还没有人上榜，来当第一名吧 (◕ᴗ◕✿)
      </view>
      <view
        v-else
        class="rk-row"
        v-for="(r, i) in rows"
        :key="r.user_id || r.id"
        :class="{ 'rk-row-me': isMe(r) }"
      >
        <view class="rk-rank" :class="rankClass(i)">
          <text v-if="i < 3">{{ medal(i) }}</text>
          <text v-else>{{ i + 1 }}</text>
        </view>
        <view class="rk-info">
          <text class="rk-nick">{{ r.nickname || '匿名' }}</text>
          <text class="rk-time">{{ formatTime(r.created_at) }}</text>
        </view>
        <view class="rk-score-wrap">
          <text class="rk-score">{{ formatScore(r.score) }}</text>
          <text class="rk-score-tag">身高值</text>
        </view>
      </view>
    </view>

    <!-- 提交区 -->
    <view class="rk-compose">
      <view class="rk-compose-title">提交我的成绩</view>

      <view class="rk-account-row">
        <text class="rk-account-label">当前账号</text>
        <text class="rk-account-value" :class="{ 'rk-not-login': !currentUser }">
          {{ currentUser ? currentUser.email : '未登录' }}
        </text>
        <text v-if="currentUser" class="rk-logout" @tap="logout">退出</text>
        <text v-else class="rk-login-link" @tap="openLogin">登录 ›</text>
      </view>

      <input
        class="rk-input"
        v-model="nickname"
        placeholder="榜上显示的昵称"
        :maxlength="30"
      />
      <input
        class="rk-input"
        v-model="scoreInput"
        type="text"
        inputmode="decimal"
        placeholder="身高数值（数值越小越高）"
      />
      <text class="rk-fill-hint" @tap="fillFromHistory">↳ 用测量记录里的最高值填入</text>

      <button class="rk-submit" :disabled="submitting" @tap="submitScore">
        {{ submitting ? '提交中…' : '提交成绩 ✿' }}
      </button>
      <text v-if="submitMsg" class="rk-msg">{{ submitMsg }}</text>
    </view>

    <!-- 登录弹窗：未登录提交时弹出，登录后才能写入 scores 表 -->
    <view v-if="loginOpen" class="lg-mask" @tap.stop>
      <view class="lg-panel">
        <text class="lg-title">登录后提交成绩</text>
        <text class="lg-tip">未登录只能看榜，提交需要登录账号</text>
        <input class="lg-input" v-model="loginEmail" placeholder="邮箱" />
        <input class="lg-input" v-model="loginPassword" password placeholder="密码" />
        <button class="lg-btn" :disabled="loginLoading" @tap="doLogin">
          {{ loginLoading ? '登录中…' : '登录' }}
        </button>
        <text v-if="loginError" class="lg-error">{{ loginError }}</text>
        <text class="lg-cancel" @tap="loginOpen = false">取消</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { supabase } from '../../utils/supabase.js'
import { shareSite } from '../../utils/share-site.js'
import { getNickname, setNickname } from '../../utils/visitor.js'
import { loadHistory } from '../../utils/height-measure.js'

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

const scores = ref([])
const loading = ref(true)
const loadError = ref('')

// 当前登录用户（H5 侧 Supabase 会话）
const currentUser = ref(null)

// 提交表单
const nickname = ref(getNickname() || '')
const scoreInput = ref('')
const submitting = ref(false)
const submitMsg = ref('')

// 登录弹窗
const loginOpen = ref(false)
const loginEmail = ref('')
const loginPassword = ref('')
const loginLoading = ref(false)
const loginError = ref('')

/**
 * 榜单数据：先按 user_id 聚合出每个人的最好成绩（score 最小 = 最高），
 * 再按 score 升序（ASC）排列 —— 数值越小越靠前，第 1 名就是身高最高的人。
 */
const rows = computed(() => {
  const best = new Map()
  for (const s of scores.value) {
    const sc = Number(s.score)
    if (!isFinite(sc)) continue
    const key = s.user_id || ('n:' + (s.nickname || s.id))
    const prev = best.get(key)
    if (
      !prev ||
      sc < Number(prev.score) ||
      (sc === Number(prev.score) && String(s.created_at) > String(prev.created_at))
    ) {
      best.set(key, s)
    }
  }
  return Array.from(best.values()).sort((a, b) => {
    // 升序 ASC：score 越小（越高）越靠前
    const d = Number(a.score) - Number(b.score)
    if (d !== 0) return d
    return String(a.created_at).localeCompare(String(b.created_at))
  })
})

function isMe(r) {
  return !!(currentUser.value && r.user_id && r.user_id === currentUser.value.id)
}

function rankClass(i) {
  return i === 0 ? 'rk-rank-1' : i === 1 ? 'rk-rank-2' : i === 2 ? 'rk-rank-3' : ''
}

function medal(i) {
  return ['🥇', '🥈', '🥉'][i] || ''
}

function formatScore(v) {
  const n = Number(v)
  return isFinite(n) ? n.toFixed(4) : '—'
}

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const p = n => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function loadScores() {
  loading.value = true
  loadError.value = ''
  // 关键：按 score 升序 ASC，分数最好（数值最小 = 最高）的人排第一
  const { data, error } = await supabase
    .from('scores')
    .select('id, score, nickname, user_id, created_at')
    .order('score', { ascending: true })
    .limit(500)
  if (error) {
    loadError.value = '加载失败'
  } else {
    scores.value = data || []
  }
  loading.value = false
}

async function refreshUser() {
  const { data } = await supabase.auth.getUser()
  currentUser.value = (data && data.user) || null
  if (currentUser.value && !nickname.value) {
    nickname.value = (currentUser.value.email || '').split('@')[0] || getNickname() || ''
  }
}

function fillFromHistory() {
  try {
    const list = loadHistory() || []
    const vals = list.map(h => Number(h.cur)).filter(n => isFinite(n))
    if (!vals.length) {
      submitMsg.value = '还没有测量记录，先去测一次身高吧'
      return
    }
    // cur 越小 = 越高，取最小值作为要提交的身高数值
    scoreInput.value = String(Math.min.apply(null, vals))
    submitMsg.value = '已填入测量记录里的最高值（数值最小）'
  } catch (e) {
    submitMsg.value = '读取测量记录失败'
  }
}

function openLogin() {
  loginError.value = ''
  loginEmail.value = ''
  loginPassword.value = ''
  loginOpen.value = true
}

async function doLogin() {
  const email = (loginEmail.value || '').trim()
  if (!email || !loginPassword.value) {
    loginError.value = '请填写邮箱和密码'
    return
  }
  loginLoading.value = true
  loginError.value = ''
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: loginPassword.value
  })
  loginLoading.value = false
  if (error) {
    loginError.value = '登录失败：' + (error.message || '')
    return
  }
  currentUser.value = data.user || null
  loginOpen.value = false
  loginPassword.value = ''
  submitMsg.value = '登录成功，可以提交成绩了'
}

async function logout() {
  await supabase.auth.signOut()
  currentUser.value = null
  submitMsg.value = '已退出登录'
}

async function submitScore() {
  submitMsg.value = ''

  // 未登录提交：明确提示并弹出登录框，不写入数据库
  if (!currentUser.value) {
    submitMsg.value = '请先登录后再提交成绩'
    openLogin()
    return
  }

  const sc = Number(scoreInput.value)
  if (!isFinite(sc) || scoreInput.value === '') {
    submitMsg.value = '请填写有效的身高数值'
    return
  }

  const nick =
    (nickname.value || '').trim() ||
    (currentUser.value.email ? currentUser.value.email.split('@')[0] : '匿名')
  setNickname(nick)
  nickname.value = nick

  submitting.value = true
  // 只有 authenticated 角色有 INSERT 权限，带上 user_id 便于按用户聚合
  const { error } = await supabase.from('scores').insert({
    score: sc,
    nickname: nick,
    user_id: currentUser.value.id
  })
  submitting.value = false

  if (error) {
    submitMsg.value = '提交失败：' + (error.message || '')
  } else {
    submitMsg.value = '提交成功！已上榜 ovo'
    scoreInput.value = ''
    await loadScores()
  }
}

refreshUser()
loadScores()
</script>

<style scoped>
.rk-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 24rpx 24rpx 60rpx;
  background: #07090e;
  color: #e8eaf0;
}
.rk-header { padding: 16rpx 8rpx 20rpx; }
.rk-header-top { display: flex; justify-content: space-between; align-items: center; }
.rk-header-left { display: flex; align-items: center; gap: 12rpx; }
.rk-back-btn {
  width: 60rpx;
  height: 60rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.06);
}
.rk-back-icon { font-size: 44rpx; line-height: 1; color: #e8eaf0; }
.rk-title { display: block; font-size: 44rpx; font-weight: 600; }
.rk-sub { display: block; font-size: 24rpx; color: #8b90a0; margin-top: 6rpx; }
.rk-share-btn {
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
}
.rk-share-icon { font-size: 32rpx; color: #cfd6ff; line-height: 1; }
.rk-rule {
  margin-top: 24rpx;
  padding: 16rpx 20rpx;
  border-radius: 14rpx;
  background: rgba(154, 166, 255, 0.1);
  color: #b9c2ff;
  font-size: 24rpx;
  line-height: 1.5;
}

.rk-list { margin-top: 12rpx; }
.rk-state { padding: 80rpx 0; text-align: center; color: #8b90a0; font-size: 28rpx; }
.rk-error { color: #ff8b8b; }

.rk-row {
  display: flex;
  align-items: center;
  padding: 20rpx 20rpx;
  margin-bottom: 14rpx;
  border-radius: 18rpx;
  background: rgba(255, 255, 255, 0.05);
  border: 1rpx solid rgba(255, 255, 255, 0.04);
}
.rk-row-me { border-color: rgba(154, 166, 255, 0.5); background: rgba(154, 166, 255, 0.1); }
.rk-rank {
  width: 72rpx;
  flex-shrink: 0;
  text-align: center;
  font-size: 34rpx;
  font-weight: 700;
  color: #8b90a0;
}
.rk-rank-1 { font-size: 40rpx; }
.rk-rank-2 { font-size: 38rpx; }
.rk-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; padding-left: 8rpx; }
.rk-nick {
  font-size: 30rpx;
  font-weight: 600;
  color: #e8eaf0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rk-time { font-size: 22rpx; color: #8b90a0; }
.rk-score-wrap { flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; }
.rk-score { font-size: 36rpx; font-weight: 700; color: #cfd6ff; }
.rk-score-tag { font-size: 20rpx; color: #6f7690; }

.rk-compose {
  margin-top: 36rpx;
  padding: 28rpx 24rpx;
  border-radius: 22rpx;
  background: rgba(255, 255, 255, 0.05);
}
.rk-compose-title { font-size: 32rpx; font-weight: 600; margin-bottom: 20rpx; }
.rk-account-row { display: flex; align-items: center; gap: 12rpx; margin-bottom: 20rpx; }
.rk-account-label { font-size: 26rpx; color: #8b90a0; }
.rk-account-value { flex: 1; font-size: 26rpx; color: #cfd6ff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rk-not-login { color: #8b90a0; }
.rk-login-link { font-size: 26rpx; color: #9aa6ff; }
.rk-logout { font-size: 26rpx; color: #ff8b8b; }
.rk-input {
  width: 100%;
  box-sizing: border-box;
  height: 84rpx;
  padding: 0 22rpx;
  margin-bottom: 16rpx;
  border-radius: 14rpx;
  background: rgba(255, 255, 255, 0.06);
  color: #e8eaf0;
  font-size: 28rpx;
}
.rk-fill-hint { display: block; font-size: 24rpx; color: #9aa6ff; margin: 2rpx 0 22rpx; }
.rk-submit {
  width: 100%;
  height: 88rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, #7b8cff, #5a6bff);
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
  border: none;
}
.rk-submit[disabled] { opacity: 0.5; }
.rk-msg { display: block; margin-top: 16rpx; font-size: 24rpx; color: #cfd6ff; line-height: 1.5; }

.lg-mask {
  position: fixed;
  left: 0; top: 0; right: 0; bottom: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
}
.lg-panel {
  width: 80%;
  max-width: 620rpx;
  padding: 40rpx 36rpx;
  border-radius: 24rpx;
  background: #14161f;
  box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.5);
}
.lg-title { display: block; font-size: 36rpx; font-weight: 600; text-align: center; }
.lg-tip { display: block; font-size: 24rpx; color: #8b90a0; text-align: center; margin: 12rpx 0 28rpx; }
.lg-input {
  width: 100%;
  box-sizing: border-box;
  height: 84rpx;
  padding: 0 22rpx;
  margin-bottom: 18rpx;
  border-radius: 14rpx;
  background: rgba(255, 255, 255, 0.06);
  color: #e8eaf0;
  font-size: 28rpx;
}
.lg-btn {
  width: 100%;
  height: 84rpx;
  border-radius: 14rpx;
  background: linear-gradient(135deg, #7b8cff, #5a6bff);
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
  border: none;
  margin-top: 8rpx;
}
.lg-btn[disabled] { opacity: 0.5; }
.lg-error { display: block; font-size: 24rpx; color: #ff8b8b; margin-top: 14rpx; text-align: center; }
.lg-cancel { display: block; font-size: 26rpx; color: #8b90a0; text-align: center; margin-top: 24rpx; }
</style>
