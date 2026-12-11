// scripts/patch-sqlite.js
// Parche automatizado para compatibilidad de dependencias nativas con Gradle 9+ y Kotlin 2+ (Zenda)

const fs = require('fs');
const path = require('path');

// 1. Parche react-native-sqlite-storage
const sqliteGradlePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-sqlite-storage',
  'platforms',
  'android',
  'build.gradle'
);

if (fs.existsSync(sqliteGradlePath)) {
  let content = fs.readFileSync(sqliteGradlePath, 'utf8');
  let changed = false;

  if (content.includes('jcenter()')) {
    content = content.replace(/jcenter\(\)/g, 'mavenCentral()');
    changed = true;
  }

  if (content.includes("classpath 'com.android.tools.build:gradle:3.1.4'")) {
    content = content.replace(
      "classpath 'com.android.tools.build:gradle:3.1.4'",
      "classpath 'com.android.tools.build:gradle:8.2.1'"
    );
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(sqliteGradlePath, content, 'utf8');
    console.log('[patch-dependencies] Parche aplicado exitosamente a react-native-sqlite-storage');
  } else {
    console.log('[patch-dependencies] react-native-sqlite-storage ya se encuentra parchado');
  }
}

// 2. Parche react-native-track-player para compatibilidad con Kotlin 2 (nullability en Arguments.fromBundle)
const trackPlayerModulePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-track-player',
  'android',
  'src',
  'main',
  'java',
  'com',
  'doublesymmetry',
  'trackplayer',
  'module',
  'MusicModule.kt'
);

if (fs.existsSync(trackPlayerModulePath)) {
  let content = fs.readFileSync(trackPlayerModulePath, 'utf8');
  let changed = false;

  const target1 = 'callback.resolve(Arguments.fromBundle(musicService.tracks[index].originalItem))';
  const replace1 = 'callback.resolve(Arguments.fromBundle(musicService.tracks[index].originalItem ?: Bundle()))';
  if (content.includes(target1)) {
    content = content.replace(target1, replace1);
    changed = true;
  }

  const target2 = 'musicService.tracks[musicService.getCurrentTrackIndex()].originalItem\n            )';
  const replace2 = 'musicService.tracks[musicService.getCurrentTrackIndex()].originalItem ?: Bundle()\n            )';
  if (content.includes(target2)) {
    content = content.replace(target2, replace2);
    changed = true;
  }

  // 2.3 Parche para TurboModule en New Architecture: asegurar que los métodos devuelvan Unit (void)
  const pattern = /(fun\s+[a-zA-Z0-9_]+\s*\([^)]*\))\s*=\s*scope\.launch\s*\{/g;
  if (pattern.test(content)) {
    pattern.lastIndex = 0;
    let match;
    let pieces = [];
    let lastIndex = 0;

    while ((match = pattern.exec(content)) !== null) {
      pieces.push(content.slice(lastIndex, match.index));
      pieces.push(`${match[1]} {\n        scope.launch {`);
      
      let i = pattern.lastIndex;
      let braceCount = 1;
      while (i < content.length && braceCount > 0) {
        if (content[i] === '{') braceCount++;
        else if (content[i] === '}') braceCount--;
        i++;
      }
      
      pieces.push(content.slice(pattern.lastIndex, i));
      pieces.push('\n    }');
      lastIndex = i;
    }

    pieces.push(content.slice(lastIndex));
    content = pieces.join('');
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(trackPlayerModulePath, content, 'utf8');
    console.log('[patch-dependencies] Parche aplicado exitosamente a react-native-track-player (MusicModule)');
  } else {
    console.log('[patch-dependencies] react-native-track-player (MusicModule) ya se encuentra parchado');
  }
}

// 3. Parche react-native-track-player MusicService para New Architecture (reactHost vs reactNativeHost)
const musicServicePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-track-player',
  'android',
  'src',
  'main',
  'java',
  'com',
  'doublesymmetry',
  'trackplayer',
  'service',
  'MusicService.kt'
);

if (fs.existsSync(musicServicePath)) {
  let content = fs.readFileSync(musicServicePath, 'utf8');
  let changed = false;

  const targetEmit = `    @MainThread
    private fun emit(event: String, data: Bundle? = null) {
        reactNativeHost.reactInstanceManager.currentReactContext
            ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            ?.emit(event, data?.let { Arguments.fromBundle(it) })
    }`;

  const replaceEmit = `    private fun resolveReactContext(): com.facebook.react.bridge.ReactContext? {
        val app = application
        if (app is com.facebook.react.ReactApplication) {
            val host = app.reactHost
            if (host != null) {
                return host.currentReactContext
            }
        }
        return try {
            reactNativeHost.reactInstanceManager.currentReactContext
        } catch (_: Exception) {
            null
        }
    }

    @MainThread
    private fun emit(event: String, data: Bundle? = null) {
        resolveReactContext()
            ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            ?.emit(event, data?.let { Arguments.fromBundle(it) })
    }`;

  if (content.includes(targetEmit)) {
    content = content.replace(targetEmit, replaceEmit);
    changed = true;
  }

  const targetEmitList = `        reactNativeHost.reactInstanceManager.currentReactContext
            ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            ?.emit(event, payload)`;
  const replaceEmitList = `        resolveReactContext()
            ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            ?.emit(event, payload)`;

  if (content.includes(targetEmitList)) {
    content = content.replace(targetEmitList, replaceEmitList);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(musicServicePath, content, 'utf8');
    console.log('[patch-dependencies] Parche aplicado exitosamente a react-native-track-player (MusicService)');
  } else {
    console.log('[patch-dependencies] react-native-track-player (MusicService) ya se encuentra parchado');
  }
}


