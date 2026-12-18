// Edits to files that hold other things: our entries in a JSON object, and our fenced block in a text. Each edit has
// its reverse, and none of them touches the disk.

export const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v)

export function setIn(obj, keys, value) {
  const [k, ...rest] = keys
  return { ...obj, [k]: rest.length ? setIn(isObject(obj[k]) ? obj[k] : {}, rest, value) : value }
}

/** Removes obj[keys...], and each container that it leaves empty. */
export function dropIn(obj, keys) {
  const [k, ...rest] = keys
  if (!isObject(obj) || !(k in obj)) return obj
  const next = { ...obj }
  if (rest.length) {
    next[k] = dropIn(obj[k], rest)
    if (isObject(next[k]) && Object.keys(next[k]).length === 0) delete next[k]
  } else delete next[k]
  return next
}

export const addTo = (obj, key, item) => {
  const list = Array.isArray(obj[key]) ? obj[key] : []
  return list.includes(item) ? obj : { ...obj, [key]: [...list, item] }
}
export const removeFrom = (obj, key, item) => {
  if (!Array.isArray(obj[key]) || !obj[key].includes(item)) return obj
  const list = obj[key].filter((x) => x !== item)
  const next = { ...obj, [key]: list }
  if (list.length === 0) delete next[key]
  return next
}

export const allow = (rule) => (o) => ({ ...o, permissions: addTo(isObject(o.permissions) ? o.permissions : {}, "allow", rule) })
export const disallow = (rule) => (o) => {
  if (!isObject(o.permissions)) return o
  const permissions = removeFrom(o.permissions, "allow", rule)
  const next = { ...o, permissions }
  if (Object.keys(permissions).length === 0) delete next.permissions
  return next
}

const ours = (v) => JSON.stringify(v ?? null).includes("hartlib-hook.mjs")

/** Adds one entry to hooks[event], in the place of the one an earlier install left there. */
export const hook = (event, entry) => (o) => {
  const hooks = isObject(o.hooks) ? o.hooks : {}
  const held = Array.isArray(hooks[event]) ? hooks[event] : []
  const at = held.findIndex(ours)
  const next = at < 0 ? [...held, entry] : held.flatMap((e, i) => (i === at ? [entry] : ours(e) ? [] : [e]))
  return { ...o, hooks: { ...hooks, [event]: next } }
}
export const unhook = (event) => (o) => {
  if (!isObject(o.hooks) || !Array.isArray(o.hooks[event]) || !o.hooks[event].some(ours)) return o
  const kept = o.hooks[event].filter((e) => !ours(e))
  const hooks = { ...o.hooks, [event]: kept }
  if (kept.length === 0) delete hooks[event]
  const next = { ...o, hooks }
  if (Object.keys(hooks).length === 0) delete next.hooks
  // A hooks file that held only our hook is left with its version number and nothing else.
  return Object.keys(next).every((k) => k === "version") ? {} : next
}

const FENCE = {
  toml: ["# >>> hartlib >>>", "# <<< hartlib <<<"],
  md: ["<!-- >>> hartlib >>> -->", "<!-- <<< hartlib <<< -->"],
}

/** Puts the fenced block into the text: in place if it is there already, at the end otherwise. */
export function withBlock(text, style, body) {
  const [begin, end] = FENCE[style]
  const block = `${begin}\n${body.trim()}\n${end}`
  const i = text.indexOf(begin)
  const j = text.indexOf(end)
  if (i >= 0 && j > i) return text.slice(0, i) + block + text.slice(j + end.length)
  const base = text.replace(/\s+$/, "")
  return `${(base ? `${base}\n\n` : "") + block}\n`
}
/** What stands inside our fence, or undefined when it is not there. */
export function blockIn(text, style) {
  const [begin, end] = FENCE[style]
  const i = text.indexOf(begin)
  const j = text.indexOf(end)
  return i >= 0 && j > i ? text.slice(i + begin.length, j).trim() : undefined
}
export function withoutBlock(text, style) {
  const [begin, end] = FENCE[style]
  const i = text.indexOf(begin)
  const j = text.indexOf(end)
  if (i < 0 || j < i) return text
  const rest = `${text.slice(0, i).replace(/\s+$/, "")}\n${text.slice(j + end.length).replace(/^\s+/, "\n")}`
  return rest.trim() ? `${rest.replace(/\s+$/, "")}\n` : ""
}
