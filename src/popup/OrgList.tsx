import { useMemo, useRef, useState } from 'react'
import { useVault } from '../lib/useVault'
import type { getT } from '../lib/i18n'
import { getGroups, sortOrgsByGroup, getDropPosition, reorderOrg, reorderGroup, toggleGroupCollapsed } from '../lib/orgs'
import type { Org, LoginTarget } from '../lib/types'
import type { DropPosition, LoginStatus } from './types'
import { OrgRow, dropStyle } from './OrgRow'

type Props = {
  orgs: Org[]  // already filtered by the search query
  searching: boolean
  loginStatus: LoginStatus
  t: ReturnType<typeof getT>
  onLogin: (org: Org, target: LoginTarget) => void
  onEdit: (org: Org) => void
  onAddToGroup: (group: string) => void
}

// The org list: group headers, org rows, collapse state and drag-and-drop reordering.
export function OrgList({ orgs, searching, loginStatus, t, onLogin, onEdit, onAddToGroup }: Props) {
  const { vault, applyChange } = useVault()
  const [draggingOrgId, setDraggingOrgId] = useState<string | null>(null)
  const [orgDrop, setOrgDrop] = useState<{ id: string; pos: DropPosition } | null>(null)
  const [groupDragging, setGroupDragging] = useState<string | null>(null)
  const [groupDrop, setGroupDrop] = useState<{ group: string; pos: DropPosition } | null>(null)
  const [openMenuOrgId, setOpenMenuOrgId] = useState<string | null>(null)
  const groupDraggingRef = useRef<string | null>(null)
  const savedCollapsed = useMemo(() => new Set(vault?.collapsedGroups ?? []), [vault])
  // While searching every group is expanded, without touching the saved state.
  const collapsedGroups = searching ? new Set<string>() : savedCollapsed
  const groups = vault ? getGroups(vault) : []

  const handleGroupToggle = (group: string) => applyChange(v => toggleGroupCollapsed(v, group))

  const handleDragStart = (org: Org) => setDraggingOrgId(org.id)
  const handleDragOver = (e: React.DragEvent, org: Org) => {
    // Dropping a group anywhere on another group's orgs counts as dropping it on that group.
    if (groupDraggingRef.current) return handleGroupDragOver(e, org.group || 'default')
    if (!vault || !draggingOrgId || org.id === draggingOrgId) return
    e.preventDefault()
    const order = sortOrgsByGroup(vault).map(o => o.id)
    setOrgDrop({ id: org.id, pos: getDropPosition(order, draggingOrgId, org.id) })
  }
  const handleDrop = async (org: Org) => {
    if (groupDraggingRef.current) return handleGroupDrop(org.group || 'default')
    if (!draggingOrgId || org.id === draggingOrgId) return
    await applyChange(v => reorderOrg(v, draggingOrgId, org.id))
    setDraggingOrgId(null); setOrgDrop(null)
  }
  const handleDragEnd = () => { setDraggingOrgId(null); setOrgDrop(null) }

  const handleGroupDragStart = (group: string) => {
    setDraggingOrgId(null); groupDraggingRef.current = group; setGroupDragging(group)
  }
  const handleGroupDragOver = (e: React.DragEvent, group: string) => {
    const dragging = groupDraggingRef.current
    if (!vault || !dragging || group === dragging) return
    e.preventDefault(); setGroupDrop({ group, pos: getDropPosition(getGroups(vault), dragging, group) })
  }
  const handleGroupDrop = async (group: string) => {
    const dragging = groupDraggingRef.current
    if (!dragging || group === dragging) return
    await applyChange(v => reorderGroup(v, dragging, group))
    groupDraggingRef.current = null; setGroupDragging(null); setGroupDrop(null)
  }
  const handleGroupDragEnd = () => {
    groupDraggingRef.current = null; setGroupDragging(null); setGroupDrop(null)
  }
  // Empty space below the last row: dropping a group there moves it to the end.
  const lastGroup = groups[groups.length - 1]
  const handleListDragOver = (e: React.DragEvent) => {
    if (e.target === e.currentTarget && lastGroup) handleGroupDragOver(e, lastGroup)
  }
  const handleListDrop = (e: React.DragEvent) => {
    if (e.target === e.currentTarget && lastGroup) handleGroupDrop(lastGroup)
  }

  const grouped = new Map<string, Org[]>()
  for (const org of orgs) {
    const g = org.group || 'default'
    if (!grouped.has(g)) grouped.set(g, [])
    grouped.get(g)!.push(org)
  }
  const rows: React.ReactNode[] = []
  for (const groupName of groups) {
    const groupOrgs = grouped.get(groupName)
    if (!groupOrgs) continue
    const collapsed = collapsedGroups.has(groupName)
    // A group dropped "after" is marked below its last visible row, i.e. below the whole group.
    const groupPos = groupDrop?.group === groupName ? groupDrop.pos : null
    const headerPos = groupPos === 'before' || (groupPos === 'after' && collapsed) ? groupPos : null
    const lastRowPos = groupPos === 'after' && !collapsed ? groupPos : null
    rows.push(
      <GroupHeader key={`h-${groupName}`} name={groupName} count={groupOrgs.length} collapsed={collapsed}
        dragging={groupDragging === groupName} dropIndicator={headerPos} t={t}
        onDragStart={() => handleGroupDragStart(groupName)}
        onDragOver={e => handleGroupDragOver(e, groupName)}
        onDrop={() => handleGroupDrop(groupName)}
        onDragEnd={handleGroupDragEnd}
        onToggle={() => handleGroupToggle(groupName)}
        onAdd={() => onAddToGroup(groupName)} />
    )
    if (!collapsed) {
      groupOrgs.forEach((org, i) => rows.push(
        <OrgRow key={org.id} org={org} loginStatus={loginStatus} t={t}
          dropIndicator={orgDrop?.id === org.id ? orgDrop.pos : i === groupOrgs.length - 1 ? lastRowPos : null}
          openMenuOrgId={openMenuOrgId} onMenuOpen={setOpenMenuOrgId}
          onEdit={onEdit}
          onLoginTab={o => onLogin(o, 'tab')} onLoginIncognito={o => onLogin(o, 'incognito')} onLoginWindow={o => onLogin(o, 'window')}
          onDragStart={handleDragStart} onDragOver={handleDragOver} onDrop={handleDrop} onDragEnd={handleDragEnd} />
      ))
    }
  }

  return <ul style={s.list} onDragOver={handleListDragOver} onDrop={handleListDrop}>{rows}</ul>
}

function GroupHeader({ name, count, collapsed, dragging, dropIndicator, t, onDragStart, onDragOver, onDrop, onDragEnd, onToggle, onAdd }: {
  name: string; count: number; collapsed: boolean; dragging: boolean; dropIndicator: DropPosition | null
  t: ReturnType<typeof getT>
  onDragStart: () => void; onDragOver: (e: React.DragEvent) => void; onDrop: () => void; onDragEnd: () => void
  onToggle: () => void; onAdd: () => void
}) {
  return (
    <li draggable
      onDragStart={e => { e.stopPropagation(); onDragStart() }}
      onDragOver={e => { e.stopPropagation(); onDragOver(e) }}
      onDrop={e => { e.stopPropagation(); onDrop() }}
      onDragEnd={onDragEnd}
      onClick={onToggle}
      style={{ ...s.groupHeader, ...dropStyle(dropIndicator), ...(dragging ? s.groupHeaderDragging : {}) }}>
      <span style={s.groupDragHandle}>⠿</span>
      <span style={{ flex: 1 }}>{name}</span>
      <button className="sf-icon-btn" style={s.groupAddBtn} title={t.addOrgToGroup(name)}
        onClick={e => { e.stopPropagation(); onAdd() }}>＋</button>
      <span style={s.groupCount}>{count}</span>
      <span style={{ ...s.groupChevron, transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▾</span>
    </li>
  )
}

const s: Record<string, React.CSSProperties> = {
  list: { listStyle: 'none', margin: 0, padding: 0, flex: 1, overflowY: 'auto' },
  groupHeader: { display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', background: 'var(--bg-group)', borderBottom: '1px solid var(--border)', letterSpacing: '0.6px', textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none' },
  groupHeaderDragging: { opacity: 0.4 },
  groupDragHandle: { fontSize: 12, color: 'var(--drag-handle)', lineHeight: 1, flexShrink: 0, cursor: 'grab' },
  groupCount: { background: 'var(--border)', color: 'var(--text-muted)', fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 8, lineHeight: '14px', flexShrink: 0 },
  groupAddBtn: { background: 'none', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: '0 4px', color: 'var(--text-muted)', lineHeight: '14px', flexShrink: 0 },
  groupChevron: { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1, flexShrink: 0, transition: 'transform 0.15s ease' },
}
