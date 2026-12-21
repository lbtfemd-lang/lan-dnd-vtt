/**
 * Generates an atmospheric, hand-crafted procedural battlemap on an HTML5 canvas
 * for the default starter scene ("Таверна") when no custom background image is uploaded.
 * Walls align with the seeded server wall segments around x=770..1260, y=350..980.
 */
export function generateStarterTavernCanvas(width: number, height: number, gridSize: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // 1. Exterior grass/cobble night surroundings
  ctx.fillStyle = "#161a1d";
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient vignette over exterior
  const extGrad = ctx.createRadialGradient(width * 0.46, height * 0.5, 180, width * 0.46, height * 0.5, 1100);
  extGrad.addColorStop(0, "rgba(44, 38, 30, 0.55)");
  extGrad.addColorStop(1, "rgba(8, 10, 14, 0.92)");
  ctx.fillStyle = extGrad;
  ctx.fillRect(0, 0, width, height);

  // Deterministic pseudo-random helper so every client sees the exact same wood grain
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Faint cobblestone outside the tavern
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

  // 2. Main Tavern Hall (wood planks): x=280..770, y=350..980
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

  // Horizontal wooden floorboards
  const plankH = 22;
  for (let y = hallY; y < hallY + hallH; y += plankH) {
    const shade = Math.floor(rand() * 14 - 7);
    ctx.fillStyle = `rgb(${68 + shade}, ${47 + shade}, ${31 + shade})`;
    ctx.fillRect(hallX, y, hallW, plankH - 1);

    // Plank vertical seams
    let px = hallX + Math.floor(rand() * 120);
    ctx.fillStyle = "rgba(22, 14, 8, 0.55)";
    while (px < hallX + hallW) {
      ctx.fillRect(px, y, 2, plankH);
      px += 110 + Math.floor(rand() * 90);
    }
  }

  // 3. Stone storage / ambush chamber on the right (matches seeded walls: x=770..1260, y=350..980)
  const stoneX = 770;
  const stoneY = 350;
  const stoneW = 490;
  const stoneH = 630;
  ctx.fillStyle = "#2b2e33";
  ctx.fillRect(stoneX, stoneY, stoneW, stoneH);

  // Flagstone tiles
  const tile = gridSize;
  for (let y = stoneY; y < stoneY + stoneH; y += tile) {
    for (let x = stoneX; x < stoneX + stoneW; x += tile) {
      const v = Math.floor(rand() * 12 - 6);
      ctx.fillStyle = `rgb(${54 + v}, ${57 + v}, ${62 + v})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      if (rand() > 0.72) {
        ctx.strokeStyle = "rgba(20, 22, 26, 0.4)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 12 + rand() * 20, y + 8);
        ctx.lineTo(x + 22 + rand() * 20, y + tile - 12);
        ctx.stroke();
      }
    }
  }

  // 4. Ornate tavern carpet in the common room
  ctx.save();
  ctx.fillStyle = "#5b1f24";
  ctx.fillRect(360, 565, 290, 200);
  ctx.strokeStyle = "#b0843c";
  ctx.lineWidth = 4;
  ctx.strokeRect(370, 575, 270, 180);
  ctx.strokeStyle = "rgba(217, 164, 65, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(380, 585, 250, 160);
  ctx.restore();

  // 5. Bar counter (top left of tavern)
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#2b1c12";
  ctx.beginPath();
  ctx.roundRect(310, 415, 220, 44, 6);
  ctx.fill();
  ctx.strokeStyle = "#6e4b2e";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Bar stools
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = "#4d3522";
    ctx.beginPath();
    ctx.arc(340 + i * 52, 474, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1d130c";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Helper: draw round tavern table with chairs
  const drawTable = (cx: number, cy: number, r = 34) => {
    // Chairs
    const chairAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
    for (const a of chairAngles) {
      const chx = cx + Math.cos(a) * (r + 14);
      const chy = cy + Math.sin(a) * (r + 14);
      ctx.fillStyle = "#47311f";
      ctx.beginPath();
      ctx.arc(chx, chy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1b120b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#5c3d24";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#2b1b0f";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle tabletop candle glow
    const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);
    cg.addColorStop(0, "rgba(255, 204, 102, 0.55)");
    cg.addColorStop(1, "rgba(255, 204, 102, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  };

  drawTable(425, 845, 32);
  drawTable(615, 845, 32);
  drawTable(625, 480, 28);

  // 6. Barrels and crates in stone chamber
  const drawBarrel = (cx: number, cy: number) => {
    ctx.fillStyle = "#4b3421";
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f242b";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "#291c12";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.stroke();
  };
  drawBarrel(1190, 410);
  drawBarrel(1222, 430);
  drawBarrel(1188, 448);

  ctx.fillStyle = "#4a3826";
  ctx.fillRect(1140, 880, 48, 48);
  ctx.strokeStyle = "#261c12";
  ctx.lineWidth = 3;
  ctx.strokeRect(1140, 880, 48, 48);
  ctx.beginPath();
  ctx.moveTo(1140, 880);
  ctx.lineTo(1188, 928);
  ctx.stroke();

  // 7. Hearth fireplace on west wall + warm glowing light pool
  ctx.fillStyle = "#1c1f24";
  ctx.fillRect(268, 600, 32, 130);
  const fireGrad = ctx.createRadialGradient(298, 665, 10, 320, 665, 290);
  fireGrad.addColorStop(0, "rgba(255, 154, 48, 0.42)");
  fireGrad.addColorStop(0.45, "rgba(234, 120, 36, 0.14)");
  fireGrad.addColorStop(1, "rgba(234, 120, 36, 0)");
  ctx.fillStyle = fireGrad;
  ctx.fillRect(hallX, hallY, hallW, hallH);

  ctx.fillStyle = "#ff8c24";
  ctx.beginPath();
  ctx.ellipse(290, 665, 8, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.ellipse(291, 665, 4, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // 8. Outer thick stone walls framing the tavern and right room
  ctx.strokeStyle = "#181a1f";
  ctx.lineWidth = 18;
  ctx.strokeRect(hallX, hallY, hallW, hallH);
  ctx.strokeRect(stoneX, stoneY, stoneW, stoneH);

  ctx.strokeStyle = "#3f444d";
  ctx.lineWidth = 8;
  ctx.strokeRect(hallX, hallY, hallW, hallH);
  ctx.strokeRect(stoneX, stoneY, stoneW, stoneH);

  // Carve visible doorway opening between hall and stone room (x=770, y=630..700)
  ctx.fillStyle = "#332a22";
  ctx.fillRect(760, 630, 20, 70);

  return canvas;
}
