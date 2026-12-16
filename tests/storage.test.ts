import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  saveVault,
  loadVault,
  saveSessionPassword,
  loadSessionPassword,
  clearSessionPassword,
} from '../src/lib/storage'
import type { EncryptedBlob } from '../src/lib/crypto'

function makeArea() {
  const store: Record<string, unknown> = {}
  return {
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(store, items)
    }),
    get: vi.fn(async (key: string) => {
      return { [key]: store[key] }
    }),
    remove: vi.fn(async (key: string) => {
      delete store[key]
    }),
    _store: store,
  }
}

function makeChromeMock() {
  return { storage: { local: makeArea(), session: makeArea() } }
}

const sampleBlob: EncryptedBlob = {
  salt: 'c2FsdA==',
  iv: 'aXY=',
  ciphertext: 'Y2lwaGVydGV4dA==',
}

describe('storage', () => {
  let mock: ReturnType<typeof makeChromeMock>

  beforeEach(() => {
    mock = makeChromeMock()
    vi.stubGlobal('chrome', mock)
  })

  describe('vault', () => {
    it('returns null when no vault is stored', async () => {
      expect(await loadVault()).toBeNull()
    })

    it('saves and loads a vault blob', async () => {
      await saveVault(sampleBlob)
      expect(await loadVault()).toEqual(sampleBlob)
    })

    it('overwrites existing vault on save', async () => {
      await saveVault(sampleBlob)
      const updated: EncryptedBlob = { ...sampleBlob, ciphertext: 'bmV3' }
      await saveVault(updated)
      expect(await loadVault()).toEqual(updated)
    })
  })

  describe('session password', () => {
    it('returns null when no password is stored', async () => {
      expect(await loadSessionPassword()).toBeNull()
    })

    it('saves and loads the password in session storage only', async () => {
      await saveSessionPassword('secret')
      expect(await loadSessionPassword()).toBe('secret')
      expect(Object.values(mock.storage.local._store)).not.toContain('secret')
    })

    it('clears the password', async () => {
      await saveSessionPassword('secret')
      await clearSessionPassword()
      expect(await loadSessionPassword()).toBeNull()
    })
  })
})
