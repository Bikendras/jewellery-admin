import fs from "fs";
import path from "path";
import Handlebars from "handlebars";
import puppeteer from "puppeteer";

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

/**
 * Puppeteer expects a downloaded Chrome under ~/.cache/puppeteer unless configured.
 * Prefer explicit env, then common Linux/macOS Chrome/Chromium installs, then Puppeteer's bundled path.
 */
function resolveChromeExecutable() {
  const fromEnv =
    process.env.PUPPETEER_EXECUTABLE_PATH ||
    process.env.CHROME_BIN ||
    process.env.GOOGLE_CHROME_BIN;
  if (fromEnv && fs.existsSync(fromEnv)) {
    return fromEnv;
  }
  const candidates = [
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/snap/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  try {
    const bundled = puppeteer.executablePath();
    if (bundled && fs.existsSync(bundled)) {
      return bundled;
    }
  } catch {
    // puppeteer may throw if no revision is configured
  }
  return undefined;
}

async function generatePdfFromTemplate({
  templatePath,
  data,
  outputPath,
  pdfOptions,
}) {
  const templateSource = fs.readFileSync(templatePath, "utf8");
  const template = Handlebars.compile(templateSource, { noEscape: true });
  const html = template(data);

  ensureDir(path.dirname(outputPath));

  const executablePath = resolveChromeExecutable();
  const browser = await puppeteer.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    await page.pdf({ printBackground: true, path: outputPath, ...pdfOptions });
  } finally {
    await browser.close();
  }
}

export { generatePdfFromTemplate };

