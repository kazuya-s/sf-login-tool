import type { Org, LoginTarget } from '../lib/types'

export type PopupView = 'list' | 'add' | { mode: 'add'; group: string } | { mode: 'edit'; org: Org } | 'settings'
export type LoginStatus = {
  orgId: string; state: 'loading' | 'done' | 'error'
  target?: LoginTarget; error?: string; loginBaseUrl?: string
} | null
export type DropPosition = 'before' | 'after'
