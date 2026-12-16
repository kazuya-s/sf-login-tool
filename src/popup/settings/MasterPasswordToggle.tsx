import { useState, type FormEvent } from 'react'
import { useVault } from '../../lib/useVault'
import { useAppSettings } from '../../lib/useAppSettings'
import { getT } from '../../lib/i18n'

// Master password toggle section (used inside SettingsPanel)
export function MasterPasswordToggle() {
  const { isMasterPasswordEnabled, enableMasterPassword, disableMasterPassword } = useVault()
  const { settings, update } = useAppSettings()
  const t = getT(settings.lang)
  const [pendingEnable, setPendingEnable] = useState(false)
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleToggle = async () => {
    if (isMasterPasswordEnabled) {
      if (!confirm(t.masterPasswordDisableConfirm)) return
      setSubmitting(true)
      setMsg(null)
      try {
        await disableMasterPassword()
        update({ masterPasswordEnabled: false })
        setMsg({ ok: true, text: t.masterPasswordDisableSuccess })
      } catch {
        setMsg({ ok: false, text: t.masterPasswordDisableError })
      } finally { setSubmitting(false) }
    } else {
      setMsg(null)
      setNewPw(''); setConfirmPw('')
      setPendingEnable(prev => !prev)
    }
  }

  const handleEnable = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (newPw.length < 8) { setMsg({ ok: false, text: t.errPasswordTooShort }); return }
    if (newPw !== confirmPw) { setMsg({ ok: false, text: t.errPasswordMismatch }); return }
    setSubmitting(true)
    try {
      await enableMasterPassword(newPw)
      update({ masterPasswordEnabled: true })
      setNewPw(''); setConfirmPw('')
      setPendingEnable(false)
      setMsg({ ok: true, text: t.masterPasswordEnableSuccess })
    } catch {
      setMsg({ ok: false, text: t.masterPasswordEnableError })
    } finally { setSubmitting(false) }
  }

  const isOn = isMasterPasswordEnabled || pendingEnable

  return (
    <div>
      <div style={s.mpRow}>
        <div>
          <span style={s.mpLabel}>{t.masterPasswordSection}</span>
          <p style={s.mpHint}>{isOn ? t.masterPasswordOnHint : t.masterPasswordOffHint}</p>
        </div>
        <button
          onClick={handleToggle}
          disabled={submitting}
          style={{ ...s.mpTrack, background: isOn ? 'var(--primary)' : 'var(--border)' }}
          aria-pressed={isOn}
          aria-label={t.masterPasswordSection}
        >
          <span style={{ ...s.mpThumb, transform: isOn ? 'translateX(16px)' : 'translateX(2px)' }} />
        </button>
      </div>
      {msg && <p style={{ ...s.mpMsg, color: msg.ok ? 'var(--success)' : 'var(--danger)' }}>{msg.text}</p>}
      {pendingEnable && !isMasterPasswordEnabled && (
        <form onSubmit={handleEnable} style={s.mpForm}>
          <input type="password" placeholder={t.masterPasswordPlaceholder} value={newPw}
            onChange={e => setNewPw(e.target.value)} style={s.mpInput} disabled={submitting} autoFocus />
          <input type="password" placeholder={t.confirmPasswordPlaceholder} value={confirmPw}
            onChange={e => setConfirmPw(e.target.value)} style={s.mpInput} disabled={submitting} />
          <button type="submit" style={s.mpSetBtn} disabled={submitting || !newPw}>
            {submitting ? t.processing : t.masterPasswordEnableBtn}
          </button>
        </form>
      )}
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  mpRow: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 8 },
  mpLabel: { fontSize: 13, fontWeight: 600, color: 'var(--text-sub)', display: 'block', marginBottom: 3 },
  mpHint: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4, margin: 0 },
  mpTrack: { flexShrink: 0, width: 36, height: 20, borderRadius: 10, border: 'none', cursor: 'pointer', padding: 0, position: 'relative', transition: 'background 0.2s', marginTop: 1 },
  mpThumb: { position: 'absolute', top: 2, width: 16, height: 16, borderRadius: 8, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.25)', transition: 'transform 0.2s', display: 'block' },
  mpMsg: { fontSize: 12, margin: '0 0 8px' },
  mpForm: { display: 'flex', flexDirection: 'column', gap: 8 },
  mpInput: { padding: '7px 10px', fontSize: 13, border: '1px solid var(--input-border)', borderRadius: 6, background: 'var(--input-bg)', color: 'var(--text)' },
  mpSetBtn: { alignSelf: 'flex-start', padding: '6px 14px', fontSize: 12, fontWeight: 600, background: 'var(--primary)', color: 'var(--primary-fg)', border: 'none', borderRadius: 6, cursor: 'pointer' },
}
