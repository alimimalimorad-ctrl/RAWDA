import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const root = process.cwd();
const svg = await fs.readFile(path.join(root, "app/icon.svg"));
const png = await sharp(svg).resize(1024, 1024).png().toBuffer();

await fs.mkdir(path.join(root, "desktop"), { recursive: true });
await fs.writeFile(path.join(root, "desktop/rawda-icon.png"), png);
await fs.writeFile(path.join(root, "desktop/rawda.ico"), await pngToIco(png));

if (process.argv.includes("--android")) {
  const sizes = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
  };
  for (const [folder, size] of Object.entries(sizes)) {
    const dir = path.join(root, "android/app/src/main/res", folder);
    await fs.mkdir(dir, { recursive: true });
    await sharp(png).resize(size, size).png().toFile(path.join(dir, "ic_launcher.png"));
  }
}
