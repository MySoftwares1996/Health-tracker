# source this first: S is a work folder outside the project (Android tools, virtual phone, builds, pictures)
export S=${S:-$HOME/phone-test}
export ANDROID_HOME=$S/sdk ANDROID_SDK_ROOT=$S/sdk ANDROID_AVD_HOME=$S/avd ANDROID_USER_HOME=$S/androidhome
export PATH=$S/sdk/cmdline-tools/latest/bin:$S/sdk/platform-tools:$S/sdk/emulator:$PATH
export APP=com.mypersonaltracker.health EXPO_NO_TELEMETRY=1 CI=1 ANDROID_I_WANT_MY_TCG=yes
mkdir -p $S/t $ANDROID_AVD_HOME $ANDROID_USER_HOME
