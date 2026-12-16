import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getGroups } from '../src/lib/orgs'
import { mountPopup, vaultWithGroups, drag } from './helpers/popup'

vi.mock('../src/lib/useVault', async () => (await import('./helpers/popup')).vaultMockModule)

let popup: Awaited<ReturnType<typeof mountPopup>>

beforeEach(async () => { popup = await mountPopup(vaultWithGroups(['A', 'B', 'C'])) })
afterEach(() => popup.unmount())

describe('popup group drag and drop', () => {
  it('renders groups in A, B, C order', () => {
    expect(getGroups(popup.vault())).toEqual(['A', 'B', 'C'])
    expect(popup.header('C')).toBeTruthy()
  })

  it('moves the first group to the end when dropped on the last header', async () => {
    expect(await drag(popup.header('A'), popup.header('C'))).toBe(true)
    expect(getGroups(popup.vault())).toEqual(['B', 'C', 'A'])
  })

  it('moves a group to the end when dropped on an org row of the last group', async () => {
    expect(await drag(popup.header('B'), popup.orgRow('c1'))).toBe(true)
    expect(getGroups(popup.vault())).toEqual(['A', 'C', 'B'])
  })

  it('moves a group to the end when dropped on the empty space below the list', async () => {
    expect(await drag(popup.header('A'), popup.q('ul')!)).toBe(true)
    expect(getGroups(popup.vault())).toEqual(['B', 'C', 'A'])
  })

  it('ignores a drop on the empty space when the last group is dragged', async () => {
    expect(await drag(popup.header('C'), popup.q('ul')!)).toBe(false)
    expect(getGroups(popup.vault())).toEqual(['A', 'B', 'C'])
  })

  it('moves the last group to the front', async () => {
    expect(await drag(popup.header('C'), popup.header('A'))).toBe(true)
    expect(getGroups(popup.vault())).toEqual(['C', 'A', 'B'])
  })
})
