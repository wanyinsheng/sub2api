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
  const rows = () => Array.from(get('plans').rows, row => Array.from(row.cells, cell => cell.textContent))
  const render = () => get('inputs').dispatchEvent(new window.Event('input'))
  const setUsage = (...amounts) => {
    get('tokens').querySelectorAll('input').forEach((field, index) => { field.value = amounts[index] ?? 0 })
    render()
  }
  return { get, rows, render, setUsage }
}

test('applies the published group rate once and compares wallet and monthly unit prices', t => {
  const { get, rows, setUsage } = calculator(t)
  setUsage(400000, 100000, 500000)
  assert.equal(get('upstream').textContent, '29.6')
  assert.equal(get('cost').textContent, '¥2.96')
  assert.equal(rows()[0][3], '¥3')
  assert.deepEqual(rows()[1].slice(3), ['¥2.75', '-7.6%', '36,000,000'])
  assert.equal(rows()[2][1], '23.68')
  assert.equal(rows()[2][4], '37.5%')
  assert.equal(rows()[3][4], '31.8%')
})

test('counts cache writes separately and switches between standard, long and fast rates', t => {
  const { get, setUsage, render } = calculator(t)
  setUsage(0, 0, 0, 1000000, 1000000)
  assert.equal(get('cost').textContent, '¥12')
  setUsage(900000, 100000)
  assert.equal(get('cost').textContent, '¥4.48')
  get('model').value = 'GPT-6.3 Astra · 272k+'
  render()
  assert.equal(get('cost').textContent, '¥8.16')
  get('model').value = 'GPT-6.3 Astra · Fast · 0–272k'
  render()
  assert.equal(get('cost').textContent, '¥8.96')
})

test('invalid input hides stale results and reset restores the defaults', async t => {
  const { get, setUsage, render } = calculator(t)
  setUsage(0)
  assert.equal(get('results').hidden, true)
  setUsage(100)
  get('exchange').value = 0
  render()
  assert.equal(get('results').hidden, true)
  get('inputs').reset()
  await Promise.resolve()
  assert.equal(get('results').hidden, false)
  assert.equal(get('count').textContent, '1,000,000')
})
