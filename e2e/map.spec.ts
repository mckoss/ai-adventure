import { expect, test, type Page } from '@playwright/test';
const map=(page:Page)=>page.getByRole('dialog',{name:'Cave map',exact:true});
async function command(page:Page,text:string){await page.getByRole('textbox',{name:'Your command',exact:true}).fill(text);await page.getByRole('button',{name:'Submit command'}).click();}
test('map reveals only visited rooms, retains exploration and highlights the current room',async({page})=>{
  await page.setViewportSize({width:412,height:800});await page.goto('./');
  await page.getByRole('button',{name:'Map',exact:true}).click();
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
  await expect(map(page).getByRole('region',{name:'Selected room'})).toContainText('Well House · You are here');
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
  const labels=await map(page).locator('.room-label').allTextContents();
  expect(labels.every(label=>/^[A-Za-z0-9]+$/.test(label))).toBe(true);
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
