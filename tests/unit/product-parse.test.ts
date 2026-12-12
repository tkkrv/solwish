// node --experimental-strip-types tests/unit/product-parse.test.ts
import assert from 'node:assert/strict';
import { parsePrice, parseProduct, titleFromUrl } from '../../src/lib/product-parse.ts';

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
console.log('product-parse: ok');
