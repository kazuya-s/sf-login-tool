import { useEffect, useRef } from 'react'
import type { getT } from '../lib/i18n'
import type { Org, OrgKind } from '../lib/types'
import type { DropPosition, LoginStatus } from './types'
import { TabIcon, IncognitoIcon, WindowIcon, EditIcon, DoneIcon } from './icons'

function getKindLabel(t: ReturnType<typeof getT>, kind: OrgKind): string {
  return { production: t.badgeProduction, sandbox: t.badgeSandbox, mydomain: t.badgeMydomain, developer: t.badgeDeveloper }[kind]
}
const KIND_COLOR: Record<string, string> = {
  production: '#0070d2', sandbox: '#27ae60', mydomain: '#8e44ad', developer: '#e67e22',
}

function ActionBtn({ onClick, title, disabled, done, loading, children }: {
  onClick?: () => void; title: string; disabled?: boolean; done?: boolean; loading?: boolean; children: React.ReactNode
}) {
  return (
    <button className="sf-action-btn" onClick={onClick} title={title} disabled={disabled || loading}
      style={{ ...s.actionBtn, ...(done ? s.actionBtnDone : {}), ...(loading ? s.actionBtnLoading : {}) }}>
      {done ? <DoneIcon /> : loading ? <span style={s.loadingDot}>•</span> : children}
    </button>
  )
}

export function OrgRow({ org, loginStatus, dropIndicator, openMenuOrgId, onMenuOpen, onEdit, onLoginTab, onLoginIncognito, onLoginWindow, onDragStart, onDragOver, onDrop, onDragEnd, t }: {
  org: Org; loginStatus: LoginStatus; dropIndicator: DropPosition | null
  openMenuOrgId: string | null; onMenuOpen: (id: string | null) => void
  onEdit: (org: Org) => void
  onLoginTab: (org: Org) => void; onLoginIncognito: (org: Org) => void; onLoginWindow: (org: Org) => void
  onDragStart: (org: Org) => void; onDragOver: (e: React.DragEvent, org: Org) => void
  onDrop: (org: Org) => void; onDragEnd: () => void
  t: ReturnType<typeof getT>
}) {
  const isActive = loginStatus?.orgId === org.id
  const isLoading = isActive && loginStatus!.state === 'loading'
  const isDone = isActive && loginStatus!.state === 'done'
  const target = loginStatus?.target
  const menuOpen = openMenuOrgId === org.id
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) {
        onMenuOpen(null)
      }
    }
    document.addEventListener('click', handler)
    return () => document.removeEventListener('click', handler)
  }, [menuOpen, onMenuOpen])

  const copyText = async (text: string) => {
    await navigator.clipboard.writeText(text)
    onMenuOpen(null)
  }

  return (
    <li className="sf-org-row" draggable
      onDragStart={() => onDragStart(org)} onDragOver={e => onDragOver(e, org)}
      onDrop={() => onDrop(org)} onDragEnd={onDragEnd}
      style={{ ...s.item, borderLeft: `3px solid ${KIND_COLOR[org.kind]}`, ...dropStyle(dropIndicator) }}>
      <div style={s.itemLeft}>
        <span style={s.dragHandle} title={t.dragToReorder}>⠿</span>
        <span style={{ ...s.badge, background: KIND_COLOR[org.kind] }}>{getKindLabel(t, org.kind)}</span>
        <div style={s.itemText}>
          <div ref={triggerRef} style={s.itemTextClickable} onClick={e => { e.stopPropagation(); onMenuOpen(menuOpen ? null : org.id) }}>
            <div style={s.orgLabel}>{org.label}</div>
            <div style={s.orgUser}>{org.username}</div>
          </div>
          {menuOpen && (
            <div ref={menuRef} style={s.copyMenu}>
              <button style={s.copyMenuItem} onClick={() => copyText(org.username)}>{t.copyUsername}</button>
              <button style={s.copyMenuItem} onClick={() => copyText(org.password)}>{t.copyPassword}</button>
            </div>
          )}
        </div>
      </div>
      <div style={s.itemRight}>
        <ActionBtn onClick={() => onLoginTab(org)} title={t.loginTab}
          loading={isLoading && target === 'tab'} done={isDone && target === 'tab'} disabled={isLoading || isDone}>
          <TabIcon />
        </ActionBtn>
        <ActionBtn onClick={() => onLoginIncognito(org)} title={t.loginIncognito}
          loading={isLoading && target === 'incognito'} done={isDone && target === 'incognito'} disabled={isLoading || isDone}>
          <IncognitoIcon />
        </ActionBtn>
        <ActionBtn onClick={() => onLoginWindow(org)} title={t.loginWindow}
          loading={isLoading && target === 'window'} done={isDone && target === 'window'} disabled={isLoading || isDone}>
          <WindowIcon />
        </ActionBtn>
        <ActionBtn onClick={() => onEdit(org)} title={t.edit}><EditIcon /></ActionBtn>
      </div>
    </li>
  )
}

export function dropStyle(pos: DropPosition | null): React.CSSProperties {
  return pos === 'before' ? s.dropBefore : pos === 'after' ? s.dropAfter : {}
}

const s: Record<string, React.CSSProperties> = {
  item: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px 7px 9px', borderBottom: '1px solid var(--border-light)', cursor: 'grab', background: 'var(--bg)' },
  dropBefore: { borderTop: '2px solid var(--primary)' },
  dropAfter: { borderBottom: '2px solid var(--primary)' },
  dragHandle: { fontSize: 14, color: 'var(--drag-handle)', cursor: 'grab', flexShrink: 0, lineHeight: 1 },
  itemLeft: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 },
  itemText: { minWidth: 0, flex: 1, position: 'relative' },
  itemTextClickable: { cursor: 'pointer', minWidth: 0 },
  itemRight: { display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0, borderLeft: '1px solid var(--border-light)', paddingLeft: 4, marginLeft: 4 },
  badge: { fontSize: 9, color: '#fff', padding: '2px 5px', borderRadius: 10, whiteSpace: 'nowrap', flexShrink: 0, fontWeight: 700, letterSpacing: '0.2px' },
  orgLabel: { fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  orgUser: { fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  copyMenu: { position: 'absolute', top: '100%', left: 0, zIndex: 200, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 4px 12px rgba(0,0,0,0.15)', minWidth: 150, padding: '4px 0', marginTop: 2 },
  copyMenuItem: { display: 'block', width: '100%', padding: '7px 12px', background: 'none', border: 'none', textAlign: 'left' as const, fontSize: 12, color: 'var(--text)', cursor: 'pointer', boxSizing: 'border-box' as const },
  actionBtn: { background: 'none', border: 'none', color: 'var(--icon)', cursor: 'pointer', padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  actionBtnDone: { color: 'var(--success)' },
  actionBtnLoading: { opacity: 0.4, cursor: 'default' },
  loadingDot: { fontSize: 16, lineHeight: '14px', display: 'block' },
}
