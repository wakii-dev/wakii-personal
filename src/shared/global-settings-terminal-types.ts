import type { ClaudeAgentTeamsMode } from './claude-agent-teams-tmux-compat'
import type { GlobalWindowsRuntimeDefault } from './execution-host/project-runtime-preference'
import type { TerminalCustomTheme } from './terminal-themes/terminal-custom-themes'
import type { TerminalQuickCommand } from './terminal/quick-commands/terminal-quick-command-types'

/** Terminal, font and local-runtime fields of GlobalSettings; split out to keep both files lintable. */
export type GlobalSettingsTerminalFields = {
  terminalFontSize: number
  terminalFontFamily: string
  terminalFontWeight: number
  /** One-shot Windows move from the old 500 default to Regular; pending until its notice is closed. */
  terminalFontWeightWindowsRegular?: 'notice-pending' | 'done'
  terminalFontWeightBold: number
  terminalLineHeight: number
  terminalScrollSensitivity: number
  terminalFastScrollSensitivity: number
  terminalTuiScrollSensitivity: number
  /** One-shot migration guard for moving inherited TUI wheel reports from 3 to 1. */
  terminalTuiScrollSensitivityDefaultedToOne?: boolean
  /** auto tries WebGL with DOM fallback for risk/unsupported hosts; on always tries WebGL; off uses DOM. */
  terminalGpuAcceleration: 'auto' | 'on' | 'off'
  /** auto enables @xterm/addon-ligatures only for known ligature fonts (Fira Code, JetBrains Mono, Cascadia).
   * Explicit on/off survives font changes. */
  terminalLigatures: 'auto' | 'on' | 'off'
  /** Enable SIXEL/iTerm2/Kitty via lazy @xterm/addon-image; image canvas/storage allocates only after a pane receives an image. */
  terminalInlineImages: boolean
  terminalCursorStyle: 'bar' | 'block' | 'underline'
  /** One-shot migration guard for moving inherited cursor defaults to block. */
  terminalCursorStyleDefaultedToBlock?: boolean
  terminalCursorBlink: boolean
  terminalThemeDark: string
  terminalCustomThemes?: TerminalCustomTheme[]
  terminalDividerColorDark: string
  terminalUseSeparateLightTheme: boolean
  terminalThemeLight: string
  terminalDividerColorLight: string
  /** Mirror the terminal palette into Claude Code's theme; off restores the theme Orca replaced. */
  claudeCodeThemeSync: boolean
  /** `pending` until the offer toast shows at the next Claude launch, then `settled`. */
  claudeCodeThemeSyncOffer?: 'pending' | 'settled'
  terminalInactivePaneOpacity: number
  terminalActivePaneOpacity: number
  terminalPaneOpacityTransitionMs: number
  terminalDividerThicknessPx: number
  terminalBackgroundOpacity?: number
  /** xterm minimumContrastRatio floor for terminal panes (#10754). Undefined keeps the automatic,
   *  background-luminance-gated floor (3 dark / 4.5 light); 1 disables contrast correction so TUIs
   *  that rely on deliberately low contrast (Powerline seams, dimmed secondary text) render as sent. */
  terminalMinimumContrastRatio?: number
  terminalPaddingX?: number
  terminalPaddingY?: number
  terminalMouseHideWhileTyping?: boolean
  terminalWordSeparator?: string
  terminalCursorOpacity?: number
  terminalQuickCommands?: TerminalQuickCommand[]
  /** Windows-only: close (X) hides to tray instead of quitting; the tray icon is always present regardless. */
  minimizeToTrayOnClose?: boolean
  /** macOS: toggles the additive menu-bar entry (Orca survives last-window close); doesn't change Dock behavior. */
  showMenuBarIcon?: boolean
  /** Windows convention: right-click pastes; macOS/Linux keep the context menu. */
  terminalRightClickToPaste: boolean
  /** One-shot guard distinguishing the old global true default from a per-platform choice. */
  terminalRightClickToPasteDefaultedForPlatform?: boolean
  /** Windows-only: COMSPEC always points to cmd.exe, so this explicit shell (default 'powershell.exe') overrides it. */
  terminalWindowsShell: string
  /** Optional shell executable for new terminals on macOS and Linux. */
  terminalDefaultShell?: string
  /** Optional argv passed to the configured Unix shell for ordinary interactive panes. */
  terminalDefaultShellArgs?: string[]
  /** Pins the WSL distro for terminals/agent scans instead of WSL's current global default. */
  terminalWindowsWslDistro?: string | null
  /** Account/auth location; auto follows the global Windows runtime while host/wsl pin it. */
  localAccountRuntime: 'auto' | 'host' | 'wsl'
  localAccountWslDistro?: string | null
  /** One-shot guard for migrating the legacy host default to auto. */
  localAccountRuntimeDefaultedToAutoForAllUsers?: boolean
  /** Independent from the terminal shell so users can inspect Windows vs WSL agent PATH state without changing it. */
  localAgentRuntime?: 'host' | 'wsl'
  localAgentWslDistro?: string | null
  /** Why: global is only the default policy; project-level runtime preference wins. */
  localWindowsRuntimeDefault: GlobalWindowsRuntimeDefault
  /** 'auto' resolves to PowerShell 7+ when present, else falls back to inbox Windows PowerShell. */
  terminalWindowsPowerShellImplementation: 'auto' | 'powershell.exe' | 'pwsh.exe'
  terminalFocusFollowsMouse: boolean
  /** X11/gnome-terminal "copy on select": selecting text auto-copies to the clipboard; default off. */
  terminalClipboardOnSelect: boolean
  /** Drops the left gutter agent CLIs paint their output behind when copying a terminal selection; default on. */
  terminalCopyTrimsGutter: boolean
  /** Enables OSC 52 clipboard writes for TUIs (tmux/Zellij/nvim, incl. over SSH); default on. Clipboard *queries* stay blocked and payload size is capped, so this is write-only exposure. */
  terminalAllowOsc52Clipboard: boolean
  /** One-shot stamp: profiles saved under the old off default get flipped on once, after which an explicit opt-out sticks. */
  terminalAllowOsc52ClipboardDefaultedOnForAllUsers?: boolean
  /** Experimental Claude Agent Teams; native panes use a tmux-compatible shim so teammate output stays on the normal PTY path. */
  claudeAgentTeamsMode?: ClaudeAgentTeamsMode
}
