import type { EncryptedBlob } from './crypto'

const KEY_VAULT = 'vault'

export async function saveVault(blob: EncryptedBlob): Promise<void> {
  await chrome.storage.local.set({ [KEY_VAULT]: blob })
}

export async function loadVault(): Promise<EncryptedBlob | null> {
  const result = await chrome.storage.local.get(KEY_VAULT)
  return (result[KEY_VAULT] as EncryptedBlob) ?? null
}

const KEY_SESSION_PASSWORD = 'session_password'

export async function saveSessionPassword(password: string): Promise<void> {
  await chrome.storage.session.set({ [KEY_SESSION_PASSWORD]: password })
}

export async function loadSessionPassword(): Promise<string | null> {
  const result = await chrome.storage.session.get(KEY_SESSION_PASSWORD)
  return (result[KEY_SESSION_PASSWORD] as string) ?? null
}

export async function clearSessionPassword(): Promise<void> {
  await chrome.storage.session.remove(KEY_SESSION_PASSWORD)
}
