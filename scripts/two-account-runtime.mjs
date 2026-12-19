import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';

const required = ['BASE_URL', 'ACCOUNT_A_EMAIL', 'ACCOUNT_A_PASSWORD', 'ACCOUNT_B_EMAIL', 'ACCOUNT_B_PASSWORD', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
let lastBrowserDialog = null;
page.on('dialog', async (dialog) => {
  lastBrowserDialog = dialog.message();
  await dialog.accept();
});
const marker = `CLOUDNOTE_E2E_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const contentGuest = `${marker}_PRIVATE_CONTENT_GUEST`;
const contentA = `${marker}_PRIVATE_CONTENT_A`;
const contentB = `${marker}_PRIVATE_CONTENT_B`;

async function login(email, password) {
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.getByRole('heading', { name: 'Masuk ke CloudNote' }).waitFor();
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).last().click();
  await page.getByRole('button', { name: new RegExp(email.split('@')[0]) }).waitFor();
  await page.getByRole('heading', { name: 'Masuk ke CloudNote' }).waitFor({ state: 'detached' });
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
  await logoutButton.click({ timeout: 15000 });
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
      `Logout did not complete after 60s; account still appears signed in (${accountButton}). ${lastBrowserDialog ? `Application message: ${lastBrowserDialog}` : 'No application dialog was shown.'} DOM click trace: ${clickTrace}. Visible sync diagnostics: ${diagnostics || 'none'}`
    );
  }
}


async function logoutFromAccountModal(email) {
  const accountHeading = page.getByRole('heading', { name: 'Akun Saya' });
  // A blocked logout intentionally leaves the account modal open. Reuse it
  // on the retry instead of clicking the header through the modal backdrop.
  if (!(await accountHeading.isVisible().catch(() => false))) {
    await page.locator(`header button[title="${email}"]`).click();
  }
  await accountHeading.waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Logout', exact: true }).click();
}

async function cleanupGuestE2ETab() {
  const testTabIds = await page.evaluate((content) => {
    const tabs = JSON.parse(localStorage.getItem('cloudpad_tabs_v1') || '[]');
    if (!Array.isArray(tabs)) throw new Error('Guest tab storage is not an array');
    return tabs.filter((tab) => tab.content === content).map((tab) => tab.id);
  }, contentGuest);

  if (testTabIds.length === 0) return;
  await page.locator('.flex.sm\\:hidden button').first().click();
  for (const tabId of testTabIds) {
    const row = page.locator(`.fixed.inset-0.z-50 [data-tab-id="${tabId}"]`);
    if (await row.count() !== 1) throw new Error('Guest E2E tab cannot be uniquely located');
    const closeButton = row.getByTitle('Close');
    if (await closeButton.count() !== 1) throw new Error('Guest E2E tab close control is ambiguous');
    await closeButton.click();
    await page.waitForTimeout(500);
  }
  await page.getByRole('button', { name: 'Tutup daftar tab' }).click();
  await page.locator('.fixed.inset-0.z-50').waitFor({ state: 'detached' });
  await page.waitForTimeout(600);
  const remaining = await page.evaluate((content) => {
    const tabs = JSON.parse(localStorage.getItem('cloudpad_tabs_v1') || '[]');
    return Array.isArray(tabs) && tabs.some((tab) => tab.content === content);
  }, contentGuest);
  if (remaining) throw new Error('Guest E2E marker cleanup failed');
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

async function cleanupE2ETabsForCurrentAccount() {
  const testTabIds = await page.evaluate(() => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    if (!authKey) throw new Error('Could not locate the active Supabase session for test cleanup');

    const session = JSON.parse(localStorage.getItem(authKey) || '{}');
    const userId = session.user?.id;
    if (!userId) throw new Error('Could not resolve the signed-in user for test cleanup');

    const tabsKey = `cloudpad_tabs_v1:${encodeURIComponent(userId)}`;
    const tabs = JSON.parse(localStorage.getItem(tabsKey) || '[]');
    if (!Array.isArray(tabs)) throw new Error('Account tab storage is not an array');

    return tabs
      .filter((tab) =>
        typeof tab.content === 'string' &&
        /^CLOUDNOTE_E2E_.*_PRIVATE_CONTENT_[AB](?:\nCLOUDNOTE_E2E_.*_OFFLINE_PENDING)?$/.test(tab.content)
      )
      .map((tab) => tab.id)
      .filter((id) => typeof id === 'string');
  });

  if (testTabIds.length === 0) return [];

  await page.locator('.flex.sm\\:hidden button').first().click();
  for (const tabId of testTabIds) {
    const row = page.locator(
      `.fixed.inset-0.z-50 [data-tab-id="${tabId}"]`
    );
    if (await row.count() !== 1) {
      throw new Error(`Could not uniquely locate E2E tab ${tabId} for cleanup`);
    }
    const closeButton = row.getByTitle('Close');
    if (await closeButton.count() !== 1) {
      throw new Error(`E2E tab ${tabId} cannot be safely closed`);
    }
    await closeButton.click();
    await page.waitForTimeout(700);
  }

  await page.getByRole('button', { name: 'Tutup daftar tab' }).click();
  await page.locator('.fixed.inset-0.z-50').waitFor({ state: 'detached' });
  await page.waitForTimeout(1500);

  const remainingIds = await page.evaluate(() => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const userId = session.user?.id;
    if (!userId) return ['missing-session'];
    const tabs = JSON.parse(
      localStorage.getItem(`cloudpad_tabs_v1:${encodeURIComponent(userId)}`) || '[]'
    );
    return Array.isArray(tabs)
      ? tabs
          .filter((tab) =>
            typeof tab.content === 'string' &&
            /^CLOUDNOTE_E2E_.*_PRIVATE_CONTENT_[AB](?:\nCLOUDNOTE_E2E_.*_OFFLINE_PENDING)?$/.test(tab.content)
          )
          .map((tab) => tab.id)
      : ['invalid-tabs'];
  });
  if (remainingIds.length > 0) {
    throw new Error(`E2E tab cleanup incomplete; remaining test tabs: ${remainingIds.join(', ')}`);
  }
  return testTabIds;
}
async function cleanupE2ETrashForCurrentAccount(expectedTabIds = [], purgeStale = false) {
  const testTrashHandle = await page.waitForFunction((expectedIds) => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const userId = session.user?.id;
    if (!userId) throw new Error('Cannot scope E2E trash cleanup to the signed-in user');

    const scope = encodeURIComponent(userId);
    const trash = JSON.parse(localStorage.getItem('cloudpad_trash_v1:' + scope) || '[]');
    const pending = JSON.parse(localStorage.getItem('cloudpad_pending_deletes_v1:' + scope) || '[]');
    if (!Array.isArray(trash) || !Array.isArray(pending)) {
      throw new Error('Invalid account-scoped trash or pending-delete storage');
    }

    const isE2ENote = (tab) =>
      typeof tab.content === 'string' &&
      /^CLOUDNOTE_E2E_.*_PRIVATE_CONTENT_[AB](?:\nCLOUDNOTE_E2E_.*_OFFLINE_PENDING)?$/.test(tab.content);
    const ids = trash.filter(isE2ENote).map((tab) => tab.id);
    const expectedPresent = expectedIds.every((id) => ids.includes(id));
    const expectedSynced = expectedIds.every((id) => !pending.includes(id));
    const trashSynced = ids.every((id) => !pending.includes(id));
    return expectedPresent && expectedSynced && trashSynced ? ids : false;
  }, expectedTabIds, { timeout: 30000 });
  const testTrashIds = await testTrashHandle.jsonValue();
  await testTrashHandle.dispose();

  if (!Array.isArray(testTrashIds)) {
    throw new Error('E2E cleanup could not identify only synthetic test notes');
  }

  if (testTrashIds.length > 0) {
    const desktopTrashButton = page.locator('header button[title="Sampah"]');
    if (await desktopTrashButton.isVisible().catch(() => false)) {
      await desktopTrashButton.click();
    } else {
      // The compact mobile toolbar intentionally moves Trash into the More menu.
      const moreButton = page.locator('header button[title="Lainnya"]');
      await moreButton.waitFor({ state: 'visible' });
      await moreButton.click();
      const mobileTrashAction = page.locator('header').getByRole('button', { name: 'Sampah', exact: true });
      await mobileTrashAction.waitFor({ state: 'visible' });
      await mobileTrashAction.click();
    }
    await page.getByRole('heading', { name: /^Tempat Sampah/ }).waitFor({ state: 'visible' });

    for (const id of testTrashIds) {
      const item = page.getByTestId('trash-item-' + id);
      if (await item.count() !== 1) {
        throw new Error('E2E trash item ' + id + ' is not uniquely identifiable');
      }
      await item.getByRole('button', { name: 'Hapus Permanen', exact: true }).click();
      await item.getByRole('button', { name: 'Ya, Hapus', exact: true }).click();
    }

    await page.waitForFunction(({ ids }) => {
      const authKey = Object.keys(localStorage).find(
        (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
      );
      const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
      const userId = session.user?.id;
      if (!userId) return false;
      const scope = encodeURIComponent(userId);
      const trash = JSON.parse(localStorage.getItem('cloudpad_trash_v1:' + scope) || '[]');
      const hardDeletes = JSON.parse(
        localStorage.getItem('cloudpad_pending_hard_deletes_v1:' + scope) || '[]'
      );
      return Array.isArray(trash) && Array.isArray(hardDeletes) &&
        !trash.some((tab) => typeof tab.content === 'string' &&
          /^CLOUDNOTE_E2E_.*_PRIVATE_CONTENT_[AB](?:\nCLOUDNOTE_E2E_.*_OFFLINE_PENDING)?$/.test(tab.content)) &&
        ids.every((id) => !hardDeletes.includes(id));
    }, { ids: testTrashIds }, { timeout: 30000 });

    const modal = page.getByTestId('trash-modal');
    await modal.getByTestId('trash-modal-close').click();
    await modal.waitFor({ state: 'detached' });
  }

  const cloudRows = await page.evaluate(async ({ projectUrl, anonKey }) => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const accessToken = session.access_token;
    const userId = session.user?.id;
    if (!accessToken || !userId) throw new Error('Missing active session for E2E cloud cleanup verification');

    const url = new URL('/rest/v1/notes', projectUrl);
    url.searchParams.set('select', 'id,content,deleted_at');
    url.searchParams.set('user_id', 'eq.' + userId);
    url.searchParams.set('content', 'like.*CLOUDNOTE_E2E_*_PRIVATE_CONTENT_*');
    const headers = { apikey: anonKey, Authorization: 'Bearer ' + accessToken };
    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw new Error('E2E cloud cleanup query failed: HTTP ' + response.status + ' ' + await response.text());
    }
    return { rows: await response.json(), headers, url: url.toString() };
  }, { projectUrl: process.env.VITE_SUPABASE_URL, anonKey: process.env.VITE_SUPABASE_ANON_KEY });

  if (purgeStale && cloudRows.rows.length > 0) {
    // Only the reserved synthetic E2E content namespace is eligible for stale-run cleanup.
    const deleteUrl = new URL(cloudRows.url);
    deleteUrl.searchParams.delete('select');
    const deleteResponse = await page.evaluate(async ({ url, headers }) => {
      const response = await fetch(url, {
        method: 'DELETE',
        headers: { ...headers, Prefer: 'return=representation' },
      });
      if (!response.ok) {
        throw new Error('Stale E2E cloud cleanup failed: HTTP ' + response.status + ' ' + await response.text());
      }
      return await response.json();
    }, { url: deleteUrl.toString(), headers: cloudRows.headers });
    if (!Array.isArray(deleteResponse)) {
      throw new Error('Stale E2E cleanup did not return the deleted row list');
    }
  } else if (cloudRows.rows.length > 0) {
    throw new Error('E2E cleanup left ' + cloudRows.rows.length + ' synthetic cloud note(s)');
  }

  const remainingCloudRows = await page.evaluate(async ({ projectUrl, anonKey }) => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const accessToken = session.access_token;
    const userId = session.user?.id;
    if (!accessToken || !userId) throw new Error('Missing active session for final E2E cleanup verification');
    const url = new URL('/rest/v1/notes', projectUrl);
    url.searchParams.set('select', 'id,content,deleted_at');
    url.searchParams.set('user_id', 'eq.' + userId);
    url.searchParams.set('content', 'like.*CLOUDNOTE_E2E_*_PRIVATE_CONTENT_*');
    const response = await fetch(url, {
      headers: { apikey: anonKey, Authorization: 'Bearer ' + accessToken },
    });
    if (!response.ok) {
      throw new Error('Final E2E cloud cleanup verification failed: HTTP ' + response.status + ' ' + await response.text());
    }
    return await response.json();
  }, { projectUrl: process.env.VITE_SUPABASE_URL, anonKey: process.env.VITE_SUPABASE_ANON_KEY });

  if (remainingCloudRows.length > 0) {
    throw new Error('E2E cleanup left ' + remainingCloudRows.length + ' synthetic cloud note(s)');
  }
}

async function assertAbsent(content, accountLabel) {
  if ((await page.locator('.cm-content').innerText()).includes(content)) {
    throw new Error(`Cross-account data leak: ${accountLabel} can see the other account's note`);
  }
}

try {
  await page.goto(process.env.BASE_URL, { waitUntil: 'networkidle' });

  // Guest workspace must remain separate when an authenticated account signs in.
  await createTestNote(contentGuest);
  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await page.waitForTimeout(800);
  await assertAbsent(contentGuest, 'Account A');
  await cleanupE2ETrashForCurrentAccount(await cleanupE2ETabsForCurrentAccount(), true);
  await createTestNote(contentA);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(contentA)) {
    throw new Error('Account A test note did not survive reload');
  }

  // Seed only synthetic IDs into this test account's persisted delete queues.
  // Both queue types must prevent logout while offline, without touching real notes.
  const syntheticDeleteId = randomUUID();
  await page.evaluate((id) => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const userId = session.user?.id;
    if (!userId) throw new Error('Cannot scope synthetic delete queues to the signed-in user');
    for (const baseKey of ['cloudpad_pending_deletes_v1', 'cloudpad_pending_hard_deletes_v1']) {
      const key = `${baseKey}:${encodeURIComponent(userId)}`;
      const previous = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(previous)) throw new Error(`Invalid queue at ${baseKey}`);
      localStorage.setItem(key, JSON.stringify([...new Set([...previous, id])]));
    }
  }, syntheticDeleteId);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.context().setOffline(true);
  await page.locator('.cm-content[contenteditable="true"]').click();
  await page.keyboard.type(`\n${marker}_OFFLINE_PENDING`);
  await page.waitForTimeout(1200);
  await logoutFromAccountModal(process.env.ACCOUNT_A_EMAIL);
  await page.waitForTimeout(400);
  const stillAuthenticated = await page.evaluate(() =>
    Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token'))
  );
  if (!stillAuthenticated) throw new Error('Account modal bypassed the offline logout guard');
  if (!lastBrowserDialog) throw new Error('Offline logout did not explain why logout was blocked');
  if (!(await page.locator('.cm-content').innerText()).includes(`${marker}_OFFLINE_PENDING`)) {
    throw new Error('Pending offline edit disappeared when logout was blocked');
  }
  await page.context().setOffline(false);
  await page.waitForFunction((id) => {
    const authKey = Object.keys(localStorage).find(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    const session = JSON.parse(localStorage.getItem(authKey || '') || '{}');
    const userId = session.user?.id;
    if (!userId) return false;
    return ['cloudpad_pending_deletes_v1', 'cloudpad_pending_hard_deletes_v1'].every((baseKey) => {
      const values = JSON.parse(localStorage.getItem(`${baseKey}:${encodeURIComponent(userId)}`) || '[]');
      return Array.isArray(values) && !values.includes(id);
    });
  }, syntheticDeleteId, { timeout: 30000 });
  await logoutFromAccountModal(process.env.ACCOUNT_A_EMAIL);
  await page.locator('header button[title="Masuk"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(700);
  if (!(await page.locator('.cm-content').innerText()).includes(contentGuest)) {
    throw new Error('Guest workspace was not restored after account logout');
  }
  await cleanupGuestE2ETab();

  await login(process.env.ACCOUNT_B_EMAIL, process.env.ACCOUNT_B_PASSWORD);
  await page.waitForTimeout(1200);
  await assertAbsent(contentA, 'Account B');
  await cleanupE2ETrashForCurrentAccount(await cleanupE2ETabsForCurrentAccount(), true);
  await createTestNote(contentB);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  if (!(await page.locator('.cm-content').innerText()).includes(contentB)) {
    throw new Error('Account B test note did not survive reload');
  }

  await cleanupE2ETrashForCurrentAccount(await cleanupE2ETabsForCurrentAccount());
  await logoutSafely();
  await login(process.env.ACCOUNT_A_EMAIL, process.env.ACCOUNT_A_PASSWORD);
  await page.waitForTimeout(1200);
  await assertAbsent(contentB, 'Account A');
  if (!(await page.locator('.cm-content').innerText()).includes(`${marker}_OFFLINE_PENDING`)) {
    throw new Error('Offline edit was not persisted to Account A cloud workspace after reconnect');
  }
  await cleanupE2ETrashForCurrentAccount(await cleanupE2ETabsForCurrentAccount());

  console.log('PASS: guest/account isolation, account A/B isolation, reload persistence, offline logout guard, delete-queue preservation, and test-tab cleanup.');
} finally {
  await browser.close();
}
