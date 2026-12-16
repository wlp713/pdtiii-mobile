const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../mobile-leads.js'), 'utf8');

function setup(standalone = false) {
  const origin = 'https://dm111-e8a7d.web.app', events = {}, requests = [];
  const window = { addEventListener(type, fn) { events[type] = fn; } };
  const parent = standalone ? window : { postMessage(req, to) { assert.equal(to, origin); requests.push(req); } };
  const node = () => ({ children: [], dataset: {}, append(...parts) { this.children.push(...parts); } });
  const card = name => ({
    dataset: { line: name }, classList: { contains: () => false },
    querySelector() { return this.bar; },
    firstElementChild: {}
  });
  const cards = ['Final A line', 'Final A line', 'C-Shft Pin B'].map(name => {
    const item = card(name);
    item.firstElementChild.after = bar => { item.bar = bar; bar.remove = () => { item.bar = null; }; };
    return item;
  });
  const document = { hidden: false, createElement: node, querySelectorAll: () => cards, addEventListener: window.addEventListener };
  const clock = { now: 100000, stamp: '2026-12-16/DAY' };
  vm.runInNewContext(source, { window, document, parent, location: { ancestorOrigins: [origin] },
    Date: { now: () => clock.now }, setInterval: fn => { events.tick = fn; },
    queueMicrotask: fn => { fn(); }, Image: class {}, });
  const refresh = window.startMobileLeads(() => clock.stamp);
  const send = (name, override = {}) => events.message({ origin, source: parent, ...override,
    data: { type: 'dm:leads', date: '2026-12-16', shift: 'DAY', rows: name ? [{ key: 'finalaline', name }] : [] } });
  return { requests, events, refresh, send, clock, document, names: () => cards.map(c => c.bar?.children[1].textContent || '') };
}

test('按线去重，重画不多拉，隐藏页暂停，恢复前台只请求一次', () => {
  const s = setup();
  s.refresh(); s.refresh();
  assert.deepEqual(Array.from(s.requests[0].keys), ['cshaftpinb', 'finalaline']);
  assert.equal(s.requests.length, 1);
  s.document.hidden = true;
  s.clock.now += 61000;
  s.events.tick();
  assert.equal(s.requests.length, 1);
  s.document.hidden = false;
  s.events.visibilitychange(); s.refresh();
  assert.equal(s.requests.length, 2);
  const publicPage = setup(true);
  publicPage.refresh();
  assert.equal(publicPage.events.message, undefined);
});

test('只接受 DM 父页，列表和小时图同步交接，过期、空白和换班清空', () => {
  const s = setup();
  s.refresh(); s.send('A'); s.send('B');
  s.send('X', { origin: 'https://example.com' }); s.send('Y', { source: {} });
  assert.deepEqual(s.names(), ['B', 'B', '']);
  s.send('');
  assert.deepEqual(s.names(), ['', '', '']);
  s.send('C'); s.clock.now += 76000; s.events.tick();
  assert.deepEqual(s.names(), ['', '', '']);
  s.send('D'); s.clock.stamp = '2026-12-16/NIGHT'; s.events.tick(); s.send('D');
  assert.deepEqual(s.names(), ['', '', '']);
  assert.equal(s.requests.at(-1).stamp, s.clock.stamp);
});
