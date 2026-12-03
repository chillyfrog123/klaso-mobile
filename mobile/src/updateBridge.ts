import { Capacitor, registerPlugin } from "@capacitor/core";

export type UpdateChannel = "stable" | "nightly";

export interface AppRelease {
  version: string;
  notes: string;
}

export interface UpdateSource {
  check(options: {
    channel: UpdateChannel;
  }): Promise<{ currentVersion: string; release: AppRelease | null }>;
  install(options: { version: string; channel: UpdateChannel }): Promise<void>;
}

export const updatesSupported = Capacitor.getPlatform() === "android";
export const updateSource = registerPlugin<UpdateSource>("AppUpdater");
