export type BuiltinMapPresetId = "tavern" | "dungeon" | "forest" | "arena" | "ship" | "outpost";

export interface BuiltinMapPresetMeta {
  id: BuiltinMapPresetId;
  name: string;
  description: string;
  defaultGrid: number;
  width: number;
  height: number;
  defaultWalls?: { x1: number; y1: number; x2: number; y2: number; kind: "wall" | "door"; doorState?: "closed" | "open" | null }[];
}

export const BUILTIN_MAP_PRESETS: BuiltinMapPresetMeta[] = [
  {
    id: "tavern",
    name: "Таверна «Сломанный Клинок»",
    description: "Тёплый зал, бар, камин, столы и каменная кладовая за дверью.",
    defaultGrid: 70,
    width: 2100,
    height: 1400,
  },
  {
    id: "dungeon",
    name: "Забытый склеп",
    description: "Каменные залы, колонны, саркофаги, рунический круг и две двери.",
    defaultGrid: 70,
    width: 2100,
    height: 1400,
    defaultWalls: [
      { x1: 350, y1: 280, x2: 1750, y2: 280, kind: "wall" },
      { x1: 350, y1: 1120, x2: 1750, y2: 1120, kind: "wall" },
      { x1: 350, y1: 280, x2: 350, y2: 1120, kind: "wall" },
      { x1: 1750, y1: 280, x2: 1750, y2: 1120, kind: "wall" },
      { x1: 770, y1: 280, x2: 770, y2: 630, kind: "wall" },
      { x1: 770, y1: 630, x2: 770, y2: 700, kind: "door", doorState: "closed" },
      { x1: 770, y1: 700, x2: 770, y2: 1120, kind: "wall" },
      { x1: 1330, y1: 280, x2: 1330, y2: 630, kind: "wall" },
      { x1: 1330, y1: 630, x2: 1330, y2: 700, kind: "door", doorState: "closed" },
      { x1: 1330, y1: 700, x2: 1330, y2: 1120, kind: "wall" },
    ],
  },
  {
    id: "forest",
    name: "Лесная засада",
    description: "Грунтовая дорога через лес, ручей с мостиком, костёр и валуны.",
    defaultGrid: 70,
    width: 2100,
    height: 1400,
  },
  {
    id: "arena",
    name: "Песчаная арена",
    description: "Круглый колизей, колонны-укрытия, жаровни и двое ворот.",
    defaultGrid: 70,
    width: 2100,
    height: 1400,
  },
  {
    id: "ship",
    name: "Палуба корабля",
    description: "Пиратский галеон в открытом море: мачта, пушки, штурвал и трюм.",
    defaultGrid: 70,
    width: 2100,
    height: 1400,
  },
];

function makeRand(seedInit: number) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colorRgb: string, alpha = 0.45) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, `rgba(${colorRgb}, ${alpha})`);
  g.addColorStop(0.5, `rgba(${colorRgb}, ${alpha * 0.3})`);
  g.addColorStop(1, `rgba(${colorRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBrazier(ctx: CanvasRenderingContext2D, x: number, y: number) {
  drawGlow(ctx, x, y, 160, "255, 145, 45", 0.4);
  ctx.fillStyle = "#1f242c";
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(x - 1, y - 1, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawTavern(ctx: CanvasRenderingContext2D, width: number, height: number, gridSize: number) {
  const rand = makeRand(4219);
  ctx.fillStyle = "#161a1d";
  ctx.fillRect(0, 0, width, height);

  const extGrad = ctx.createRadialGradient(width * 0.46, height * 0.5, 180, width * 0.46, height * 0.5, 1100);
  extGrad.addColorStop(0, "rgba(44, 38, 30, 0.55)");
  extGrad.addColorStop(1, "rgba(8, 10, 14, 0.92)");
  ctx.fillStyle = extGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(71, 80, 92, 0.16)";
  for (let y = 140; y < height - 140; y += 28) {
    for (let x = 140; x < width - 140; x += 36) {
      const ox = (y / 28) % 2 === 0 ? 0 : 18;
      if (rand() > 0.25) {
        ctx.beginPath();
        ctx.roundRect(x + ox + rand() * 3, y + rand() * 3, 28 + rand() * 4, 20 + rand() * 3, 5);
        ctx.fill();
      }
    }
  }

  const hallX = 280;
  const hallY = 350;
  const hallW = 490;
  const hallH = 630;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 45;
  ctx.fillStyle = "#3a291b";
  ctx.fillRect(hallX, hallY, hallW, hallH);
  ctx.restore();

  const plankH = 22;
  for (let y = hallY; y < hallY + hallH; y += plankH) {
    const shade = Math.floor(rand() * 14 - 7);
    ctx.fillStyle = `rgb(${68 + shade}, ${47 + shade}, ${31 + shade})`;
    ctx.fillRect(hallX, y, hallW, plankH - 1);
    let px = hallX + Math.floor(rand() * 120);
    ctx.fillStyle = "rgba(22, 14, 8, 0.55)";
    while (px < hallX + hallW) {
      ctx.fillRect(px, y, 2, plankH);
      px += 110 + Math.floor(rand() * 90);
    }
  }

  const stoneX = 770;
  const stoneY = 350;
  const stoneW = 490;
  const stoneH = 630;
  ctx.fillStyle = "#2b2e33";
  ctx.fillRect(stoneX, stoneY, stoneW, stoneH);

  for (let y = stoneY; y < stoneY + stoneH; y += gridSize) {
    for (let x = stoneX; x < stoneX + stoneW; x += gridSize) {
      const v = Math.floor(rand() * 12 - 6);
      ctx.fillStyle = `rgb(${54 + v}, ${57 + v}, ${62 + v})`;
      ctx.fillRect(x + 2, y + 2, gridSize - 4, gridSize - 4);
    }
  }

  ctx.fillStyle = "#5b1f24";
  ctx.fillRect(360, 565, 290, 200);
  ctx.strokeStyle = "#b0843c";
  ctx.lineWidth = 4;
  ctx.strokeRect(370, 575, 270, 180);

  ctx.fillStyle = "#2b1c12";
  ctx.beginPath();
  ctx.roundRect(310, 415, 220, 44, 6);
  ctx.fill();
  ctx.strokeStyle = "#6e4b2e";
  ctx.lineWidth = 3;
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = "#4d3522";
    ctx.beginPath();
    ctx.arc(340 + i * 52, 474, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawTable = (cx: number, cy: number, r = 32) => {
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      ctx.fillStyle = "#47311f";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (r + 14), cy + Math.sin(a) * (r + 14), 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#5c3d24";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b0f";
    ctx.lineWidth = 3;
    ctx.stroke();
    drawGlow(ctx, cx, cy, 22, "255, 204, 102", 0.55);
  };
  drawTable(425, 845, 32);
  drawTable(615, 845, 32);
  drawTable(625, 480, 28);

  for (const [bx, by] of [[1190, 410], [1222, 430], [1188, 448]] as [number, number][]) {
    ctx.fillStyle = "#4b3421";
    ctx.beginPath();
    ctx.arc(bx, by, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f242b";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = "#4a3826";
  ctx.fillRect(1140, 880, 48, 48);
  ctx.strokeStyle = "#261c12";
  ctx.lineWidth = 3;
  ctx.strokeRect(1140, 880, 48, 48);

  ctx.fillStyle = "#1c1f24";
  ctx.fillRect(268, 600, 32, 130);
  drawGlow(ctx, 320, 665, 290, "255, 154, 48", 0.42);
  ctx.fillStyle = "#ff8c24";
  ctx.beginPath();
  ctx.ellipse(290, 665, 8, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.ellipse(291, 665, 4, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#181a1f";
  ctx.lineWidth = 18;
  ctx.strokeRect(hallX, hallY, hallW, hallH);
  ctx.strokeRect(stoneX, stoneY, stoneW, stoneH);
  ctx.strokeStyle = "#3f444d";
  ctx.lineWidth = 8;
  ctx.strokeRect(hallX, hallY, hallW, hallH);
  ctx.strokeRect(stoneX, stoneY, stoneW, stoneH);
  ctx.fillStyle = "#332a22";
  ctx.fillRect(760, 630, 20, 70);
}

function drawDungeon(ctx: CanvasRenderingContext2D, width: number, height: number, gridSize: number) {
  const rand = makeRand(9103);
  ctx.fillStyle = "#0a0c11";
  ctx.fillRect(0, 0, width, height);

  const x0 = 350;
  const y0 = 280;
  const w = 1400;
  const h = 840;
  ctx.fillStyle = "#20242d";
  ctx.fillRect(x0, y0, w, h);

  for (let y = y0; y < y0 + h; y += gridSize) {
    for (let x = x0; x < x0 + w; x += gridSize) {
      const v = Math.floor(rand() * 16 - 8);
      ctx.fillStyle = `rgb(${42 + v}, ${46 + v}, ${55 + v})`;
      ctx.fillRect(x + 2, y + 2, gridSize - 4, gridSize - 4);
      if (rand() > 0.78) {
        ctx.strokeStyle = "rgba(10,12,18,0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + rand() * gridSize);
        ctx.lineTo(x + gridSize - 10, y + rand() * gridSize);
        ctx.stroke();
      }
    }
  }

  const cx = 1050;
  const cy = 700;
  drawGlow(ctx, cx, cy, 220, "139, 92, 246", 0.35);
  ctx.strokeStyle = "rgba(167, 139, 250, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 125, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = cx + Math.cos(a) * 98;
    const py = cy + Math.sin(a) * 98;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  const drawSarc = (sx: number, sy: number) => {
    ctx.fillStyle = "#111318";
    ctx.fillRect(sx - 4, sy - 4, 80, 148);
    ctx.fillStyle = "#3f4654";
    ctx.fillRect(sx, sy, 72, 140);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 3;
    ctx.strokeRect(sx + 6, sy + 6, 60, 128);
    ctx.fillStyle = "#2b303a";
    ctx.fillRect(sx + 18, sy + 20, 36, 100);
  };
  drawSarc(460, 410);
  drawSarc(460, 820);
  drawSarc(1540, 620);

  for (const [px, py] of [
    [880, 430],
    [1220, 430],
    [880, 970],
    [1220, 970],
  ] as [number, number][]) {
    ctx.fillStyle = "#111318";
    ctx.beginPath();
    ctx.arc(px + 4, py + 5, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4b5563";
    ctx.beginPath();
    ctx.arc(px, py, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  drawBrazier(ctx, 840, 560);
  drawBrazier(ctx, 1260, 560);
  drawBrazier(ctx, 840, 840);
  drawBrazier(ctx, 1260, 840);
  drawBrazier(ctx, 560, 665);
  drawBrazier(ctx, 1480, 420);

  ctx.strokeStyle = "#0e1015";
  ctx.lineWidth = 22;
  ctx.strokeRect(x0, y0, w, h);
  ctx.strokeStyle = "#3c4352";
  ctx.lineWidth = 10;
  ctx.strokeRect(x0, y0, w, h);

  ctx.beginPath();
  ctx.moveTo(770, y0);
  ctx.lineTo(770, 630);
  ctx.moveTo(770, 700);
  ctx.lineTo(770, y0 + h);
  ctx.moveTo(1330, y0);
  ctx.lineTo(1330, 630);
  ctx.moveTo(1330, 700);
  ctx.lineTo(1330, y0 + h);
  ctx.stroke();
}

function drawForest(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const rand = makeRand(3117);
  ctx.fillStyle = "#1c3322";
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(52, 92, 54, 0.22)" : "rgba(18, 36, 22, 0.28)";
    ctx.beginPath();
    ctx.arc(rand() * width, rand() * height, 50 + rand() * 140, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#5d4832";
  ctx.lineWidth = 165;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-40, 780);
  ctx.bezierCurveTo(500, 620, 780, 900, 1250, 680);
  ctx.bezierCurveTo(1600, 520, 1850, 700, width + 40, 620);
  ctx.stroke();

  ctx.strokeStyle = "#765d42";
  ctx.lineWidth = 115;
  ctx.beginPath();
  ctx.moveTo(-40, 780);
  ctx.bezierCurveTo(500, 620, 780, 900, 1250, 680);
  ctx.bezierCurveTo(1600, 520, 1850, 700, width + 40, 620);
  ctx.stroke();

  ctx.strokeStyle = "#1e4f6e";
  ctx.lineWidth = 110;
  ctx.beginPath();
  ctx.moveTo(1080, -40);
  ctx.bezierCurveTo(1160, 420, 980, 900, 1140, height + 40);
  ctx.stroke();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
  ctx.lineWidth = 38;
  ctx.stroke();

  ctx.save();
  ctx.translate(1085, 745);
  ctx.rotate(-0.22);
  ctx.fillStyle = "#4d3522";
  ctx.fillRect(-75, -80, 150, 160);
  for (let i = -70; i <= 70; i += 20) {
    ctx.fillStyle = "#6c4b30";
    ctx.fillRect(-72, i, 144, 15);
  }
  ctx.strokeStyle = "#2b1b0e";
  ctx.lineWidth = 6;
  ctx.strokeRect(-75, -80, 150, 160);
  ctx.restore();

  drawGlow(ctx, 640, 470, 175, "255, 145, 40", 0.45);
  ctx.fillStyle = "#3f3830";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(640 + Math.cos(a) * 20, 470 + Math.sin(a) * 20, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.arc(640, 470, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(640, 470, 5, 0, Math.PI * 2);
  ctx.fill();

  for (const [rx, ry, rr] of [
    [470, 620, 32],
    [880, 990, 40],
    [1420, 880, 36],
    [1520, 410, 28],
  ] as [number, number, number][]) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.arc(rx + 6, ry + 8, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5c646d";
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#32383e";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const trees: [number, number, number][] = [
    [220, 260, 105], [460, 210, 95], [820, 190, 110], [1360, 220, 105], [1760, 240, 120],
    [190, 560, 95], [240, 1040, 115], [580, 1160, 110], [1380, 1180, 115], [1780, 1080, 120],
    [1860, 640, 95], [1640, 820, 75], [760, 360, 72],
  ];
  for (const [tx, ty, tr] of trees) {
    ctx.fillStyle = "rgba(5, 12, 7, 0.45)";
    ctx.beginPath();
    ctx.arc(tx + 14, ty + 18, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1f4729";
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b5f35";
    ctx.beginPath();
    ctx.arc(tx - tr * 0.14, ty - tr * 0.14, tr * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3f7d45";
    ctx.beginPath();
    ctx.arc(tx - tr * 0.24, ty - tr * 0.24, tr * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawArena(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const rand = makeRand(7741);
  ctx.fillStyle = "#22201d";
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;

  for (const [r, col] of [
    [660, "#2f2c29"],
    [600, "#3b3733"],
    [540, "#46413c"],
    [485, "#514b44"],
  ] as [number, string][]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1c1a17";
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  ctx.fillStyle = "#a38352";
  ctx.beginPath();
  ctx.arc(cx, cy, 435, 0, Math.PI * 2);
  ctx.fill();
  const sandGrad = ctx.createRadialGradient(cx, cy, 60, cx, cy, 440);
  sandGrad.addColorStop(0, "rgba(214, 179, 120, 0.45)");
  sandGrad.addColorStop(1, "rgba(77, 56, 30, 0.45)");
  ctx.fillStyle = sandGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 435, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 80; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * 410;
    ctx.fillStyle = rand() > 0.5 ? "rgba(70, 50, 26, 0.2)" : "rgba(245, 222, 179, 0.2)";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 8 + rand() * 24, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(120, 42, 34, 0.4)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 110, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#262320";
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 440, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#4b3826";
  ctx.fillRect(cx - 455, cy - 60, 32, 120);
  ctx.fillRect(cx + 423, cy - 60, 32, 120);

  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const px = cx + Math.cos(a) * 260;
    const py = cy + Math.sin(a) * 260;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.arc(px + 6, py + 7, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#78716c";
    ctx.beginPath();
    ctx.arc(px, py, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#44403c";
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  drawBrazier(ctx, cx - 350, cy - 110);
  drawBrazier(ctx, cx - 350, cy + 110);
  drawBrazier(ctx, cx + 350, cy - 110);
  drawBrazier(ctx, cx + 350, cy + 110);
}

function drawShip(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const rand = makeRand(6081);
  const sea = ctx.createLinearGradient(0, 0, 0, height);
  sea.addColorStop(0, "#0b2438");
  sea.addColorStop(0.5, "#113754");
  sea.addColorStop(1, "#081c2c");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(125, 211, 252, 0.14)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 65; i++) {
    const wx = rand() * width;
    const wy = rand() * height;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 45, wy - 10, wx + 90, wy);
    ctx.stroke();
  }

  const drawHull = (inflate = 0) => {
    ctx.beginPath();
    ctx.moveTo(310 - inflate, 700);
    ctx.bezierCurveTo(360, 410 - inflate, 750, 390 - inflate, 1180, 395 - inflate);
    ctx.lineTo(1660 + inflate, 445 - inflate);
    ctx.lineTo(1660 + inflate, 955 + inflate);
    ctx.lineTo(1180, 1005 + inflate);
    ctx.bezierCurveTo(750, 1010 + inflate, 360, 990 + inflate, 310 - inflate, 700);
    ctx.closePath();
  };

  ctx.strokeStyle = "rgba(224, 242, 254, 0.35)";
  ctx.lineWidth = 18;
  drawHull(18);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 45;
  ctx.fillStyle = "#5c3c22";
  drawHull(0);
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawHull(0);
  ctx.clip();
  for (let y = 390; y < 1010; y += 22) {
    const v = Math.floor(rand() * 14 - 7);
    ctx.fillStyle = `rgb(${102 + v}, ${69 + v}, ${41 + v})`;
    ctx.fillRect(300, y, 1400, 21);
  }
  ctx.fillStyle = "#1c1510";
  ctx.fillRect(1020, 620, 160, 160);
  ctx.strokeStyle = "#4d3420";
  ctx.lineWidth = 6;
  ctx.strokeRect(1020, 620, 160, 160);
  for (let gx = 1046; gx < 1180; gx += 26) {
    ctx.beginPath();
    ctx.moveTo(gx, 620);
    ctx.lineTo(gx, 780);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(30, 18, 8, 0.28)";
  ctx.fillRect(1420, 390, 280, 620);
  ctx.strokeStyle = "#3d2614";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(1420, 390);
  ctx.lineTo(1420, 1010);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = "#332012";
  ctx.lineWidth = 22;
  drawHull(0);
  ctx.stroke();
  ctx.strokeStyle = "#7a5230";
  ctx.lineWidth = 8;
  drawHull(0);
  ctx.stroke();

  for (const cx of [740, 920, 1140, 1300]) {
    for (const [cy, dir] of [[440, -1], [960, 1]] as [number, number][]) {
      ctx.fillStyle = "#402c1c";
      ctx.fillRect(cx - 16, cy - 14, 32, 28);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(cx - 7, dir < 0 ? cy - 38 : cy + 4, 14, 34);
    }
  }

  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(805, 440, 24, 520);
  ctx.fillStyle = "#3d2615";
  ctx.beginPath();
  ctx.arc(820, 700, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1e120a";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = "#4e331e";
  ctx.fillRect(100, 686, 230, 28);
  ctx.strokeStyle = "#26180d";
  ctx.lineWidth = 4;
  ctx.strokeRect(100, 686, 230, 28);

  ctx.strokeStyle = "#d9a441";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(1540, 700, 22, 0, Math.PI * 2);
  ctx.stroke();
}

function drawOutpost(ctx: CanvasRenderingContext2D, width: number, height: number, gridSize: number) {
  const rand = makeRand(7331);
  ctx.fillStyle = "#120c18";
  ctx.fillRect(0, 0, width, height);

  // Subtle violet-tinted stone shadow outside the outpost halls
  ctx.strokeStyle = "rgba(128, 92, 160, 0.16)";
  ctx.lineWidth = 2;
  for (let x = -height; x < width + height; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + height, height);
    ctx.stroke();
  }
  for (let i = 0; i < 65; i++) {
    const rx = rand() * width;
    const ry = rand() * height;
    ctx.fillStyle = `rgba(56, 38, 72, ${0.14 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.roundRect(rx, ry, 24 + rand() * 32, 16 + rand() * 24, 6);
    ctx.fill();
  }

  const drawStoneChamber = (x: number, y: number, w: number, h: number, tint = 0) => {
    ctx.save();
    ctx.shadowColor = "rgba(5, 2, 8, 0.78)";
    ctx.shadowBlur = 34;
    ctx.fillStyle = "#26212c";
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    for (let ty = y; ty < y + h; ty += gridSize) {
      for (let tx = x; tx < x + w; tx += gridSize) {
        const delta = Math.floor(rand() * 14 - 7);
        ctx.fillStyle = `rgb(${56 + tint + delta}, ${51 + Math.floor(tint * 0.6) + delta}, ${60 + delta})`;
        ctx.fillRect(tx + 2, ty + 2, gridSize - 4, gridSize - 4);
        ctx.strokeStyle = "rgba(255, 232, 185, 0.05)";
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 4, ty + 4, gridSize - 8, gridSize - 8);
        if (rand() > 0.56) {
          ctx.strokeStyle = "rgba(12, 8, 16, 0.5)";
          ctx.beginPath();
          ctx.moveTo(tx + 12 + rand() * 24, ty + 10);
          ctx.lineTo(tx + 28 + rand() * 24, ty + 32 + rand() * 20);
          ctx.stroke();
        }
      }
    }
  };

  // West hall, threshold corridor, east ambush chamber matching "Старая застава"
  drawStoneChamber(140, 70, 490, 490, 5);
  drawStoneChamber(630, 280, 140, 140, -1);
  drawStoneChamber(770, 140, 420, 420, -6);

  // Woven crimson & brass stag rug in the west hall
  ctx.fillStyle = "#6e1f27";
  ctx.fillRect(365, 225, 210, 250);
  ctx.strokeStyle = "#c99748";
  ctx.lineWidth = 3;
  ctx.strokeRect(373, 233, 194, 234);
  ctx.strokeStyle = "rgba(248, 226, 165, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(387, 247, 166, 206);
  // Subtle woven stag emblem in rug center
  ctx.strokeStyle = "rgba(230, 196, 139, 0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(470, 350, 22, 0.3, Math.PI - 0.3);
  ctx.stroke();

  // Warm stone forge & flickering firelight on west wall
  drawGlow(ctx, 185, 315, 260, "255, 146, 48", 0.44);
  ctx.fillStyle = "#261b17";
  ctx.fillRect(144, 264, 48, 102);
  ctx.strokeStyle = "#120c14";
  ctx.lineWidth = 3;
  ctx.strokeRect(144, 264, 48, 102);
  ctx.fillStyle = "#ea580c";
  ctx.beginPath();
  ctx.arc(169, 315, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(169, 315, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Timber tactical table along south wall with map scroll & warm lantern
  ctx.fillStyle = "#4d321c";
  ctx.fillRect(280, 500, 186, 42);
  ctx.strokeStyle = "#160e09";
  ctx.lineWidth = 3;
  ctx.strokeRect(280, 500, 186, 42);
  ctx.fillStyle = "#e8d5af";
  ctx.fillRect(342, 508, 62, 26);
  drawGlow(ctx, 314, 520, 95, "255, 186, 72", 0.32);

  // Wooden crates & rope near south-west corner
  ctx.fillStyle = "#54371e";
  ctx.fillRect(156, 488, 44, 44);
  ctx.strokeStyle = "#170f09";
  ctx.lineWidth = 3;
  ctx.strokeRect(156, 488, 44, 44);
  ctx.beginPath();
  ctx.moveTo(156, 488);
  ctx.lineTo(200, 532);
  ctx.stroke();

  // Noticeboard timber mount & guild banner on north wall
  ctx.fillStyle = "#1f4d3a";
  ctx.fillRect(326, 74, 42, 20);
  ctx.fillStyle = "#5c3d22";
  ctx.fillRect(422, 74, 66, 16);
  ctx.fillStyle = "#e8d5af";
  ctx.fillRect(430, 77, 16, 10);
  ctx.fillRect(452, 76, 14, 11);

  // Stone pillars with crisp dark ink outlines
  const pillars: [number, number][] = [
    [280, 140],
    [280, 420],
    [980, 210],
    [980, 420],
  ];
  for (const [px, py] of pillars) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.fillRect(px + 10, py + 12, gridSize - 16, gridSize - 16);
    ctx.fillStyle = "#62586c";
    ctx.fillRect(px + 6, py + 6, gridSize - 12, gridSize - 12);
    ctx.strokeStyle = "#140e18";
    ctx.lineWidth = 4;
    ctx.strokeRect(px + 6, py + 6, gridSize - 12, gridSize - 12);
  }

  // Door lanterns & east hall iron brazier
  drawGlow(ctx, 608, 254, 140, "255, 178, 68", 0.36);
  drawGlow(ctx, 608, 446, 140, "255, 178, 68", 0.36);
  drawBrazier(ctx, 1135, 350);
}

export function generatePresetMapCanvas(
  preset: BuiltinMapPresetId,
  width: number,
  height: number,
  gridSize: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  switch (preset) {
    case "outpost":
      drawOutpost(ctx, width, height, gridSize);
      break;
    case "dungeon":
      drawDungeon(ctx, width, height, gridSize);
      break;
    case "forest":
      drawForest(ctx, width, height);
      break;
    case "arena":
      drawArena(ctx, width, height);
      break;
    case "ship":
      drawShip(ctx, width, height);
      break;
    case "tavern":
    default:
      drawTavern(ctx, width, height, gridSize);
      break;
  }

  return canvas;
}

/** Infers a built-in preset when the server hasn't stored one explicitly */
export function inferPresetFromSceneName(name: string): BuiltinMapPresetId {
  const lower = name.toLowerCase();
  if (lower.includes("застав")) return "outpost";
  if (lower.includes("склеп") || lower.includes("подзем") || lower.includes("данж")) return "dungeon";
  if (lower.includes("лес") || lower.includes("полян") || lower.includes("засад")) return "forest";
  if (lower.includes("арен") || lower.includes("колиз")) return "arena";
  if (lower.includes("кораб") || lower.includes("палуб") || lower.includes("галеон") || lower.includes("мор")) return "ship";
  return "tavern";
}
