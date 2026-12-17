import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { startServiceWorker, LOGIN_PAGE, watchLoginClicks, flushMicrotasks } from './helpers/serviceWorker'
import type { LoginPayload, Vault } from '../src/lib/types'

// Vault access is mocked so no real key derivation runs; the worker's own logic is under test.
const mocks = vi.hoisted(() => ({
  openVault: vi.fn(),
  persistVault: vi.fn(),
  loadSessionPassword: vi.fn(),
}))
vi.mock('../src/lib/vault', () => ({ openVault: mocks.openVault, persistVault: mocks.persistVault }))
vi.mock('../src/lib/storage', () => ({ loadSessionPassword: mocks.loadSessionPassword }))

const LOGIN_URL = 'https://login.salesforce.com/'
const LIGHTNING_HOME = 'https://acme.lightning.force.com/lightning/page/home'
const MY_DOMAIN = 'https://acme.my.salesforce.com'
const ORG_ID = '00D5g000000ABCD'

const payload = (over: Partial<LoginPayload> = {}): LoginPayload => ({
  orgId: 'org-1', username: 'user@example.com', password: 's3cret', loginBaseUrl: LOGIN_URL, target: 'tab', ...over,
})
const vault: Vault = {
  orgs: [{ id: 'org-1', label: 'Prod', kind: 'production', username: 'user@example.com', password: 's3cret', createdAt: 0, updatedAt: 0 }],
}

let sw: Awaited<ReturnType<typeof startServiceWorker>>
let clicks: ReturnType<typeof watchLoginClicks>

beforeEach(async () => {
  mocks.openVault.mockReset().mockResolvedValue(vault)
  mocks.persistVault.mockReset().mockResolvedValue(undefined)
  mocks.loadSessionPassword.mockReset().mockResolvedValue('master')
  sw = await startServiceWorker()
  clicks = watchLoginClicks()
})

afterEach(() => {
  clicks.stop()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const input = (id: string) => document.getElementById(id) as HTMLInputElement

// Starts a login in a new tab and returns the id of the opened tab.
async function startLogin(over: Partial<LoginPayload> = {}) {
  expect(await sw.login(payload(over))).toEqual({ ok: true })
  return (await sw.chrome.tabs.create.mock.results.at(-1)!.value).id as number
}

describe('LOGIN message: opening the login page', () => {
  it('opens the login page in a new tab', async () => {
    expect(await sw.login(payload())).toEqual({ ok: true })
    expect(sw.chrome.tabs.create).toHaveBeenCalledWith({ url: LOGIN_URL })
  })

  it('opens the login page in a new window', async () => {
    expect(await sw.login(payload({ target: 'window' }))).toEqual({ ok: true })
    expect(sw.chrome.windows.create).toHaveBeenCalledWith({ url: LOGIN_URL })
  })

  it('opens the login page in an incognito window when allowed', async () => {
    expect(await sw.login(payload({ target: 'incognito' }))).toEqual({ ok: true })
    expect(sw.chrome.windows.create).toHaveBeenCalledWith({ url: LOGIN_URL, incognito: true })
  })

  it('refuses incognito login when the extension is not allowed in incognito', async () => {
    sw = await startServiceWorker({ incognitoAllowed: false })
    expect(await sw.login(payload({ target: 'incognito' }))).toEqual({ ok: false, error: 'INCOGNITO_NOT_ALLOWED' })
    expect(sw.chrome.windows.create).not.toHaveBeenCalled()
  })

  it('reports TAB_OPEN_FAILED when the tab has no id', async () => {
    sw.chrome.tabs.create.mockResolvedValueOnce({ id: undefined as unknown as number, url: LOGIN_URL })
    expect(await sw.login(payload())).toEqual({ ok: false, error: 'TAB_OPEN_FAILED' })
  })

  it('reports WINDOW_OPEN_FAILED when the new window has no tab', async () => {
    sw.chrome.windows.create.mockResolvedValueOnce({ id: 1, tabs: [] })
    expect(await sw.login(payload({ target: 'window' }))).toEqual({ ok: false, error: 'WINDOW_OPEN_FAILED' })
  })

  it('reports the error when opening the tab throws', async () => {
    sw.chrome.tabs.create.mockRejectedValueOnce(new Error('boom'))
    expect(await sw.login(payload())).toEqual({ ok: false, error: 'Error: boom' })
  })
})

describe('autofill on the login page', () => {
  it('fills username and password and submits on a single-step login page', async () => {
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(input('username').value).toBe('user@example.com')
    expect(input('password').value).toBe('s3cret')
    expect(clicks.count).toBe(1)
  })

  it('fills the password when it appears on the same page (two-step sandbox login)', async () => {
    const tabId = await startLogin({ loginBaseUrl: 'https://test.salesforce.com/' })
    await sw.pageLoaded(tabId, 'https://test.salesforce.com/', LOGIN_PAGE.usernameOnly)
    expect(input('username').value).toBe('user@example.com')
    expect(clicks.count).toBe(1)  // "Next"

    // The password step is rendered into the same document.
    document.getElementById('Login')!.remove()
    document.body.insertAdjacentHTML('beforeend', LOGIN_PAGE.passwordOnly)
    await flushMicrotasks()
    expect(input('password').value).toBe('s3cret')
    expect(clicks.count).toBe(2)
  })

  it('fills the password when the password step is a new page load (two-step sandbox login)', async () => {
    const tabId = await startLogin({ loginBaseUrl: 'https://test.salesforce.com/' })
    await sw.pageLoaded(tabId, 'https://test.salesforce.com/', LOGIN_PAGE.usernameOnly)
    await sw.pageLoaded(tabId, 'https://test.salesforce.com/', LOGIN_PAGE.passwordOnly)
    expect(input('password').value).toBe('s3cret')
    expect(clicks.count).toBe(2)  // "Next" on the first page, "Log In" on the second
    expect(sw.chrome.scripting.executeScript).toHaveBeenCalledTimes(2)
  })

  it('never injects credentials into a page outside salesforce.com', async () => {
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, 'https://evil.example.com/', LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
    expect(input('password').value).toBe('')
  })

  it('never injects credentials into a force.com page (it can serve org-authored content)', async () => {
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, 'https://acme.my.site.com/', LOGIN_PAGE.singleStep)
    await sw.pageLoaded(tabId, 'https://acme.lightning.force.com/', LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
  })

  it('never injects credentials into a non-https login page', async () => {
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, 'http://login.salesforce.com/', LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
  })

  it('stops monitoring once the tab leaves salesforce.com, even if it comes back', async () => {
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, 'https://evil.example.com/', '')
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
  })

  it('does not inject into the password step if the tab moved off salesforce.com', async () => {
    const tabId = await startLogin({ loginBaseUrl: 'https://test.salesforce.com/' })
    await sw.pageLoaded(tabId, 'https://test.salesforce.com/', LOGIN_PAGE.usernameOnly)
    await sw.pageLoaded(tabId, 'https://evil.example.com/', LOGIN_PAGE.passwordOnly)
    expect(input('password').value).toBe('')
    expect(sw.chrome.scripting.executeScript).toHaveBeenCalledTimes(1)
  })

  it('ignores page loads of tabs it did not open', async () => {
    await startLogin()
    await sw.pageLoaded(12345, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
  })

  it('forgets a tab once it is closed', async () => {
    const tabId = await startLogin()
    sw.tabClosed(tabId)
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(sw.chrome.scripting.executeScript).not.toHaveBeenCalled()
  })

  it('closes the incognito window and notifies when the page cannot be scripted', async () => {
    sw = await startServiceWorker({ scriptingFails: true })
    expect(await sw.login(payload({ target: 'incognito' }))).toEqual({ ok: true })
    const win = await sw.chrome.windows.create.mock.results[0].value
    await sw.pageLoaded(win.tabs[0].id, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(sw.chrome.windows.remove).toHaveBeenCalledWith(win.id)
    expect(sw.chrome.notifications.create).toHaveBeenCalledWith('incognito-blocked', expect.objectContaining({ title: 'KS SF Login' }))
  })

  it('does not close anything when scripting fails in a normal tab', async () => {
    sw = await startServiceWorker({ scriptingFails: true })
    const tabId = await startLogin()
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    expect(sw.chrome.windows.remove).not.toHaveBeenCalled()
    expect(sw.chrome.notifications.create).not.toHaveBeenCalled()
  })
})

describe('saving the Organization ID after login', () => {
  async function loginAndLand(url: string, over: Partial<LoginPayload> = {}) {
    const tabId = await startLogin(over)
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    await sw.pageLoaded(tabId, url)
    return tabId
  }

  it('reads the org id from the sid cookie of the counterpart My Domain host and saves it', async () => {
    sw.setCookie('0', MY_DOMAIN, 'sid', `${ORG_ID}!AQsession`)
    await loginAndLand(LIGHTNING_HOME)
    expect(mocks.openVault).toHaveBeenCalledWith('master')
    const [password, saved] = mocks.persistVault.mock.calls[0] as [string, Vault]
    expect(password).toBe('master')
    expect(saved.orgs[0].sfOrgId).toBe(ORG_ID)
    expect(sw.chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'VAULT_UPDATED' })
  })

  it('only reads cookies of the org the tab landed on', async () => {
    sw.setCookie('0', 'https://other.my.salesforce.com', 'sid', '00D000000000OTH!x')
    await loginAndLand(LIGHTNING_HOME)
    const urls = sw.chrome.cookies.get.mock.calls.map(([d]) => d.url)
    expect(urls).toEqual([new URL(LIGHTNING_HOME).origin, MY_DOMAIN])
    expect(mocks.persistVault).not.toHaveBeenCalled()
  })

  it('reads the cookie from the incognito session for an incognito login', async () => {
    sw.setCookie('0', MY_DOMAIN, 'sid', '00D000000000REG!regular')
    sw.setCookie('1', MY_DOMAIN, 'sid', `${ORG_ID}!incognito`)
    expect(await sw.login(payload({ target: 'incognito' }))).toEqual({ ok: true })
    const tabId = (await sw.chrome.windows.create.mock.results[0].value).tabs[0].id
    await sw.pageLoaded(tabId, LOGIN_URL, LOGIN_PAGE.singleStep)
    await sw.pageLoaded(tabId, LIGHTNING_HOME)
    expect(sw.chrome.cookies.get.mock.calls.every(([d]) => d.storeId === '1')).toBe(true)
    expect((mocks.persistVault.mock.calls[0][1] as Vault).orgs[0].sfOrgId).toBe(ORG_ID)
  })

  it('reads no cookies when the tab is in no cookie store', async () => {
    sw.chrome.cookies.getAllCookieStores.mockResolvedValue([])
    await loginAndLand(LIGHTNING_HOME)
    expect(sw.chrome.cookies.get).not.toHaveBeenCalled()
    expect(mocks.persistVault).not.toHaveBeenCalled()
  })

  it('does not treat the re-rendered login page after a failed login as logged in', async () => {
    sw.setCookie('0', 'https://login.salesforce.com', 'sid', `${ORG_ID}!x`)
    await loginAndLand(LOGIN_URL)
    expect(sw.chrome.cookies.get).not.toHaveBeenCalled()
  })

  it('saves the org id after a two-step login completed on the same page', async () => {
    sw.setCookie('0', MY_DOMAIN, 'sid', `${ORG_ID}!AQ`)
    const tabId = await startLogin({ loginBaseUrl: 'https://test.salesforce.com/' })
    await sw.pageLoaded(tabId, 'https://test.salesforce.com/', LOGIN_PAGE.usernameOnly)
    await sw.pageLoaded(tabId, LIGHTNING_HOME)
    expect((mocks.persistVault.mock.calls[0][1] as Vault).orgs[0].sfOrgId).toBe(ORG_ID)
  })

  it('ignores a sid cookie that does not carry an org id', async () => {
    sw.setCookie('0', MY_DOMAIN, 'sid', 'not-a-session')
    await loginAndLand(LIGHTNING_HOME)
    expect(mocks.persistVault).not.toHaveBeenCalled()
  })

  it('does nothing when the vault is locked (no session password)', async () => {
    mocks.loadSessionPassword.mockResolvedValue(null)
    sw.setCookie('0', MY_DOMAIN, 'sid', `${ORG_ID}!AQ`)
    await loginAndLand(LIGHTNING_HOME)
    expect(mocks.openVault).not.toHaveBeenCalled()
    expect(mocks.persistVault).not.toHaveBeenCalled()
  })

  it('stops monitoring after saving, so later navigation is ignored', async () => {
    sw.setCookie('0', MY_DOMAIN, 'sid', `${ORG_ID}!AQ`)
    const tabId = await loginAndLand(LIGHTNING_HOME)
    await sw.pageLoaded(tabId, 'https://acme.lightning.force.com/lightning/setup/home')
    expect(mocks.persistVault).toHaveBeenCalledTimes(1)
  })
})
