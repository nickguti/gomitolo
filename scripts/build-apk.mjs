// Costruisce l'APK di debug: app web → progetto Android → Gradle → Gomitolo-debug.apk nella cartella del progetto.
// Uso: npm run apk
// Variabili (facoltative): JAVA_HOME (JDK 21), ANDROID_HOME (Android SDK).

import { execSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const env = { ...process.env };
// Se JAVA_HOME / ANDROID_HOME non sono impostate si provano i percorsi più comuni.
const first = (list) => list.find((p) => p && existsSync(p));
const home = process.env.USERPROFILE || process.env.HOME || '';
if (!env.JAVA_HOME) {
  const j = first(['C:\\Program Files\\Java\\jdk-21', 'C:\\Program Files\\Eclipse Adoptium\\jdk-21', '/usr/lib/jvm/java-21-openjdk-amd64', '/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home']);
  if (j) env.JAVA_HOME = j;
}
if (!env.ANDROID_HOME) {
  const a = first([join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'), join(home, 'Android', 'Sdk'), join(home, 'Library', 'Android', 'sdk'), 'D:\\Android\\Sdk']);
  if (a) env.ANDROID_HOME = a;
}

const run = (cmd, cwd = root) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd, env, stdio: 'inherit' });
};

run('npx vite build');
run('npx cap sync android');
// percorso completo: alcuni ambienti non cercano i programmi nella cartella corrente
const gradlew = join(root, 'android', process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
run(`"${gradlew}" assembleDebug --console=plain`, join(root, 'android'));

const apk = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const out = join(root, 'Gomitolo-debug.apk');
copyFileSync(apk, out);
console.log(`\nAPK pronto: ${out}`);
