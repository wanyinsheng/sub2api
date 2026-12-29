// Install the existing frontend dependencies, then run node --test tools/syncora-pricing.test.cjs.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { resolve } = require('node:path')
const { JSDOM } = createRequire(resolve(__dirname, '../frontend/package.json'))('jsdom')

function calculator(t) {
  const html = readFileSync(resolve(__dirname, 'syncora-pricing.html'), 'utf8')
  const { window } = new JSDOM(html, { runScripts: 'dangerously' })
  t.after(() => window.close())
  const get = id => window.document.getElementById(id)
  const rows = (id = 'plans') => Array.from(get(id).rows, row => Array.from(row.cells, cell => cell.textContent))
  const render = () => get('inputs').dispatchEvent(new window.Event('input'))
  const setUsage = (...amounts) => {
    get('tokens').querySelectorAll('input').forEach((field, index) => { field.value = amounts[index] ?? 0 })
    render()
  }
  return { get, rows, render, setUsage }
}

test('charges 80% of the published yuan price with one point per yuan and 108 points per ¥99 card', t => {
  const { get, rows, setUsage } = calculator(t)
  assert.equal(get('credit'), null)
  assert.equal(get('factor').valueAsNumber, 0.8)
  assert.equal(get('plan').valueAsNumber, 99)
  assert.equal(get('quota').valueAsNumber, 108)
  setUsage(400000, 100000, 500000)
  assert.equal(get('upstream').textContent, '29.6')
  assert.equal(get('cost').textContent, '¥2.96')
  assert.deepEqual(rows()[0], ['分项 · 充值', '2.368', '¥2.368', '¥2.368', '-¥0.592', '-25%', '—'])
  assert.deepEqual(rows()[1], ['分项 · 月卡', '2.368', '¥2.1707', '¥2.1707', '-¥0.7893', '-36.4%', '45,608,108'])
  assert.deepEqual(rows()[2].slice(0, 4), ['旧价 · 充值', '3', '¥3', '¥3'])
  assert.equal(get('plans').rows[0].cells[4].className, 'loss')
})

test('uses the eight model IDs with separate input, output, cache read and cache write prices', t => {
  const { get, rows, render } = calculator(t)
  const rates = {
    'gpt-6.3-astra': [2.56, 12.8, 0.128, 3.2, 6.4],
    'gpt-6.2-astra': [2.56, 12.8, 0.128, 3.2, 6.4],
    'gpt-6-astra': [3.2, 16, 0.32, 4, 8],
    'gpt-6.2-sol': [0.64, 3.2, 0.032, 0.8, 1.6],
    'gpt-6.1-sol': [0.64, 3.2, 0.032, 0.8, 1.6],
    'gpt-6-sol': [0.64, 3.2, 0.064, 0.8, 1.6],
    'gpt-6.1-terra': [0.32, 1.6, 0.016, 0.4, 0.8],
    'codex-auto-review': [0.64, 3.2, 0.032, 0.8, 1.6],
  }
  assert.deepEqual(Array.from(get('model').options, option => option.value).sort(), Object.keys(rates).sort())
  for (const [id, expected] of Object.entries(rates)) {
    get('model').value = id
    render()
    assert.deepEqual(rows('rates').map(row => Number(row[4])), expected, id)
  }
})

test('counts cache writes separately and stacks Fast with long-context rates', t => {
  const { get, rows, setUsage, render } = calculator(t)
  setUsage(0, 0, 0, 1000000, 1000000)
  assert.equal(get('cost').textContent, '¥12')
  assert.equal(rows()[0][1], '9.6')
  setUsage(900000, 100000)
  assert.equal(get('cost').textContent, '¥4.48')
  get('context').value = 'long'
  render()
  assert.equal(get('cost').textContent, '¥8.16')
  assert.deepEqual(rows('rates').map(row => Number(row[4])), [5.12, 19.2, 0.256, 6.4, 12.8])
  get('speed').value = '2'
  render()
  assert.equal(get('cost').textContent, '¥16.32')
  assert.deepEqual(rows('rates').map(row => Number(row[4])), [10.24, 38.4, 0.512, 12.8, 25.6])
  get('context').value = 'standard'
  render()
  assert.equal(get('cost').textContent, '¥8.96')
  get('model').value = 'codex-auto-review'
  setUsage(0, 0, 1000000)
  assert.equal(rows()[0][1], '0.064')
})

test('changing procurement cost affects gross profit without repricing the customer', t => {
  const { get, rows, setUsage, render } = calculator(t)
  setUsage(1000000)
  get('exchange').value = 20
  render()
  assert.deepEqual(rows('rates')[0], ['未缓存输入', '32', '¥3.2', '¥1.6', '2.56'])
  assert.deepEqual(rows()[0].slice(1, 6), ['2.56', '¥2.56', '¥2.56', '¥0.96', '37.5%'])
  assert.equal(rows()[1][6], '42,187,500')
  assert.equal(get('plans').rows[0].cells[4].className, 'gain')
  get('factor').value = 1
  render()
  assert.equal(rows()[0][1], '3.2')
  assert.equal(rows()[0][5], '50%')
})

test('invalid input hides stale results and reset restores the defaults', async t => {
  const { get, setUsage, render } = calculator(t)
  setUsage(0)
  assert.equal(get('results').hidden, true)
  setUsage(100)
  get('exchange').value = 0
  get('speed').value = '2'
  get('context').value = 'long'
  get('model').value = 'gpt-6-sol'
  render()
  assert.equal(get('results').hidden, true)
  get('inputs').reset()
  await Promise.resolve()
  assert.equal(get('results').hidden, false)
  assert.equal(get('count').textContent, '1,000,000')
  assert.equal(get('speed').value, '1')
  assert.equal(get('context').value, 'standard')
  assert.equal(get('model').value, 'gpt-6.3-astra')
})
