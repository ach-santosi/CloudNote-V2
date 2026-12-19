import { chromium } from 'playwright';

const required = [
  'BASE_URL',
  'ACCOUNT_A_EMAIL',
  'ACCOUNT_A_PASSWORD',
  'ACCOUNT_B_EMAIL',
  'ACCOUNT_B_PASSWORD',
];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const marker = `CLOUDNOTE_E2E_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const notes = { A: `${marker}_ACCOUNT_A`, B: `${marker}_ACCOUNT_B` };

async function openLogin() {
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.getByRole('heading', { name: 'Masuk ke CloudPad++' }).waitFor();
}

async function login(email, password) {
  await openLogin();
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).last().click();
  await page.getByRole('button', { name: new RegExp(email.split('@')[0]) }).waitFor();
  await page.getByRole('heading', { name: 'Masuk ke CloudPad++' }).waitFor({ state: 'detached' });
}

async function logoutSafely() {
  await page.getByTitle('Lainnya').click();
  await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  await page.getByRole('button', { name: 'Masuk', exact: true }).waitFor();
}

async function createTaggedNote(title, content) {
  await page.getByTitle('Tab baru').click();
  await page.locator('.cm-content[contenteditable="true"]').click();
  await page.keyboard.type(content);
  const tabTitle = page.getByText('untitled.txt', { exact: true }).first();
  await tabTitle.dblclick();
  const rename = page.locator('input').filter({ visible: true }).last();
  await rename.fill(title);
  await rename.press('Enter');
  await page.waitForTimeout(1800);
  if (!(await page.locator('.cm-content').innerText()).includes(content)) {
    throw new Error(`New note content was not present for ${title}`);
  }
}

async function assertNotVisible(content, accountLabel) {
  const visible = await page.locator('.cm-content').innerText();
  if (visible.includes(content)) {
    throw new Error(`Cross-account data leak: ${accountLabel} can see the other account's marker`);
  }
}

try {
  await page.goto(process.env.BASE_URL, { waitUntil: 'networkidle' });

  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await createTaggedNote(notes.A, `${marker}_PRIVATE_CONTENT_A`);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(`${marker}_PRIVATE_CONTENT_A`)) {
    throw new Error('Account A note did not survive page reload');
  }

  await logoutSafely();
  await login(process.env.ACCOUNT_B_EMAIL, process.env.ACCOUNT_B_PASSWORD);
  await page.waitForTimeout(1200);
  await assertNotVisible(`${marker}_PRIVATE_CONTENT_A`, 'Account B');
  await createTaggedNote(notes.B, `${marker}_PRIVATE_CONTENT_B`);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(`${marker}_PRIVATE_CONTENT_B`)) {
    throw new Error('Account B note did not survive page reload');
  }

  await logoutSafely();
  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await page.waitForTimeout(1200);
  await assertNotVisible(`${marker}_PRIVATE_CONTENT_B`, 'Account A');

  console.log('PASS: two-account local workspace isolation, account switching, and reload persistence.');
} finally {
  await browser.close();
}
