#!/bin/sh
# Builds and signs FlashcardDrill.apk. Needs release.jks and env KEY_PASS.
set -e
cd "$(dirname "$0")"
if [ -n "$ANDROID_HOME" ] && ls "$ANDROID_HOME"/build-tools/*/d8 >/dev/null 2>&1; then
  T=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); PATH="$T:$PATH"
  J="$ANDROID_HOME/platforms/android-34/android.jar"
else J=/usr/lib/android-sdk/platforms/android-23/android.jar; fi
V=${VERSION:-2}
rm -rf build; mkdir -p build/gen build/cls build/res/values; cp -r res/. build/res
echo "<resources><string name=\"repo\">${GITHUB_REPOSITORY:-none/none}</string></resources>" > build/res/values/repo.xml
sed "s/versionCode=\"1\"/versionCode=\"$V\"/; s/versionName=\"1.0\"/versionName=\"$V\"/" AndroidManifest.xml > build/AndroidManifest.xml
aapt package -f -m -J build/gen -M build/AndroidManifest.xml -S build/res -I "$J" -F build/u.apk
javac -nowarn -encoding utf-8 -source 8 -target 8 -bootclasspath "$J" -d build/cls build/gen/app/drill/R.java src/app/drill/*.java
if command -v d8 >/dev/null; then d8 --min-api 26 --lib "$J" --output build $(find build/cls -name '*.class')
else dalvik-exchange --dex --output=build/classes.dex build/cls; fi
(cd build && aapt add u.apk classes.dex >/dev/null)
zipalign -f 4 build/u.apk build/a.apk
apksigner sign --ks release.jks --ks-pass env:KEY_PASS --out FlashcardDrill.apk build/a.apk
apksigner verify FlashcardDrill.apk
