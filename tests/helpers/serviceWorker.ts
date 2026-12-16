// Harness for driving src/background/service-worker.ts in jsdom.
//
// The service worker registers chrome.* listeners at import time. This harness installs a fake
// `chrome`, imports a fresh copy of the worker, and exposes helpers to send it messages and to
// simulate tab page loads. Pages are plain jsdom documents, so the functions the worker injects
// with chrome.scripting.executeScript run against real DOM.
//
// Usage in a test file (vault / session-password access is mocked so no real crypto runs):
//   const mocks = vi.hoisted(() => ({ openVault: vi.fn(), persistVault: vi.fn(), loadSessionPassword: vi.fn() }))
//   vi.mock('../src/lib/vault', () => ({ openVault: mocks.openVault, persistVault: mocks.persistVault }))
//   vi.mock('../src/lib/storage', () => ({ loadSessionPassword: mocks.loadSessionPassword }))
//   const sw = await startServiceWorker()
import { vi } from 'vitest'
import type { BgMessage, LoginPayload, LoginResult } from '../../src/lib/types'

type Listener = (...args: never[]) => unknown

export type FakeChromeOptions = {
  incognitoAllowed?: boolean
  // Simulates Chrome refusing to inject into the page (e.g. incognito without "Allow in Incognito").
  scriptingFails?: boolean
}

export function makeFakeChrome(opts: FakeChromeOptions = {}) {
  const listeners = {
    onInstalled: [] as Listener[], onMessage: [] as Listener[],
    onUpdated: [] as Listener[], onRemoved: [] as Listener[],
  }
  const event = (list: Listener[]) => ({ addListener: (fn: Listener) => list.push(fn), removeListener: vi.fn() })
  let nextTabId = 100
  const cookieStores: { id: string; tabIds: number[] }[] = [{ id: '0', tabIds: [] }, { id: '1', tabIds: [] }]
  // cookies[storeId][url][name] = value
  const cookies: Record<string, Record<string, Record<string, string>>> = {}

  const chrome = {
    runtime: {
      onInstalled: event(listeners.onInstalled),
      onMessage: event(listeners.onMessage),
      sendMessage: vi.fn(async () => {}),
      getURL: (path: string) => `chrome-extension://test/${path}`,
    },
    extension: {
      isAllowedIncognitoAccess: (cb: (allowed: boolean) => void) => cb(opts.incognitoAllowed ?? true),
    },
    tabs: {
      onUpdated: event(listeners.onUpdated),
      onRemoved: event(listeners.onRemoved),
      create: vi.fn(async ({ url }: { url: string }) => {
        const id = nextTabId++
        cookieStores[0].tabIds.push(id)
        return { id, url }
      }),
    },
    windows: {
      create: vi.fn(async ({ incognito }: { url: string; incognito?: boolean }) => {
        const id = nextTabId++
        cookieStores[incognito ? 1 : 0].tabIds.push(id)
        return { id: 900 + id, tabs: [{ id }] }
      }),
      remove: vi.fn(async () => {}),
    },
    scripting: {
      // Chrome serializes `func` and runs it in the page, so it must not use anything from the
      // worker's scope. Rebuilding it from its source text reproduces that: any outer reference throws.
      executeScript: vi.fn(async ({ func, args }: { target: { tabId: number }; func: (...a: unknown[]) => unknown; args: unknown[] }) => {
        if (opts.scriptingFails) throw new Error('Cannot access contents of the page')
        const isolated = new Function(`return (${func.toString()})`)() as (...a: unknown[]) => unknown
        return [{ result: isolated(...args) }]
      }),
    },
    cookies: {
      getAllCookieStores: vi.fn(async () => cookieStores),
      get: vi.fn(async ({ url, name, storeId }: { url: string; name: string; storeId?: string }) => {
        const value = storeId === undefined ? undefined : cookies[storeId]?.[url]?.[name]
        return value === undefined ? null : { name, value }
      }),
    },
    notifications: { create: vi.fn() },
    storage: { local: { get: vi.fn(async () => ({})) } },
  }

  return {
    chrome,
    listeners,
    setCookie(storeId: string, url: string, name: string, value: string) {
      ((cookies[storeId] ??= {})[url] ??= {})[name] = value
    },
  }
}

export async function startServiceWorker(opts: FakeChromeOptions = {}) {
  const fake = makeFakeChrome(opts)
  vi.stubGlobal('chrome', fake.chrome)
  vi.resetModules()
  await import('../../src/background/service-worker')

  return {
    ...fake,

    // Sends a LOGIN message the way the popup does and resolves with the worker's response.
    login(payload: LoginPayload): Promise<LoginResult> {
      return new Promise(resolve => {
        const message: BgMessage = { type: 'LOGIN', payload }
        for (const fn of fake.listeners.onMessage) (fn as (m: BgMessage, s: unknown, r: (x: LoginResult) => void) => unknown)(message, {}, resolve)
      })
    },

    // Simulates the tab finishing a page load at `url`, after `html` has been rendered into the document.
    // A fresh <body> stands in for the new page: observers left by scripts on the previous page
    // keep watching the old, detached body, as they would die with the old page in a browser.
    async pageLoaded(tabId: number, url: string, html = '') {
      const body = document.createElement('body')
      body.innerHTML = html
      document.documentElement.replaceChild(body, document.body)
      for (const fn of fake.listeners.onUpdated) {
        await (fn as (id: number, c: { status: string }, t: { url: string }) => Promise<void>)(tabId, { status: 'complete' }, { url })
      }
    },

    tabClosed(tabId: number) {
      for (const fn of fake.listeners.onRemoved) (fn as (id: number) => void)(tabId)
    },
  }
}

// Login page markup as Salesforce serves it.
export const LOGIN_PAGE = {
  // Production / Developer Edition / My Domain: username and password on one page.
  singleStep: '<input id="username"><input id="password" type="password"><input id="Login" type="submit" value="Log In">',
  // New sandbox login: username first, password on the next step.
  usernameOnly: '<input id="username"><button id="Login" type="submit">Next</button>',
  passwordOnly: '<input id="password" type="password"><input id="Login" type="submit" value="Log In">',
}

// Records clicks on the login button of the current document. Call stop() when done.
export function watchLoginClicks(): { count: number; stop: () => void } {
  const onClick = (e: Event) => { if ((e.target as Element).id === 'Login') clicks.count++ }
  const clicks = { count: 0, stop: () => document.removeEventListener('click', onClick, true) }
  document.addEventListener('click', onClick, true)
  return clicks
}

export const flushMicrotasks = () => new Promise(r => setTimeout(r, 0))
