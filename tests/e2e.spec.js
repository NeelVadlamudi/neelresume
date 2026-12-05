import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { extractNumbers } from './numbers.mjs';

const allow = JSON.parse(readFileSync(new URL('./allowlist.json', import.meta.url), 'utf8'));

const liveSites = [
  ['Open live Lantern (opens in a new tab)', 'https://neelvadlamudi.github.io/lantern/'],
  ['Open live CDC Outbreak Agent (opens in a new tab)', 'https://neelvadlamudi.github.io/cdc-outbreak-dashboard/'],
  ['Open live Demand Pulse (opens in a new tab)', 'https://neelvadlamudi.github.io/demand-pulse/'],
];

const repositories = [
  ['Repository for Lantern (opens in a new tab)', 'https://github.com/NeelVadlamudi/lantern'],
  ['Repository for CDC Outbreak Agent (opens in a new tab)', 'https://github.com/NeelVadlamudi/cdc-outbreak-dashboard'],
  ['Repository for Demand Pulse (opens in a new tab)', 'https://github.com/NeelVadlamudi/demand-pulse'],
];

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
    problems.push(`${reason} ${request.url()}`);
  });
  page.on('response', (response) => {
    if (!response.url().startsWith(testInfo.project.use.baseURL)) return;
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
});

test.afterEach(async ({}, testInfo) => {
  const problems = testInfo.problems || [];
  expect(problems, problems.join('\n')).toEqual([]);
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

test('nav links scroll to the right section', async ({ page }) => {
  const mobile = page.viewportSize().width <= 760;
  const cases = [
    ['Evidence', 'evidence'],
    ...(mobile ? [] : [['Fit', 'fit'], ['Projects', 'projects']]),
    ['Contact', 'contact'],
  ];
  const headerBox = await page.locator('.site-header').boundingBox();
  for (const [name, id] of cases) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    const headingBox = await settledHeading(page, id);
    expect(headingBox.y).toBeGreaterThanOrEqual(headerBox.height - 1);
    expect(headingBox.y).toBeLessThan(page.viewportSize().height);
  }
});

test('project links open the live sites and repositories', async ({ page }) => {
  const cases = [...liveSites, ...repositories];
  for (const [name, url] of cases) {
    const link = page.getByRole('link', { name }).first();
    await expect(link).toHaveAttribute('href', url);
    const popupPromise = page.waitForEvent('popup');
    await link.click();
    const popup = await popupPromise;
    await popup.waitForURL((opened) => opened.href.startsWith(url), { waitUntil: 'commit', timeout: 20000 });
    await popup.close();
  }
});

test('live project sites return 200', async ({ request }) => {
  for (const [, url] of liveSites) {
    const response = await request.get(url, { timeout: 30000 });
    expect(response.status(), url).toBe(200);
  }
});

test('hero visual shows the Lantern board screenshot', async ({ page }) => {
  const img = page.locator('.hero-visual img');
  await expect(img).toHaveAttribute('alt', 'Screenshot of the live Lantern board');
  await expect(img).toHaveAttribute('src', /lantern\.webp/);
  const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0);
  expect(loaded).toBe(true);
});

test('lens buttons refocus the proof and mute off-lane projects', async ({ page }) => {
  const panelTitle = page.locator('#lensPanel h3');
  const before = await panelTitle.textContent();
  await page.getByRole('button', { name: /Data Scientist \/ ML Engineer/ }).click();
  await expect(panelTitle).not.toHaveText(before);
  await expect(page.getByRole('button', { name: /Data Scientist \/ ML Engineer/ })).toHaveClass(/active/);
  // Demand Pulse is not in the ml lane list... it is; Lantern is not muted
  // for ml either. Use the de lens: the classifier (ml/risk/decision) mutes.
  await page.getByRole('button', { name: /Data Engineer \/ Analytics Engineer/ }).click();
  const classifier = page.locator('.project', { hasText: 'Customer Default Risk Classifier' });
  await expect(classifier).toHaveClass(/is-muted/);
  const lantern = page.locator('.project', { hasText: 'Lantern' }).first();
  await expect(lantern).not.toHaveClass(/is-muted/);
  await page.getByRole('button', { name: /All signals/ }).click();
  await expect(classifier).not.toHaveClass(/is-muted/);
  await expect(panelTitle).toHaveText(before);
});

test('project toggle expands and collapses the extra context', async ({ page }) => {
  const card = page.locator('.project').first();
  // Locate by class, not by name: the button's accessible name changes
  // to 'Less context' once expanded, which would orphan a name locator.
  const toggle = card.locator('.project-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveText('Less context');
  await expect(card).toHaveClass(/expanded/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(card).not.toHaveClass(/expanded/);
});

test('hover and focus states are visible', async ({ page }) => {
  const nav = page.getByRole('link', { name: 'Evidence', exact: true });
  const before = await nav.evaluate((element) => getComputedStyle(element).color);
  await nav.hover();
  await expect.poll(() => nav.evaluate((element) => getComputedStyle(element).color)).not.toBe(before);

  const button = page.getByRole('link', { name: 'Email', exact: true });
  const fill = await button.evaluate((element) => getComputedStyle(element).backgroundColor);
  await button.hover();
  await expect.poll(() => button.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(fill);

  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  const outline = await skip.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.outlineWidth, style: style.outlineStyle };
  });
  expect(outline.width).toBe('2px');
  expect(outline.style).toBe('solid');
});

test('keyboard tab order follows the page', async ({ page }) => {
  // At <=760px the design hides the Fit and Projects nav links, so they
  // are not in the tab order there.
  const mobile = page.viewportSize().width <= 760;
  const expected = [
    'Skip to content',
    'NV Neel Vadlamudi',
    'Evidence',
    ...(mobile ? [] : ['Fit', 'Projects']),
    'Contact',
    'Email',
    'Resume (PDF) (opens in a new tab)',
    'LinkedIn (opens in a new tab)',
    'GitHub (opens in a new tab)',
    'All signals 00',
    'Data Scientist / ML Engineer 01',
    'Data Engineer / Analytics Engineer 02',
    'Analytics & BI 03',
    'Risk & Financial Analytics 04',
    'Healthcare & Public Sector 05',
    'Program & Project Delivery 06',
    'More context',
    'Open live Lantern (opens in a new tab)',
    'Repository for Lantern (opens in a new tab)',
    'More context',
    'Open live CDC Outbreak Agent (opens in a new tab)',
    'Repository for CDC Outbreak Agent (opens in a new tab)',
    'More context',
    'Open live Demand Pulse (opens in a new tab)',
    'Repository for Demand Pulse (opens in a new tab)',
    'More context',
    'Email Neel',
    'LinkedIn (opens in a new tab)',
    'GitHub (opens in a new tab)',
    'Hugging Face (opens in a new tab)',
  ];

  for (const name of expected) {
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveAccessibleName(name);
  }
});

test('the page does not scroll sideways', async ({ page }) => {
  const widths = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(widths.scrollWidth).toBeLessThanOrEqual(widths.clientWidth);
});

test('contact links are the published addresses', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'Email', exact: true })).toHaveAttribute('href', 'mailto:v.n.v.bharath@gmail.com');
  await expect(page.getByRole('link', { name: 'Email Neel' })).toHaveAttribute('href', 'mailto:v.n.v.bharath@gmail.com');
  await expect(page.getByRole('link', { name: 'LinkedIn (opens in a new tab)' }).last()).toHaveAttribute('href', 'https://www.linkedin.com/in/neel109');
  await expect(page.getByRole('link', { name: 'GitHub (opens in a new tab)' }).last()).toHaveAttribute('href', 'https://github.com/NeelVadlamudi');
  await expect(page.getByRole('link', { name: 'Hugging Face (opens in a new tab)' })).toHaveAttribute('href', 'https://huggingface.co/NeelVadlamudi1');
  await expect(page.getByRole('link', { name: 'Resume (PDF) (opens in a new tab)' })).toHaveAttribute('href', /^data:application\/octet-stream;base64,JVBERi/);
});

test('every visible number is on the allowlist, and banned figures are absent', async ({ page }) => {
  // The metrics count up when scrolled into view; wait for the animation
  // to settle so the figures read are the final ones.
  await page.locator('.metrics').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.metric strong').last().textContent()).toBe('0.981');
  const text = await page.evaluate(() => {
    const parts = [document.body.innerText];
    document.querySelectorAll('[alt], [aria-label], [title]').forEach((element) => {
      parts.push(element.getAttribute('alt') || '');
      parts.push(element.getAttribute('aria-label') || '');
      parts.push(element.getAttribute('title') || '');
    });
    return parts.join('\n');
  });
  const allowed = new Set(allow.allowed.map((item) => item.value));
  const unknown = [...new Set(extractNumbers(text).filter((value) => !allowed.has(value)))];
  expect(unknown).toEqual([]);

  const html = await page.content();
  for (const banned of allow.banned) {
    expect(html, banned.label).not.toMatch(new RegExp(banned.pattern, 'i'));
  }
});

test('reduced motion removes transitions', async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    reducedMotion: 'reduce',
    viewport: testInfo.project.use.viewport,
  });
  const page = await context.newPage();
  await page.goto('/');
  const motion = await page.locator('.hero .button.primary').evaluate((element) => {
    const style = getComputedStyle(element);
    const root = getComputedStyle(document.documentElement);
    return {
      duration: style.transitionDuration,
      scroll: root.scrollBehavior,
    };
  });
  expect(motion.scroll).toBe('auto');
  const durations = motion.duration.split(',').map((part) => part.trim());
  expect(durations.every((part) => {
    const value = Number.parseFloat(part);
    if (part.endsWith('ms')) return value <= 1;
    if (part.endsWith('s')) return value <= 0.001;
    return false;
  })).toBe(true);
  await context.close();
});

test('nothing on the first screen stays hidden without scrolling', async ({ page }) => {
  await page.waitForTimeout(1200);
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.reveal')]
    .filter((element) => {
      const box = element.getBoundingClientRect();
      return box.top < window.innerHeight && box.bottom > 0 && Number.parseFloat(getComputedStyle(element).opacity) < 0.99;
    })
    .map((element) => element.id || element.className));
  expect(hidden).toEqual([]);
});
