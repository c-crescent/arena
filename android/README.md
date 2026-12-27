# Android app

A fullscreen Android app around the live site (`MainActivity.HOME`). It is not on the Play Store: the APK is installed
by hand. Game updates reach it with each deploy to `main`; the site's service worker keeps the game on the phone for
offline play, and updates wait until no match is under way, as in the browser. Saved runs live in the app's own storage.

A new APK is only needed when this folder changes. Raise `versionCode` in `app/build.gradle` each time, or the phone
refuses to install it over the old one.

## Building and signing

`.github/workflows/android.yml` builds an unsigned release APK on every push that touches this folder and uploads it as
the `classic-arena-unsigned` artifact and to the draft release `android-unsigned`, which only people with access to the
repository can see. Sign it with the app's key before installing:

```sh
java -jar apksigner.jar sign --ks classic-arena.jks --out classic-arena.apk app-release-unsigned.apk
```

Every version must be signed with the same key, or Android will not install it over the last one, and the saved runs
would be lost with an uninstall. The key is kept outside this public repository.
