const { chromium } = require('playwright');
const B = 'http://localhost:3100';
const SH = (process.env.SHOTS || '/tmp/solwish-shots') + '/';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addCookies([{ name: 'solwish_lang', value: 'ru', url: B }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  const step = (s) => console.log('STEP', s);

  step('home');
  await page.goto(B + '/');
  await page.screenshot({ path: SH + 'home.png', fullPage: false });

  step('create gate');
  await page.goto(B + '/create');
  await page.getByLabel('Почта').fill('owner2@test.kz');
  await page.getByRole('button', { name: 'Получить код' }).click();
  await page.getByLabel('Код из письма').waitFor();
  await page.screenshot({ path: SH + 'login-code.png' });
  await page.getByLabel('Код из письма').fill('000000');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByText('Код неверный').waitFor();
  await page.getByLabel('Код из письма').fill('123456');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('heading', { name: 'Создать вишлист' }).waitFor();

  step('fill form');
  await page.getByRole('button', { name: '💍 Свадьба' }).click();
  await page.getByLabel('Для кого?').fill('Айнура и Ерлан');
  const prices = page.getByLabel('Цена');
  await prices.nth(0).fill('500000');
  await prices.nth(1).fill('300000');
  await prices.nth(2).fill('60000');
  await page.getByLabel('Ссылка на товар').nth(1).fill('https://kaspi.kz/shop/p/coffee');
  await page.getByRole('button', { name: 'Создать вишлист' }).last().click();
  await page.getByText('Добавьте номер Kaspi, карту или инструкцию.').first().waitFor();
  await page.getByLabel('Номер Kaspi').fill('87001112233');
  await page.getByLabel('Имя получателя').fill('Айнура Т.');
  await page.screenshot({ path: SH + 'create-form.png', fullPage: true });
  await page.getByRole('button', { name: 'Создать вишлист' }).last().click();
  await page.getByText('Вишлист готов').waitFor();
  await page.screenshot({ path: SH + 'create-done.png' });
  const link = await page.locator('span.font-mono').first().innerText();
  const id = link.split('/w/')[1];
  console.log('wish', id);

  step('friend view (new context)');
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx2.addCookies([{ name: 'solwish_lang', value: 'ru', url: B }]);
  const f = await ctx2.newPage();
  f.on('pageerror', (e) => errors.push('friend pageerror: ' + e.message));
  await f.goto(`${B}/w/${id}`);
  await f.locator('p', { hasText: 'Свадебное путешествие' }).waitFor();
  await f.screenshot({ path: SH + 'wish-mobile.png', fullPage: true });

  step('reserve');
  await f.getByRole('button', { name: 'Я дарю это' }).nth(1).click();
  await f.getByPlaceholder('Ваше имя (увидят все)').fill('Дана');
  await f.locator('form').getByRole('button', { name: 'Я дарю это' }).click();
  await f.getByText('Это дарите вы').waitFor();

  step('chip in');
  await f.getByRole('button', { name: 'Скинуться' }).first().click();
  await f.locator('#gift-item').waitFor();
  const sel = await f.locator('#gift-item').inputValue();
  console.log('selected item', sel);
  await f.locator('#gift').getByRole('button').filter({ hasText: '₸' }).first().click();
  await f.getByLabel('Ваше имя').fill('Азамат');
  await f.getByLabel(/Открытка/).fill('Счастья вам и любви!');
  await f.getByRole('button', { name: /Дальше/ }).click();
  await f.getByText('+7 700 111 22 33').waitFor();
  await f.screenshot({ path: SH + 'give-pay.png', fullPage: false });
  await f.getByRole('button', { name: 'Я перевёл(а)' }).click();
  await f.getByText('Спасибо!').waitFor();
  await f.screenshot({ path: SH + 'give-done.png' });
  await f.reload();
  await f.getByText(/Ждут подтверждения: 1/).waitFor();
  await f.getByText('Это дарите вы').waitFor(); // token persisted

  step('owner manage');
  await page.goto(`${B}/w/${id}/manage`);
  await page.getByText('Азамат').waitFor();
  await page.screenshot({ path: SH + 'manage.png', fullPage: true });
  await page.getByRole('button', { name: 'Деньги пришли' }).click();
  await page.getByRole('button', { name: 'Вернуть' }).waitFor();

  step('friend sees card');
  await f.goto(`${B}/w/${id}`);
  const cardLink = f.locator('a[href^="/card/"]:visible', { hasText: 'Счастья вам и любви!' });
  await cardLink.waitFor();
  await cardLink.click();
  await f.waitForURL(/\/card\//);
  await f.getByText('Подарок подтверждён получателем').waitFor();
  await f.screenshot({ path: SH + 'card.png', fullPage: true });

  step('my page');
  await page.goto(`${B}/my`);
  await page.getByText('Наш свадебный вишлист').first().waitFor();
  await page.screenshot({ path: SH + 'my.png' });

  step('edit settings');
  await page.goto(`${B}/w/${id}/manage`);
  await page.getByRole('tab', { name: 'Настройки' }).click();
  await page.getByLabel('Номер карты').fill('4400 4300 1234 5678');
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await page.getByText('Сохранено').waitFor();

  step('demo');
  await f.goto(`${B}/demo`);
  await f.getByText('Дарит Мадина').waitFor();
  await f.screenshot({ path: SH + 'demo-mobile.png', fullPage: true });

  step('sign out');
  await page.goto(`${B}/`);
  await page.getByRole('button', { name: 'owner2@test.kz' }).click();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page.getByRole('link', { name: 'Войти' }).first().waitFor();

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})().catch((e) => {
  console.error('FAILED', e.message.split('\n').slice(0, 6).join('\n'));
  process.exit(1);
});
