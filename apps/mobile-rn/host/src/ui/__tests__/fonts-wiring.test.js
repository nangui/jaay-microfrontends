// The native font wiring, read from the project files. Plain JavaScript: the app's types have no Node.
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { font } = require('../../theme/tokens');

const ROOT = join(__dirname, '../../..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

test('iOS bundles every font of assets/fonts, and only those', () => {
  const files = readdirSync(join(ROOT, 'assets/fonts')).filter((f) => f.endsWith('.ttf')).sort();
  const listed = [...read('ios/JaayHost/Info.plist').matchAll(/<string>([^<]+\.ttf)<\/string>/g)].map((m) => m[1]).sort();
  expect(listed).toEqual(files);
  for (const file of files) expect(read('ios/JaayHost.xcodeproj/project.pbxproj')).toContain(`${file} in Resources`);
});

test('Android registers each token family with its weights', () => {
  const app = read('android/app/src/main/java/dev/jaay/mobile/rn/MainApplication.kt');
  const weights = { [font.display]: ['700'], [font.body]: ['400', '600'], [font.num]: ['500'] };
  for (const [name, wanted] of Object.entries(weights)) {
    const resource = app.match(new RegExp(`addCustomFont\\(this, "${name}", R\\.font\\.(\\w+)\\)`))?.[1];
    expect(resource).toBeDefined();
    const xml = read(`android/app/src/main/res/font/${resource}.xml`);
    expect([...xml.matchAll(/android:fontWeight="(\d+)"/g)].map((m) => m[1])).toEqual(wanted);
  }
});
