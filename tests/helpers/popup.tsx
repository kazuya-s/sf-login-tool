// Shared harness for driving the popup UI in jsdom.
//
// Usage in a test file:
//   vi.mock('../src/lib/useVault', async () => (await import('./helpers/popup')).vaultMockModule)
//   const popup = await mountPopup(vaultWithGroups(['A', 'B']))
//   ...
//   popup.unmount()
import { vi } from 'vitest'
import { act, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createOrg } from '../../src/lib/orgs'
import type { Vault, OrgKind } from '../../src/lib/types'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// The vault lives in memory so the popup runs without encryption or chrome.storage.
export const vaultState: { current: Vault } = { current: { orgs: [] } }

export const vaultMockModule = {
  VaultProvider: ({ children }: { children: ReactNode }) => children,
  useVault: () => {
    const [vault, setVault] = useState(vaultState.current)
    return {
      status: 'unlocked', vault, error: null, isMasterPasswordEnabled: false,
      initialize: vi.fn(), unlock: vi.fn(), lock: vi.fn(),
      applyChange: async (fn: (v: Vault) => Vault) => { vaultState.current = fn(vault); setVault(vaultState.current) },
      changeVaultPassword: vi.fn(), enableMasterPassword: vi.fn(), disableMasterPassword: vi.fn(),
    }
  },
}

// One org per group, labelled by the lowercased group name plus "1" (e.g. group "A" → "a1").
export function vaultWithGroups(groups: string[], kind: OrgKind = 'production'): Vault {
  return groups.reduce(
    (v, g) => createOrg(v, { label: `${g.toLowerCase()}1`, group: g, kind, username: `${g.toLowerCase()}@example.com`, password: 'p' }),
    { orgs: [] } as Vault
  )
}

export function makeChromeStub(overrides: { sendMessage?: (msg: unknown) => Promise<unknown> } = {}) {
  return {
    storage: { local: { get: async () => ({}), set: async () => {} } },
    runtime: {
      getManifest: () => ({ version: 'test' }),
      sendMessage: vi.fn(overrides.sendMessage ?? (async () => ({ ok: true }))),
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: { create: vi.fn() },
  }
}

export async function mountPopup(vault: Vault, chromeStub = makeChromeStub()) {
  vaultState.current = vault
  vi.stubGlobal('chrome', chromeStub)
  // Normally injected by vite.config.ts `define`.
  vi.stubGlobal('__BUILD_CHANNEL__', '')
  vi.stubGlobal('__BUILD_DATE__', '')
  const { App } = await import('../../src/popup/App')
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => root.render(<App />))

  const q = <T extends Element = HTMLElement>(sel: string) => container.querySelector(sel) as T | null
  return {
    container,
    chrome: chromeStub,
    q,
    vault: () => vaultState.current,
    header: (group: string) =>
      Array.from(container.querySelectorAll('li[draggable]')).find(li => !li.classList.contains('sf-org-row') && li.textContent?.startsWith(`⠿${group}`))!,
    orgRow: (label: string) =>
      Array.from(container.querySelectorAll('li.sf-org-row')).find(li => li.textContent?.includes(label))!,
    byTitle: (title: string) => q<HTMLButtonElement>(`button[title="${title}"]`)!,
    unmount: () => {
      act(() => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
    },
  }
}

export async function click(el: Element) {
  await act(async () => { (el as HTMLElement).click() })
}

export async function fire(el: Element, type: string) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  await act(async () => { el.dispatchEvent(ev) })
  return ev
}

// React tracks input values, so set through the native setter before dispatching the event.
export async function typeInto(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

// Simulates the browser: drop only fires when dragover was cancelled.
export async function drag(from: Element, to: Element) {
  await fire(from, 'dragstart')
  const over = await fire(to, 'dragover')
  if (over.defaultPrevented) await fire(to, 'drop')
  await fire(from, 'dragend')
  return over.defaultPrevented
}
