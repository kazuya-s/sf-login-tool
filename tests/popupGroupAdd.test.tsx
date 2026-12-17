import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountPopup, vaultWithGroups, click, typeInto } from './helpers/popup'
import { getT } from '../src/lib/i18n'

vi.mock('../src/lib/useVault', async () => (await import('./helpers/popup')).vaultMockModule)

let popup: Awaited<ReturnType<typeof mountPopup>>

beforeEach(async () => { popup = await mountPopup(vaultWithGroups(['A', 'B', 'C'])) })
afterEach(() => popup.unmount())

const groupAddBtn = (group: string) => popup.header(group).querySelector('button')!
const groupSelect = () => popup.q<HTMLSelectElement>('form select')!

describe('popup add org from group header', () => {
  it('shows a + button on each group header', () => {
    for (const g of ['A', 'B', 'C']) expect(groupAddBtn(g).textContent).toBe('＋')
  })

  it('opens the add form with the clicked group preselected', async () => {
    await click(groupAddBtn('B'))
    expect(popup.q('form')).toBeTruthy()
    expect(groupSelect().value).toBe('B')
  })

  it('does not collapse the group when the + button is clicked', async () => {
    await click(groupAddBtn('A'))
    expect(popup.vault().collapsedGroups ?? []).not.toContain('A')
  })

  it('saves the new org into the preselected group', async () => {
    await click(groupAddBtn('C'))
    const form = popup.q<HTMLFormElement>('form')!
    const [label, username] = Array.from(form.querySelectorAll('input:not([type=password])')) as HTMLInputElement[]
    const password = form.querySelector('input[type=password]') as HTMLInputElement
    await typeInto(label, 'c2')
    await typeInto(username, 'user@example.com')
    await typeInto(password, 'secret')
    await click(form.querySelector('button[type=submit]')!)
    expect(popup.vault().orgs.find(o => o.label === 'c2')?.group).toBe('C')
    expect(popup.q('form')).toBeNull()
  })

  it('keeps the header + button defaulting to the "default" group', async () => {
    await click(popup.byTitle(getT('ja').addOrg))
    expect(groupSelect().value).toBe('__new__')
    const inputs = Array.from(popup.container.querySelectorAll('form input')) as HTMLInputElement[]
    expect(inputs.some(i => i.value === 'default')).toBe(true)
  })
})
