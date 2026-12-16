# KS SF Login

A Chrome extension for one-click login to multiple Salesforce orgs.

[日本語](./README.md)

---

## Features

- **One-click login** — Opens the Salesforce login page, auto-fills credentials, and clicks the login button
- **Multi-org management** — Supports Production, Sandbox, Developer Edition, and My Domain orgs
- **Search** — Filter the org list by name, username, or group
- **Group management** — Organize orgs into groups with drag-and-drop reordering and collapsible headers. Use the ＋ on a group header to add an org to that group
- **Copy username/password** — Click an org name to open a menu for copying credentials
- **Encrypted local storage** — AES-GCM-256 + PBKDF2-SHA256 encryption. No data is sent to any server
- **Master password** — When enabled, org credentials require a master password to access. Can be enabled/disabled/changed from Settings. Auto-locks when the browser closes
- **Import/Export** — Save all orgs to a JSON file, or load them from one
- **Auto-save org info** — After login, automatically saves the Organization ID
- **Notes field** — Add memos to each org entry
- **Theme switcher** — Light / Dark / Blue / Forest
- **Multi-language** — Japanese / English
- **Login target** — Choose new tab, incognito window, or new window

## Installation

### From the Chrome Web Store (recommended)

1. Search for "KS SF Login" on the [Chrome Web Store](https://chromewebstore.google.com/)
2. Click **Add to Chrome**

### Load manually (development or pre-release builds)

1. Download `ks-sf-login-vX.Y.Z.zip` from [Releases](https://github.com/kazuya-s/sf-login-tool/releases) and extract it (or clone this repository and build it; see below)
2. Open `chrome://extensions/` in Chrome
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** and select the extracted `ks-sf-login-vX.Y.Z` folder (or `dist/` if you built it)

## Usage

### Initial Setup

1. Click the extension icon in the toolbar
2. Click the ＋ button in the header to add an org
3. Optionally, enable a master password under ⚙ → Security (disabled by default)

### Adding an Org

| Field | Description |
|-------|-------------|
| Label | Display name (e.g. Production) |
| Group | Optional group name for organizing orgs |
| Type | Production / Sandbox / Developer Edition / My Domain |
| My Domain URL | Required when type is My Domain (e.g. `https://example.my.salesforce.com`) |
| Username | Your Salesforce login ID |
| Password | Your Salesforce password |
| Notes | Optional free-text memo |

### Logging In

Click one of the buttons on each org row:

| Button | Action |
|--------|--------|
| ↗ | Login in a new tab |
| 👓 | Login in an incognito window |
| ⧉ | Login in a new window |

After a successful login, the Organization ID is automatically saved to the org entry.

Click an org name to open a menu where you can copy its username or password.

### Settings (⚙)

| Item | Description |
|------|-------------|
| Language | Switch between Japanese / English |
| Theme | Switch between Light / Dark / Blue / Forest |
| Security | Enable/disable the master password, and change it while enabled |
| Data | Export all orgs to a JSON file, or import orgs from one (existing data is preserved) |

## Security

- All credentials are **stored locally** in `chrome.storage.local`
- No data is ever sent to external servers
- The master password is held only in `chrome.storage.session` (volatile memory), cleared when the browser closes, and never written to disk
- Encryption: **PBKDF2-SHA256** (210,000 iterations) for key derivation, **AES-GCM-256** for encryption
- **Credentials are only meaningfully protected when the master password is enabled.** When disabled (default), a fixed internal key is used for encoding
- Auto-locks when the browser closes (master password enabled only)

> **Disclaimer**: This is an unofficial, personal-use tool and is not affiliated with Salesforce, Inc. It is provided "as is" under the MIT License, and the author is not liable for any damages arising from its use. See [LICENSE](./LICENSE) for details.

## Development

### Requirements

- Node.js 26+ ([mise](https://mise.jdx.dev/) recommended)
- pnpm

### Setup

```bash
git clone https://github.com/kazuya-s/sf-login-tool.git
cd sf-login-tool
pnpm install
```

### Dev Build (watch mode)

```bash
pnpm dev
```

### Production Build

```bash
pnpm build
# Generates the extension in dist/
```

### Tests

```bash
pnpm test
```

### Tech Stack

| Category | Technology |
|----------|------------|
| UI | React + TypeScript |
| Build | Vite + @crxjs/vite-plugin |
| Encryption | WebCrypto API (PBKDF2 + AES-GCM) |
| Storage | chrome.storage.local / session |
| Testing | Vitest |
| Target | Chrome / Chromium (Manifest V3) |

## Privacy Policy

[Privacy Policy](./PRIVACY.en.md)

## License

[MIT License](./LICENSE)
