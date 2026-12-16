import './popup.css'
import { useState } from 'react'
import { VaultProvider, useVault } from '../lib/useVault'
import { MasterPasswordForm } from '../components/MasterPasswordForm'
import { OrgForm } from '../components/OrgForm'
import { AppSettingsProvider, useAppSettings, THEME_VARS } from '../lib/useAppSettings'
import { getT } from '../lib/i18n'
import { searchOrgs, getGroups, createOrg, updateOrg, deleteOrg, getLoginBaseUrl } from '../lib/orgs'
import type { OrgInput } from '../lib/orgs'
import type { Org, BgMessage, LoginPayload, LoginResult, LoginTarget } from '../lib/types'
import type { LoginStatus, PopupView } from './types'
import { SearchIcon } from './icons'
import { OrgList } from './OrgList'
import { SettingsPanel } from './settings/SettingsPanel'

function PopupContent() {
  const { status, vault, error, isMasterPasswordEnabled, initialize, unlock, lock, applyChange } = useVault()
  const { settings, update } = useAppSettings()
  const t = getT(settings.lang)
  const [view, setView] = useState<PopupView>('list')
  const [query, setQuery] = useState('')
  const [loginStatus, setLoginStatus] = useState<LoginStatus>(null)

  const themeStyle = THEME_VARS[settings.theme] as React.CSSProperties

  if (status === 'loading') return (
    <div style={{ ...s.container, ...themeStyle }}>
      <div style={s.topBar} />
      <div style={s.loadingMsg}>{t.loading}</div>
    </div>
  )
  const vaultError = error === 'INIT_FAILED' ? t.errVaultInitFailed : error === 'UNLOCK_FAILED' ? t.errVaultUnlockFailed : null
  if (status === 'uninitialized') return (
    <div style={{ ...s.container, ...themeStyle }}>
      <div style={s.topBar} />
      <MasterPasswordForm mode="initialize" onSubmit={initialize} error={vaultError} />
    </div>
  )
  if (status === 'locked') return (
    <div style={{ ...s.container, ...themeStyle }}>
      <div style={s.topBar} />
      <MasterPasswordForm mode="unlock" onSubmit={unlock} error={vaultError} />
    </div>
  )

  const orgs = vault?.orgs ?? []
  const filtered = searchOrgs({ orgs }, query)
  const existingGroups = vault ? getGroups(vault) : []

  const handleLogin = (org: Org, target: LoginTarget) => {
    setLoginStatus({ orgId: org.id, state: 'loading', target })
    const payload: LoginPayload = { orgId: org.id, username: org.username, password: org.password, loginBaseUrl: getLoginBaseUrl(org), target }
    chrome.runtime.sendMessage({ type: 'LOGIN', payload } as BgMessage).then((result: LoginResult) => {
      if (result.ok) {
        setLoginStatus({ orgId: org.id, state: 'done', target })
        if (target !== 'incognito') setTimeout(() => setLoginStatus(null), 1500)
      } else {
        const errorMsg =
          result.error === 'INCOGNITO_NOT_ALLOWED' ? t.errIncognitoNotAllowed :
          result.error === 'INCOGNITO_WINDOW_OPEN_FAILED' ? t.errIncognitoWindowOpenFailed :
          result.error === 'WINDOW_OPEN_FAILED' ? t.errWindowOpenFailed :
          result.error === 'TAB_OPEN_FAILED' ? t.errTabOpenFailed :
          result.error
        setLoginStatus({ orgId: org.id, state: 'error', error: errorMsg, loginBaseUrl: payload.loginBaseUrl })
      }
    }).catch(() => setLoginStatus(null))
  }

  const handleSave = async (input: OrgInput) => {
    await applyChange(v => typeof view === 'object' && view.mode === 'edit' ? updateOrg(v, view.org.id, input) : createOrg(v, input))
    setView('list')
  }

  const handleDelete = async (org: Org) => {
    if (!confirm(t.deleteOrgConfirm(org.label))) return
    await applyChange(v => deleteOrg(v, org.id))
    if (loginStatus?.orgId === org.id) setLoginStatus(null)
    setView('list')
  }

  const inList = view === 'list'
  const inSettings = view === 'settings'
  const inForm = view === 'add' || typeof view === 'object'
  const editOrg = typeof view === 'object' && view.mode === 'edit' ? view.org : undefined
  const addGroup = typeof view === 'object' && view.mode === 'add' ? view.group : undefined

  return (
    <div style={{ ...s.container, ...themeStyle }}>
      {/* Top accent bar */}
      <div style={s.topBar} />

      {/* Header */}
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.logoMark}>KS</div>
          <span style={s.title}>SF Login</span>
        </div>
        <div style={s.headerActions}>
          {inList && (
            <button className="sf-icon-btn" onClick={() => setView('add')} style={s.iconBtn} title={t.addOrg}>＋</button>
          )}
          {!inForm && (
            <button className="sf-icon-btn" onClick={() => setView(inSettings ? 'list' : 'settings')}
              style={{ ...s.iconBtn, ...(inSettings ? s.iconBtnActive : {}) }}
              title={inSettings ? t.backToList : t.settingsTitle}>⚙</button>
          )}
          {isMasterPasswordEnabled && (
            <button className="sf-icon-btn" onClick={lock} style={s.iconBtn} title={t.lock}>🔒</button>
          )}
        </div>
      </div>

      {/* Settings */}
      {inSettings && (
        <SettingsPanel t={t} lang={settings.lang} theme={settings.theme}
          onLangChange={l => update({ lang: l })}
          onThemeChange={th => update({ theme: th })} />
      )}

      {/* Org form */}
      {inForm && (
        <div style={s.orgFormWrap}>
          <OrgForm initial={editOrg} defaultGroup={addGroup} groups={existingGroups} onSave={handleSave}
            onCancel={() => setView('list')}
            onDelete={editOrg ? () => handleDelete(editOrg) : undefined} />
        </div>
      )}

      {/* List */}
      {inList && (
        <div style={s.listArea}>
          {loginStatus?.state === 'error' && (
            <div style={s.errorBanner}>
              <div style={s.errorTop}>
                <span style={s.errorMsg}>{loginStatus.error}</span>
                <button onClick={() => setLoginStatus(null)} style={s.errorClose}>✕</button>
              </div>
              <button onClick={() => { chrome.tabs.create({ url: loginStatus.loginBaseUrl! }); setLoginStatus(null) }}
                style={s.errorLink}>{t.manualLogin}</button>
            </div>
          )}
          <div style={s.searchWrap}>
            <span style={s.searchIconWrap}><SearchIcon /></span>
            <input style={s.search} placeholder={t.searchPlaceholder} value={query}
              onChange={e => setQuery(e.target.value)} autoFocus />
            {query && <button onClick={() => setQuery('')} style={s.clearBtn}>✕</button>}
          </div>
          {orgs.length === 0 ? (
            <div style={s.empty}>
              <div style={s.emptyIcon}>☁️</div>
              <div style={s.emptyTitle}>{t.noOrgs}</div>
              <button onClick={() => setView('add')} style={s.setupBtn}>{t.addFirst}</button>
            </div>
          ) : filtered.length === 0 ? (
            <p style={s.noResult}>{t.noResult(query)}</p>
          ) : (
            <OrgList orgs={filtered} searching={!!query} loginStatus={loginStatus} t={t}
              onLogin={handleLogin}
              onEdit={org => setView({ mode: 'edit', org })}
              onAddToGroup={group => setView({ mode: 'add', group })} />
          )}
        </div>
      )}
    </div>
  )
}

export function App() {
  return (
    <AppSettingsProvider>
      <VaultProvider>
        <PopupContent />
      </VaultProvider>
    </AppSettingsProvider>
  )
}

const s: Record<string, React.CSSProperties> = {
  // Chrome caps extension popups at 600px tall, so this is the tallest the popup can be.
  container: { width: 400, height: 600, display: 'flex', flexDirection: 'column', fontFamily: 'system-ui, -apple-system, sans-serif', background: 'var(--bg)', color: 'var(--text)', overflow: 'hidden' },
  topBar: { height: 3, background: 'var(--primary)', flexShrink: 0 },
  loadingMsg: { padding: '20px 16px', fontSize: 13, color: 'var(--text-muted)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderBottom: '1px solid var(--border)', background: 'var(--bg)' },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 8 },
  logoMark: { width: 26, height: 26, borderRadius: 7, background: 'var(--primary)', color: 'var(--primary-fg)', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', letterSpacing: '-0.5px', flexShrink: 0 },
  title: { fontSize: 14, fontWeight: 700, letterSpacing: '-0.2px' },
  headerActions: { display: 'flex', gap: 2 },
  iconBtn: { background: 'none', border: 'none', fontSize: 15, cursor: 'pointer', padding: '4px 6px', borderRadius: 6, color: 'var(--text)', lineHeight: 1 },
  iconBtnActive: { color: 'var(--primary)', background: 'var(--primary-light)' },
  // No bottom padding: OrgForm's buttons stick to the bottom edge of this scroll area.
  orgFormWrap: { padding: '12px 12px 0', overflowY: 'auto', flex: 1, background: 'var(--bg)' },
  listArea: { flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  searchWrap: { position: 'relative', padding: '8px 12px', borderBottom: '1px solid var(--border)', background: 'var(--bg)' },
  searchIconWrap: { position: 'absolute', left: 22, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', pointerEvents: 'none' },
  search: { width: '100%', boxSizing: 'border-box', padding: '7px 28px 7px 32px', fontSize: 13, border: '1px solid var(--input-border)', borderRadius: 20, outline: 'none', background: 'var(--input-bg)', color: 'var(--text)' },
  clearBtn: { position: 'absolute', right: 18, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12, padding: '2px 4px', lineHeight: 1 },
  errorBanner: { background: 'var(--danger-bg)', borderBottom: '1px solid var(--danger-border)', padding: '8px 12px' },
  errorTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  errorMsg: { fontSize: 12, color: 'var(--danger)', fontWeight: 600, lineHeight: '1.4', flex: 1 },
  errorClose: { background: 'none', border: 'none', fontSize: 14, color: 'var(--danger)', cursor: 'pointer', lineHeight: 1, padding: 0, flexShrink: 0 },
  errorLink: { marginTop: 6, background: 'none', border: 'none', fontSize: 11, color: 'var(--danger)', cursor: 'pointer', padding: 0, textDecoration: 'underline', display: 'block' },
  empty: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '32px 24px', textAlign: 'center' },
  emptyIcon: { fontSize: 44, lineHeight: 1, marginBottom: 4 },
  emptyTitle: { fontSize: 14, fontWeight: 600, color: 'var(--text-sub)', marginBottom: 2 },
  setupBtn: { padding: '8px 22px', fontSize: 13, background: 'var(--primary)', color: 'var(--primary-fg)', border: 'none', borderRadius: 20, cursor: 'pointer', fontWeight: 600 },
  noResult: { padding: '24px 16px', fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' },
}
