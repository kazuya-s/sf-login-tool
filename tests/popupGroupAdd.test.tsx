import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createOrg } from '../src/lib/orgs'
import type { Vault } from '../src/lib/types'

// Keep the vault in memory so the popup can be driven without encryption or chrome.storage.
let current: Vault
vi.mock('../src/lib/useVault', () => ({
  VaultProvider: ({ children }: { children: ReactNode }) => children,
  useVault: () => {
    const [vault, setVault] = useState(current)
    return {
      status: 'unlocked', vault, error: null, isMasterPasswordEnabled: false,
      initialize: vi.fn(), unlock: vi.fn(), lock: vi.fn(),
      applyChange: async (fn: (v: Vault) => Vault) => { current = fn(vault); setVault(current) },
    }
  },
}))

const { App } = await import('../src/popup/App')

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(async () => {
  vi.stubGlobal('chrome', {
    storage: { local: { get: async () => ({}), set: async () => {} } },
    runtime: { getManifest: () => ({ version: 'test' }), sendMessage: async () => ({}) },
  })
  current = ['A', 'B', 'C'].reduce(
    (v, g) => createOrg(v, { label: `${g.toLowerCase()}1`, group: g, kind: 'production', username: 'u', password: 'p' }),
    { orgs: [] } as Vault
  )
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(<App />))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const header = (group: string) =>
  Array.from(container.querySelectorAll('li[draggable]')).find(li => !li.classList.contains('sf-org-row') && li.textContent?.startsWith(`⠿${group}`))!
const groupAddBtn = (group: string) => header(group).querySelector('button')!
const groupSelect = () => container.querySelector('form select') as HTMLSelectElement

async function click(el: Element) {
  await act(async () => { (el as HTMLElement).click() })
}

// React tracks input values, so set through the native setter before dispatching the event.
async function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('popup add org from group header', () => {
  it('shows a + button on each group header', () => {
    for (const g of ['A', 'B', 'C']) expect(groupAddBtn(g).textContent).toBe('＋')
  })

  it('opens the add form with the clicked group preselected', async () => {
    await click(groupAddBtn('B'))
    expect(container.querySelector('form')).toBeTruthy()
    expect(groupSelect().value).toBe('B')
  })

  it('does not collapse the group when the + button is clicked', async () => {
    await click(groupAddBtn('A'))
    expect(current.collapsedGroups ?? []).not.toContain('A')
  })

  it('saves the new org into the preselected group', async () => {
    await click(groupAddBtn('C'))
    const form = container.querySelector('form')!
    const [label, username] = Array.from(form.querySelectorAll('input:not([type=password])')) as HTMLInputElement[]
    const password = form.querySelector('input[type=password]') as HTMLInputElement
    await type(label, 'c2')
    await type(username, 'user@example.com')
    await type(password, 'secret')
    await act(async () => { form.requestSubmit() })
    expect(current.orgs.find(o => o.label === 'c2')?.group).toBe('C')
    expect(container.querySelector('form')).toBeNull()
  })

  it('keeps the header + button defaulting to the "default" group', async () => {
    const headerAdd = container.querySelector('button[title="組織を追加"]')!
    await click(headerAdd)
    expect(groupSelect().value).toBe('__new__')
    const inputs = Array.from(container.querySelectorAll('form input')) as HTMLInputElement[]
    expect(inputs.some(i => i.value === 'default')).toBe(true)
  })
})
