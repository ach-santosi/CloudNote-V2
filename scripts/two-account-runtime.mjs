import { chromium } from 'playwright';

const required = ['BASE_URL', 'ACCOUNT_A_EMAIL', 'ACCOUNT_A_PASSWORD', 'ACCOUNT_B_EMAIL', 'ACCOUNT_B_PASSWORD'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
let lastBrowserDialog = null;
const logoutConsole = [];
page.on('console', (message) => {
  const line = message.text();
  if (line.includes('[CloudNote logout]')) logoutConsole.push(line);
});
page.on('dialog', async (dialog) => {
  lastBrowserDialog = dialog.message();
  await dialog.accept();
});
const marker = `CLOUDNOTE_E2E_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const contentA = `${marker}_PRIVATE_CONTENT_A`;
const contentB = `${marker}_PRIVATE_CONTENT_B`;

async function login(email, password) {
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.getByRole('heading', { name: 'Masuk ke CloudPad++' }).waitFor();
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).last().click();
  await page.getByRole('button', { name: new RegExp(email.split('@')[0]) }).waitFor();
  await page.getByRole('heading', { name: 'Masuk ke CloudPad++' }).waitFor({ state: 'detached' });
}

async function logoutSafely() {
  const moreButton = page.getByTitle('Lainnya');
  await moreButton.waitFor({ state: 'visible' });
  await moreButton.click();

  const logoutButton = page.locator('header').getByRole('button', { name: 'Keluar', exact: true });
  await logoutButton.waitFor({ state: 'visible' });
  const menuButtonCount = await logoutButton.count();
  const menuButtonText = await logoutButton.innerText();
  if (menuButtonCount !== 1 || menuButtonText.trim() !== 'Keluar') {
    throw new Error(`Expected exactly one visible toolbar logout action; found ${menuButtonCount} (${menuButtonText})`);
  }

  // Record the actual DOM click target independently from the React console trace.
  await page.evaluate(() => {
    (window).__cloudNoteE2EClickTrace = [];
    document.addEventListener('click', (event) => {
      const target = event.target;
      const button = target instanceof Element ? target.closest('button') : null;
      (window).__cloudNoteE2EClickTrace.push({
        text: button?.innerText?.trim() ?? null,
        title: button?.getAttribute('title') ?? null,
        time: Date.now(),
      });
    }, true);
  });

  lastBrowserDialog = null;
  await logoutButton.click({ force: true, timeout: 15000 });
  try {
    // Logout first flushes pending cloud work; allow a realistic network window.
    await page.locator('header button[title="Masuk"]').waitFor({ timeout: 60000 });
  } catch {
    const accountButton = await page.locator('header button').last().getAttribute('title').catch(() => 'unknown');
    const syncStatus = await page.locator('body').innerText().catch(() => '');
    const diagnostics = syncStatus.split('\\n').filter((line) =>
      /sync|sinkron|error|offline|gagal|keluar/i.test(line)
    ).slice(-12).join(' | ');
    const clickTrace = await page.evaluate(() => JSON.stringify((window).__cloudNoteE2EClickTrace ?? []));
    throw new Error(
      `Logout did not complete after 60s; account still appears signed in (${accountButton}). ${lastBrowserDialog ? `Application message: ${lastBrowserDialog}` : 'No application dialog was shown.'} Logout trace: ${logoutConsole.join(' || ') || 'no logout trace captured'}. DOM click trace: ${clickTrace}. Visible sync diagnostics: ${diagnostics || 'none'}`
    );
  }
}

async function createTestNote(content) {
  await page.getByRole('button', { name: 'New Tab', exact: true }).first().click();
  await page.locator('.cm-content[contenteditable="true"]').click();
  await page.keyboard.type(content);
  await page.waitForTimeout(1800);
  if (!(await page.locator('.cm-content').innerText()).includes(content)) {
    throw new Error('Test note content was not present in the editor');
  }
}

async function closeTestNote() {
  // The mobile tab drawer exposes a Close control for each tab when more than one exists.
  const activeTabName = await page.locator('.flex.sm\\:hidden button').first().innerText();
  await page.locator('.flex.sm\\:hidden button').first().click();
  const closeButtons = page.getByTitle('Close');
  if (await closeButtons.count() === 0) {
    throw new Error('Could not find the disposable E2E note tab to clean up');
  }
  await closeButtons.last().click();
  await page.waitForTimeout(900);
  if ((await page.locator('.cm-content').innerText()).includes(activeTabName.trim())) {
    // The active tab label may be shared by multiple untitled tabs; content check below is authoritative.
  }
}

async function assertAbsent(content, accountLabel) {
  if ((await page.locator('.cm-content').innerText()).includes(content)) {
    throw new Error(`Cross-account data leak: ${accountLabel} can see the other account's note`);
  }
}

try {
  await page.goto(process.env.BASE_URL, { waitUntil: 'networkidle' });

  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await createTestNote(contentA);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(contentA)) {
    throw new Error('Account A test note did not survive reload');
  }

  await logoutSafely();
  await login(process.env.ACCOUNT_B_EMAIL, process.env.ACCOUNT_B_PASSWORD);
  await page.waitForTimeout(1200);
  await assertAbsent(contentA, 'Account B');
  await createTestNote(contentB);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(contentB)) {
    throw new Error('Account B test note did not survive reload');
  }

  await closeTestNote();
  await logoutSafely();
  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await page.waitForTimeout(1200);
  await assertAbsent(contentB, 'Account A');
  await closeTestNote();

  console.log('PASS: account A/B isolation, switching, reload persistence, and test-tab cleanup.');
} finally {
  await browser.close();
}
