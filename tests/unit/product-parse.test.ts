// node --experimental-strip-types tests/unit/product-parse.test.ts
import assert from 'node:assert/strict';
import { cleanProductUrl, parsePrice, parseProduct, parseWildberriesCard, titleFromUrl, wildberriesId } from '../../src/lib/product-parse.ts';

const ld = `<script type="application/ld+json">{"@graph":[{"@type":"BreadcrumbList"},{"@type":"Product","name":"Наушники AirPods Pro 2 &amp; кейс","offers":{"@type":"Offer","price":"129990","priceCurrency":"KZT"}}]}</script>`;
assert.deepEqual(parseProduct(ld, 'https://shop.kz/p/1'), { title: 'Наушники AirPods Pro 2 & кейс', price: 129990, currency: 'KZT', source: 'page' });

const og = `<meta property="og:title" content="Кофемашина DeLonghi — купить в Алматы | Kaspi Магазин"><meta property="product:price:amount" content="249 990"><meta property="product:price:currency" content="KZT">`;
assert.deepEqual(parseProduct(og, 'https://kaspi.kz/a'), { title: 'Кофемашина DeLonghi', price: 249990, currency: 'KZT', source: 'page' });

const micro = `<title>Sofa</title><span itemprop="price" content="1,299.99"></span><meta itemprop="priceCurrency" content="USD">`;
assert.deepEqual(parseProduct(micro, 'https://ikea.com/a'), { title: 'Sofa', price: 1299.99, currency: 'USD', source: 'page' });

// Страница недоступна — название из адреса Kaspi.
const kaspi = parseProduct('', 'https://kaspi.kz/shop/p/apple-airpods-pro-2-belyi-113677582/?c=750000000');
assert.equal(kaspi?.title, 'Apple airpods pro 2 belyi');
assert.equal(kaspi?.price, null);
assert.equal(titleFromUrl('https://www.wildberries.ru/catalog/12345678/detail.aspx'), '');

assert.deepEqual(['129 990 ₸', '129990.00', '1,299.99', '12 990,50', '1.299.000', 'abc'].map(parsePrice), [129990, 129990, 1299.99, 12990.5, 1299000, null]);
// Ссылка без https:// и с рекламными метками.
assert.equal(
  cleanProductUrl('kaspi.kz/shop/p/apple-iphone-17-pro-max-256gb-145468150/?c=151010000&utm_source=google&gbraid=x&gclid=y'),
  'https://kaspi.kz/shop/p/apple-iphone-17-pro-max-256gb-145468150/?c=151010000'
);
assert.equal(cleanProductUrl('просто текст'), 'просто текст');

// Wildberries: номер товара и карточка.
assert.equal(wildberriesId('https://global.wildberries.ru/catalog/2216619774/detail.aspx'), '2216619774');
assert.equal(wildberriesId('https://example.com/catalog/2216619774/detail.aspx'), null);
assert.deepEqual(
  parseWildberriesCard({ products: [{ name: 'Кроссовки', brand: 'Nike', sizes: [{ price: { basic: 5000000, product: 3990000 } }] }] }, 'KZT'),
  { title: 'Nike Кроссовки', price: 39900, currency: 'KZT', source: 'page' }
);
assert.deepEqual(parseWildberriesCard({ data: { products: [{ name: 'Чашка', salePriceU: 59900 }] } }, 'RUB'), {
  title: 'Чашка',
  price: 599,
  currency: 'RUB',
  source: 'page',
});
// Магазин без стандартной разметки: одна цена в data-price, хвост «в Алматы - цены, купить…» срезаем.
assert.deepEqual(
  parseProduct(
    `<meta property="og:title" content="Портативная колонка Soundcore Select 4 Go Black в Алматы - цены, купить в интернет - магазине Sulpak | отзывы"><div data-price="9990"></div><span data-price="9990"></span>`,
    'https://www.sulpak.kz/g/x'
  ),
  { title: 'Портативная колонка Soundcore Select 4 Go Black', price: 9990, currency: 'KZT', source: 'page' }
);
// Разные data-price на странице (похожие товары) — цену не угадываем.
assert.equal(parseProduct('<title>Товар</title><i data-price="100"></i><i data-price="200"></i>', 'https://a.kz/x')?.price, null);
console.log('product-parse: ok');
