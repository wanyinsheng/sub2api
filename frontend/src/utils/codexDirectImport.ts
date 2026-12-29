import { parseTOML, type AST } from 'toml-eslint-parser'
import { OPENAI_CC_SWITCH_CODEX_MODEL } from './ccswitchImport'

export type CodexHandle = FileSystemFileHandle & {
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
}

function codexEndpoint(base: string) {
  const url = new URL(base)
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Invalid endpoint')
  }
  return url.href.replace(/\/+$/, '').replace(/\/v1$/, '') + '/v1'
}

function pathOf(node: AST.TOMLKeyValue | AST.TOMLTable) {
  return node.key.keys.map(k => k.type === 'TOMLBare' ? k.name : k.value)
}

function stringField(nodes: (AST.TOMLKeyValue | AST.TOMLTable)[], key: string) {
  for (const node of nodes) {
    const path = pathOf(node)
    if (path[0] !== key) continue
    if (path.length !== 1 || node.type !== 'TOMLKeyValue' ||
        node.value.type !== 'TOMLValue' || node.value.kind !== 'string') throw new Error('Invalid field')
    return node.value
  }
}

// Edit value spans only. Re-serializing the document would lose comments and formatting.
export function planCodexImport(source: string, base: string, apiKey: string) {
  if (!/^[!-~]+$/.test(apiKey)) throw new Error('Invalid key')
  const endpoint = codexEndpoint(base)
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
  const text = source.slice(bom.length)
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const nodes = parseTOML(text).body[0].body
  const current = stringField(nodes, 'model_provider')
  const model = stringField(nodes, 'model')
  const used = new Set<string>()
  let provider = 'syncora'
  let token: AST.TOMLStringValue | undefined
  for (const node of nodes) {
    const [root, id, ...rest] = pathOf(node)
    if (root !== 'model_providers') continue
    if ((!id && node.type === 'TOMLKeyValue') || (node.type === 'TOMLTable' && node.kind === 'array' && !rest.length)) {
      throw new Error('Unsupported provider map')
    }
    if (id) used.add(id)
    if (node.type !== 'TOMLTable' || rest.length || !/^syncora(_\d+)?$/.test(id)) continue
    // Never claim a user's existing provider just because its name matches.
    const header = text.slice(node.range[0]).split(/\r?\n/, 1)[0]
    if (header !== '[model_providers.' + id + '] # Syncora direct import') continue
    if (stringField(node.body, 'base_url')?.value !== endpoint) continue
    const existing = stringField(node.body, 'experimental_bearer_token')
    if (!existing || node.body.some(item => ['auth', 'env_key', 'gateway_oauth'].includes(pathOf(item)[0]))) {
      throw new Error('Conflicting authentication')
    }
    provider = id
    token = existing
    break
  }
  if (!token) {
    for (let i = 2; used.has(provider); i++) provider = 'syncora_' + i
  }

  let next = text
  // The top-level selector always precedes the provider table.
  if (token) next = next.slice(0, token.range[0]) + JSON.stringify(apiKey) + next.slice(token.range[1])
  if (current) {
    if (current.value !== provider) next = next.slice(0, current.range[0]) + JSON.stringify(provider) + next.slice(current.range[1])
  } else {
    next = 'model_provider = ' + JSON.stringify(provider) + nl + next
  }
  if (!model) next = 'model = ' + JSON.stringify(OPENAI_CC_SWITCH_CODEX_MODEL) + nl + next
  if (!token) {
    next += (next.endsWith('\n') ? nl : nl + nl) + [
      '[model_providers.' + provider + '] # Syncora direct import',
      'name = "Syncora"',
      'base_url = ' + JSON.stringify(endpoint),
      'wire_api = "responses"',
      'supports_websockets = false',
      'requires_openai_auth = false',
      'experimental_bearer_token = ' + JSON.stringify(apiKey),
      ''
    ].join(nl)
  }
  parseTOML(next)
  return { source, next: bom + next, provider, endpoint, model: model?.value ?? OPENAI_CC_SWITCH_CODEX_MODEL, updating: !!token }
}

export async function readCodexConfig(handle: FileSystemFileHandle) {
  if (handle.name !== 'config.toml') throw new Error('Wrong file')
  const file = await handle.getFile()
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
}

export async function saveCodexConfig(handle: FileSystemFileHandle, plan: ReturnType<typeof planCodexImport>) {
  const stream = await handle.createWritable({ mode: 'exclusive' } as FileSystemCreateWritableOptions)
  try {
    if (await readCodexConfig(handle) !== plan.source) {
      await stream.abort()
      return false
    }
    await stream.write(plan.next)
    // The stream stays staged until close. Don't commit over an external edit.
    if (await readCodexConfig(handle) !== plan.source) {
      await stream.abort()
      return false
    }
    await stream.close()
    return true
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
}
