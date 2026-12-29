/**
 * Draws the shift summary as two pictures to send in chat: the sales page and the stock sheet.
 * Drawn on a canvas rather than captured from the screen, so a phone and a computer give the same picture.
 */

export interface SalesPageRow {
  label: string;
  qty: number;
  amount: string;
}
export interface SalesPage {
  person: string;
  place: string;
  float: string;
  date: string;
  bills: string;
  sections: { rows: SalesPageRow[]; qty?: string; amount: string }[];
  discount: string | null;
  giveaways: SalesPageRow[]; // listed last, right above the boxed sums
  formulas: { label: string; expression: string; total: string }[];
}
export interface StockPageCell {
  value: string;
  note: string;
  check: string;
  tone: "ok" | "bad" | "none";
}
export interface StockPage {
  sections: { title: string; price: string | null; before: StockPageCell; after: StockPageCell }[][];
  beforeSaved: string;
  afterSaved: string;
}

const INK = "#1b2b2a";
const TEXT = "#3f4f4d";
const MUTED = "#7d8c8a";
const FAINT = "#b9c4c2";
const BLUE = "#bfe0ee";
const PINK = "#f3d0d8";
const ROSE = "#ec6a86";
const GRID = "#b4c4c1";
const RED = "#dc2626";
const SCALE = 2;

type Ctx = CanvasRenderingContext2D;

const fontFamily = () => getComputedStyle(document.documentElement).fontFamily;

/** Thai glyphs live in their own font file, which the browser only loads once asked with Thai text. */
async function loadFonts() {
  await Promise.all([400, 600].map((w) => document.fonts.load(`${w} 16px ${fontFamily()}`, "กะ Aa 1"))).catch(() => undefined);
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "middle";
  return [canvas, ctx];
}

/** Writes text and returns its width; shrinks it when it would run past maxWidth. */
function text(ctx: Ctx, str: string, x: number, y: number, o: { size: number; bold?: boolean; color?: string; align?: CanvasTextAlign; maxWidth?: number }) {
  const setFont = (size: number) => (ctx.font = `${o.bold ? 600 : 400} ${size}px ${fontFamily()}`);
  setFont(o.size);
  let width = ctx.measureText(str).width;
  if (o.maxWidth && width > o.maxWidth) {
    setFont((o.size * o.maxWidth) / width);
    width = o.maxWidth;
  }
  ctx.fillStyle = o.color ?? TEXT;
  ctx.textAlign = o.align ?? "left";
  ctx.fillText(str, x, y);
  return width;
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, radius = 0, width = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  if (radius) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.stroke();
}

/** Tally marks in fives, as many as fit before maxX. */
function tally(ctx: Ctx, n: number, x: number, y: number, maxX: number) {
  ctx.lineCap = "round";
  for (let left = n; left > 0; left -= 5) {
    const c = Math.min(5, left);
    if (x + 30 > maxX) {
      text(ctx, "…", x, y, { size: 13, color: MUTED });
      break;
    }
    for (let j = 0; j < Math.min(c, 4); j++) line(ctx, x + 3 + j * 5, y - 7, x + 3 + j * 5, y + 7, TEXT, 1.5);
    if (c === 5) line(ctx, x, y + 4, x + 22, y - 4, TEXT, 1.5);
    x += 28;
  }
  ctx.lineCap = "butt";
}

function drawSalesPage(p: SalesPage) {
  const W = 712;
  const ROW = 26;
  const PAD = 17;
  const top = 98; // the notebook card starts here
  const empty = p.sections.length === 0 && p.giveaways.length === 0;
  const tableTop = top + 56;
  let tableH = p.sections.reduce((h, s) => h + (s.rows.length + 1) * ROW, 0) + Math.max(0, p.sections.length - 1) * 20;
  if (p.discount) tableH += 20 + ROW;
  const giveawayGap = p.giveaways.length > 0 && p.sections.length > 0;
  tableH += p.giveaways.length * ROW + (giveawayGap ? 20 : 0);
  if (empty) tableH = 60;
  const cardH = tableTop - top + tableH + p.formulas.length * 61 + (p.formulas.length ? 24 : 16);
  const [canvas, ctx] = makeCanvas(W, top + cardH + PAD);

  text(ctx, "สรุปกะ", PAD, 24, { size: 14, bold: true, color: INK });
  const floatWidth = text(ctx, p.float, W - PAD, 60, { size: 11, color: MUTED, align: "right" });
  text(ctx, p.person, PAD, 59, { size: 13, bold: true, color: INK, maxWidth: W - PAD * 2 - floatWidth - 16 });
  text(ctx, p.place, PAD, 77, { size: 11, color: MUTED, maxWidth: W - PAD * 2 });
  box(ctx, PAD, top, W - PAD * 2, cardH, "#cfdcda", 8, 1);

  text(ctx, p.date, W / 2, top + 21, { size: 16, color: INK, align: "center" });
  text(ctx, p.bills, W / 2, top + 42, { size: 11, color: MUTED, align: "center" });

  const left = PAD + 13;
  const right = W - PAD - 13;
  const qtyX = right - 128;
  const amtX = right - 77;
  let y = tableTop;
  if (empty) text(ctx, "ยังไม่มีการขายในกะนี้", W / 2, y + 28, { size: 13, color: MUTED, align: "center" });

  const row = (label: string, color: string, amount: string, qty?: number) => {
    const mid = y + ROW / 2;
    const w = text(ctx, label, left, mid, { size: 12, color, maxWidth: qtyX - left - 60 });
    if (qty !== undefined) {
      tally(ctx, qty, left + w + 6, mid, qtyX);
      text(ctx, String(qty), amtX - 7, mid, { size: 12, color: INK, align: "right" });
    }
    text(ctx, amount, right - 7, mid, { size: 12, color: INK, align: "right" });
    line(ctx, qtyX, y, qtyX, y + ROW, PINK);
    line(ctx, amtX, y, amtX, y + ROW, PINK);
    y += ROW;
    line(ctx, left, y, right, y, BLUE);
  };
  const gap = () => {
    y += 20;
    line(ctx, left, y, right, y, BLUE);
  };

  p.sections.forEach((s, i) => {
    if (i > 0) gap();
    for (const r of s.rows) row(r.label, TEXT, r.amount, r.qty);
    if (s.qty) {
      box(ctx, qtyX, y, amtX - qtyX, ROW, ROSE);
      text(ctx, s.qty, amtX - 7, y + ROW / 2, { size: 12, bold: true, color: INK, align: "right", maxWidth: amtX - qtyX - 10 });
    }
    box(ctx, amtX, y, right - amtX, ROW, ROSE);
    text(ctx, s.amount, right - 7, y + ROW / 2, { size: 12, bold: true, color: INK, align: "right" });
    y += ROW;
  });
  if (p.discount) {
    gap();
    row("ส่วนลดท้ายบิล / คูปอง", TEXT, p.discount);
  }
  if (giveawayGap) gap();
  for (const r of p.giveaways) row(r.label, "#126b64", r.amount, r.qty);

  y += 16;
  for (const f of p.formulas) {
    text(ctx, f.label, W / 2, y + 8, { size: 11, color: MUTED, align: "center" });
    ctx.font = `400 14px ${fontFamily()}`;
    const exprW = ctx.measureText(f.expression).width;
    ctx.font = `600 14px ${fontFamily()}`;
    const w = exprW + ctx.measureText(f.total).width;
    box(ctx, W / 2 - w / 2 - 18, y + 19, w + 36, 31, ROSE, 3);
    text(ctx, f.expression, W / 2 - w / 2, y + 35, { size: 14, color: INK });
    text(ctx, f.total, W / 2 - w / 2 + exprW, y + 35, { size: 14, bold: true, color: INK });
    y += 61;
  }
  return canvas;
}

function drawStockPage(p: StockPage) {
  const W = 900;
  const PAD = 14;
  const GAP = 14;
  const HEAD = 42;
  const ROW = 60;
  const colW = (W - PAD * 2 - GAP) / 2;
  const nameW = colW * 0.38;
  const sectionH = (rows: number) => HEAD + rows * ROW;
  const [canvas, ctx] = makeCanvas(W, PAD + p.sections.reduce((h, s) => h + sectionH(s.length) + GAP, 0) + 26);

  let y = PAD;
  for (const rows of p.sections) {
    (["before", "after"] as const).forEach((phase, i) => {
      const x = PAD + i * (colW + GAP);
      const h = sectionH(rows.length);
      ctx.fillStyle = "#f1f7f7";
      ctx.fillRect(x, y, colW, HEAD);
      text(ctx, phase === "before" ? "Stock ก่อนขาย" : "Stock หลังขาย", x + colW / 2, y + HEAD / 2, { size: 16, bold: true, color: INK, align: "center" });
      rows.forEach((r, n) => {
        const cell = r[phase];
        const rowTop = y + HEAD + n * ROW;
        const mid = rowTop + ROW / 2;
        if (cell.tone === "bad") {
          ctx.fillStyle = "#fef2f2";
          ctx.fillRect(x + nameW, rowTop, colW - nameW, ROW);
        }
        text(ctx, r.title, x + nameW / 2, r.price ? mid - 9 : mid, { size: 14, color: TEXT, align: "center", maxWidth: nameW - 12 });
        if (r.price) text(ctx, r.price, x + nameW / 2, mid + 11, { size: 12, color: MUTED, align: "center" });
        text(ctx, cell.value, x + nameW + 46, mid, { size: 17, color: INK, align: "center", maxWidth: 76 });
        const noteX = x + nameW + 92;
        const noteW = x + colW - 8 - noteX;
        if (cell.note) text(ctx, `| ${cell.note}`, noteX, mid - 9, { size: 12, color: TEXT, maxWidth: noteW });
        text(ctx, cell.check, noteX, cell.note ? mid + 9 : mid, { size: 12, bold: cell.tone === "bad", color: cell.tone === "bad" ? RED : cell.tone === "ok" ? MUTED : FAINT, maxWidth: noteW });
        line(ctx, x, rowTop, x + colW, rowTop, GRID);
      });
      line(ctx, x + nameW, y + HEAD, x + nameW, y + h, GRID);
      box(ctx, x, y, colW, h, GRID, 0, 1);
    });
    y += sectionH(rows.length) + GAP;
  }
  text(ctx, p.beforeSaved, PAD, y + 6, { size: 12, color: MUTED });
  text(ctx, p.afterSaved, PAD + colW + GAP, y + 6, { size: 12, color: MUTED });
  return canvas;
}

const toFile = (canvas: HTMLCanvasElement, name: string) =>
  new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: "image/png" })) : reject(new Error("สร้างรูปไม่สำเร็จ"))), "image/png"),
  );

export async function makeShiftImages(sales: SalesPage, stock: StockPage | null, baseName: string): Promise<File[]> {
  await loadFonts();
  const files = [toFile(drawSalesPage(sales), `${baseName}-1-ยอดขาย.png`)];
  if (stock) files.push(toFile(drawStockPage(stock), `${baseName}-2-สต๊อก.png`));
  return Promise.all(files);
}

/**
 * Phones and tablets: the share sheet, the only way to put both pictures in the photo album at once.
 * Computers: two downloads. Returns "tap-again" when the browser wants a fresh tap to open the sheet.
 */
export async function saveImages(files: File[]): Promise<"done" | "tap-again"> {
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return "done";
    } catch (err) {
      const name = (err as DOMException).name;
      if (name === "AbortError") return "done"; // closed the sheet
      if (name === "NotAllowedError") return "tap-again";
      // Sharing is broken here: download instead.
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    await new Promise((r) => setTimeout(r, 400)); // back-to-back downloads get dropped by some browsers
  }
  return "done";
}
