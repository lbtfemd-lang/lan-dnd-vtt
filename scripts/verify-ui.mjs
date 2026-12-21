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

async function main() {
  const { cleanup } = await ensureViteRunning();
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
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

    // 1. Smart Camera ("pan") default + pan + hold ping + hero drag + keyboard Esc
    const panPressed = await page.getByRole("button", { name: /Камера/ }).getAttribute("aria-pressed");
    assert(panPressed === "true", "Smart Camera ('pan') must be default active tool");

    const readStore = () =>
      page.evaluate(async () => {
        const s = (await import("/src/store.ts")).useVttStore.getState();
        const torin = s.tokens.find((t) => t.id === "tok_torin");
        return {
          tool: s.tool,
          hoverCell: s.hoverCell,
          pingsLen: s.pings.length,
          activeHeroTokenId: s.activeHeroTokenId,
          torinPos: torin ? { x: torin.x, y: torin.y } : null,
        };
      });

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

    await page.getByRole("button", { name: "Центр" }).click();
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
    assert(
      (await page.getByRole("button", { name: /Камера/ }).getAttribute("aria-pressed")) === "true",
      "Tool should remain Smart Camera after hold-ping"
    );

    const torinScreen = await page.evaluate(async () => {
      const s = (await import("/src/store.ts")).useVttStore.getState();
      const sc = s.activeScene;
      const rect = document.querySelector("canvas").getBoundingClientRect();
      const torin = s.tokens.find((t) => t.id === "tok_torin");
      const scale = Math.max(0.45, Math.min(1.05, Math.min(rect.width / 1200, rect.height / 640) * 0.92));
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
    assert(
      (await page.getByRole("button", { name: /Линейка/ }).getAttribute("aria-pressed")) === "true",
      "Pressing 'M' should activate Ruler"
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    assert(
      (await page.getByRole("button", { name: /Камера/ }).getAttribute("aria-pressed")) === "true",
      "Escape should return to default Smart Camera"
    );

    // 2. Explore state @ 1366x768
    await page.getByRole("button", { name: "1. Исследование (Игрок)" }).click();
    await page.waitForSelector('aside[aria-label="Осмотр двери"]');
    await page.waitForTimeout(250);

    assert(await page.locator("text=Без мастера · автономно").isVisible(), "Autonomous badge visible");
    assert(
      !(await page.locator('aside[aria-label="Боковая панель"] >> text=/\\b(AM|PM)\\b/').count()),
      "Chat timestamps should use 24-hour local time without AM/PM"
    );
    const partyRail = page.locator('aside[aria-label="Отряд"]');
    const heroBar = page.locator('section[aria-label="Панель действующего героя"]');
    assert(await partyRail.isVisible(), "Left Brass PartyRail must be visible");

    // Portraits from Brass-UI-kit should load cleanly with naturalWidth > 0
    const portraitOk = await partyRail.evaluate((el) => {
      const imgs = [...el.querySelectorAll("img")];
      return imgs.length >= 2 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    });
    assert(portraitOk, "Party portrait PNGs must load cleanly");

    // In Explore mode (no combat/target), redundant target prompts do not clutter action tiles
    const hintCountExplore = await heroBar.locator("text=Выберите цель на карте").count();
    assert(hintCountExplore === 0, `Target hint should not clutter Explore tiles, got ${hintCountExplore}`);
    assert(
      await heroBar.getByRole("button", { name: /Подойти и открыть/ }).isVisible(),
      "Priority door action 'Подойти и открыть' visible in Brass tray"
    );
    assert(
      !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
      "No horizontal overflow in Explore at 1366x768"
    );
    const exploreTrayFits = await page.evaluate(() => {
      const main = document.querySelector("main")?.getBoundingClientRect();
      const tray = document.querySelector('section[aria-label="Панель действующего героя"]')?.getBoundingClientRect();
      const medallion = document.querySelector('section[aria-label="Панель действующего героя"] button')?.getBoundingClientRect();
      return Boolean(
        main &&
          tray &&
          medallion &&
          tray.right <= main.right + 1 &&
          tray.left >= main.left &&
          tray.bottom <= main.bottom - 1 &&
          medallion.bottom <= main.bottom - 1
      );
    });
    assert(exploreTrayFits, "HeroActionBar and medallion must fit cleanly inside <main> (no bottom/right clipping) at 1366x768");
    await maybeSaveShot(page, "01-explore-1366x768.png");

    await partyRail.getByRole("button", { name: /^Торин/ }).click();
    await partyRail.getByRole("button", { name: /^Элира/ }).click();

    await page.evaluate(async () => {
      (await import("/src/store.ts")).useVttStore.getState().setInspectedEntity({ kind: "demo_object", id: "obj_chest" });
    });
    await page.waitForSelector('aside[aria-label="Осмотр: Кованый сундук"]');
    await page.evaluate(async () => {
      (await import("/src/store.ts")).useVttStore.getState().setInspectedEntity({ kind: "demo_object", id: "obj_smith" });
    });
    await page.waitForSelector('aside[aria-label="Осмотр: Кузнец Борис"]');
    await page.evaluate(async () => {
      (await import("/src/store.ts")).useVttStore.getState().setInspectedEntity({ kind: "door", id: "door_main" });
    });
    await page.waitForSelector('aside[aria-label="Осмотр двери"]');

    const zoomBefore = await page.getByTestId("zoom-readout").innerText();
    await page.locator('aside[aria-label="Осмотр двери"]').getByRole("button", { name: /Подойти и открыть/ }).click();
    await page.locator('aside[aria-label="Осмотр двери"]').getByRole("button", { name: /Закрыть дверь/ }).waitFor({ state: "visible" });
    assert(
      await heroBar.getByRole("button", { name: /Закрыть дверь/ }).isVisible(),
      "HeroActionBar door card should transition to 'Закрыть дверь'"
    );

    await page.getByRole("button", { name: "Чистая карта" }).click();
    await page.locator('aside[aria-label="Боковая панель"]').waitFor({ state: "hidden" });
    await page.waitForTimeout(100);
    assert((await page.getByTestId("zoom-readout").innerText()) === zoomBefore, "Zoom preserved on collapse");
    await maybeSaveShot(page, "01b-clean-map-1366x768.png");

    await page.getByRole("button", { name: "Панели" }).click();
    await page.locator('aside[aria-label="Боковая панель"]').waitFor({ state: "visible" });
    await page.waitForTimeout(100);
    assert((await page.getByTestId("zoom-readout").innerText()) === zoomBefore, "Zoom preserved on restore");

    // 3. Combat state @ 1366x768
    await page.getByRole("button", { name: "2. Бой (Игрок)" }).click();
    await page.waitForSelector('aside[aria-label="Осмотр: Разбойник"]');

    const initStrip = page.locator('div[aria-label="Порядок инициативы"]');
    assert(await initStrip.isVisible(), "Top InitiativeStrip must be visible in combat");
    assert(await page.locator("text=Цель: Разбойник").isVisible(), "Target pill visible");
    assert(
      await heroBar.locator("text=До цели 25 см · дальность 5 см").isVisible(),
      "Melee distance reason visible in см"
    );
    const enemyInspector = page.locator('aside[aria-label="Осмотр: Разбойник"]');
    assert(await enemyInspector.locator("text=Ранен").isVisible(), "Bandit shows health status");
    assert(!(await enemyInspector.locator("text=0/0").isVisible()), "Bandit never shows 0/0");

    await heroBar.getByRole("button", { name: /Короткий лук/ }).click();
    await page.locator("text=Попадание · −8 урона").waitFor({ state: "visible" });
    const combatTrayFits = await page.evaluate(() => {
      const main = document.querySelector("main")?.getBoundingClientRect();
      const tray = document.querySelector('section[aria-label="Панель действующего героя"]')?.getBoundingClientRect();
      return Boolean(main && tray && tray.right <= main.right + 1 && tray.left >= main.left);
    });
    assert(combatTrayFits, "Combat HeroActionBar (including Конец хода) must fit cleanly inside <main> at 1366x768");
    await maybeSaveShot(page, "02-combat-1366x768.png");

    await page.getByRole("button", { name: "Реакция" }).click();
    await page.getByRole("button", { name: "1d20", exact: true }).click();
    const reactionBanner = page.locator('div[aria-label="Решение о реакции"]');
    await reactionBanner.waitFor({ state: "visible" });
    await reactionBanner.getByRole("button", { name: /Отражение угрозы/ }).click();

    await page.getByRole("button", { name: "Скрытый ход (-1)" }).click();
    await page.getByRole("tab", { name: "Бой" }).click();
    assert(await page.locator("text=Скрытый ход · действует неизвестный участник").isVisible(), "Hidden turn neutral label");
    assert(!(await page.locator("text=Ваш ход").isVisible()), "No active hero highlight on turnIndex=-1");

    await page.getByRole("tab", { name: "Чат" }).click();
    await page.getByRole("button", { name: "4 + призыв" }).click();
    assert(await partyRail.getByRole("button", { name: /^Василиса Премудрая/ }).isVisible(), "Long name in left PartyRail");
    assert(await partyRail.getByRole("button", { name: /^Дух волка/ }).isVisible(), "Summon in left PartyRail");
    assert(
      !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
      "No horizontal overflow with 4+summon at 1366x768"
    );

    const chatInput = page.getByPlaceholder("Чат или /r 4d6kh3 Сила");
    await chatInput.click();
    await chatInput.type("wasd");
    assert((await chatInput.inputValue()) === "wasd", "Chat typing stays in input");
    await page.mouse.click(safeX, safeY);
    await page.keyboard.press("Escape");
    await heroBar.locator("text=Выберите цель на карте").waitFor({ state: "visible" });
    assert(
      (await heroBar.locator("text=Выберите цель на карте").count()) === 1,
      "Target hint appears once in HeroActionBar after clearing target"
    );

    await page.getByRole("button", { name: "Переподключение" }).click();
    await page.locator("text=Переподключение к серверу...").waitFor({ state: "visible" });
    await page.locator("text=Связь восстановлена").waitFor({ state: "visible", timeout: 4000 });
    assert(await partyRail.getByRole("button", { name: /^Элира/ }).isVisible(), "Hero persists after reconnect");

    await page.getByRole("button", { name: "Отказ сервера" }).click();
    await page.locator("text=Отказ: цель в полном укрытии").waitFor({ state: "visible" });

    // 4. DM state @ 1366x768
    await page.getByRole("button", { name: "3. Мастер (ДМ)" }).click();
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
    assert(sheetBox && endTurnBox && sheetBox.x + sheetBox.width <= endTurnBox.x + 1, "Sheet and End Turn must not overlap");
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
    await page.getByRole("button", { name: "4 + призыв" }).click();
    await page.getByRole("tab", { name: "Чат" }).click();
    await page.getByRole("button", { name: "1d20", exact: true }).click();
    await page.waitForTimeout(250);
    assert(
      !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
      "No horizontal overflow at 1920x1080"
    );
    const diceBox = await page.locator('div[aria-live="polite"]').first().boundingBox();
    const barBox = await heroBar.boundingBox();
    assert(diceBox && barBox && diceBox.y + diceBox.height <= barBox.y + 1, "DiceOverlay must sit above HeroActionBar");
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
      await playerPage.waitForSelector("text=LAN VTT");

      assert(!(await playerPage.getByRole("button", { name: "Стена" }).isVisible()), "Player must not see DM tools");
      assert(
        !(await playerPage.locator('section[aria-label="Панель действующего героя"]').isVisible()),
        "Player must not control unowned DM tokens"
      );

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
