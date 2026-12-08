// Travel-plan memory is isolated from the existing chat and language preferences.
// These fingerprints invalidate UI confirmations; they are not security tokens.
const STORAGE_PREFIX = 'tripstep-agent-v1:'
const encoder = new TextEncoder()

export function defaultConstraints() {
  return {
    date: '', people: 1, city: '', origin: '', destination: '',
    arrival_time: '', departure_time: '', arrival_next_day: false,
    budget_cny: null, transport: 'transit', meal_place: '', meal_minutes: 45,
    travel_minutes: null, include_meal: false,
  }
}

function isRecord(value) { return value !== null && typeof value === 'object' && !Array.isArray(value) }
function goalText(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, 4000) : ''
}
function placeText(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : ''
}
function numberValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || !/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim())) return null
  const number = Number(value.trim())
  return Number.isFinite(number) ? number : null
}
function boundedNumber(value, min, max, fallback, integer = false) {
  const number = numberValue(value)
  return number !== null && number >= min && number <= max && (!integer || Number.isInteger(number)) ? number : fallback
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1) return false
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}
function validTime(value) { return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) }

export function sanitizeConstraints(input) {
  const value = isRecord(input) ? input : {}
  const defaults = defaultConstraints()
  return {
    date: validDate(value.date) ? value.date : '',
    people: boundedNumber(value.people, 1, 20, defaults.people, true),
    city: placeText(value.city), origin: placeText(value.origin), destination: placeText(value.destination),
    arrival_time: validTime(value.arrival_time) ? value.arrival_time : '',
    departure_time: validTime(value.departure_time) ? value.departure_time : '',
    arrival_next_day: value.arrival_next_day === true,
    budget_cny: boundedNumber(value.budget_cny, 0, 1000000, null),
    transport: ['transit', 'walking'].includes(value.transport) ? value.transport : defaults.transport,
    meal_place: placeText(value.meal_place),
    meal_minutes: boundedNumber(value.meal_minutes, 0, 240, defaults.meal_minutes, true),
    travel_minutes: boundedNumber(value.travel_minutes, 1, 1440, null, true),
    include_meal: value.include_meal === true,
  }
}

export function defaultWorkspace() {
  return { version: 1, goal: '', constraints: defaultConstraints(), confirmed: null, exported: null, updatedAt: '' }
}
function workspaceKey(scope) {
  if (typeof scope !== 'string' || !scope.trim() || scope.length > 160 || /[\u0000-\u001f\u007f]/.test(scope)) throw new Error('invalid_scope')
  return STORAGE_PREFIX + encodeURIComponent(scope)
}
function persistentState(value) {
  const input = isRecord(value) ? value : {}
  const date = typeof input.updatedAt === 'string' && /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(input.updatedAt) && Number.isFinite(Date.parse(input.updatedAt)) ? input.updatedAt : ''
  return { version: 1, goal: goalText(input.goal), constraints: sanitizeConstraints(input.constraints), updatedAt: date }
}

export function loadWorkspace(storage, scope = 'guest') {
  const state = defaultWorkspace()
  let key
  try { key = workspaceKey(scope) } catch { return { state, error: 'invalid_scope' } }
  if (!storage || typeof storage.getItem !== 'function') return { state, error: 'storage_unavailable' }
  let raw
  try { raw = storage.getItem(key) } catch { return { state, error: 'storage_unavailable' } }
  if (raw === null || raw === undefined) return { state, error: '' }
  let value
  try { value = JSON.parse(raw) } catch { return { state, error: 'storage_invalid' } }
  if (!isRecord(value)) return { state, error: 'storage_invalid' }
  if (value.version !== 1) return { state, error: 'storage_version_unsupported' }
  if (!isRecord(value.constraints) || typeof value.goal !== 'string') return { state, error: 'storage_invalid' }
  return { state: { ...state, ...persistentState(value) }, error: '' }
}

export function saveWorkspace(storage, state, scope = 'guest') {
  let key
  try { key = workspaceKey(scope) } catch { return { ok: false, error: 'invalid_scope' } }
  if (!storage || typeof storage.setItem !== 'function') return { ok: false, error: 'storage_unavailable' }
  try {
    const value = persistentState(state)
    value.updatedAt = new Date().toISOString()
    storage.setItem(key, JSON.stringify(value))
    return { ok: true, error: '' }
  } catch { return { ok: false, error: 'storage_write_failed' } }
}

function hashText(text) {
  let value = 0xcbf29ce484222325n
  for (const byte of encoder.encode(text)) value = BigInt.asUintN(64, (value ^ BigInt(byte)) * 0x100000001b3n)
  return value.toString(16).padStart(16, '0')
}
function fingerprintValue(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : 'invalid_number'
  if (value === undefined) return 'undefined'
  return 'invalid_value'
}
export function constraintFingerprint(goal, constraints) {
  const defaults = defaultConstraints()
  const input = isRecord(constraints) ? constraints : {}
  // Keep raw known fields here: editing a valid value to an invalid value must
  // also invalidate an earlier confirmation, even if sanitizing yields a default.
  const fields = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, fingerprintValue(Object.hasOwn(input, key) ? input[key] : fallback)]))
  return 'ts1-' + hashText(JSON.stringify({ goal: typeof goal === 'string' ? goal : '', constraints: fields }))
}

function escapeCalendarText(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,')
}
function foldCalendarLine(line) {
  const lines = []
  let current = '', bytes = 0
  for (const character of line) {
    const length = encoder.encode(character).length
    if (bytes + length > 75) { lines.push(current); current = ' '; bytes = 1 }
    current += character; bytes += length
  }
  lines.push(current)
  return lines.join('\r\n')
}
function calendarStamp(date) {
  const iso = date.toISOString()
  if (!/^\d{4}-/.test(iso)) throw new Error('invalid_calendar_date')
  return iso.slice(0, 19).replace(/[-:]/g, '') + 'Z'
}
const sourceNames = {
  map_estimate: '地图接口预计', amap: '地图接口预计',
  user_estimate: '用户手动估算', manual: '用户手动估算',
  not_checked: '尚未查询',
}

function chinaDateTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return ''
  const stamp = Date.parse(value)
  if (!Number.isFinite(stamp)) return ''
  return new Date(stamp + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + '（北京时间）'
}
function itineraryDescription(itinerary, constraints) {
  const value = isRecord(itinerary) ? itinerary : {}
  const schedule = isRecord(value.schedule) ? value.schedule : {}
  const mealName = placeText(value.mealName) || constraints.meal_place
  const lines = []
  if (constraints.include_meal && mealName) lines.push('计划餐厅：' + mealName + '（请自行核对营业和预约情况）。')
  for (const [key, title] of [['departure_at', '行程出发'], ['arrival_at', '预计到达'], ['deadline_at', '最晚到达']]) {
    const text = chinaDateTime(schedule[key])
    if (text) lines.push(title + '：' + text + '。')
  }
  for (const [key, title] of [['travel_minutes', '交通预计'], ['meal_minutes', '用餐预留'], ['total_minutes', '合计预计']]) {
    const minutes = boundedNumber(schedule[key], 0, 10080, null)
    if (minutes !== null) lines.push(title + '：' + minutes + ' 分钟。')
  }
  return lines
}

export function createCalendar({ goal = '', constraints, planId = '', source = 'not_checked', verified = false, reviewed = false, generatedAt, itinerary } = {}) {
  const input = isRecord(constraints) ? constraints : {}
  const value = sanitizeConstraints(input)
  if (!value.date) throw new Error('invalid_calendar_date')
  if (!value.destination) throw new Error('missing_calendar_destination')
  if (input.arrival_time && !validTime(input.arrival_time)) throw new Error('invalid_calendar_time')
  if (input.departure_time && !validTime(input.departure_time)) throw new Error('invalid_calendar_time')
  const time = value.arrival_time || value.departure_time
  if (!time) throw new Error('missing_calendar_time')
  // Parse an explicit UTC+08:00 offset; never depend on the computer timezone.
  let start = new Date(value.date + 'T' + time + ':00+08:00')
  if (value.arrival_time && value.arrival_next_day) start = new Date(start.getTime() + 86400000)
  const end = new Date(start.getTime() + 3600000)
  const now = generatedAt ? new Date(generatedAt) : new Date()
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(now.getTime())) throw new Error('invalid_calendar_date')
  const planKey = typeof planId === 'string' ? planId.slice(0, 200) : ''
  const uid = 'tripstep-' + hashText(constraintFingerprint(goal, value) + ':' + planKey) + '@tripstep.local'
  const origin = Object.hasOwn(sourceNames, source) ? sourceNames[source] : placeText(source) || sourceNames.not_checked
  const description = [
    '行程提醒，不代表已预约、购票或付款。',
    '本文件仅为目的地到达提醒，不是完整路线导航。',
    '路线来源：' + origin + '。',
    reviewed === true ? '用户已核对行程条件；实际交通及预约结果仍需确认。' : '计划草稿，行程条件尚待用户核对。',
    ['user_estimate', 'manual'].includes(source) ? '路线时长为用户手动估算，未经地图核验。' : verified === true && ['map_estimate', 'amap'].includes(source) ? '路线时长来自地图接口的预计结果，实际交通可能变化。' : '路线结果尚未核验。',
    '人数：' + value.people + '。',
    ...(value.origin ? ['出发地：' + value.origin + '。'] : []),
    ...(value.departure_time ? ['计划出发：' + value.date + ' ' + value.departure_time + '（北京时间）。'] : []),
    ...(value.budget_cny !== null ? ['预算：人民币 ' + value.budget_cny + ' 元。'] : []),
    ...itineraryDescription(itinerary, value),
  ].join('\n')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TripStep//Travel Planner//ZH',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', 'UID:' + uid,
    'DTSTAMP:' + calendarStamp(now), 'DTSTART:' + calendarStamp(start), 'DTEND:' + calendarStamp(end),
    'SUMMARY:' + escapeCalendarText('TripStep · ' + (goalText(goal).trim() || '前往' + value.destination)),
    'LOCATION:' + escapeCalendarText(value.destination), 'DESCRIPTION:' + escapeCalendarText(description),
    'STATUS:TENTATIVE', 'SEQUENCE:0', 'END:VEVENT', 'END:VCALENDAR',
  ]
  return { filename: 'TripStep-' + value.date + '.ics', content: lines.map(foldCalendarLine).join('\r\n') + '\r\n', uid }
}
