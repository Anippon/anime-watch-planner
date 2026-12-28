import { expect, test } from '@playwright/test';

const base = 'http://127.0.0.1:4173';
const tabs = ['Calendario','Banca','Pendientes','Colección','Catálogo','Ajustes'];
async function enterGuest(page) {
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Iniciar sesión',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Seguir sin cuenta',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Seguir sin cuenta',exact:true}).click();
  await expect(page.getByText('Tu semana de anime',{exact:true})).toBeVisible();
}
async function screenshot(page, info, name) {
  await page.screenshot({path:info.outputPath(`${name}.png`),animations:'disabled'});
}
async function tab(page,name) {
  await page.getByRole('tab',{name,exact:true}).click();
  await expect(page.getByRole('tab',{name,exact:true})).toHaveAttribute('aria-selected','true');
}
test.beforeEach(async ({page,context}) => {
  // Disallow all external provider/auth requests; never use the user's account.
  await context.route('**/*',route=>new URL(route.request().url()).origin===base || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort());
  const exceptions=[];
  page.on('pageerror',err=>exceptions.push(err.message));
  // Save collection on the page object for an assertion after the actual interaction.
  page.qaExceptions=exceptions;
});
test.afterEach(async ({page}, info)=>{
  await info.attach('uncaught-page-errors',{body:JSON.stringify(page.qaExceptions??[]),contentType:'application/json'});
  expect(page.qaExceptions??[], 'Uncaught JavaScript exceptions').toEqual([]);
});

test('guest boot, future-date protection, all six navigation tabs and persistent guest session', async ({page},info)=>{
  await enterGuest(page);
  for (const label of tabs) await expect(page.getByRole('tab',{name:label,exact:true})).toBeVisible();
  await screenshot(page,info,'calendar');
  await page.getByRole('button',{name:'Semana siguiente',exact:true}).click();
  await expect(page.getByText('Fecha futura: aún no puedes marcar episodios.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Hoy',exact:true}).click();
  await expect(page.getByText('Fecha futura: aún no puedes marcar episodios.',{exact:true})).toHaveCount(0);
  await tab(page,'Banca'); await expect(page.getByText(/Obra ficticia QA/)).toBeVisible(); await screenshot(page,info,'banca');
  await tab(page,'Pendientes'); await expect(page.getByRole('button',{name:'Ponerme al día',exact:true})).toBeVisible();
  await tab(page,'Colección'); await expect(page.getByText('Películas, OVA, ONA y especiales',{exact:true})).toBeVisible();
  await tab(page,'Catálogo'); await expect(page.getByLabel('Buscar anime por título')).toBeVisible(); await screenshot(page,info,'catalogue');
  await page.getByRole('button',{name:/^Filtros/}).click(); await expect(page.getByLabel('Filtrar por año')).toBeVisible();
  await tab(page,'Ajustes'); await expect(page.getByText('Sin cuenta',{exact:true})).toBeVisible(); await screenshot(page,info,'settings');
  await tab(page,'Calendario'); await page.reload();
  await expect(page.getByText('Tu semana de anime',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Seguir sin cuenta',exact:true})).toHaveCount(0);
});

test('a card opens its own detail; moving it to calendar changes and persists the library', async ({page},info)=>{
  await enterGuest(page); await tab(page,'Banca');
  await page.getByText(/Obra ficticia QA/).click();
  await expect(page.getByText('Opening / ending',{exact:true})).toBeAttached();
  await screenshot(page,info,'detail');
  await page.getByRole('button',{name:'Poner en el calendario',exact:true}).click();
  await expect(page.getByRole('button',{name:'Mover a la banca',exact:true})).toBeVisible();
  // Check persisted UI, not merely an optimistic message. Reload the actual page.
  await page.reload();
  await expect(page.getByRole('button',{name:'Mover a la banca',exact:true})).toBeVisible();
  await page.goto('/banca');
  await expect(page.getByText('No hay series en esta lista.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:/^En calendario/}).click();
  await expect(page.getByText(/Obra ficticia QA/)).toBeVisible();
});
