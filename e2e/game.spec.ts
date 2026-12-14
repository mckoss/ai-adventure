import { expect, test, type Page } from '@playwright/test';

const commandInput = (page: Page) => page.getByRole('textbox', { name: 'Your command', exact: true });
const log = (page: Page) => page.getByRole('log', { name: 'Adventure transcript' });
async function command(page: Page, text: string) {
  await commandInput(page).fill(text);
  await page.getByRole('button', { name: 'Submit command' }).click();
  await expect(commandInput(page)).toHaveValue('');
}
async function begin(page: Page) {
  await page.goto('./');
  await page.getByRole('checkbox', { name: 'Debug mode' }).check();
}

test('play the opening, use inventory, and recall previous commands', async ({ page }) => {
  await begin(page);
  await expect(log(page)).toContainText('ROAD');
  await commandInput(page).fill('east');
  await commandInput(page).press('Enter');
  await expect(commandInput(page)).toHaveValue('');
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await expect(log(page)).toContainText('BUILDING');
  await command(page, 'take lamp');
  await command(page, 'inventory');
  await expect(log(page).locator('.entry').last()).toContainText('BRASS LANTERN');
  await expect(log(page).locator('.inventory img')).toHaveAttribute('src', '/ai-adventure/items/2.webp');
  await commandInput(page).press('ArrowUp');
  await expect(commandInput(page)).toHaveValue('inventory');
  await commandInput(page).press('ArrowUp');
  await expect(commandInput(page)).toHaveValue('take lamp');
  await commandInput(page).press('ArrowDown');
  await expect(commandInput(page)).toHaveValue('inventory');
  await commandInput(page).press('ArrowDown');
  await expect(commandInput(page)).toHaveValue('');
});

test('automatically resumes a game after reload and restores a separate checkpoint', async ({ page }) => {
  await begin(page);
  await command(page, 'east');
  await command(page, 'take lamp');
  await page.getByRole('button', { name: 'Save checkpoint', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Checkpoint saved');
  await command(page, 'west');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('resumed');
  await expect(page.locator('.statusbar')).toContainText('Location 1');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Checkpoint restored');
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await command(page, 'inventory');
  await expect(log(page).locator('.entry').last()).toContainText('BRASS LANTERN');
});

test('rejects an invalid import without changing the current expedition', async ({ page }) => {
  await begin(page);
  await command(page, 'east');
  const before = await page.locator('.statusbar').textContent();
  await page.getByLabel('Import saved game', { exact: true }).setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"ai-adventure","version":1,"state":{"location":999},"entries":[]}'),
  });
  await expect(page.getByRole('status')).toContainText('not a valid Adventure save');
  await expect(page.locator('.statusbar')).toHaveText(before!);
  await command(page, 'look');
  await expect(log(page)).toContainText('BUILDING');
});

test('exports and imports a portable save', async ({ page }) => {
  await begin(page);
  await command(page, 'east');
  await command(page, 'take lamp');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export save', exact: true }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  await page.getByRole('button', { name: 'New adventure', exact: true }).click();
  await page.getByRole('button', { name: 'Begin new adventure', exact: true }).click();
  await expect(page.locator('.statusbar')).toContainText('Location 1');
  await page.getByLabel('Import saved game', { exact: true }).setInputFiles(path!);
  await expect(page.getByRole('status')).toContainText('Save imported');
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await command(page, 'inventory');
  await expect(log(page).locator('.entry').last()).toContainText('BRASS LANTERN');
});

test('installed service worker supports offline reload and continued play', async ({ page, context }) => {
  await begin(page);
  await command(page, 'east');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline exploration', { exact: true })).toBeVisible();
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await page.locator('.scene [data-item="2"] img').evaluate((img: HTMLImageElement) => img.decode());
  await command(page, 'take lamp');
  await command(page, 'inventory');
  await expect(log(page).locator('.entry').last()).toContainText('BRASS LANTERN');
  await command(page, 'xyzzy');
  await expect(page.locator('.scene')).toBeVisible();
  await expect(page.locator('.scene .composition')).toHaveCSS('filter', 'brightness(0.05)');
  await command(page, 'on');
  await expect(page.locator('.scene .landscape')).toHaveAttribute('src', '/ai-adventure/rooms/11.webp');
  await page.locator('.scene .landscape').evaluate((img: HTMLImageElement) => img.decode());
  const assets = await page.evaluate(async () => {
    const urls = (await Promise.all((await caches.keys()).map(async key =>
      (await (await caches.open(key)).keys()).map(req => new URL(req.url).pathname)
    ))).flat();
    return urls.filter(url => url.endsWith('.webp'));
  });
  for (let room = 1; room <= 140; room++) {
    expect(assets).toContain('/ai-adventure/rooms/' + room + '.webp');
  }
  for (const view of ['8-open', '9-open', '17-span', '27-span', '94-open', '117-broken', '122-broken']) {
    expect(assets).toContain('/ai-adventure/rooms/' + view + '.webp');
  }
  expect(assets.filter(url => url.includes('/items/'))).toHaveLength(42);
    expect(assets).toContain('/ai-adventure/items/dwarf-knife.webp');
  await context.setOffline(false);
});

test('mobile layout keeps the command form within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await begin(page);
  await expect(commandInput(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit command' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Field guide' }).click();
  await expect(page.getByRole('heading', { name: 'Your words are your tools.' })).toBeVisible();
  await command(page, 'east');
  await expect(log(page)).toContainText('BUILDING');
});


test('debug mode reveals room IDs and persists across navigation and reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.statusbar')).not.toContainText('Location');
  const debug = page.getByRole('checkbox', { name: 'Debug mode' });
  await debug.check();
  await expect(page.locator('.statusbar')).toContainText('Location 1');
  await command(page, 'east');
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await page.reload();
  await expect(debug).toBeChecked();
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await debug.uncheck();
  await expect(page.locator('.statusbar')).not.toContainText('Location');
});


test('finished-game status includes the final completion bonus', async ({ page }) => {
  // A synthetic winning save isolates the UI score rendering; the complete
  // command-by-command 350-point expedition is tested in walkthrough.test.ts.
  await page.goto('./');
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('ai-adventure-session-v1')!));
  const state = save.state;
  delete state.pending;
  for (let id = 50; id <= 64; id++) {
    state.place[id] = 3;
    state.prop[id] = 0;
  }
  state.place[16] = 108;
  state.location = 115;
  state.dwarfStage = 2;
  state.closing = true;
  state.closed = true;
  state.ended = true;
  state.bonus = 133;
  state.tally = 0;
  state.hinted = state.hinted.map(() => false);
  await page.getByLabel('Import saved game', { exact: true }).setInputFiles({
    name: 'finished-adventure.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'ai-adventure', version: 1, state, entries: [] })),
  });
  await expect(page.getByRole('status')).toContainText('Save imported');
  await expect(page.locator('.statusbar')).toContainText('Score 350 / 350');
  await expect(commandInput(page)).toBeDisabled();
});

test('room art follows travel, restore, light and deeper cave rooms', async ({ page }) => {
  await begin(page);
  const image = page.locator('.scene .landscape');
  async function room(id: number) {
    await expect(image).toHaveAttribute('src', '/ai-adventure/rooms/' + id + '.webp');
    await image.evaluate((img: HTMLImageElement) => img.decode());
  }
  await room(1);
  await expect(page.locator('.scene .room-title')).toHaveText('End of Road');
  await command(page, 'east');
  await room(3);
  await command(page, 'take lamp');
  await page.getByRole('button', { name: 'Save checkpoint' }).click();
  await command(page, 'xyzzy');
  await room(11);
  await expect(page.locator('.scene .composition')).toHaveCSS('filter', 'brightness(0.05)');
  await command(page, 'on');
  await room(11);
  await command(page, 'east');
  await room(10);
  await command(page, 'west');
  await room(11);
  await command(page, 'west');
  await room(12);
  await command(page, 'west');
  await room(13);
  await expect(page.locator('.scene .room-title')).toHaveText('Bird Chamber');
  await expect(page.locator('.scene [data-item="8"]')).toBeVisible();
  await page.getByRole('button', {name: 'Restore', exact: true}).click();
  await room(3);
});

test('room and enlarged art track inventory, drops, consumption and saves', async ({ page }) => {
  await begin(page);
  await command(page, 'east');
  const scene = page.locator('.scene');
  const keys = scene.locator('[data-item="1"]');
  await expect(scene.locator('.prop')).toHaveCount(4);
  await scene.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await page.getByRole('button', { name: 'Save checkpoint' }).click();
  await command(page, 'take keys');
  await expect(keys).toHaveCount(0);
  await command(page, 'eat food');
  await expect(scene.locator('[data-item="19"]')).toHaveCount(0);
  await scene.click();
  await expect(page.getByRole('dialog').locator('.prop')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await command(page, 'west');
  await expect(scene.locator('.prop')).toHaveCount(0);
  await command(page, 'drop keys');
  await expect(keys).toBeVisible();
  await page.reload();
  await expect(keys).toBeVisible();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(scene.locator('.prop')).toHaveCount(4);
});

test('cave props disappear when collected and the dropped lit lamp illuminates the room', async ({ page }) => {
  await begin(page);
  for (const text of ['east', 'take lamp', 'xyzzy', 'on']) await command(page, text);
  const scene = page.locator('.scene');
  await expect(scene.locator('[data-item="5"]')).toBeVisible();
  await command(page, 'take rod');
  await expect(scene.locator('.prop')).toHaveCount(0);
  await command(page, 'drop lamp');
  await expect(scene.locator('.lit')).toBeVisible();
  await command(page, 'take lamp');
  await command(page, 'east');
  await expect(scene.locator('[data-item="4"]')).toBeVisible();
  await command(page, 'take cage');
  await expect(scene.locator('.prop')).toHaveCount(0);
});

test('maze titles follow debug mode in both image sizes', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const key = 'ai-adventure-session-v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.state.location = 42;
    save.state.place[2] = -1;
    save.state.prop[2] = 1;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  const title = page.locator('.scene .room-title');
  await expect(title).toHaveText('Twisty Passages');
  await page.locator('.scene').click();
  await expect(page.getByRole('dialog').locator('.room-title')).toHaveText('Twisty Passages');
  await page.keyboard.press('Escape');
  const debug = page.getByRole('checkbox', { name: 'Debug mode' });
  await debug.check();
  await expect(title).toHaveText('Twisty Maze I');
  await expect(page.locator('.statusbar')).toContainText('Location 42');
  await debug.uncheck();
  await expect(title).toHaveText('Twisty Passages');
  await expect(page.locator('.statusbar')).not.toContainText('Location');
});

test('compass highlights bearings, submits one turn, and clears a typed draft without focusing the keyboard', async ({ page }) => {
  await page.goto('./');
  const compass = page.getByRole('navigation', { name: 'Movement compass' });
  await expect(compass.getByRole('button', { name: 'Move east', exact: true })).toBeEnabled();
  await page.getByRole('checkbox', { name: 'Debug mode' }).check();
  await expect(compass.getByRole('button', { name: 'Move east', exact: true })).toBeEnabled();
  await expect(compass.getByRole('button', { name: 'Move northeast', exact: true })).toBeDisabled();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.turns);
  await commandInput(page).fill('take');
  await compass.getByRole('button', { name: 'Move east', exact: true }).click();
  await expect(page.locator('.statusbar')).toContainText('Location 3');
  await expect(commandInput(page)).toHaveValue('');
  await expect(page.getByRole('status')).toContainText('Sent: EAST');
  await expect(commandInput(page)).not.toBeFocused();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.turns);
  expect(after).toBe(before + 1);
  await expect(compass.getByRole('button', { name: 'Move up', exact: true })).toHaveCount(0);
  await expect(compass.getByRole('button', { name: 'Move west', exact: true })).toBeEnabled();
});

test('mobile vertical arrows use normal locked-grate rules and expose keyboard-sized targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await begin(page);
  await command(page, 'depression');
  const compass = page.getByRole('navigation', { name: 'Movement compass' });
  const compact = await compass.boundingBox();
  expect(compact!.width).toBeLessThan(190);
  await compass.getByRole('button', { name: 'Expand compass' }).click();
  expect((await compass.getByRole('button', { name: 'Move south', exact: true }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await compass.getByRole('button', { name: 'Collapse compass' }).click();
  const down = page.getByRole('button', { name: 'Move down', exact: true });
  await down.click();
  await expect(page.locator('.statusbar')).toContainText('Location 8');
  await expect(log(page)).toContainText('GRATE');
  await expect(commandInput(page)).not.toBeFocused();
  const bounds = await down.boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/adventure-compact-compass-mobile.png', fullPage: true });
  await page.evaluate(() => {
    const key = 'ai-adventure-session-v1'; const save = JSON.parse(localStorage.getItem(key)!);
    save.state.location = 11; localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator('.scene')).toBeVisible();
  await expect(page.locator('.scene .composition')).toHaveCSS('filter', 'brightness(0.05)');
  await expect(page.getByRole('navigation', { name: 'Movement compass' })).toBeVisible();
});

test('tap objects to take them without opening zoom or focusing input; inventory survives restore', async ({ page }) => {
  await begin(page);
  await command(page, 'east');
  const inventory = page.getByRole('region', { name: 'Current inventory' });
  await expect(inventory).toContainText('Empty');
  await commandInput(page).fill('west');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.turns);
  await page.getByRole('button', { name: 'Take BRASS LANTERN', exact: true }).click();
  await expect(commandInput(page)).toHaveValue('');
  await expect(commandInput(page)).not.toBeFocused();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(inventory.getByRole('img', { name: 'BRASS LANTERN' })).toBeVisible();
  await expect(page.locator('.scene [data-item="2"]')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.turns)).toBe(before + 1);
  await command(page, 'on');
  await expect(inventory.getByRole('img', { name: 'BRASS LANTERN' })).toHaveAttribute('src', '/ai-adventure/items/lit.webp');
  await page.getByRole('button', { name: 'Save checkpoint' }).click();
  await page.getByRole('button', { name: 'Enlarge room illustration' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Take SET OF KEYS' }).click();
  await expect(inventory.getByRole('img', { name: 'SET OF KEYS' })).toBeAttached();
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(inventory.getByRole('img', { name: 'SET OF KEYS' })).toBeVisible();
  await command(page, 'drop keys');
  await expect(inventory.getByRole('img', { name: 'SET OF KEYS' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(inventory.getByRole('img')).toHaveCount(1);
});

test('mobile object controls preserve pickup restrictions, distant objects, and full gold brightness', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await begin(page);
  await page.evaluate(() => {
    const key = 'ai-adventure-session-v1'; const save = JSON.parse(localStorage.getItem(key)!);
    save.state.location = 13; save.state.place[2] = -1; save.state.prop[2] = 1;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Take LITTLE BIRD' }).click();
  await expect(page.locator('.scene [data-item="8"]')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Current inventory' }).getByRole('img', { name: 'LITTLE BIRD' })).toHaveCount(0);
  await page.evaluate(() => {
    const key = 'ai-adventure-session-v1'; const save = JSON.parse(localStorage.getItem(key)!);
    save.state.location = 57; localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator('.scene [data-item="8"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take LITTLE BIRD' })).toHaveCount(0);
  await page.evaluate(() => {
    const key = 'ai-adventure-session-v1'; const save = JSON.parse(localStorage.getItem(key)!);
    save.state.location = 18; localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  const gold = page.locator('.scene [data-item="50"] .cutout');
  const filter = await gold.evaluate(el => getComputedStyle(el).filter);
  expect(filter).not.toMatch(/brightness|sepia|saturate/);
  await page.getByRole('button', { name: 'Take LARGE GOLD NUGGET' }).click();
  await expect(page.getByRole('region', { name: 'Current inventory' }).getByRole('img', { name: 'LARGE GOLD NUGGET' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('history and version changelog work offline and return to the saved game', async ({ page, context }) => {
  await begin(page);
  await command(page, 'east');
  const version=await page.locator('.version').innerText();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('link', { name: 'Classic Adventure (Colossal Cave - 1977)', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Adventure: a historical artifact' })).toBeVisible();
  await expect(page.locator('article')).toContainText('FORTRAN');
  await expect(page.locator('article')).toContainText('Don Woods');
  await expect(page.locator('article')).toContainText('Zork');
  await expect(page.getByRole('complementary')).toContainText('not offered as a second playable mode');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Adventure: a historical artifact' })).toBeVisible();
  await page.getByRole('link', { name: 'App changelog — changes by version' }).click();
  await expect(page.getByRole('heading', { name: 'App changelog', exact:true })).toBeVisible();
  await expect(page.locator('.current')).toContainText(version);
  await expect(page.locator('[id="v0.1.0"]')).toContainText('Playable classic Adventure');
  await expect(page.locator('[id="v0.17.0"]')).toContainText('Room exits and route details');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'App changelog', exact:true })).toBeVisible();
  await page.getByRole('link', { name: 'Return to the game', exact: false }).click();
  await expect(page.locator('.statusbar')).toContainText('Location 3');
});

test('lamp changes dim the scene without moving the image or mobile compass', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await begin(page);
  for (const text of ['east','take lamp','xyzzy','on']) await command(page,text);
  const scene = page.locator('.scene');
  const compass = page.getByRole('navigation',{name:'Movement compass'});
  const sceneBefore=await scene.boundingBox(), compassBefore=await compass.boundingBox();
  await command(page,'off');
  await expect(scene.locator('.composition')).toHaveCSS('filter','brightness(0.05)');
  expect(await scene.boundingBox()).toEqual(sceneBefore);
  expect(await compass.boundingBox()).toEqual(compassBefore);
  await expect(page.getByRole('button',{name:'Take BLACK ROD',exact:true})).toBeDisabled();
  await command(page,'on');
  await expect(scene.locator('.composition')).toHaveCSS('filter','none');
  expect(await scene.boundingBox()).toEqual(sceneBefore);
  await expect(page.getByRole('button',{name:'Take BLACK ROD',exact:true})).toBeEnabled();
});

test('compact mobile compass starts immediately and sits to the right of command input', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('./');
  const compass=page.getByRole('navigation',{name:'Movement compass'});
  const east=compass.getByRole('button',{name:'Move east',exact:true});
  await expect(log(page)).toContainText('SOMEWHERE NEARBY IS COLOSSAL CAVE');
  await expect(log(page)).not.toContainText('WOULD YOU LIKE INSTRUCTIONS');
  await expect(east).toBeEnabled();
  const bounds=await compass.boundingBox(), inputBounds=await commandInput(page).boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(104);
  expect(bounds!.x).toBeGreaterThan(inputBounds!.x+inputBounds!.width);
  await east.click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.location)).toBe(3);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state.turns)).toBe(1);
  await expect(commandInput(page)).toHaveValue('');
  await expect(page.getByRole('status')).toContainText('Sent: EAST');
  await command(page,'quit');
  await expect(compass.getByRole('button',{name:'Move west',exact:true})).toBeDisabled();
  await command(page,'no');
  await page.getByRole('button',{name:'New adventure',exact:true}).click();
  await page.getByRole('button',{name:'Begin new adventure',exact:true}).click();
  await expect(east).toBeEnabled();
  await expect(log(page)).toContainText('SOMEWHERE NEARBY IS COLOSSAL CAVE');
  await expect(log(page)).not.toContainText('WOULD YOU LIKE INSTRUCTIONS');
  await east.click();
  await page.screenshot({path:'/tmp/adventure-input-compass-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('mobile play surface fits a Pixel-sized viewport with compact inventory', async ({ page }) => {
  for (const viewport of [{width:412,height:915},{width:412,height:800},{width:390,height:740}]) {
    await page.setViewportSize(viewport);
    await page.goto('./');
    await expect(page.getByRole('region',{name:'Current inventory'})).toContainText('Empty Inventory');
    expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1)).toBe(true);
    const masthead=page.locator('.masthead');
    await expect(masthead).toHaveCSS('position','static');
    await page.getByRole('button',{name:'Move east',exact:true}).click();
    await page.getByRole('button',{name:'Take BRASS LANTERN',exact:true}).click();
    await page.getByRole('button',{name:'Take SET OF KEYS',exact:true}).click();
    const heading = page.locator('h1');
    expect(await heading.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator('.terminal-header')).toHaveCount(0);
    const inventory=page.getByRole('region',{name:'Current inventory'});
    await expect(inventory.getByRole('img')).toHaveCount(2);
    await expect(inventory).not.toContainText('Inventory');
    expect((await inventory.boundingBox())!.height).toBeLessThanOrEqual(34);
    expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1)).toBe(true);
    await command(page,'west');
    await command(page,'depression');
    await expect(page.getByRole('button',{name:'Move down',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1)).toBe(true);
    await page.screenshot({path:'/tmp/adventure-compact-pixel-'+viewport.height+'.png',fullPage:true});
    await page.evaluate(()=>localStorage.clear());
  }
});


test('inventory taps eat, drink, toggle the lamp and ask before ambiguous actions', async ({ page }) => {
  await page.setViewportSize({ width:412, height:800 });
  await begin(page);
  await command(page,'east');
  for (const item of ['food','bottle','lamp','keys']) await command(page,'take ' + item);
  const inventory = page.getByRole('region', { name:'Current inventory' });
  await commandInput(page).fill('north');
  await inventory.getByRole('button',{name:'TASTY FOOD',exact:true}).click();
  await expect(commandInput(page)).toHaveValue('');
  await expect(inventory.getByRole('button',{name:'TASTY FOOD',exact:true})).toHaveCount(0);
  await inventory.getByRole('button',{name:'SMALL BOTTLE',exact:true}).click();
  await expect(inventory.getByRole('img',{name:'SMALL BOTTLE'})).toHaveAttribute('src','/ai-adventure/items/empty.webp');
  const before = await page.locator('.statusbar').textContent();
  await inventory.getByRole('button',{name:'SMALL BOTTLE',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('What do you want to do with the small bottle?');
  await expect(page.locator('.statusbar')).toHaveText(before!);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await inventory.getByRole('button',{name:'SET OF KEYS',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Drop',exact:true}).click();
  await expect(inventory.getByRole('button',{name:'SET OF KEYS',exact:true})).toHaveCount(0);
  await inventory.getByRole('button',{name:'BRASS LANTERN',exact:true}).click();
  await expect(inventory.getByRole('img',{name:'BRASS LANTERN'})).toHaveAttribute('src','/ai-adventure/items/lit.webp');
  await page.screenshot({path:'/tmp/adventure-inventory-branding.png'});
  await expect(page).toHaveTitle('Classic Adventure (Colossal Cave - 1977)');
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(801);
});

test('Swiss Cheese Room shows persistent armed dwarves without pickup controls',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-adventure-session-v1')!));
  save.state.location=save.state.oldLocation=save.state.oldLocation2=66;
  save.state.place[2]=-1;save.state.prop[2]=1;
  save.state.dwarfStage=2;save.state.dwarfLocations=[66,0,0,0,0,0];
  save.state.dwarfPrevious=[66,0,0,0,0,0];save.state.dwarfSeen=[true,false,false,false,false,false];
  save.entries=[];delete save.state.pending;
  const load=async()=>page.getByLabel('Import saved game',{exact:true}).setInputFiles({name:'dwarves.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
  await load();
  const dwarves=page.locator('.scene [data-actor]');
  await expect(dwarves).toHaveCount(1);
  await expect(dwarves.locator('img')).toHaveAttribute('src',/dwarf-knife\.webp$/);
  await expect(dwarves.locator('button')).toHaveCount(0);
  await expect(dwarves.locator('img')).toHaveJSProperty('complete',true);
  const alpha=await dwarves.locator('img').evaluate(node=>{
    const image=node as HTMLImageElement,canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
    const bytes=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let transparent=0,opaque=0;for(let i=3;i<bytes.length;i+=4){if(bytes[i]===0)transparent++;if(bytes[i]>=250)opaque++;}
    return {transparent,opaque};
  });
  expect(alpha.transparent).toBeGreaterThan(100);expect(alpha.opaque).toBeGreaterThan(100);
  await command(page,'null');
  await expect(page.getByRole('log')).toContainText(/dwarf/i);
  await expect(dwarves).toHaveCount(1);
  await page.getByRole('button',{name:'Enlarge room illustration',exact:true}).click();
  const zoom=page.getByRole('dialog',{name:'Enlarged room illustration'});
  await expect(zoom.locator('[data-actor]')).toHaveCount(1);
  await page.getByRole('button',{name:'Close enlarged view',exact:true}).click();
  await page.screenshot({path:'/tmp/adventure-swiss-cheese-dwarf.png'});
  await page.reload();await expect(dwarves).toHaveCount(1);
  save.state.dwarfLocations=[66,66,0,0,0,66];await load();await expect(dwarves).toHaveCount(2);
  save.state.dwarfLocations=[0,0,0,0,0,66];save.state.knifeLocation=66;await load();await expect(dwarves).toHaveCount(0);
});
