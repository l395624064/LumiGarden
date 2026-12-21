'use strict'

// Serialized into an isolated Chromium world. Re-scan on each poll because
// the navigation bar and login dialog often arrive in separate SPA renders.
// Observe only UI markers. Never access fields, cookies, storage or frames.
function inspectLogin({ site, open = false, audit = false } = {}) {
  const atSite = !site || (!location.port && site.hosts.includes(location.hostname))
  const visible = el => {
    if (!el || el.closest('[hidden],[inert],[aria-hidden=true]') || !el.getClientRects().length) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && (audit || r.left < innerWidth && r.top < innerHeight && r.right > 0 && r.bottom > 0) &&
      el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const any = (selector, test = visible) => [...document.querySelectorAll(selector)].some(test)
  if (audit && (/^(?:安全验证|人机验证|请完成验证|访问受限|请求异常|just a moment|access denied|verify you are human)/i.test(document.title.trim()) ||
      any('.captcha-container,[data-e2e="captcha"],#challenge-stage,#challenge-form,[class*="captcha-verify"]'))) return 'blocked'
  const loginPath = /(?:^|\/)(?:login|log-in|signin|sign-in|passport)(?:[./_-]|$)/i
  const prompt = '.login-modal,.login-dialog,.login-form,.login-popup,.login-layer,.login-mask,' +
    '.passport-login-container,.login-qrcode,#login-dialog,[data-e2e="login-modal"],.web-login-mask,' +
    'input[type=password],input[autocomplete=current-password],input[autocomplete=one-time-code],' +
    'iframe[title*="登录"],iframe[src*="/login"],iframe[src*="passport."],iframe[src*="xlogin"]'
  if (any(prompt) || (atSite && site?.prompt && any(site.prompt))) return 'prompt'
  const modal = 'dialog[open],[role=dialog],[aria-modal=true]'
  const label = /^(?:(?:立即|请|点击)?登[录錄]|login|signin)$/i
  const logout = /^(?:退出登[录錄]|登出|注销登录|logout|signout)$/i
  const personal = 'form,input,textarea,select,script,style,[contenteditable],[class*="nickname" i],[class*="username" i],.uname,[data-user-id]'
  const matches = (el, regex) => {
    if (el.closest(personal) || el.childElementCount > 6 || el.querySelector(personal)) return false
    return regex.test(el.textContent.replace(/\s+/g, ''))
  }
  if (any(modal, el => visible(el) && (el.matches('[aria-label*="登录"],[aria-label*="Sign in" i]') ||
      el.querySelector('form,.login-container,.login-box,.qrcode') ||
      [...el.querySelectorAll('h1,h2,h3,button,[role=heading]')].some(n => matches(n, label))))) return 'prompt'
  const controls = 'a[href*="login" i],a[href*="signin" i],a[href*="sign-in" i],header a,nav a,button,[role=button],' +
    '.login-btn,.sign-in,.login-button,.header-login,#login-btn'
  const signed = '[data-logged-in=true],[data-login-state="logged-in"],.is-logged-in,.header-avatar-wrap--logged-in,' +
    '.user-logged-in,[aria-label="退出登录"],[title="退出登录"],' +
    'a[href="/logout"],a[href="/signout"]'
  // Never infer a session from a generic avatar image, which can also be a
  // guest placeholder. The account menu must actually be present.
  const hasAccount = atSite && site?.account && site.entry && !any(site.entry) && any(site.account)
  if (hasAccount || any(signed) || any('header a,nav a,button,[role=button],[role=menuitem],.logout,.sign-out',
    el => matches(el, logout) && visible(el))) return 'signed-in'
  if (loginPath.test(location.pathname) || /^passport\./i.test(location.hostname)) return 'prompt'
  // Background checks are passive even if the caller also requests opening.
  if (audit) {
    if (!atSite) return 'waiting'
    const entrance = el => (matches(el, label) || el.matches('[aria-label="登录"],[title="登录"]')) && visible(el)
    if (site?.entry && any(site.entry, entrance) || any(controls, entrance) ||
        site?.pointerHeader === true && any('div,span', el => !el.childElementCount && el.firstChild?.nodeType === 3 &&
          el.getBoundingClientRect().top < 120 && getComputedStyle(el).cursor === 'pointer' && entrance(el))) return 'signed-out'
    return 'waiting'
  }
  if (open !== true || !/^https?:$/.test(location.protocol) || !atSite ||
      any(modal) || any('input[type=tel],input[autocomplete=username],.captcha-container,[data-e2e="captcha"]')) return 'waiting'

  const excluded = personal + ',[disabled],[aria-disabled=true],[type=submit],[type=reset],[form],[formaction],[download],' +
    '[onclick],[class*="logout" i],[class*="register" i],[class*="oauth" i],[class*="authorize" i],' +
    '[class*="submit" i],[class*="signup" i],[class*="one-click" i],[class*="third-party" i],' +
    '[aria-label*="授权"],[aria-label*="注册"],[aria-label*="退出"],[title*="授权"],[title*="注册"],[title*="退出"],' +
    ['register','logout','signup','signout','authorize','oauth','consent','submit'].flatMap(value =>
      ['id','data-action','aria-label','title'].map(key => '[' + key + '*="' + value + '" i]')).join(',')
  function entry(el) {
    const control = el.closest('a,button') || el.closest('[role=button]') || el
    if (!matches(control, label) && !(control.matches('[aria-label="登录"],[title="登录"],[aria-label="Sign in" i]') &&
        !control.textContent.trim())) return false
    if (typeof control.click !== 'function' || el.closest(excluded) || control.parentElement?.closest('a,button') ||
        control.querySelector('input,textarea,select,a,button') || !visible(control)) return false
    if (control.matches('a[href]') && !control.matches('[href=""],[href="#"],[href="javascript:void(0)"],[href="javascript:;"]')) {
      if (control.origin !== location.origin || !/\/(?:login|log-in|signin|sign-in)(?:\.html?|\.php)?\/?$/i.test(control.pathname) ||
          control.matches('[href*="?"],[href*="#"],[href*="@"],[href*="oauth" i],[href*="authorize" i],[href*="register" i],[href*="logout" i]')) return false
    }
    const r = control.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return false
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    if (!hit || !control.contains(hit)) return false
    control.click()
    return true
  }
  if (site?.entry && any(site.entry, entry)) return 'opened'
  if (any(controls, entry)) return 'opened'
  // Some sites render the header button as nested divs with dynamic classes.
  if (site?.pointerHeader === true && any('div,span', el => !el.childElementCount && el.firstChild?.nodeType === 3 &&
      el.getBoundingClientRect().top < 120 && getComputedStyle(el).cursor === 'pointer' && entry(el))) return 'opened'
  return 'waiting'
}

module.exports = { inspectLogin }
