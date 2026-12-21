import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function loadPlaywright() {
  try {
    return require("playwright");
  } catch {
    const appData = process.env.APPDATA || "";
    const globalPath = path.join(appData, "npm", "node_modules", "playwright");
    if (fs.existsSync(globalPath)) {
      return require(globalPath);
    }
    throw new Error(
      "Playwright is not installed. Run `npm install -g playwright && npx playwright install chromium`."
    );
  }
}

const { chromium } = loadPlaywright();

const args = process.argv.slice(2);
const shotsArg = args.find((a) => a.startsWith("--shots="));
const SHOT_DIR = shotsArg ? shotsArg.slice("--shots=".length) : null;
const SKIP_LIVE = args.includes("--demo-only");
const BASE_URL = process.env.VTT_CLIENT_URL || "http://localhost:5173";
const SERVER_URL = process.env.VTT_SERVER_URL || "http://localhost:3000";

function checkHost(url) {
  return url.replace("localhost", "127.0.0.1");
}

if (SHOT_DIR) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function isReachable(url) {
  try {
    const res = await fetch(checkHost(url), { signal: AbortSignal.timeout(1200) });
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function maybeSaveShot(page, name) {
  if (!SHOT_DIR) return;
  await page.screenshot({ path: path.join(SHOT_DIR, name) });
}

async function ensureViteRunning() {
  if (await isReachable(BASE_URL)) {
    return { cleanup: async () => {} };
  }
  const child = spawn("pnpm --filter @vtt/client dev", {
    shell: true,
    stdio: "ignore",
  });
  for (let i = 0; i < 40; i++) {
    if (await isReachable(BASE_URL)) {
      return {
        cleanup: async () => {
          child.kill();
        },
      };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error(`Timed out waiting for Vite dev server at ${BASE_URL}`);
}

async function verifyOpening(browser) {
  for (const [width, height, scale] of [[1366,768,1], [1920,1080,1], [1093,614,1.25]]) {
    const page = await browser.newPage({ viewport: {width,height}, deviceScaleFactor: scale });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.goto(BASE_URL + "/?demo=1&state=opening", {waitUntil:"networkidle"});
    const belt = page.locator(".opening-belt");
    const slot = page.locator(".opening-slots > *");
    const order = page.getByLabel("Порядок инициативы");
    const callout = page.getByTestId("map-target-callout");
    const state = () => page.evaluate(async () => {
      const s = (await import("/src/store.ts")).useVttStore.getState();
      return {hero:s.activeHeroTokenId, shots:s.messages.filter(m=>m.id.startsWith("demo_atk_")).length,
        zoom:s.zoomPercent, spent:s.demoActionUsed, aim:s.selectedActionId};
    });
    await belt.waitFor();
    const initial = await state();
    const pos = await belt.boundingBox();
    const shot = async name => {
      const current = await state();
      assert(current.hero === "tok_elira" && current.zoom === initial.zoom, "R5 hero / camera");
      assert(JSON.stringify(await belt.boundingBox()) === JSON.stringify(pos), "Belt moved");
      assert(await belt.evaluate(el=>el.scrollWidth <= el.clientWidth), "Belt overflow");
      await maybeSaveShot(page, "r5-" + name + "-" + width + "x" + height + ".png");
    };
    assert(await slot.count() === 9 && !await order.isVisible(), "Opening layout");
    await shot("01-explore");
    await page.keyboard.press("Digit3");
    await page.mouse.click(width/2, height/2 - 100);
    assert((await state()).aim === "act_bow", "Miss cancelled aim");
    await page.keyboard.press("Escape");
    assert(!(await state()).aim, "Escape did not cancel aim");
    for (const code of ["KeyC","KeyB"]) {
      await page.keyboard.press(code);
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Digit3");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({state:"hidden"});
      assert(!(await state()).aim, "Modal leaked input");
    }
    const x = width/2 + 145*initial.zoom/100, y = height/2 - 5*initial.zoom/100;
    await page.mouse.move(x,y);
    await callout.waitFor();
    const text = await callout.innerText();
    assert(text.includes("3") && text.includes("Стрелять") && text.includes("7,5 м"), text);
    await page.keyboard.press("KeyE");
    assert((await state()).shots === 0 && !await order.isVisible(), "E fired");
    await shot("02-aim");
    await page.keyboard.down("Digit3");
    await page.keyboard.down("Digit3");
    await order.waitFor();
    await page.keyboard.down("Digit3");
    await page.keyboard.up("Digit3");
    await page.waitForTimeout(330);
    const first = await state();
    assert(first.shots === 1 && !first.spent, "First shot consumed new turn");
    await shot("03-combat");
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Digit3");
    await page.keyboard.press("Digit3");
    await belt.getByText("Действие 0").waitFor();
    await page.keyboard.press("Digit3");
    await page.waitForTimeout(330);
    assert((await state()).shots === 2, "Action or pending guard failed");
    await page.locator(".opening-end").click();
    await page.locator(".opening-end:disabled").filter({hasText:"Разбойник"}).waitFor();
    assert(errors.length === 0, errors.join("\n"));
    console.log("R5 opening OK", width, height, scale);
    await page.close();
  }
}

async function main() {
  const { cleanup } = await ensureViteRunning();
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    await verifyOpening(browser);
    if (args.includes("--opening-only")) return;
    // PART 1: Isolated Demo 3-State Showcase @ 1366x768
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
    });

    await page.goto(`${BASE_URL}/?demo=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('section[aria-label="Панель действующего героя"]');
    await page.waitForTimeout(250);

    // Helper to read client Zustand store cleanly in browser
    const readStore = () =>
      page.evaluate(async () => {
        const s = (await import("/src/store.ts")).useVttStore.getState();
        const torin = s.tokens.find((t) => t.id === "tok_torin");
        return {
          tool: s.tool,
          hoverCell: s.hoverCell,
          pingsLen: s.pings.length,
          activeHeroTokenId: s.activeHeroTokenId,
          targetTokenId: s.targetTokenId,
          hoveredTargetTokenId: s.hoveredTargetTokenId,
          demoActionUsed: s.demoActionUsed,
          activeTurnTokenId: s.encounter?.entries?.[s.encounter?.turnIndex ?? -1]?.tokenId ?? null,
          banditHealthStatus: s.tokens.find((t) => t.id === "tok_bandit")?.healthStatus ?? null,
          torinPos: torin ? { x: torin.x, y: torin.y } : null,
          eliraPos: s.tokens.find((t) => t.id === "tok_elira") ?? null,
          doorState: s.walls.find((w) => w.id === "door_main")?.doorState ?? null,
        };
      });

    const openPlayerMenuAndClick = async (labelOrRegex) => {
      await page.getByRole("button", { name: "Меню" }).click();
      const menu = page.locator('div[role="menu"][aria-label="Меню игрока"]');
      await menu.waitFor({ state: "visible" });
      await menu.getByRole("button", { name: labelOrRegex }).click();
    };

    // 1. Smart Camera ("pan") default + pan + hold ping + hero drag + keyboard Esc (Player Explore)
    await page.goto(`${BASE_URL}/?demo=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('section[aria-label="Панель действующего героя"]');
    await page.waitForTimeout(250);

    assert((await readStore()).tool === "pan", "Smart Camera ('pan') must be default active tool");

    const canvasBox = await page.locator("canvas").first().boundingBox();
    assert(canvasBox, "Canvas bounding box must exist");
    const safeX = canvasBox.x + Math.round(canvasBox.width * 0.55);
    const safeY = canvasBox.y + Math.round(canvasBox.height * 0.25);

    await page.mouse.move(safeX, safeY);
    await page.waitForTimeout(40);
    const beforePan = await readStore();
    await page.mouse.down();
    await page.mouse.move(safeX + 80, safeY + 45, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(safeX, safeY);
    await page.waitForTimeout(40);
    const afterPan = await readStore();
    assert(
      JSON.stringify(beforePan.hoverCell) !== JSON.stringify(afterPan.hoverCell),
      "Dragging empty floor in Camera mode must pan map"
    );

    await openPlayerMenuAndClick("Центр карты");
    await page.waitForTimeout(80);

    const pingsBeforeHold = (await readStore()).pingsLen;
    await page.mouse.move(safeX, safeY);
    await page.mouse.down();
    await page.waitForFunction(
      (prevLen) => {
        const store = window.__LAN_DND_VTT_STORE__;
        return Boolean(store && store.getState().pings.length > prevLen);
      },
      pingsBeforeHold,
      { timeout: 1500 }
    );
    await page.mouse.up();
    assert((await readStore()).pingsLen > pingsBeforeHold, "Hold LMB on empty floor must emit Ping");
    assert((await readStore()).tool === "pan", "Tool should remain Smart Camera after hold-ping");

    const torinScreen = await page.evaluate(async () => {
      const s = (await import("/src/store.ts")).useVttStore.getState();
      const sc = s.activeScene;
      const rect = document.querySelector("canvas").getBoundingClientRect();
      const torin = s.tokens.find((t) => t.id === "tok_torin");
      const scale = Math.max(
        0.45,
        Math.min(1.28, Math.min(rect.width / 1200, rect.height / 640) * 0.92)
      );
      const camX = rect.width / 2 - 660 * scale;
      const camY = rect.height / 2 - 320 * scale;
      return {
        sx: rect.left + camX + torin.x * scale,
        sy: rect.top + camY + torin.y * scale,
        dx: sc.gridSize * scale,
        xBefore: torin.x,
      };
    });
    await page.mouse.move(torinScreen.sx, torinScreen.sy);
    await page.mouse.down();
    await page.mouse.move(torinScreen.sx - torinScreen.dx, torinScreen.sy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const afterHeroDrag = await readStore();
    assert(
      afterHeroDrag.torinPos && afterHeroDrag.torinPos.x !== torinScreen.xBefore,
      "Dragging hero token in Camera mode must move hero"
    );
    assert(afterHeroDrag.activeHeroTokenId === "tok_torin", "Dragging Torin must select tok_torin");

    await page.mouse.click(safeX, safeY);
    await page.keyboard.press("m");
    await page.waitForTimeout(60);
    assert((await readStore()).tool === "ruler", "Pressing 'M' should activate Ruler");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    assert((await readStore()).tool === "pan", "Escape should return to default Smart Camera");

    // 2. Explore state @ 1366x768 (clean player HUD + door callout + chat timestamps)
    await openPlayerMenuAndClick("1. Исследование (Игрок)");
    const doorCallout = page.getByTestId("map-target-callout");
    await doorCallout.waitFor({ state: "visible" });
    await page.waitForTimeout(200);

    const partyRail = page.locator('aside[aria-label="Отряд"]');
    const heroBar = page.locator('section[aria-label="Панель действующего героя"]');
    assert(await partyRail.isVisible(), "Left Brass PartyRail must be visible");

    const portraitOk = await partyRail.evaluate((el) => {
      const imgs = [...el.querySelectorAll("img")];
      return imgs.length >= 2 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    });
    assert(portraitOk, "Party portrait PNGs must load cleanly");

    assert(
      await doorCallout.locator("text=Подойти и открыть").isVisible(),
      "Map door callout shows 'Подойти и открыть' with metric distance"
    );
    assert(
      await doorCallout.locator("text=3 м").isVisible(),
      "Door distance displays in metric meters (3 м)"
    );
    assert(
      (await heroBar.locator("text=Выберите цель на карте").count()) === 0,
      "Target hint must not clutter Explore tray"
    );
    assert(
      (await heroBar.getByRole("button", { name: /Подойти и открыть/ }).count()) === 0,
      "Door action must NOT duplicate inside bottom HeroActionBar"
    );

    await doorCallout.click();
    await doorCallout.waitFor({ state: "hidden" });
    assert((await readStore()).doorState === "open", "Clicking door callout opens the door and removes callout");

    await page.getByRole("button", { name: "Панель: Чат" }).click();
    const rightPanelPlayer = page.locator('aside[aria-label="Боковая панель"]');
    await rightPanelPlayer.waitFor({ state: "visible" });
    assert(
      !(await page.locator('aside[aria-label="Боковая панель"] >> text=/\\b(AM|PM)\\b/').count()),
      "Chat timestamps should use 24-hour local time without AM/PM"
    );
    await page.getByRole("button", { name: "Панель: Чат" }).click();
    await rightPanelPlayer.waitFor({ state: "hidden" });
    await maybeSaveShot(page, "01-explore-1366x768.png");

    // 3. Stage 1 R4 Player Combat Screen @ 1366x768 (?demo=1&state=combat -> 5 heroes, centered tray, compact callout)
    await page.goto(`${BASE_URL}/?demo=1&state=combat`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('section[aria-label="Панель действующего героя"]');
    const combatCallout = page.getByTestId("map-target-callout");
    await combatCallout.waitFor({ state: "visible" });
    await page.waitForTimeout(300);

    // 3a. Clean top header + 5 party heroes without clipping
    assert(
      await page.locator("h1", { hasText: "Старая застава" }).isVisible(),
      "Top-left scene header visible in player combat mode"
    );
    for (const heroName of ["Элира", "Торин", "Василиса", "Бронеслав", "Дух волка"]) {
      assert(
        await partyRail.getByRole("button", { name: new RegExp(`^${heroName}`) }).isVisible(),
        `PartyRail hero '${heroName}' visible by default in R4 combat`
      );
    }
    const partyGeom = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('aside[aria-label="Отряд"] button')].map((el) =>
        el.getBoundingClientRect()
      );
      const last = cards[cards.length - 1];
      return {
        count: cards.length,
        lastBottom: last ? last.bottom : 9999,
      };
    });
    assert(partyGeom.count === 5 && partyGeom.lastBottom <= 758, `All 5 PartyRail portraits must fit inside 768px height (got ${partyGeom.lastBottom})`);

    // 3b. Top-center InitiativeStrip + zero DM bars/Dice clutter + centered bottom tray
    const initStrip = page.locator('div[aria-label="Порядок инициативы"]');
    assert(await initStrip.isVisible(), "Top InitiativeStrip must be visible");
    const initBox = await initStrip.boundingBox();
    assert(
      initBox && initBox.y <= 30 && initBox.width <= 530 && initBox.height <= 64,
      `InitiativeStrip must sit compactly at top-center (got ${JSON.stringify(initBox)})`
    );

    assert(
      !(await page.locator('div[aria-label="Бросок костей"]').isVisible()),
      "Floating DiceOverlay must stay hidden during active player combat"
    );
    assert(
      await heroBar.locator("text=4,5 / 9 м").isVisible(),
      "Metric movement readout (4,5 / 9 м) visible inside tray"
    );
    assert(
      (await page.locator("body >> text=/\\d+\\s*см\\b/").count()) === 0,
      "Never render incorrect 'см' distances"
    );

    const trayBox = await heroBar.boundingBox();
    assert(trayBox, "Combat HeroActionBar must have bounding box");
    const trayCenterDelta = Math.abs(trayBox.x + trayBox.width / 2 - 683);
    assert(
      trayCenterDelta <= 24 && trayBox.width <= 880 && trayBox.y + trayBox.height <= 764,
      `Combat tray must be horizontally centered at 1366px and fit bottom cleanly (centerDelta=${trayCenterDelta}, box=${JSON.stringify(trayBox)})`
    );

    // 3c. Target Callout matches [E] Стрелять · Разбойник · 7,5 м and does NOT cover enemy token
    assert(await combatCallout.locator("text=Стрелять").isVisible(), "Target callout shows [E] Стрелять");
    assert(await combatCallout.locator("text=Разбойник · 7,5 м").isVisible(), "Target callout shows 'Разбойник · 7,5 м'");
    const calloutBox = await combatCallout.boundingBox();
    const banditScreen = await page.evaluate(async () => {
      const s = (await import("/src/store.ts")).useVttStore.getState();
      const sc = s.activeScene;
      const b = s.tokens.find((t) => t.id === "tok_bandit");
      const rect = document.querySelector("canvas").getBoundingClientRect();
      const scale = Math.max(0.45, Math.min(1.28, Math.min(rect.width / 1200, rect.height / 640) * 0.92));
      const camX = rect.width / 2 - 660 * scale;
      const camY = rect.height / 2 - 320 * scale;
      return {
        x: rect.left + camX + b.x * scale,
        y: rect.top + camY + b.y * scale,
        r: (sc.gridSize * scale) / 2,
      };
    });
    assert(
      calloutBox && calloutBox.width <= 272 && calloutBox.height <= 86,
      `Target callout must stay compact <= 270x84px (got ${JSON.stringify(calloutBox)})`
    );
    const calloutClearsToken =
      calloutBox.y + calloutBox.height <= banditScreen.y - banditScreen.r + 4 ||
      calloutBox.y >= banditScreen.y + banditScreen.r - 4;
    assert(calloutClearsToken, `Target callout must not overlap enemy token sprite (${JSON.stringify({ calloutBox, banditScreen })})`);

    // Clean R4 Agreement Frame screenshot #1: interactive Pixi map + HUD
    await maybeSaveShot(page, "r4-combat-pixi-1366x768.png");
    await maybeSaveShot(page, "02-combat-1366x768.png");

    // 3d. Verify interactive flow: Esc clears target -> hover enemy restores callout -> switch weapon -> attack -> End Turn
    await page.keyboard.press("Escape");
    await combatCallout.waitFor({ state: "hidden" });
    await page.mouse.move(banditScreen.x, banditScreen.y);
    await combatCallout.waitFor({ state: "visible" });
    await page.mouse.click(banditScreen.x, banditScreen.y);
    assert((await readStore()).targetTokenId === "tok_bandit", "Clicking bandit locks target");

    // Switching out-of-range melee shows blocked reason; switching back to bow clears it
    await heroBar.getByRole("button", { name: /Короткий меч/ }).click();
    await combatCallout.locator("text=Вне дальности · 1,5 м").waitFor({ state: "visible" });
    await heroBar.getByRole("button", { name: /Короткий лук/ }).click();
    await combatCallout.locator("text=Стрелять").waitFor({ state: "visible" });

    // Firing bow via callout / E reduces enemy health status and consumes action
    const healthBeforeShot = (await readStore()).banditHealthStatus;
    await page.keyboard.press("e");
    await page.locator("text=Действие потрачено").first().waitFor({ state: "visible" });
    const afterShot = await readStore();
    assert(afterShot.demoActionUsed === true, "Demo attack marks action as spent");
    assert(
      healthBeforeShot === "wounded" && afterShot.banditHealthStatus === "critical",
      `Shot must degrade target health (${healthBeforeShot} -> ${afterShot.banditHealthStatus})`
    );

    // End turn button advances turn to Braen
    await heroBar.getByRole("button", { name: /Конец\s*хода/ }).click();
    assert(
      (await readStore()).activeTurnTokenId !== "tok_elira",
      "End Turn advances encounter to next participant"
    );

    // 3e. Agreement Frame screenshot #2: Stage illustration background (?demo=1&state=combat&bg=scene)
    await page.goto(`${BASE_URL}/?demo=1&state=combat&bg=scene`, { waitUntil: "networkidle" });
    await page.waitForSelector('section[aria-label="Панель действующего героя"]');
    await page.getByTestId("map-target-callout").waitFor({ state: "visible" });
    await page.waitForTimeout(350);
    await maybeSaveShot(page, "r4-combat-scene-1366x768.png");

    // Return to ?demo=1&state=combat to check Reaction + Hidden Turn via Menu + Chat
    await page.goto(`${BASE_URL}/?demo=1&state=combat`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('section[aria-label="Панель действующего героя"]');
    await openPlayerMenuAndClick("Реакция");
    await page.getByRole("button", { name: "Панель: Чат" }).click();
    await page.getByRole("button", { name: "1d20", exact: true }).click();
    const reactionBanner = page.locator('div[aria-label="Решение о реакции"]');
    await reactionBanner.waitFor({ state: "visible" });
    await reactionBanner.getByRole("button", { name: /Отражение угрозы/ }).click();

    await openPlayerMenuAndClick("Скрытый ход");
    await page.getByRole("button", { name: "Панель: Бой" }).click().catch(async () => {
      await openPlayerMenuAndClick("Очередь инициативы");
    });
    assert(
      await page.locator("text=Скрытый ход · действует неизвестный участник").isVisible(),
      "Hidden turn neutral label"
    );
    assert(
      (await page.getByText("Ваш ход", { exact: true }).count()) === 0,
      "No active hero highlight on turnIndex=-1"
    );

    await page.getByRole("tab", { name: "Чат" }).click();
    const chatInput = page.getByPlaceholder("Чат или /r 4d6kh3 Сила");
    await chatInput.click();
    await chatInput.type("wasd");
    assert((await chatInput.inputValue()) === "wasd", "Chat typing stays in input");

    // 4. DM state @ 1366x768 (switch via Menu -> 3. Мастер (ДМ))
    await openPlayerMenuAndClick("3. Мастер (ДМ)");
    const handoutDialog = page.locator('div[role="dialog"][aria-label="Сорванное донесение разведчика"]');
    await handoutDialog.waitFor({ state: "visible" });
    await maybeSaveShot(page, "03-dm-handout-1366x768.png");

    await page.keyboard.press("Escape");
    await handoutDialog.waitFor({ state: "hidden" });

    await page.getByRole("tab", { name: "Бой" }).click();
    const rightPanel = page.locator('aside[aria-label="Боковая панель"]');
    await rightPanel.getByText("Скрытый лучник").waitFor({ state: "visible" });

    const sheetBtn = heroBar.getByRole("button", { name: "Лист", exact: true });
    const endTurnBtn = heroBar.getByRole("button", { name: /Конец\s*хода/ });
    const sheetBox = await sheetBtn.boundingBox();
    const endTurnBox = await endTurnBtn.boundingBox();
    const dmMainBox = await page.locator("main").boundingBox();
    assert(sheetBox && endTurnBox && sheetBox.x + sheetBox.width <= endTurnBox.x + 1, "Sheet and End Turn must not overlap");
    assert(
      endTurnBox && dmMainBox && endTurnBox.x + endTurnBox.width <= dmMainBox.x + dmMainBox.width + 1,
      "DM End Turn medallion must fit inside <main> without clipping"
    );
    assert(await endTurnBtn.isVisible(), "Dedicated circular End Turn button must stay clearly visible");
    await maybeSaveShot(page, "03-dm-1366x768.png");

    await page.getByRole("button", { name: /Глазами игрока/ }).click();
    await rightPanel.getByText("Скрытый лучник").waitFor({ state: "hidden" });
    assert(
      (await initStrip.locator("text=Скрытый лучник").count()) === 0,
      "Hidden enemy must disappear from top InitiativeStrip in 'Глазами игрока' preview"
    );
    await page.getByRole("button", { name: "Вернуть вид ДМа" }).click();

    // PART 2: 1920x1080 check
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.getByRole("button", { name: "2. Бой (Игрок)" }).click();
    await page.waitForTimeout(250);
    assert(
      !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
      "No horizontal overflow at 1920x1080"
    );
    const widescreenTrayFits = await page.evaluate(() => {
      const main = document.querySelector("main")?.getBoundingClientRect();
      const tray = document.querySelector('section[aria-label="Панель действующего героя"]')?.getBoundingClientRect();
      const medallion = document.querySelector('section[aria-label="Панель действующего героя"] button')?.getBoundingClientRect();
      return Boolean(
        main &&
          tray &&
          medallion &&
          tray.right <= main.right + 1 &&
          tray.bottom <= main.bottom - 1 &&
          medallion.bottom <= main.bottom - 1
      );
    });
    assert(widescreenTrayFits, "HeroActionBar and medallion must fit cleanly inside <main> (no bottom clipping) at 1920x1080");
    await maybeSaveShot(page, "04-combat-1920x1080.png");
    await ctx.close();

    // PART 3: Real Two-Client Live Verification (if backend is running on :3000)
    if (!SKIP_LIVE && (await isReachable(SERVER_URL))) {
      const dmCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const playerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const dmPage = await dmCtx.newPage();
      const playerPage = await playerCtx.newPage();

      dmPage.on("pageerror", (e) => errors.push(`dm pageerror: ${e.message}`));
      playerPage.on("pageerror", (e) => errors.push(`player pageerror: ${e.message}`));

      await dmPage.goto(BASE_URL, { waitUntil: "domcontentloaded" });
      await dmPage.getByRole("button", { name: /Мастер \(ДМ\)/ }).click();
      await dmPage.getByPlaceholder("Мастер подземелий").fill("ДМ Проверка");
      await dmPage.getByPlaceholder("••••").fill("1234");
      await dmPage.getByRole("button", { name: "Сесть за стол" }).click();
      await dmPage.waitForSelector("text=LAN VTT");

      // Check DM UI at 1366x768 first (top utilities, DM drawer, modals, inspector, tray bounds)
      await dmPage.getByRole("button", { name: "Мастер", exact: true }).click();
      const dmDrawer = dmPage.locator('div[role="region"][aria-label="Инструменты мастера"]');
      await dmDrawer.waitFor({ state: "visible" });
      for (const toolLabel of ["Стена", "Дверь", "Туман +", "Туман −", "Сетка", "Токен"]) {
        assert(
          await dmDrawer.getByRole("button", { name: toolLabel }).isVisible(),
          `Live DM drawer tool '${toolLabel}' must be visible`
        );
      }

      const checkDrawerClearsPartyRail = async (label) => {
        const partyBox = await dmPage.locator('aside[aria-label="Отряд"] button').first().boundingBox();
        const drawerBox = await dmDrawer.boundingBox();
        if (partyBox && drawerBox) {
          assert(
            drawerBox.x >= partyBox.x + partyBox.width + 2,
            `DM drawer (x=${drawerBox.x}) must clear PartyRail card right edge (${partyBox.x + partyBox.width}) at ${label}`
          );
        }
      };
      await checkDrawerClearsPartyRail("1366x768");

      // Verify DM modals/popovers: Локации, QR, Сцена
      await dmPage.getByRole("button", { name: "Локации", exact: true }).click();
      await dmPage.waitForSelector('div[role="dialog"][aria-label="Готовые локации"]');
      await dmPage.keyboard.press("Escape");
      await dmPage.locator('div[role="dialog"][aria-label="Готовые локации"]').waitFor({ state: "hidden" });

      await dmPage.getByRole("button", { name: "QR", exact: true }).click();
      await dmPage.waitForSelector('div[role="dialog"][aria-label="Пригласить в LAN"]');
      await dmPage.keyboard.press("Escape");
      await dmPage.locator('div[role="dialog"][aria-label="Пригласить в LAN"]').waitFor({ state: "hidden" });

      await dmPage.getByRole("button", { name: "Сцена", exact: true }).click();
      await dmPage.waitForSelector('div[role="dialog"][aria-label^="Настройки:"]');
      await dmPage.keyboard.press("Escape");

      // Clicking the active leader in PartyRail opens their Character Sheet modal cleanly
      await dmPage.locator('aside[aria-label="Отряд"] button').first().click();
      await dmPage.waitForSelector('div[role="dialog"][aria-label^="Лист персонажа:"]');
      await dmPage.keyboard.press("Escape");
      await dmPage.locator('div[role="dialog"][aria-label^="Лист персонажа:"]').waitFor({ state: "hidden" });

      // Inspect first token on the live map without mutating campaign DB, then verify all DM Inspector tabs
      const firstTokenId = await dmPage.evaluate(async () => {
        const s = (await import("/src/store.ts")).useVttStore.getState();
        const tok = s.tokens.find((t) => t.layer === "tokens");
        if (tok) s.setInspectedEntity({ kind: "token", id: tok.id });
        return tok?.id ?? null;
      });
      assert(firstTokenId, "Live campaign must have at least one token on starter map");
      const dmInspector = dmPage.locator('aside[aria-label^="Осмотр:"]');
      await dmInspector.waitFor({ state: "visible" });
      await dmInspector.getByRole("button", { name: /Статусы/ }).click();
      await dmInspector.getByRole("button", { name: /Свет и права/ }).click();
      await dmInspector.getByRole("button", { name: /Основное/ }).click();

      // Verify live DM tray/medallion fits inside <main> at 1366x768 and 1920x1080
      const checkLiveDmBounds = async (label) => {
        const overflow = await dmPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert(!overflow, `No horizontal overflow in Live DM at ${label}`);
        const fits = await dmPage.evaluate(() => {
          const main = document.querySelector("main")?.getBoundingClientRect();
          const tray = document.querySelector('section[aria-label="Панель действующего героя"]')?.getBoundingClientRect();
          const medallion = document.querySelector('section[aria-label="Панель действующего героя"] button')?.getBoundingClientRect();
          if (!main) return false;
          if (!tray) return true;
          return Boolean(
            medallion &&
              tray.right <= main.right + 1 &&
              tray.left >= main.left &&
              tray.bottom <= main.bottom - 1 &&
              medallion.bottom <= main.bottom - 1
          );
        });
        assert(fits, `Live DM tray and medallion must fit cleanly inside <main> at ${label}`);
      };
      await checkLiveDmBounds("1366x768");

      await dmPage.setViewportSize({ width: 1920, height: 1080 });
      await dmPage.waitForTimeout(200);
      await checkLiveDmBounds("1920x1080");
      await maybeSaveShot(dmPage, "05-live-dm-1920x1080.png");
      await dmPage.setViewportSize({ width: 1366, height: 768 });

      await playerPage.goto(BASE_URL, { waitUntil: "domcontentloaded" });
      await playerPage.getByPlaceholder("Имя игрока или героя").fill("Игрок Проверка");
      await playerPage.getByRole("button", { name: "Сесть за стол" }).click();
      await playerPage.waitForSelector('button[aria-label="Меню"]');

      assert(!(await playerPage.getByRole("button", { name: "Стена" }).isVisible()), "Player must not see DM tools");
      assert(
        !(await playerPage.locator('section[aria-label="Панель действующего героя"]').isVisible()),
        "Player must not control unowned DM tokens"
      );

      if (!(await playerPage.getByPlaceholder("Чат или /r 4d6kh3 Сила").isVisible())) {
        await playerPage.getByRole("button", { name: "Панель: Чат" }).click();
      }
      const testMsg = `Проверка связи ${Date.now()}`;
      await dmPage.getByPlaceholder("Чат или /r 4d6kh3 Сила").fill(testMsg);
      await dmPage.getByPlaceholder("Чат или /r 4d6kh3 Сила").press("Enter");
      await playerPage.waitForSelector(`text=${testMsg}`, { timeout: 5000 });

      await dmCtx.close();
      await playerCtx.close();
    } else if (!SKIP_LIVE) {
      console.log(`Note: backend ${SERVER_URL} not detected, skipped live 2-client test.`);
    }

    assert(errors.length === 0, `Browser errors detected:\n${errors.join("\n")}`);
    console.log("ALL PLAYWRIGHT VERIFICATIONS PASSED!");
  } finally {
    await browser.close();
    await cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
