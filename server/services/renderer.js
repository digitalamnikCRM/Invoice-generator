const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

let browserPromise = null;

function isServerlessEnv() {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.USE_SPARTICUZ_CHROMIUM);
}

function findLocalBrowserExecutable() {
  for (const p of BROWSER_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function launchServerlessChromium() {
  const mod = await import('@sparticuz/chromium');
  const chromium = mod.default;
  chromium.setGraphicsMode = false;

  const binDir = path.join(__dirname, '..', 'node_modules', '@sparticuz', 'chromium', 'bin');
  const executablePath = fs.existsSync(binDir)
    ? await chromium.executablePath(binDir)
    : await chromium.executablePath();

  return puppeteer.launch({
    args: puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
    executablePath,
    headless: 'shell',
  });
}

async function launchBrowser() {
  if (isServerlessEnv()) {
    return launchServerlessChromium();
  }

  const localPath = findLocalBrowserExecutable();
  if (localPath) {
    return puppeteer.launch({
      executablePath: localPath,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
  }

  return launchServerlessChromium();
}

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = launchBrowser()
      .then((browser) => {
        browser.on('disconnected', () => {
          browserPromise = null;
        });
        return browser;
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

async function closeBrowser() {
  if (browserPromise) {
    const browser = await browserPromise;
    browserPromise = null;
    await browser.close();
  }
}

async function htmlToPdfBuffer(html, options = {}) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load' });
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      landscape: Boolean(options.landscape),
      margin: options.margin || { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}

async function htmlToImageBuffer(html, format = 'jpeg') {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 794, height: 1122, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'load' });
    const imgType = format === 'png' ? 'png' : 'jpeg';
    const screenshot = await page.screenshot({
      type: imgType,
      ...(imgType === 'jpeg' ? { quality: 95 } : {}),
      fullPage: true,
    });
    return Buffer.from(screenshot);
  } finally {
    await page.close();
  }
}

module.exports = {
  getBrowser,
  closeBrowser,
  htmlToPdfBuffer,
  htmlToImageBuffer,
};
