'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../src/js/catalog-sort.js'), 'utf8');

function catalog(prices, soldOut = []) {
    const original = prices.map((price, id) => ({
        id,
        dataset: {productPrice: String(price), productAvailability: soldOut.includes(id) ? 'sold-out' : 'available'}
    }));
    const grid = {children: [...original], appendChild(element) {
        this.children.splice(this.children.indexOf(element), 1);
        this.children.push(element);
    }};
    let change;
    let changeAvailability;
    const select = {value: 'asc', addEventListener(event, handler) {if (event === 'change') change = handler;}};
    const availability = {value: 'all', addEventListener(event, handler) {if (event === 'change') changeAvailability = handler;}};
    const emptyMessage = {hidden: true};
    const elements = {
        '[data-price-sort]': select,
        '[data-product-grid]': grid,
        '[data-availability-filter]': availability,
        '[data-availability-empty]': emptyMessage
    };
    return {
        grid, original, emptyMessage,
        querySelector(selector) {return elements[selector];},
        sort(value) {select.value = value;change();},
        filter(value) {availability.value = value;changeAvailability();},
        visibleIds() {return grid.children.filter(element => !element.hidden).map(element => element.id);}
    };
}

test('Shared sorter uses numeric prices, stable ties and the existing card nodes', () => {
    const a = catalog([100000, 25000, 90000, 25000, 1800000]);
    const b = catalog([50000, 100000, 80000]);
    vm.runInNewContext(script, {document: {readyState: 'interactive', querySelectorAll: () => [a, b]}});
    assert.deepEqual(a.grid.children.map(x => x.id), [1, 3, 2, 0, 4]);
    assert.deepEqual(b.grid.children.map(x => x.id), [0, 2, 1]);
    a.sort('desc');assert.deepEqual(a.grid.children.map(x => x.id), [4, 0, 2, 1, 3]);
    assert.deepEqual(b.grid.children.map(x => x.id), [0, 2, 1]);
    a.sort('asc');assert.deepEqual(a.grid.children.map(x => x.id), [1, 3, 2, 0, 4]);
    assert.equal(new Set(a.grid.children).size, a.original.length);
    assert(a.grid.children.every(x => a.original.includes(x)));
});

test('Availability filters zero-stock cards independently of sorting and shows an empty state', () => {
    const mixed = catalog([100000, 25000, 90000], [2]);
    const sold = catalog([50000], [0]);
    vm.runInNewContext(script, {document: {readyState: 'interactive', querySelectorAll: () => [mixed, sold]}});
    assert.deepEqual(mixed.visibleIds(), [1, 2, 0]);
    mixed.filter('available');
    assert.deepEqual(mixed.visibleIds(), [1, 0]);
    mixed.sort('desc');
    assert.deepEqual(mixed.visibleIds(), [0, 1]);
    mixed.filter('all');
    assert.deepEqual(mixed.visibleIds(), [0, 2, 1]);
    assert.deepEqual(sold.visibleIds(), [0]);
    sold.filter('available');
    assert.deepEqual(sold.visibleIds(), []);
    assert.equal(sold.emptyMessage.hidden, false);
    sold.filter('all');
    assert.equal(sold.emptyMessage.hidden, true);
});

test('Sorter waits for DOM readiness and safely ignores pages without catalogs', () => {
    let ready;
    vm.runInNewContext(script, {document: {
        readyState: 'loading', querySelectorAll: () => [],
        addEventListener(event, handler) {assert.equal(event, 'DOMContentLoaded');ready = handler;}
    }});
    assert.equal(typeof ready, 'function');assert.doesNotThrow(ready);
});
