# Android update channels

- **Stable** is the default. Publish a non-prerelease with a numeric tag (for example `v0.1.9`) whose commit is on `main`. Set the release target to `main` or to that exact tag commit.
- **Nightly** is opt-in. Create a GitHub **prerelease** with `nightly` as its release target and a tag ending in `-nightly` (for example `v0.1.9.1-nightly`). Its commit must also be on the `nightly` branch. Nightly installation is always manual.
- Use the numeric part of the tag as the APK's Android version name and in the existing ARM64 asset naming convention, for example `klaso-mobile-0.1.9.1-arm64.apk`. Version name and Android version code must increase across both channels. Sign with the same key as the installed app and upload the APK so GitHub includes a SHA-256 digest.
- Switching channels changes the release feed, not the installed build. Stable will not offer an older version after switching from a newer Nightly.

The updater checks up to 30 recent GitHub releases and verifies the selected candidate's tag is reachable from the matching Git branch before offering it or downloading its APK.
