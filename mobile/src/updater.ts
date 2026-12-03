import type { Label } from "./i18n";
import type { AppRelease, UpdateChannel, UpdateSource } from "./updateBridge";
import { version } from "../package.json";

// npm uses SemVer, while Android and GitHub use the four-part release version.
export const appVersion = version.replace(/\+(\d+)$/, ".$1");
export const UPDATE_CHECK_INTERVAL = 6 * 60 * 60 * 1000;
const PREFERENCE_KEY = "app-updates-v1";
const CHANNEL_KEY = "app-update-channel-v1";
type Preferences = { autoCheck: boolean; autoUpdate: boolean };
type StorageAccess = Pick<Storage, "getItem" | "setItem">;
type Status =
  | "idle"
  | "checking"
  | "available"
  | "current"
  | "downloading"
  | "installerOpened";
export interface UpdateState {
  channel: UpdateChannel;
  preferences: Preferences;
  currentVersion: string;
  release: AppRelease | null;
  status: Status;
  error: Label | null;
  prompt: boolean;
  lastChecked: string | null;
}

function readPreferences(storage?: StorageAccess): Preferences {
  try {
    const saved = JSON.parse(storage?.getItem(PREFERENCE_KEY) ?? "null");
    const autoCheck = saved?.autoCheck !== false;
    return { autoCheck, autoUpdate: autoCheck && saved?.autoUpdate === true };
  } catch {
    return { autoCheck: true, autoUpdate: false };
  }
}

function readChannel(storage?: StorageAccess): UpdateChannel {
  try {
    return storage?.getItem(CHANNEL_KEY) === "nightly" ? "nightly" : "stable";
  } catch {
    return "stable";
  }
}

// Separate from school-account requests: update failures never change school data.
export class UpdateController {
  private state: UpdateState;
  private listeners = new Set<() => void>();
  private lastAttempt: number | null = null;
  private attempted = new Set<string>();
  private dismissed = new Set<string>();
  private active = true;

  constructor(
    private source: UpdateSource,
    readonly supported: boolean,
    private storage?: StorageAccess,
  ) {
    this.state = {
      channel: readChannel(storage),
      preferences: readPreferences(storage),
      currentVersion: appVersion,
      release: null,
      status: "idle",
      error: null,
      prompt: false,
      lastChecked: null,
    };
  }

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private change(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  private get busy() {
    return (
      this.state.status === "checking" || this.state.status === "downloading"
    );
  }

  setPreference(key: keyof Preferences, value: boolean) {
    const preferences = { ...this.state.preferences, [key]: value };
    if (key === "autoCheck" && !value) preferences.autoUpdate = false;
    if (key === "autoUpdate" && value) preferences.autoCheck = true;
    try {
      this.storage?.setItem(PREFERENCE_KEY, JSON.stringify(preferences));
    } catch {
      /* session preferences still work */
    }
    this.change({ preferences });
    if (value) void this.check();
  }

  setChannel(channel: UpdateChannel) {
    if (
      !this.supported ||
      this.busy ||
      this.state.channel === channel ||
      (channel !== "stable" && channel !== "nightly")
    )
      return;
    try {
      this.storage?.setItem(CHANNEL_KEY, channel);
    } catch {
      /* session preferences still work */
    }
    this.lastAttempt = null;
    this.change({
      channel,
      release: null,
      prompt: false,
      error: null,
      status: "idle",
      lastChecked: null,
    });
    if (this.state.preferences.autoCheck) void this.check(false, false);
  }

  async resume() {
    this.active = true;
    if (
      this.state.preferences.autoCheck &&
      (this.lastAttempt === null ||
        Date.now() - this.lastAttempt >= UPDATE_CHECK_INTERVAL)
    ) {
      await this.check();
    } else {
      await this.maybeInstall();
    }
  }
  suspend() {
    this.active = false;
  }
  dismiss() {
    if (this.state.release)
      this.dismissed.add(`${this.state.channel}:${this.state.release.version}`);
    this.change({ prompt: false });
  }

  async check(manual = false, autoInstall = true) {
    if (!this.supported || this.busy) return;
    this.lastAttempt = Date.now();
    this.change({ status: "checking", error: null });
    try {
      const { channel, preferences } = this.state;
      const result = await this.source.check({ channel });
      const release = result.release;
      this.change({
        currentVersion: result.currentVersion,
        release,
        status: release ? "available" : "current",
        lastChecked: new Date().toISOString(),
        prompt:
          !!release &&
          (manual || !this.dismissed.has(`${channel}:${release.version}`)) &&
          !(autoInstall && channel === "stable" && preferences.autoUpdate),
      });
      if (autoInstall) await this.maybeInstall();
    } catch (error) {
      const code = (error as Error)?.message;
      this.change({
        status: this.state.release ? "available" : "idle",
        error:
          code === "updatesUnavailable"
            ? "updatesUnavailable"
            : "updateCheckFailed",
      });
    }
  }

  private async maybeInstall() {
    const { channel, release, preferences } = this.state;
    if (
      this.active &&
      channel === "stable" &&
      preferences.autoUpdate &&
      release &&
      !this.busy &&
      !this.attempted.has(release.version)
    ) {
      this.attempted.add(release.version);
      await this.install();
    }
  }

  async install() {
    const release = this.state.release;
    if (!this.supported || this.busy || !release) return;
    this.change({ status: "downloading", error: null, prompt: false });
    try {
      await this.source.install({
        version: release.version,
        channel: this.state.channel,
      });
      this.change({ status: "installerOpened" });
    } catch (error) {
      const code = (error as Error)?.message;
      const known: Label[] = [
        "updatePermissionRequired",
        "updateVerificationFailed",
        "updateChanged",
      ];
      this.change({
        status: "available",
        error: known.includes(code as Label)
          ? (code as Label)
          : "updateDownloadFailed",
      });
    }
  }
}
