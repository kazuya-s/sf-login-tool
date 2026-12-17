import { useAppSettings, THEME_VARS, type Theme } from '../../lib/useAppSettings'
import { LANGS, type getT, type Lang } from '../../lib/i18n'
import { ChangePasswordForm } from '../../components/ChangePasswordForm'
import { MasterPasswordToggle } from './MasterPasswordToggle'
import { ImportExportSection } from './ImportExportSection'

function ThemeSwatch({ theme, label, selected, onClick }: {
  theme: Theme; label: string; selected: boolean; onClick: () => void
}) {
  const v = THEME_VARS[theme]
  return (
    <button onClick={onClick} style={{
      flex: 1, height: 52, border: `2px solid ${selected ? v['--primary'] : v['--border']}`,
      borderRadius: 10, background: v['--bg'], cursor: 'pointer', padding: 0,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      boxShadow: selected ? `0 0 0 2px ${v['--primary']}` : '0 1px 3px rgba(0,0,0,0.08)',
      transition: 'box-shadow 0.15s, border-color 0.15s',
    }}>
      <div style={{ flex: 1, display: 'flex', gap: 3, padding: '7px 7px 4px' }}>
        <div style={{ width: 14, height: 14, borderRadius: 3, background: v['--primary'] }} />
        <div style={{ flex: 1, height: 5, borderRadius: 2, background: v['--border-light'], marginTop: 4 }} />
      </div>
      <div style={{ background: v['--bg-group'], padding: '2px 0', fontSize: 9, color: v['--text-muted'], textAlign: 'center', fontWeight: 700, letterSpacing: '0.3px' }}>
        {label}
      </div>
    </button>
  )
}

export function SettingsPanel({ t, lang, theme, onLangChange, onThemeChange }: {
  t: ReturnType<typeof getT>; lang: Lang; theme: Theme
  onLangChange: (l: Lang) => void; onThemeChange: (th: Theme) => void
}) {
  const { settings } = useAppSettings()
  return (
    <div style={s.formWrap}>
      <div style={s.settingsSection}>
        <h3 style={s.settingsSectionTitle}>{t.languageSection}</h3>
        <select value={lang} onChange={e => onLangChange(e.target.value as Lang)} style={s.langSelect}>
          {LANGS.map(l => (
            <option key={l.code} value={l.code}>{l.nativeName}</option>
          ))}
        </select>
      </div>

      <div style={s.settingsDivider} />

      <div style={s.settingsSection}>
        <h3 style={s.settingsSectionTitle}>{t.themeSection}</h3>
        <div style={s.themeRow}>
          {(['light', 'dark', 'blue', 'forest'] as Theme[]).map(th => (
            <ThemeSwatch key={th} theme={th} selected={theme === th} onClick={() => onThemeChange(th)}
              label={t[`theme${th.charAt(0).toUpperCase()}${th.slice(1)}` as keyof typeof t] as string} />
          ))}
        </div>
      </div>

      <div style={s.settingsDivider} />

      <div style={s.settingsSection}>
        <h3 style={s.settingsSectionTitle}>{t.securitySection}</h3>
        <MasterPasswordToggle />
        {settings.masterPasswordEnabled && (
          <>
            <div style={{ ...s.settingsDivider, margin: '16px 0' }} />
            <p style={s.hint}>{t.changePasswordHint}</p>
            <ChangePasswordForm />
          </>
        )}
      </div>

      <div style={s.settingsDivider} />

      <div style={s.settingsSection}>
        <h3 style={s.settingsSectionTitle}>{t.dataSection}</h3>
        <ImportExportSection />
      </div>

      <div style={s.settingsDivider} />

      <div style={s.settingsSection}>
        <h3 style={s.settingsSectionTitle}>{t.aboutSection}</h3>
        <div style={s.aboutRow}>
          <span style={s.aboutLabel}>{t.version}</span>
          <span style={s.aboutValue}>
            {chrome.runtime.getManifest().version}
            {__BUILD_CHANNEL__ === 'nightly' && (
              <span style={s.buildBadge}> Nightly Build ({__BUILD_DATE__})</span>
            )}
          </span>
        </div>
        <div style={s.aboutRow}>
          <span style={s.aboutLabel}>{t.developer}</span>
          <a href="https://github.com/kazuya-s/sf-login-tool" target="_blank" rel="noreferrer"
            style={s.aboutLink}>github.com/kazuya-s/sf-login-tool</a>
        </div>
      </div>
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  formWrap: { padding: '12px 12px 16px', overflowY: 'auto', flex: 1, background: 'var(--bg)' },
  hint: { fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px', lineHeight: 1.5 },
  settingsSection: { marginBottom: 20 },
  settingsDivider: { height: 1, background: 'var(--border)', margin: '0 0 20px' },
  settingsSectionTitle: { fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', margin: '0 0 10px', textTransform: 'uppercase', letterSpacing: '0.6px' },
  aboutRow: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, fontSize: 12 },
  aboutLabel: { color: 'var(--text-muted)', minWidth: 60 },
  aboutValue: { color: 'var(--text)' },
  aboutLink: { color: 'var(--primary)', textDecoration: 'none', wordBreak: 'break-all' } as React.CSSProperties,
  buildBadge: { color: 'var(--text-muted)', fontSize: 11 },
  langSelect: { width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid var(--input-border)', borderRadius: 8, background: 'var(--input-bg)', color: 'var(--text)', cursor: 'pointer' },
  themeRow: { display: 'flex', gap: 8 },
}
