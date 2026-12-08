import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultConstraints, sanitizeConstraints, defaultWorkspace, loadWorkspace, saveWorkspace, constraintFingerprint, createCalendar } from '../frontend/src/lib/trip-agent-state.js'

function storage() {
  const data = new Map()
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, value) }
}
const constraints = (changes = {}) => ({ ...defaultConstraints(), date: '2026-12-09', people: 2, city: '上海', origin: '复旦大学', destination: '东方明珠', arrival_time: '14:00', departure_time: '12:00', ...changes })

test('constraints validate dates, times and valid zero values; zero travel is invalid', () => {
  const clean = sanitizeConstraints({ ...constraints(), people: '3', budget_cny: '0', meal_minutes: 0, travel_minutes: '0', arrival_next_day: true })
  assert.equal(clean.people, 3)
  assert.equal(clean.budget_cny, 0)
  assert.equal(clean.meal_minutes, 0)
  assert.equal(clean.travel_minutes, null)
  assert.equal(clean.arrival_next_day, true)
  const bad = sanitizeConstraints({ date: '2026-02-29', arrival_time: '24:00', departure_time: '9:30', people: 21, budget_cny: -1, transport: 'teleport', travel_minutes: Infinity })
  assert.equal(bad.date, '')
  assert.equal(bad.arrival_time, '')
  assert.equal(bad.departure_time, '')
  assert.equal(bad.people, 1)
  assert.equal(bad.budget_cny, null)
  assert.equal(bad.transport, 'transit')
  assert.equal(bad.travel_minutes, null)
  assert.equal(sanitizeConstraints({ date: '2028-02-29' }).date, '2028-02-29')
  assert.equal(sanitizeConstraints({ date: '1900-02-29' }).date, '')
  assert.equal(sanitizeConstraints({ date: '2000-02-29' }).date, '2000-02-29')
})

test('persisted constraints match backend field limits', () => {
  const good = sanitizeConstraints({ city: 'a'.repeat(160), origin: 'b'.repeat(160), destination: 'c'.repeat(160), meal_place: 'd'.repeat(160), budget_cny: 1000000, meal_minutes: 240, travel_minutes: 1440 })
  assert.equal(good.city.length, 160)
  assert.equal(good.budget_cny, 1000000)
  assert.equal(good.meal_minutes, 240)
  assert.equal(good.travel_minutes, 1440)
  const bad = sanitizeConstraints({ city: 'a'.repeat(161), origin: 'b'.repeat(161), destination: 'c'.repeat(161), meal_place: 'd'.repeat(161), budget_cny: 1000001, meal_minutes: 241, travel_minutes: 1441 })
  for (const field of ['city', 'origin', 'destination', 'meal_place']) assert.equal(bad[field].length, 160)
  assert.equal(bad.budget_cny, null)
  assert.equal(bad.meal_minutes, 45)
  assert.equal(bad.travel_minutes, null)
  assert.equal(sanitizeConstraints({ travel_minutes: 1 }).travel_minutes, 1)
})

test('memory is reused for a later task and user corrections replace earlier values', () => {
  const memory = storage()
  const first = { ...defaultWorkspace(), goal: '午餐后去东方明珠', constraints: constraints({ budget_cny: 200, include_meal: true, meal_place: '食堂' }) }
  assert.deepEqual(saveWorkspace(memory, first), { ok: true, error: '' })
  const restored = loadWorkspace(memory)
  assert.equal(restored.error, '')
  assert.deepEqual(restored.state.constraints, first.constraints)
  const second = { ...restored.state, goal: '现在安排路线', constraints: { ...restored.state.constraints, people: 3 } }
  saveWorkspace(memory, second)
  const next = loadWorkspace(memory).state
  assert.equal(next.goal, '现在安排路线')
  assert.equal(next.constraints.people, 3)
  assert.equal(next.constraints.budget_cny, 200)
  assert.equal(next.constraints.date, first.constraints.date)
})

test('scope isolates guests and users and never writes original preferences or credentials', () => {
  const memory = storage()
  memory.setItem('china-companion-preferences-v3', 'original')
  saveWorkspace(memory, { goal: 'guest goal', constraints: constraints(), password: 'do-not-store', token: 'do-not-store', confirmed: 'old', exported: true }, 'guest')
  saveWorkspace(memory, { goal: 'private user plan', constraints: constraints({ people: 4 }) }, 'user-1')
  assert.equal(loadWorkspace(memory, 'guest').state.goal, 'guest goal')
  assert.equal(loadWorkspace(memory, 'user-1').state.constraints.people, 4)
  assert.equal(loadWorkspace(memory, 'user-2').state.goal, '')
  assert.equal(memory.getItem('china-companion-preferences-v3'), 'original')
  assert(![...memory.data.values()].join('').includes('do-not-store'))
  assert.equal(loadWorkspace(memory).state.confirmed, null)
  assert.equal(loadWorkspace(memory).state.exported, null)
  assert.equal(loadWorkspace(memory, null).error, 'invalid_scope')
  assert.equal(saveWorkspace(memory, {}, '').error, 'invalid_scope')
})

test('corrupt, outdated and unavailable storage are reported without resurrecting confirmations', () => {
  const memory = storage()
  memory.setItem('tripstep-agent-v1:guest', '{bad json')
  assert.equal(loadWorkspace(memory).error, 'storage_invalid')
  memory.setItem('tripstep-agent-v1:guest', JSON.stringify({ version: 2, goal: 'old', constraints: constraints() }))
  assert.equal(loadWorkspace(memory).error, 'storage_version_unsupported')
  memory.setItem('tripstep-agent-v1:guest', JSON.stringify({ version: 1, goal: 'restored', constraints: constraints(), confirmed: 'pretend success', exported: true }))
  assert.equal(loadWorkspace(memory).state.confirmed, null)
  assert.equal(loadWorkspace(memory).state.exported, null)
  assert.equal(loadWorkspace(null).error, 'storage_unavailable')
  assert.equal(loadWorkspace({ getItem() { throw new Error('denied') } }).error, 'storage_unavailable')
  assert.deepEqual(saveWorkspace({ setItem() { throw new Error('full') } }, {}), { ok: false, error: 'storage_write_failed' })
})

test('every known constraint edit invalidates confirmation, including edits to invalid values', () => {
  const original = constraints()
  const before = constraintFingerprint('travel', original)
  const reverseKeys = Object.fromEntries(Object.entries(original).reverse())
  assert.equal(constraintFingerprint('travel', reverseKeys), before)
  assert.notEqual(constraintFingerprint('new goal', original), before)
  for (const [key, value] of Object.entries(original)) {
    const changed = typeof value === 'boolean' ? !value : typeof value === 'number' ? value + 1 : value === null ? 0 : value + 'changed'
    assert.notEqual(constraintFingerprint('travel', { ...original, [key]: changed }), before, key)
  }
  const one = constraints({ people: 1 })
  assert.notEqual(constraintFingerprint('travel', one), constraintFingerprint('travel', { ...one, people: 0 }))
  assert.equal(constraintFingerprint('travel', original), constraintFingerprint('travel', { ...original, unrelated: 'ignored' }))
})

test('calendar uses China time independently from host timezone and has stable UID', () => {
  const input = { goal: '去东方明珠', constraints: constraints(), planId: 'plan-1', source: 'map_estimate', verified: true, reviewed: true, generatedAt: '2026-12-08T01:00:00Z' }
  const result = createCalendar(input)
  const unfolded = result.content.replace(/\r\n /g, '')
  assert.equal(result.filename, 'TripStep-2026-12-09.ics')
  assert(unfolded.includes('DTSTART:20261209T060000Z\r\n'))
  assert(unfolded.includes('DTEND:20261209T070000Z\r\n'))
  assert(unfolded.includes('DTSTAMP:20261208T010000Z\r\n'))
  assert(unfolded.includes('不代表已预约、购票或付款'))
  assert(unfolded.includes('地图接口预计'))
  assert(unfolded.includes('用户已核对行程条件'))
  assert.equal(createCalendar({ ...input, generatedAt: '2026-12-09T00:00:00Z' }).uid, result.uid)
  assert.notEqual(createCalendar({ ...input, constraints: constraints({ arrival_time: '15:00' }) }).uid, result.uid)
  assert.notEqual(createCalendar({ ...input, planId: 'plan-2' }).uid, result.uid)
  assert.equal(result.content.replace(/\r\n/g, '').includes('\n'), false)
  assert(result.content.endsWith('END:VCALENDAR\r\n'))
})

test('next-day arrival and departure-only draft export are explicit', () => {
  const arrival = createCalendar({ constraints: constraints({ date: '2026-12-31', arrival_time: '00:30', departure_time: '23:50', arrival_next_day: true }), source: 'user_estimate' })
  assert(arrival.content.replace(/\r\n /g, '').includes('DTSTART:20261231T163000Z'))
  assert(arrival.content.replace(/\r\n /g, '').includes('用户手动估算'))
  const departure = createCalendar({ constraints: constraints({ arrival_time: '', departure_time: '00:15', arrival_next_day: true }) })
  assert(departure.content.includes('DTSTART:20261208T161500Z'))
  assert(departure.content.replace(/\r\n /g, '').includes('尚未查询'))
})

test('reviewed conditions are independent of map verification for manual estimates', () => {
  const manual = createCalendar({ constraints: constraints(), source: 'user_estimate', reviewed: true, verified: false }).content.replace(/\r\n /g, '')
  assert(manual.includes('用户已核对行程条件'))
  assert(manual.includes('用户手动估算'))
  assert(manual.includes('未经地图核验'))
  assert(!manual.includes('尚待用户核对'))
  const unreviewed = createCalendar({ constraints: constraints(), source: 'map_estimate', reviewed: false, verified: true }).content.replace(/\r\n /g, '')
  assert(unreviewed.includes('行程条件尚待用户核对'))
  assert(!unreviewed.includes('用户已核对行程条件'))
})

test('itinerary is included as a summary without changing the destination reminder event', () => {
  const result = createCalendar({
    goal: '午餐后参观', constraints: constraints({ include_meal: true }), source: 'map_estimate', verified: true, reviewed: true,
    itinerary: { mealName: '食堂,东门', schedule: { departure_at: '2026-12-09T12:00:00+08:00', arrival_at: '2026-12-09T05:30:00Z', deadline_at: '2026-12-09T14:00:00+08:00', travel_minutes: 45, meal_minutes: 45, total_minutes: 90 } },
  })
  const text = result.content.replace(/\r\n /g, '')
  assert(text.includes('计划餐厅：食堂\\,东门'))
  assert(text.includes('预计到达：2026-12-09 13:30（北京时间）'))
  assert(text.includes('合计预计：90 分钟'))
  assert(text.includes('仅为目的地到达提醒，不是完整路线导航'))
  assert(text.includes('DTSTART:20261209T060000Z'))
  assert(!text.includes('DTSTART:20261209T053000Z'))
  const fallback = createCalendar({ constraints: constraints({ include_meal: true, meal_place: '用户选定餐厅' }), itinerary: { schedule: { arrival_at: 'not a date', total_minutes: -2 } } }).content.replace(/\r\n /g, '')
  assert(fallback.includes('用户选定餐厅'))
  assert(!fallback.includes('not a date'))
  assert(!fallback.includes('合计预计：-2'))
})

test('calendar text is escaped and folded at UTF-8 boundaries, without injected properties', () => {
  const goal = '参观,选项;路径\\主题\nBEGIN:FAKE\n' + '中文旅行日历🌏'.repeat(30)
  const result = createCalendar({ goal, constraints: constraints({ destination: '展览;北门,入口\\A' }), generatedAt: '2026-12-08T00:00:00Z' })
  const unfolded = result.content.replace(/\r\n /g, '')
  assert(unfolded.includes('参观\\,选项\\;路径\\\\主题\\nBEGIN:FAKE\\n'))
  assert(unfolded.includes('LOCATION:展览\\;北门\\,入口\\\\A'))
  assert(!result.content.includes('\r\nBEGIN:FAKE'))
  for (const line of result.content.split('\r\n')) assert(Buffer.byteLength(line, 'utf8') <= 75)
  assert(!result.content.includes('\ufffd'))
})

test('incomplete or invalid calendar details do not create a pretend completed plan', () => {
  assert.throws(() => createCalendar({ constraints: constraints({ date: '2026-02-30' }) }), /invalid_calendar_date/)
  assert.throws(() => createCalendar({ constraints: constraints({ destination: '' }) }), /missing_calendar_destination/)
  assert.throws(() => createCalendar({ constraints: constraints({ arrival_time: '', departure_time: '' }) }), /missing_calendar_time/)
  assert.throws(() => createCalendar({ constraints: constraints({ arrival_time: '25:00' }) }), /invalid_calendar_time/)
})
