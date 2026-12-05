import { expect, test } from '@playwright/test';

// Click coverage: every interactive element on the page is clicked and
// its effect verified, on desktop and mobile viewports alike. The
// problem harness mirrors e2e.spec.js: any page error, console error,
// failed request, or local 4xx/5xx response fails the test.

test.beforeEach(async ({ page }, testInfo) => {
  const problems = [];
  testInfo.problems = problems;
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText || '';
    if (reason === 'net::ERR_ABORTED') return;
    // External popups are closed mid-flight by the tests themselves.
    if (!request.url().startsWith(testInfo.project.use.baseURL)) return;
    problems.push(`${reason} ${request.url()}`);
  });
  page.on('response', (response) => {
    if (!response.url().startsWith(testInfo.project.use.baseURL)) return;
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
});

test.afterEach(async ({ page }, testInfo) => {
  const problems = testInfo.problems || [];
  expect(problems, problems.join('\n')).toEqual([]);
  const widths = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(widths.scrollWidth, 'sideways scroll').toBeLessThanOrEqual(widths.clientWidth);
});

// Anchor jumps animate (scroll-behavior: smooth); wait for the target
// heading to come to rest before measuring where it landed.
async function settledHeading(page, id) {
  let box;
  await expect.poll(async () => {
    const first = await page.locator(`#${id} h2`).first().boundingBox();
    await page.waitForTimeout(60);
    box = await page.locator(`#${id} h2`).first().boundingBox();
    return !!first && !!box && Math.abs(first.y - box.y) < 0.5;
  }, { timeout: 5000 }).toBe(true);
  return box;
}

async function clickExpectPopup(page, link, url) {
  await expect(link).toHaveAttribute('href', url);
  const popupPromise = page.waitForEvent('popup');
  await link.click();
  const popup = await popupPromise;
  await popup.waitForURL((opened) => opened.href.startsWith(url), { waitUntil: 'commit', timeout: 20000 });
  await popup.close();
}

test('clicks: skip link, brand, and every nav anchor', async ({ page }) => {
  const mobile = page.viewportSize().width <= 760;

  // Skip link: tab to it (that is what makes it visible), then click it.
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await skip.click();
  await expect(page).toHaveURL(/#top$/);

  // Brand returns to the top as well.
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.getByRole('link', { name: 'NV Neel Vadlamudi' }).click();
  await expect(page).toHaveURL(/#top$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(600);

  const headerBox = await page.locator('.site-header').boundingBox();
  const navCases = [
    ['Evidence', 'evidence'],
    ...(mobile ? [] : [['Fit', 'fit'], ['Projects', 'projects']]),
    ['Contact', 'contact'],
  ];
  for (const [name, id] of navCases) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    const headingBox = await settledHeading(page, id);
    expect(headingBox.y).toBeGreaterThanOrEqual(headerBox.height - 1);
    expect(headingBox.y).toBeLessThan(page.viewportSize().height);
  }
  if (mobile) {
    // The links the design hides at this width must really be hidden.
    await expect(page.getByRole('link', { name: 'Fit', exact: true })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Projects', exact: true })).toBeHidden();
  }
});

test('clicks: hero actions', async ({ page }) => {
  // Email is a mailto: clicking must not navigate away or error.
  const email = page.getByRole('link', { name: 'Email', exact: true });
  await expect(email).toHaveAttribute('href', 'mailto:v.n.v.bharath@gmail.com');
  await email.click();
  await expect(page).toHaveURL(/\/$/);

  // Resume: the href is the embedded PDF and the link carries a download
  // attribute — without it Chrome silently blocks top-level navigation
  // to a data: URL and the click does nothing. Clicking must download
  // the PDF under the resume's filename and leave the page in place.
  const resume = page.getByRole('link', { name: 'Resume (PDF) (opens in a new tab)' });
  const href = await resume.getAttribute('href');
  expect(href).toMatch(/^data:application\/octet-stream;base64,JVBERi/);
  await expect(resume).toHaveAttribute('download', 'Neel_Vadlamudi_Resume.pdf');
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
  await resume.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Neel_Vadlamudi_Resume.pdf');
  expect(download.url().startsWith('data:application/octet-stream;base64,JVBERi')).toBe(true);
  await download.cancel();
  await expect(page).toHaveURL(/\/$/);

  await clickExpectPopup(page, page.getByRole('link', { name: 'LinkedIn (opens in a new tab)' }).first(), 'https://www.linkedin.com/in/neel109');
  await clickExpectPopup(page, page.getByRole('link', { name: 'GitHub (opens in a new tab)' }).first(), 'https://github.com/NeelVadlamudi');
});

const LENSES = [
  { key: 'ml', button: 'Data Scientist / ML Engineer 01', title: 'Machine learning with the evaluation built in, not bolted on.', muted: [] },
  { key: 'de', button: 'Data Engineer / Analytics Engineer 02', title: 'Data engineering across messy sources, scale, and runtime pressure.', muted: ['Customer Default Risk Classifier'] },
  { key: 'decision', button: 'Analytics & BI 03', title: 'Analytics that names the caveat before the chart.', muted: ['CDC Outbreak Agent'] },
  { key: 'risk', button: 'Risk & Financial Analytics 04', title: 'Risk and financial analytics with regulatory instincts.', muted: ['Lantern', 'CDC Outbreak Agent', 'Demand Pulse'] },
  { key: 'public', button: 'Healthcare & Public Sector 05', title: 'Healthcare and public-sector data work, under the rules those sectors run on.', muted: ['Demand Pulse', 'Customer Default Risk Classifier'] },
  { key: 'pm', button: 'Program & Project Delivery 06', title: 'Delivery signal: promoted mid-engagement, shipped to production, vendors and all.', muted: ['Lantern', 'CDC Outbreak Agent', 'Demand Pulse', 'Customer Default Risk Classifier'] },
  { key: 'all', button: 'All signals 00', title: 'ML models and data pipelines — tested before anyone relies on them.', muted: [] },
];
const PROJECT_NAMES = ['Lantern', 'CDC Outbreak Agent', 'Demand Pulse', 'Customer Default Risk Classifier'];

test('clicks: every lens button, in sequence', async ({ page }) => {
  const panelTitle = page.locator('#lensPanel h3');
  for (const lens of LENSES) {
    const button = page.getByRole('button', { name: lens.button });
    await button.click();
    await expect(button).toHaveClass(/active/);
    await expect(panelTitle).toHaveText(lens.title);
    for (const name of PROJECT_NAMES) {
      const card = page.locator('.project', { has: page.getByRole('heading', { name, exact: true }) });
      if (lens.muted.includes(name)) await expect(card).toHaveClass(/is-muted/);
      else await expect(card).not.toHaveClass(/is-muted/);
    }
  }
});

test('clicks: every project toggle expands and collapses', async ({ page }) => {
  const cards = page.locator('.project');
  await expect(cards).toHaveCount(4);
  for (let i = 0; i < 4; i += 1) {
    const card = cards.nth(i);
    const toggle = card.locator('.project-toggle');
    const extra = card.locator('.project-extra');
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(extra).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveText('Less context');
    await expect(card).toHaveClass(/expanded/);
    await expect(extra).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveText('More context');
    await expect(card).not.toHaveClass(/expanded/);
    await expect(extra).toBeHidden();
  }
});

test('clicks: classifier has no live or repository links', async ({ page }) => {
  const card = page.locator('.project', { has: page.getByRole('heading', { name: 'Customer Default Risk Classifier', exact: true }) });
  await expect(card.getByRole('link')).toHaveCount(0);
  await expect(card.locator('a')).toHaveCount(0);
});

test('clicks: every project live and repository link', async ({ page }) => {
  const cases = [
    ['Open live Lantern (opens in a new tab)', 'https://neelvadlamudi.github.io/lantern/'],
    ['Repository for Lantern (opens in a new tab)', 'https://github.com/NeelVadlamudi/lantern'],
    ['Open live CDC Outbreak Agent (opens in a new tab)', 'https://neelvadlamudi.github.io/cdc-outbreak-dashboard/'],
    ['Repository for CDC Outbreak Agent (opens in a new tab)', 'https://github.com/NeelVadlamudi/cdc-outbreak-dashboard'],
    ['Open live Demand Pulse (opens in a new tab)', 'https://neelvadlamudi.github.io/demand-pulse/'],
    ['Repository for Demand Pulse (opens in a new tab)', 'https://github.com/NeelVadlamudi/demand-pulse'],
  ];
  for (const [name, url] of cases) {
    await clickExpectPopup(page, page.getByRole('link', { name }), url);
  }
});

test('clicks: contact actions and footer', async ({ page }) => {
  const emailNeel = page.getByRole('link', { name: 'Email Neel' });
  await expect(emailNeel).toHaveAttribute('href', 'mailto:v.n.v.bharath@gmail.com');
  await emailNeel.scrollIntoViewIfNeeded();
  await emailNeel.click();
  await expect(page).toHaveURL(/\/(#contact)?$/);

  await clickExpectPopup(page, page.getByRole('link', { name: 'LinkedIn (opens in a new tab)' }).last(), 'https://www.linkedin.com/in/neel109');
  await clickExpectPopup(page, page.getByRole('link', { name: 'GitHub (opens in a new tab)' }).last(), 'https://github.com/NeelVadlamudi');
  await clickExpectPopup(page, page.getByRole('link', { name: 'Hugging Face (opens in a new tab)' }), 'https://huggingface.co/NeelVadlamudi1');

  // The footer carries no links at all — assert that rather than
  // assuming there is nothing to click.
  await expect(page.locator('.footer a')).toHaveCount(0);
});

test('clicks: keyboard tab walk with Enter activation', async ({ page }) => {
  // Walk the tab order until the ML lens button, checking focus really
  // lands on each stop and shows a visible outline, then activate it
  // with Enter.
  const stops = [];
  let focusedName = '';
  for (let i = 0; i < 20 && focusedName !== 'Data Scientist / ML Engineer 01'; i += 1) {
    await page.keyboard.press('Tab');
    focusedName = await page.evaluate(() => {
      const el = document.activeElement;
      const style = getComputedStyle(el);
      return {
        name: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' '),
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
      };
    }).then((info) => {
      stops.push(info);
      return info.name;
    });
    expect(stops[stops.length - 1].outlineStyle, `focus outline at ${focusedName}`).toBe('solid');
    expect(stops[stops.length - 1].outlineWidth, `focus outline width at ${focusedName}`).toBe('2px');
  }
  expect(focusedName).toBe('Data Scientist / ML Engineer 01');
  const panelTitle = page.locator('#lensPanel h3');
  const before = await panelTitle.textContent();
  await page.keyboard.press('Enter');
  await expect(panelTitle).not.toHaveText(before);
  await expect(page.getByRole('button', { name: 'Data Scientist / ML Engineer 01' })).toHaveClass(/active/);

  // Continue the walk to the first project toggle and activate it with
  // Enter as well.
  focusedName = '';
  for (let i = 0; i < 12 && focusedName !== 'More context'; i += 1) {
    await page.keyboard.press('Tab');
    focusedName = await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim());
  }
  expect(focusedName).toBe('More context');
  const firstCard = page.locator('.project').first();
  const toggle = firstCard.locator('.project-toggle');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(firstCard).toHaveClass(/expanded/);
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
