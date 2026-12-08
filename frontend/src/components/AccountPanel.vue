<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { UserRound, X, ArrowRight, LoaderCircle, LogOut, Eye, EyeOff, Navigation } from '@lucide/vue'

const props = defineProps({ uiLang: String })
const c = (en, zh) => props.uiLang === 'zh' ? zh : en
const user = ref(null), open = ref(false), mode = ref('login'), busy = ref(false)
const email = ref(''), password = ref(''), confirmation = ref(''), displayName = ref('')
const error = ref(''), visible = ref(false), checked = ref(false)
const registering = computed(() => mode.value === 'register')
const messages = {
  invalid_email: ['Enter a valid email address.', '请输入有效的邮箱地址。'],
  password_too_short: ['Use at least 10 characters for your password.', '密码至少需要 10 个字符。'],
  password_too_long: ['Use no more than 128 characters.', '密码不能超过 128 个字符。'],
  invalid_display_name: ['Enter a name of 1–60 characters.', '请输入 1–60 个字符的昵称。'],
  email_in_use: ['This email is already registered. Try signing in.', '该邮箱已注册，请切换到登录。'],
  invalid_credentials: ['Email or password is incorrect.', '邮箱或密码不正确。'],
  rate_limited: ['Too many attempts. Please try again later.', '尝试次数过多，请稍后再试。'],
  cross_origin_request: ['Open TripStep in its original browser tab and try again.', '请在 TripStep 原页面重新操作。'],
  invalid_request: ['Check your details and try again.', '请检查填写的信息后重试。'],
  auth_unavailable: ['Account service is temporarily unavailable. Try again later.', '账号服务暂时不可用，请稍后重试。'],
}
const errorText = computed(() => {
  if (error.value === 'mismatch') return c('The passwords do not match.', '两次输入的密码不一致。')
  const message = messages[error.value]
  return message ? c(...message) : c('Could not connect. Please try again.', '连接失败，请稍后重试。')
})
async function request(path, data) {
  const response = await fetch('/api/auth/' + path, {
    method: data === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'invalid_request')
  return body
}
function clearSecrets() { password.value = ''; confirmation.value = ''; visible.value = false }
watch(open, value => { if (!value) { clearSecrets(); error.value = '' } })
function switchMode(value) { if (!busy.value) { mode.value = value; clearSecrets(); error.value = '' } }
async function submit() {
  if (busy.value) return
  error.value = ''
  if (registering.value && password.value !== confirmation.value) { error.value = 'mismatch'; return }
  busy.value = true
  try {
    const result = await request(registering.value ? 'register' : 'login', {
      email: email.value.trim(), password: password.value,
      ...(registering.value ? { display_name: displayName.value.trim() } : {}),
    })
    user.value = result.user; clearSecrets(); open.value = false
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function logout() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { await request('logout', {}); user.value = null; open.value = false }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
onMounted(async () => {
  try { user.value = (await request('me')).user }
  catch { /* Travel remains available when the account service is offline. */ }
  finally { checked.value = true }
})
</script>

<template>
  <button class="account-trigger" type="button" :class="{'is-signed-in':user}" :title="user ? user.display_name : c('Sign in or create an account','登录或注册')" :aria-label="user ? c('My account','我的账号') : c('Sign in or create an account','登录或注册')" :aria-expanded="open" aria-haspopup="dialog" :disabled="!checked" @click="open=true">
    <UserRound :size="18"/><span>{{user ? user.display_name : c('Sign in','登录')}}</span>
  </button>
  <DialogRoot v-model:open="open"><DialogPortal>
    <DialogOverlay class="account-overlay"/>
    <DialogContent class="account-panel" :lang="uiLang" :dir="uiLang==='ar'?'rtl':'ltr'" @escape-key-down="clearSecrets">
      <DialogClose class="account-close" :aria-label="c('Close account','关闭账号窗口')"><X :size="19"/></DialogClose>
      <div class="account-wordmark"><Navigation :size="18" fill="currentColor"/>Trip<span>Step</span></div>
      <template v-if="user">
        <div class="account-avatar"><UserRound :size="27"/></div>
        <DialogTitle class="account-title">{{c('Nice to see you,','很高兴见到你，')}}<br/>{{user.display_name}}</DialogTitle>
        <DialogDescription class="account-description">{{user.email}}</DialogDescription>
        <p class="account-error" role="alert" v-if="error">{{errorText}}</p>
        <button type="button" class="account-submit" :disabled="busy" @click="logout"><LoaderCircle v-if="busy" :size="18" class="spin"/><LogOut v-else :size="17"/>{{c('Sign out','退出登录')}}</button>
      </template>
      <template v-else>
        <DialogTitle class="account-title">{{registering ? c('Your next step starts here.','下一步，一起出发。') : c('Welcome back.','欢迎回来。')}}</DialogTitle>
        <DialogDescription class="account-description">{{registering ? c('Create your TripStep account.','创建你的 TripStep 账号。') : c('Sign in to your TripStep account.','登录你的 TripStep 账号。')}}</DialogDescription>
        <div class="account-tabs" :aria-label="c('Account options','账号选项')">
          <button type="button" :aria-pressed="!registering" :class="{selected:!registering}" :disabled="busy" @click="switchMode('login')">{{c('Sign in','登录')}}</button>
          <button type="button" :aria-pressed="registering" :class="{selected:registering}" :disabled="busy" @click="switchMode('register')">{{c('Create account','注册')}}</button>
        </div>
        <form class="account-form" @submit.prevent="submit" :aria-busy="busy">
          <label v-if="registering" for="account-name">{{c('Your name','昵称')}}<input id="account-name" name="name" v-model="displayName" autocomplete="nickname" required minlength="1" maxlength="60" :disabled="busy" :placeholder="c('What should we call you?','怎么称呼你？')"/></label>
          <label for="account-email">{{c('Email','邮箱')}}<input id="account-email" name="email" v-model="email" type="email" inputmode="email" autocomplete="username" required maxlength="254" :disabled="busy" placeholder="you@example.com"/></label>
          <label for="account-password">{{c('Password','密码')}}<span class="account-password"><input id="account-password" name="password" v-model="password" :type="visible?'text':'password'" :autocomplete="registering?'new-password':'current-password'" required :minlength="registering?10:undefined" maxlength="128" :disabled="busy" :placeholder="registering?c('At least 10 characters','至少 10 个字符'):c('Enter your password','请输入密码')"/><button type="button" :aria-label="visible?c('Hide password','隐藏密码'):c('Show password','显示密码')" :aria-pressed="visible" @click="visible=!visible"><EyeOff v-if="visible" :size="17"/><Eye v-else :size="17"/></button></span></label>
          <label v-if="registering" for="account-confirm">{{c('Confirm password','确认密码')}}<input id="account-confirm" name="confirm-password" v-model="confirmation" :type="visible?'text':'password'" autocomplete="new-password" required minlength="10" maxlength="128" :disabled="busy" :placeholder="c('Enter your password again','请再次输入密码')"/></label>
          <p class="account-error" role="alert" v-if="error">{{errorText}}</p>
          <button class="account-submit" type="submit" :disabled="busy"><LoaderCircle v-if="busy" :size="18" class="spin"/><template v-else>{{registering?c('Create account','创建账号'):c('Sign in','登录')}}<ArrowRight :size="17"/></template><span v-if="busy">{{c('Please wait…','请稍候…')}}</span></button>
        </form>
        <p class="account-footnote">{{c('You can keep exploring without an account.','无需登录，也可以继续探索。')}}</p>
      </template>
    </DialogContent>
  </DialogPortal></DialogRoot>
</template>

<style>
.account-trigger{display:flex;align-items:center;justify-content:center;gap:7px;height:42px;max-width:136px;padding:0 12px;border:1px solid #dce8f6;border-radius:13px;background:#f5f9ff;color:#4176b2;font-size:12px;font-weight:600;flex-shrink:0}
.account-trigger span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account-trigger:hover,.account-trigger.is-signed-in{background:#e9f2ff}.account-trigger:disabled{opacity:.5}
.account-overlay{position:fixed;inset:0;z-index:160;background:#1e3d645c;backdrop-filter:blur(5px)}
.account-panel{position:fixed;z-index:161;top:50%;left:50%;transform:translate(-50%,-50%);width:min(440px,calc(100% - 28px));max-height:calc(100dvh - 28px);overflow:auto;overscroll-behavior:contain;background:radial-gradient(ellipse at top right,#eaf4ff 0,transparent 55%),#fff;border:1px solid #fff;border-radius:28px;box-shadow:0 28px 90px #173a653b;padding:32px;color:#203651;scrollbar-width:thin;scrollbar-color:#c6d9ef transparent}
.account-close{position:absolute;inset-block-start:19px;inset-inline-end:19px;border:1px solid #e3ecf8;background:#f7faff;border-radius:50%;color:#7f98b4;display:grid;place-items:center;width:32px;height:32px}
.account-wordmark{display:flex;align-items:center;gap:5px;font-size:20px;font-weight:750;letter-spacing:-.8px;color:#31567c;margin-bottom:28px}.account-wordmark>svg{color:#4987cf;margin-inline-end:4px}.account-wordmark>span{color:#3f83d6;margin-inline-start:-5px}
.account-title{font-size:27px;line-height:1.3;letter-spacing:-.8px;font-weight:650;margin:0 20px 10px 0;overflow-wrap:anywhere}.account-description{font-size:13px;color:#8098b3;line-height:1.7;margin:0 0 23px;overflow-wrap:anywhere}
.account-tabs{display:grid;grid-template-columns:1fr 1fr;padding:4px;border-radius:14px;background:#edf4fc;margin-bottom:23px;gap:4px}.account-tabs button{border:0;border-radius:11px;padding:10px;font-size:12px;color:#8199b5;background:transparent;font-weight:600}.account-tabs button.selected{background:#fff;color:#367bcf;box-shadow:0 2px 7px #31547710}
.account-form{display:flex;flex-direction:column;gap:17px}.account-form>label{display:flex;flex-direction:column;gap:8px;font-size:12px;color:#607e9e;font-weight:550}.account-form input{font:inherit;font-size:14px;width:100%;min-height:46px;border:1px solid #dce7f4;background:#ffffffc9;border-radius:12px;padding:11px 13px;color:#294769;outline:none}.account-form input::placeholder{color:#98adc3;font-weight:400}.account-form input:focus{border-color:#7baae1;box-shadow:0 0 0 3px #dceaff8f}.account-password{position:relative;display:block}.account-password input{padding-inline-end:46px}.account-password button{position:absolute;inset-inline-end:6px;top:7px;display:grid;place-items:center;width:32px;height:32px;border:0;background:transparent;color:#86a0bd;border-radius:8px}
.account-submit{border:0;border-radius:13px;padding:14px;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;font-weight:600;font-size:13px;background:linear-gradient(135deg,#65a0ed,#337cdb);box-shadow:0 7px 18px -8px #347acb70;color:#fff;margin-top:6px}.account-submit:hover{filter:brightness(.97)}.account-submit:disabled{opacity:.6;cursor:wait}.account-footnote{font-size:11px;color:#8b9fb6;line-height:1.7;text-align:center;margin:22px 0 0}.account-error{background:#fff3f1;border:1px solid #f4d8d1;color:#a95040;padding:11px 12px;border-radius:10px;font-size:12px;line-height:1.6;margin:0}.account-avatar{display:grid;place-items:center;width:58px;height:58px;border-radius:20px;background:#eaf3ff;color:#4588da;margin-bottom:20px}
@media(max-width:720px){.account-trigger{width:36px;min-width:36px;padding:0;height:40px;border-radius:12px}.account-trigger>span{display:none}}
@media(max-width:520px){.tripstep-header .new-chat-control{width:38px;flex-basis:38px}.tripstep-header .new-chat-control .new-chat-label{display:none!important}.tripstep-header .new-chat-control>svg{left:50%;transform:translate(-50%,-50%)}.account-panel{padding:28px 23px}.account-title{font-size:25px}}
</style>
