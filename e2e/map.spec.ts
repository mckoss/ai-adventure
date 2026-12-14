import { expect, test, type Page } from '@playwright/test';
const map=(page:Page)=>page.getByRole('dialog',{name:'Cave map',exact:true});
async function command(page:Page,text:string){await page.getByRole('textbox',{name:'Your command',exact:true}).fill(text);await page.getByRole('button',{name:'Submit command'}).click();}
test('map reveals only visited rooms, retains exploration and highlights the current room',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');
  const mapButton=page.getByRole('navigation',{name:'Movement compass'}).getByRole('button',{name:'Map',exact:true});
  await expect(mapButton.locator('svg')).toBeVisible();
  const target=(await mapButton.boundingBox())!;expect(target.width).toBeGreaterThanOrEqual(44);expect(target.height).toBeGreaterThanOrEqual(44);
  await mapButton.click();
  await expect(map(page).locator('.room-node')).toHaveCount(1);
  await expect(map(page).locator('.current')).toHaveAttribute('data-room','1');
  await expect(map(page).locator('.exit-stub').first()).toBeVisible();
  await expect(map(page)).not.toContainText('Well House');
  const halo=map(page).locator('.location-halo');expect(await halo.evaluate(el=>getComputedStyle(el).animationName)).toContain('location-pulse');
  await page.screenshot({path:'/tmp/cave-map-new-mobile.png'});
  await page.getByRole('button',{name:'Close map'}).click();
  await command(page,'east');
  await page.getByRole('button',{name:'Save checkpoint',exact:true}).click();
  await command(page,'west');await command(page,'south');
  await page.getByRole('button',{name:'Restore',exact:true}).click();await page.reload();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(map(page).locator('.room-node')).toHaveCount(2);
  await expect(map(page).locator('.current')).toHaveAttribute('data-room','3');
  await expect(map(page).locator('.route')).toHaveCount(1);
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  await page.getByRole('button',{name:'Your location',exact:true}).click();
  await expect(map(page).getByRole('region',{name:'Selected room'})).toContainText('Well House #3 · You are here');
  await page.screenshot({path:'/tmp/cave-map-explored-mobile.png'});
  await page.keyboard.press('Escape');await expect(map(page)).toHaveCount(0);
  await page.getByRole('button',{name:'New adventure',exact:true}).click();await page.getByRole('button',{name:'Begin new adventure',exact:true}).click();
  await page.getByRole('button',{name:'Map',exact:true}).click();await expect(map(page).locator('.room-node')).toHaveCount(1);
});
test('debug map shows all rooms, supports selection, pan, zoom and reduced motion',async({page})=>{
  await page.goto('./');await page.getByRole('checkbox',{name:'Debug mode'}).check();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(map(page).locator('.room-node')).toHaveCount(140);
  await expect(map(page).locator('circle.room-box')).toHaveCount(140);
  const labels=await map(page).locator('.room-label').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  expect(new Set(labels).size).toBe(140);
  expect(labels).toContain('Pit Top');expect(labels).toContain('Pit Bottom');
  await expect(map(page).locator('[data-room="14"] .room-label tspan')).toHaveText(['Pit','Top']);
  await expect(map(page).locator('.map-legend')).toContainText('No arrow: reciprocal');
  await expect(map(page).locator('.map-legend')).not.toContainText('Two arrows');
  await page.evaluate(()=>document.fonts.ready);
  const labelSizes=await map(page).locator('.room-label').evaluateAll(nodes=>nodes.map(node=>{
    const box=(node as SVGTextElement).getBBox();
    const radius=Number(node.parentElement!.querySelector('.room-box')!.getAttribute('r'));
    return {text:node.getAttribute('aria-label'),size:parseFloat(getComputedStyle(node).fontSize),radius,
      fits:Math.hypot(Math.max(Math.abs(box.x),Math.abs(box.x+box.width)),Math.max(Math.abs(box.y),Math.abs(box.y+box.height)))<radius-4};
  }));
  expect(labelSizes.filter(label=>!label.fits)).toEqual([]);
  expect(new Set(labelSizes.map(label=>label.radius)).size).toBe(1);
  expect(labelSizes.find(label=>label.text==='King')!.size).toBeGreaterThan(labelSizes.find(label=>label.text==='Repository NE')!.size);
  const exitLabels=await map(page).locator('.exit-label').allTextContents();
  expect(exitLabels.some(label=>/^(N|S|E|W|NE|NW|SE|SW)(?:\s|$)/.test(label))).toBe(false);
  await expect(map(page).getByRole('region',{name:'Selected room'})).not.toContainText('ENTER');
  await expect(map(page).getByRole('region',{name:'Selected room'})).not.toContainText('Up');
  await expect(map(page).locator('.current')).toHaveAttribute('data-room','1');
  await page.screenshot({path:'/tmp/cave-map-full-desktop.png'});
  await page.getByRole('button',{name:'Your location',exact:true}).click();
  const svg=map(page).locator('svg').first();const transform=svg.locator(':scope > g');
  const before=await transform.getAttribute('transform');
  const box=(await svg.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+70,box.y+box.height/2+40);await page.mouse.up();
  expect(await transform.getAttribute('transform')).not.toBe(before);
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  await page.getByRole('button',{name:'Your location',exact:true}).click();
  await page.screenshot({path:'/tmp/cave-map-local-desktop.png'});
  await page.emulateMedia({reducedMotion:'reduce'});expect(await map(page).locator('.location-halo').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.getByRole('button',{name:'Close map'}).click();
  await page.getByRole('checkbox',{name:'Debug mode'}).uncheck();await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(map(page).locator('.room-node')).toHaveCount(1);
});

test('touch pinch zooms the map and export/import preserves exploration',async({page,context})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');await command(page,'east');
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export save',exact:true}).click();const path=await (await download).path();
  await page.getByRole('button',{name:'New adventure',exact:true}).click();await page.getByRole('button',{name:'Begin new adventure',exact:true}).click();
  await page.getByLabel('Import saved game',{exact:true}).setInputFiles(path!);
  await page.getByRole('button',{name:'Map',exact:true}).click();await expect(map(page).locator('.room-node')).toHaveCount(2);
  const svg=map(page).locator('svg').first(),transform=svg.locator(':scope > g');const before=await transform.getAttribute('transform');
  const session=await context.newCDPSession(page);const box=(await svg.boundingBox())!,x=box.x+box.width/2,y=box.y+box.height/2;
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-30,y,id:1},{x:x+30,y,id:2}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-65,y,id:1},{x:x+65,y,id:2}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  expect(await transform.getAttribute('transform')).not.toBe(before);
  await page.getByRole('button',{name:'Fit map',exact:true}).click();
  await map(page).locator('[data-room="1"]').click();
  await expect(map(page).getByRole('region',{name:'Selected room'})).toContainText('End of Road');
});

test('installed icon offers a transparent maskable well house',async({page})=>{
  await page.goto('./');
  const manifest=await (await page.request.get('/ai-adventure/manifest.webmanifest')).json();
  expect(manifest.icons.some((icon:{purpose?:string})=>icon.purpose?.includes('maskable'))).toBe(true);
  const alpha=await page.evaluate(async()=>{
    const img=new Image();img.src='/ai-adventure/icon-512.png';await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);return ctx.getImageData(0,0,1,1).data[3];
  });expect(alpha).toBe(0);
});


test('King exits isolate outgoing routes and explain conditional outcomes on mobile',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-adventure-session-v1')!));
  save.state.location=save.state.oldLocation=save.state.oldLocation2=19;
  save.exploration={version:1,visited:[19],traveled:[]};save.entries=[];
  await page.getByLabel('Import saved game',{exact:true}).setInputFiles({name:'king.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
  await page.getByRole('checkbox',{name:'Debug mode'}).check();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  const dialog=map(page),details=dialog.getByRole('region',{name:'Selected room'});
  await expect(dialog.locator('.exit-port')).toHaveCount(6);
  expect((await dialog.locator('.route.highlight').evaluateAll(els=>els.map(e=>e.getAttribute('data-from')))).every(id=>id==='19')).toBe(true);
  await page.getByRole('button',{name:'Your location',exact:true}).click();
  await page.screenshot({path:'/tmp/cave-map-king-exits.png'});
  await dialog.locator('.exit-port[aria-label="Select North exit"]').click();
  await expect(details.locator('.selected-command')).toHaveText('North · Conditional outcomes');
  await expect(dialog.locator('.route.highlight')).toHaveCount(1);
  await expect(dialog.locator('.route.highlight')).toHaveAttribute('data-to','28');
  await expect(dialog.locator('.route.highlight')).not.toHaveAttribute('marker-start');
  await expect(dialog.locator('.route.highlight')).not.toHaveAttribute('marker-end');
  await expect(dialog.locator('.route[marker-start]')).toHaveCount(0);
  expect(await dialog.locator('.context-route[marker-end="url(#map-arrow)"]').count()).toBeGreaterThan(0);
  await expect(dialog.locator('[data-route="28/46>19"]')).toHaveCount(0);
  await expect(dialog.locator('.route.highlight')).toHaveCSS('stroke-dasharray','0px, 6px');
  await expect(details).toContainText('snake removed');await expect(details).toContainText('snake still blocks the way');
  await page.screenshot({path:'/tmp/cave-map-king-north-mobile.png'});
  const hit=dialog.locator('.route.highlight').locator('..').locator('.route-hit');
  const midpoint=await hit.evaluate(el=>{const path=el as SVGPathElement,p=path.getPointAtLength(path.getTotalLength()/2);return new DOMPoint(p.x,p.y).matrixTransform(path.getScreenCTM()!).toJSON();});
  await page.mouse.click(midpoint.x,midpoint.y);
  await expect(dialog.locator('.route.highlight')).toHaveAttribute('data-to','28');
  const trace=dialog.getByRole('region',{name:'Selected route'});
  await expect(trace).toContainText('Bidirectional');
  await expect(trace).toContainText('snake removed');
  await expect(trace).toContainText('Command: North · #19 → #28');
  await expect(trace).toContainText('Return command: South · #28 → #19');
  await details.getByRole('button',{name:'Trace blocked outcome'}).click();
  await expect(dialog.locator('.route.highlight')).toHaveCount(0);
  await details.getByRole('button',{name:'All exits'}).click();
  await details.getByRole('button',{name:'Select West exit'}).click();
  await expect(dialog.locator('.route.highlight')).toHaveAttribute('data-to','30');
  const node=dialog.locator('.room-node[data-room="19"]');await node.focus();
  expect(await node.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('none');
  await page.getByRole('button',{name:'Close map'}).click();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-adventure-session-v1')!).state);
  expect(after.location).toBe(19);expect(after.turns).toBe(save.state.turns);
  await page.getByRole('checkbox',{name:'Debug mode'}).uncheck();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(dialog.locator('.room-node')).toHaveCount(1);
  await details.getByRole('button',{name:'Select North exit'}).click();
  await expect(details).toContainText('Untraveled outcome — destination hidden.');
  await expect(dialog).not.toContainText('Low Passage');
  await expect(dialog.locator('.route')).toHaveCount(0);
});


test('room exits show destination IDs and background traces select their own route details',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');
  await page.getByRole('checkbox',{name:'Debug mode'}).check();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  const dialog=map(page),details=dialog.getByRole('region',{name:'Selected room'});
  await expect(details.getByRole('button',{name:'Select West exit',exact:true})).toContainText('Hill #2');
  const west=dialog.locator('[data-trace="1/44>2"]');
  await expect(west.locator('.route')).not.toHaveAttribute('marker-start');
  await expect(west.locator('.route')).not.toHaveAttribute('marker-end');
  await west.focus();await page.keyboard.press('Enter');
  const trace=dialog.getByRole('region',{name:'Selected route'});
  await expect(trace).toContainText('Bidirectional');
  await expect(trace).toContainText('Command: West · #1 → #2');
  await expect(trace).toContainText('Return command: East · #2 → #1');
  const background=dialog.locator('[data-trace="2/45>1"]');
  await expect(background.locator('.route')).toHaveAttribute('marker-end','url(#map-arrow)');
  await background.focus();await page.keyboard.press('Enter');
  await expect(details.locator(':scope > strong')).toHaveText('Hill #2 → Road #1');
  await expect(trace).toContainText('One-way');
  await expect(trace).toContainText('Command: North · #2 → #1');
  await expect(trace).toContainText('No travel-table condition');
  await expect(trace).not.toContainText('Return command');
  await page.screenshot({path:'/tmp/cave-map-trace-details.png'});
  await dialog.locator('[data-room="1"]').focus();await page.keyboard.press('Enter');
  await expect(trace).toHaveCount(0);
  await expect(details.getByRole('button',{name:'Select West exit',exact:true})).toContainText('Hill #2');
});


test('unused magic words stay masked in normal maps, including labels and details',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');await command(page,'east');
  await page.getByRole('button',{name:'Map',exact:true}).click();
  const dialog=map(page),details=dialog.getByRole('region',{name:'Selected room'});
  await expect(details.getByRole('button',{name:'Select Downstream exit',exact:true})).toBeVisible();
  const hidden=details.getByRole('button',{name:'Select <secret word> exit',exact:true});
  await expect(hidden).toHaveCount(2);await hidden.last().click();
  await expect(details.locator('.selected-command')).toContainText('<secret word>');
  expect(await dialog.innerHTML()).not.toMatch(/XYZZY|PLUGH|PLOVER/);
  await page.getByRole('button',{name:'Close map'}).click();
  await page.getByRole('checkbox',{name:'Debug mode'}).check();await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(details.getByRole('button',{name:'Select PLUGH exit',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close map'}).click();await page.getByRole('checkbox',{name:'Debug mode'}).uncheck();
  await command(page,'west');await command(page,'xyzzy'); // An attempt counts even where the word has no effect.
  await command(page,'east');await page.reload();await page.getByRole('button',{name:'Map',exact:true}).click();
  await expect(details.getByRole('button',{name:'Select XYZZY exit',exact:true})).toBeVisible();
  await expect(hidden).toHaveCount(1);
  expect(await dialog.innerHTML()).not.toMatch(/PLUGH|PLOVER/);
  await page.screenshot({path:'/tmp/cave-map-secret-words.png'});
});
