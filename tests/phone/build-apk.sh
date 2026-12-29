# Builds the app for the virtual phone only (x86_64, debug-signed) from a copy in $S/app. Never while the phone is running: memory.
HERE=$(cd "$(dirname "$0")" && pwd); . $HERE/env.sh; cd $S/app/android || exit 1
echo "sdk.dir=$S/sdk" > local.properties
sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m/' gradle.properties
for i in 1 2 3 4 5 6; do
  ./gradlew assembleRelease -I $HERE/mirror.gradle -PreactNativeArchitectures=x86_64 -x lintVitalRelease -x lintVitalAnalyzeRelease --console=plain > $S/gradle.log 2>&1; r=$?
  [ $r = 0 ] && break; grep -q "429\|Could not GET\|timed out\|Connection reset" $S/gradle.log || break; sleep 30
done
echo "exit $r try $i" >> $S/gradle.log; tail -3 $S/gradle.log; ./gradlew --stop
