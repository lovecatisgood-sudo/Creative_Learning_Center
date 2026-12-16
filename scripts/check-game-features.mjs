import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Script } from "node:vm";

const root = process.cwd();
const gameFiles = [
  "game-assets/cat-vs-dog/en/index.html",
  "game-assets/cat-vs-dog/th/index.html",
];

const music = new Script(await readFile(path.join(root, "game-assets/cat-vs-dog/assets/js/game-music.js"), "utf8"));
// Delay the silent unlock until after the boss has been selected, as happens
// on slow connections. Only a real playing event can retire the previous song.
{
  const audio = [];
  const window = new EventTarget();
  class Audio extends EventTarget {
    paused = true;
    readyState = 4;
    constructor() { super(); audio.push(this); }
    pause() { this.paused = true; }
    play() {
      this.paused = false;
      if (this.src === "silence") return new Promise(resolve => { this.unlock = resolve; });
      return Promise.resolve();
    }
  }
  music.runInNewContext({ window, document: {}, navigator: {}, Audio, setInterval, clearInterval, setTimeout, clearTimeout });
  let key = "default";
  const player = window.createGameMusic({ default: "stage", boss: "boss" }, () => key, "silence");
  player.prime();
  player.start();
  const [stage, boss] = audio;
  stage.dispatchEvent(new Event("playing"));
  assert.equal(boss.src, "silence");
  key = "boss";
  player.update();
  boss.unlock();
  await Promise.resolve();
  assert.ok(!stage.paused && !boss.paused, "Slow unlock interrupted the handoff");
  boss.dispatchEvent(new Event("playing"));
  assert.ok(stage.paused && !boss.paused, "Only the boss song should play");
  boss.pause();
  window.dispatchEvent(new Event("pointerup"));
  assert.ok(!boss.paused, "An interrupted song did not recover on a gesture");
  player.toggle();
  window.dispatchEvent(new Event("online"));
  assert.ok(boss.paused, "Reconnecting bypassed mute");
  player.stop();
}
let soundtrack;
for (const relative of gameFiles) {
  const html = await readFile(path.join(root, relative), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);
  assert.ok(scripts.length > 0, `${relative}: expected an inline game script`);
  for (const source of scripts) new Script(source);
  assert.ok(html.includes('src="../assets/js/game-music.js"'), `${relative}: music player is missing`);
  const songs = new Set(html.match(/assets\/audio\/bgm\/[\w/-]+\.mp3/g));
  assert.ok(songs.size >= 10, `${relative}: missing stage or boss music`);
  if (soundtrack) assert.deepEqual(songs, soundtrack, "English and Thai soundtrack paths differ");
  soundtrack = songs;
  for (const song of songs) {
    const file = await stat(path.join(root, path.dirname(relative), song));
    assert.ok(file.isFile() && file.size > 1024, `${relative}: missing song or unresolved Git LFS pointer for ${song}`);
  }
  assert.match(html, /cfg\.loginEnabled/, `${relative}: game login UI must honor the server feature flag`);
  assert.doesNotMatch(html, /Royalty|high-score players get rewards|\u0e23\u0e32\u0e07\u0e27\u0e31\u0e25/, `${relative}: prize-oriented login copy remains`);
  assert.match(html, /HOUSE_AD_BROWSER_COOLDOWN=120000/, `${relative}: browser ad cooldown is missing`);
  assert.match(html, /class="house-ad-label"[^>]*>Ads<\/span>/, `${relative}: visible ad label is missing`);
  assert.match(html, /id="house-ad-progress-value"/, `${relative}: ad progress bar is missing`);
  assert.match(html, /HOUSE_AD_SKIP_SECONDS=10/, `${relative}: ad skip must unlock after 10 seconds`);
  assert.match(html, /HADSKIP\.hidden=false;HADSKIP\.disabled=false/, `${relative}: top-right skip control does not unlock`);
  assert.match(html, /HADVIDEO\.currentTime\/HADVIDEO\.duration/, `${relative}: progress bar does not track playback`);
  assert.match(html, /gameanalytics-5\.0\.0\.min\.js/, `${relative}: pinned GameAnalytics SDK is missing`);
  assert.match(html, /gameanalytics-config\.js/, `${relative}: GameAnalytics runtime config is missing`);
  assert.match(html, /gameanalytics-web\.js/, `${relative}: GameAnalytics consent adapter is missing`);
  assert.match(html, /mobile-native-bridge\.js/, `${relative}: native mobile bridge is missing`);
  assert.match(html, /score-sync\.js/, `${relative}: durable member score persistence is not loaded`);
  assert.match(html, /Promise\.resolve\(SESSION_READY\)[\s\S]*saveGameRun\(\)/, `${relative}: authenticated game over does not trigger score persistence`);
  assert.match(html, /function showRestartAds\(/, `${relative}: mobile restart-ad sequence is missing`);
  assert.match(html, /consumeFirstInternalAd\(\)/, `${relative}: first-session internal ad gate is missing`);
  assert.match(html, /native\.showRestartAd\(\)/, `${relative}: AdMob restart hook is missing`);
  assert.match(html, /AN\.gameStart\(/, `${relative}: game-start analytics hook is missing`);
  assert.match(html, /AN\.gameOver\(/, `${relative}: game-over analytics hook is missing`);
  assert.match(html, /AN\.difficultySelected\(/, `${relative}: difficulty analytics hook is missing`);
}

for (const relative of [
  "game-assets/cat-vs-dog/assets/js/mobile-native-bridge.js",
  "game-assets/cat-vs-dog/assets/js/score-sync.js",
  "mobile-shell/index.html",
  "capacitor.config.ts",
]) {
  const file = await stat(path.join(root, relative));
  assert.ok(file.isFile() && file.size > 0, `${relative}: missing or empty mobile app asset`);
}

for (const relative of ["public/game-ads/siamese-cat-cafe-en.mp4", "public/game-ads/creative-club-en.mp4", "public/game-ads/creative-club-th.mp4"]) {
  const file = await stat(path.join(root, relative));
  assert.ok(file.isFile() && file.size > 0, `${relative}: missing or empty video`);
}

const envExample = await readFile(path.join(root, ".env.example"), "utf8");
assert.match(envExample, /^SIAMESE_GAME_AUTH_ENABLED=false$/m);
assert.match(envExample, /^SIAMESE_CAT_VS_DOG_CLIENT_ID=cat-vs-dog-production$/m);
assert.match(envExample, /^SIAMESE_CAR_MAZE_CLIENT_ID=car-maze-production$/m);
assert.doesNotMatch(envExample, /^ROYALTY_/m);
assert.match(envExample, /^HOUSE_ADS_ENABLED=false$/m);
assert.match(envExample, /^GAMEANALYTICS_GAME_KEY=$/m);
assert.match(envExample, /^GAMEANALYTICS_SECRET_KEY=$/m);
assert.match(envExample, /^GAMEANALYTICS_ANDROID_GAME_KEY=$/m);
assert.match(envExample, /^GAMEANALYTICS_ANDROID_SECRET_KEY=$/m);
assert.match(envExample, /^GAMEANALYTICS_IOS_GAME_KEY=$/m);
assert.match(envExample, /^GAMEANALYTICS_IOS_SECRET_KEY=$/m);
assert.match(envExample, /^ADMOB_TEST_MODE=true$/m);

const adMigration = await readFile(path.join(root, "drizzle/0004_massive_scarecrow.sql"), "utf8");
assert.doesNotMatch(adMigration, /true, 100, 10, 0\)/, "seeded campaigns must not deploy active without cooldown");
assert.match(adMigration, /false, 100, 10, 120\)/, "seeded campaigns should be drafts with a cooldown");

console.log("game:features -> scripts parse, assets exist, and launch gates are safe");
