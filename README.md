# Klaso for F-Droid

A lightweight, unofficial mobile companion for Librus Synergia. Android first, with Material You styling and a React/Capacitor interface backed by Rust code adapted from [Librus Lite](https://github.com/chillyfrog123/librus-lite).

## Distribution

This branch builds an unsigned ARM64 APK for F-Droid review. It requires Android 7.0 or newer. See the [submission notes](fdroid/README.md) for the build recipe and review steps. F-Droid signs the APK if accepted. GitHub builds use a different key and cannot update an F-Droid installation in place.

## Features

- Timetable with lesson details, substitutions and cancellations.
- Academic grades and averages, with separate behavior grades.
- Attendance grouped by day, with horizontal lesson entries and filters.
- Paginated inbox, message reader and school notices.
- Multiple encrypted remembered accounts and separate cached datasets.
- English / Polski, System / Light / Dark themes and four accent colors.
- Material You on Android; Liquid Glass in the iPhone preview.
- Compact headers, cards and spacing to fit more school information on screen.
- Profile → App updates → Check for updates opens the latest release notes on GitHub. Install updates through F-Droid.

A native iOS build is not yet available. The Swift storage/bridge adapter and device validation remain future work.

## Privacy

No analytics or telemetry. Credentials go directly to Librus. Remembered credentials and snapshots use Android Keystore-backed encryption. Failed refreshes preserve cached data and its last successful refresh time.

CAPTCHA and additional verification must be completed on the official Librus website. Opening a message may mark it read remotely. School content stays in its original language.

## Development

The mobile project is in `mobile/`. It reuses the Rust authentication, API models and calculations in `src/`. Original desktop sources remain for backend reuse; the primary deliverable here is the mobile app.

Browser preview with fictional data:

```sh
cd mobile
npm ci
npm run dev
```

Add `?platform=ios` to preview the iPhone appearance. Live sign-in uses the Android native bridge.

- [Android setup, builds and installation](MOBILE_SETUP.md)
- [Architecture and encrypted storage](MOBILE_ARCHITECTURE.md)
- [Validation and remaining device checks](MOBILE_VALIDATION.md)
- [Version 0.1.4 changes](CHANGELOG_0.1.4.md)

Live login, school-specific room values and device behavior still require physical-device validation. Never commit credentials, private school data or machine-local build configuration.

Klaso Mobile is independent and unofficial, and is not affiliated with Librus.
