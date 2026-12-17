import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { mountPopup, vaultWithGroups, makeChromeStub, click, typeInto } from './helpers/popup'
import { toggleGroupCollapsed, getLoginBaseUrl } from '../src/lib/orgs'
import { getT } from '../src/lib/i18n'

const t = getT('ja')
const en = getT('en')
const buttonWithText = (root: Element, text: string) =>
  Array.from(root.querySelectorAll('button')).find(b => b.textContent === text)!

vi.mock('../src/lib/useVault', async () => (await import('./helpers/popup')).vaultMockModule)

let popup: Awaited<ReturnType<typeof mountPopup>>
afterEach(() => popup.unmount())

describe('popup list', () => {
  it('shows the empty state and opens the add form from it', async () => {
    popup = await mountPopup({ orgs: [] })
    expect(popup.container.textContent).toContain(t.noOrgs)
    await click(buttonWithText(popup.container, t.addFirst))
    expect(popup.q('form')).toBeTruthy()
  })

  it('sends a LOGIN message with the org credentials when the tab button is clicked', async () => {
    popup = await mountPopup(vaultWithGroups(['A']))
    const org = popup.vault().orgs[0]
    await click(popup.orgRow('a1').querySelector(`button[title="${t.loginTab}"]`)!)
    expect(popup.chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'LOGIN',
      payload: { orgId: org.id, username: 'a@example.com', password: 'p', loginBaseUrl: getLoginBaseUrl(org), target: 'tab' },
    })
  })

  it('shows an error banner with a manual login link when login fails', async () => {
    popup = await mountPopup(vaultWithGroups(['A']), makeChromeStub({ sendMessage: async () => ({ ok: false, error: 'TAB_OPEN_FAILED' }) }))
    await click(popup.orgRow('a1').querySelector(`button[title="${t.loginTab}"]`)!)
    expect(popup.container.textContent).toContain(t.errTabOpenFailed)
    await click(buttonWithText(popup.container, t.manualLogin))
    expect(popup.chrome.tabs.create).toHaveBeenCalledWith({ url: getLoginBaseUrl(popup.vault().orgs[0]) })
  })

  it('filters by the search query and expands collapsed groups while searching', async () => {
    popup = await mountPopup(toggleGroupCollapsed(vaultWithGroups(['A', 'B']), 'B'))
    expect(popup.orgRow('b1')).toBeUndefined()
    await typeInto(popup.q<HTMLInputElement>('input')!, 'b1')
    expect(popup.orgRow('a1')).toBeUndefined()
    expect(popup.orgRow('b1')).toBeTruthy()
    // The saved collapse state is untouched.
    expect(popup.vault().collapsedGroups).toEqual(['B'])
  })

  it('toggles a group open and closed by clicking its header', async () => {
    popup = await mountPopup(vaultWithGroups(['A']))
    await click(popup.header('A'))
    expect(popup.vault().collapsedGroups).toEqual(['A'])
    expect(popup.orgRow('a1')).toBeUndefined()
    await click(popup.header('A'))
    expect(popup.orgRow('a1')).toBeTruthy()
  })

  it('copies the username from the org menu', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    popup = await mountPopup(vaultWithGroups(['A']))
    await click(popup.orgRow('a1').querySelector('[style*="cursor: pointer"]')!)
    await click(buttonWithText(popup.orgRow('a1'), t.copyUsername))
    expect(writeText).toHaveBeenCalledWith('a@example.com')
  })

  it('opens the edit form and deletes the org', async () => {
    popup = await mountPopup(vaultWithGroups(['A', 'B']))
    vi.stubGlobal('confirm', () => true)
    await click(popup.orgRow('a1').querySelector(`button[title="${t.edit}"]`)!)
    const form = popup.q('form')!
    await click(buttonWithText(form, t.delete))
    expect(popup.vault().orgs.map(o => o.label)).toEqual(['b1'])
    expect(popup.q('form')).toBeNull()
  })
})

describe('popup settings', () => {
  it('opens the settings panel with every section and returns to the list', async () => {
    popup = await mountPopup(vaultWithGroups(['A']))
    await click(popup.byTitle(t.settingsTitle))
    const text = popup.container.textContent ?? ''
    for (const section of [t.languageSection, t.themeSection, t.securitySection, t.dataSection, t.aboutSection]) expect(text).toContain(section)
    expect(text).toContain('test')  // manifest version from the chrome stub
    expect(popup.orgRow('a1')).toBeUndefined()
    await click(popup.byTitle(t.backToList))
    expect(popup.orgRow('a1')).toBeTruthy()
  })

  it('switches the language to English', async () => {
    popup = await mountPopup(vaultWithGroups(['A']))
    await click(popup.byTitle(t.settingsTitle))
    const select = popup.q<HTMLSelectElement>('select')!
    await act(async () => {
      select.value = 'en'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(popup.byTitle(en.backToList)).toBeTruthy()
  })
})
