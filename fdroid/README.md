# F-Droid submission

The [build recipe](pl.libruslite.mobile.yml) pins the first unsigned Android build to a commit on the `fdroid` branch. Keep this branch separate from `main` and `nightly`. The app uses the existing package ID `pl.libruslite.mobile`. Android requires matching signing certificates for in-place upgrades, so a GitHub installation cannot be upgraded with an F-Droid-signed APK. Uninstalling clears saved accounts and cached school data.

## Inclusion review

- Klaso is an unofficial client for Librus Synergia. The MIT license and English and Polish store text are in the source tree. The recipe declares `NonFreeNet` because live data requires a proprietary service.
- The app includes a native Rust client, Android Keystore storage and WorkManager school notifications. Checking for app updates only opens the GitHub release page. School checks do not contact GitHub.
- The [inclusion policy](https://f-droid.org/en/docs/Inclusion_Policy/) normally asks for three months of public development. Mobile history starts on 13 November 2026. If submitting earlier, provide evidence of users for review. The [release API](https://api.github.com/repos/chillyfrog123/klaso-mobile/releases) reported 26 APK downloads across stable and nightly builds on 12 December 2026, excluding checksum downloads. This count does not establish a number of distinct users.
- Before submission, confirm the right to distribute the branding and the intent to maintain the app. Verify live sign-in and the external release link on a physical Android device.

## Build and submit

Use [the Android setup instructions](../MOBILE_SETUP.md) for a local build. The recipe uses locked npm and Cargo dependencies and builds the ARM64 library from source after F-Droid's source scan. It does not require signing keys. The English and Polish upstream listings live in `metadata/`.

Copy `fdroid/pl.libruslite.mobile.yml` to `metadata/` in a current [fdroiddata](https://gitlab.com/fdroid/fdroiddata) checkout. From that checkout, run the following with F-Droid's build tools installed.

```sh
fdroid lint pl.libruslite.mobile
fdroid build --server --latest pl.libruslite.mobile
```

Submit the recipe for review following the [F-Droid submission guide](https://f-droid.org/en/docs/Submitting_to_F-Droid/). F-Droid decides inclusion and signs accepted builds.

For subsequent releases, increase the Android version code and keep the Gradle version name and npm version in sync (for example, 0.1.8.3 and 0.1.8+3). Tag only reviewed commits on this branch with `fdroid-v` followed by the version name. The update check excludes GitHub stable and nightly tags.
