import { describe, expect, it, vi } from 'vitest'
import { planCodexImport, saveCodexConfig, readCodexConfig } from '../codexDirectImport'

const url = 'https://example.org/v1/'
const key = 'sk-placeholder'

describe('direct Codex import', () => {
  it('adds a default model and provider only once and replaces only the key on repeat', () => {
    const first = planCodexImport('', url, key)
    expect(first.next).toContain('model = "gpt-6.1-sol"')
    expect(first.next).toContain('base_url = "https://example.org/v1"')
    expect(first.next).toContain('wire_api = "responses"')
    const second = planCodexImport(first.next, 'https://example.org', 'sk-next')
    expect(second.updating).toBe(true)
    expect(second.next).toBe(first.next.replace(key, 'sk-next'))
    expect(planCodexImport(second.next, url, 'sk-next').next).toBe(second.next)
  })

  it('preserves BOM, Unicode, comments, CRLF, quoted names, profiles, MCP and custom providers', () => {
    const source = [
      '\uFEFF# 配置 🌍', '"model_provider" = "mine" # active', "model = 'local'",
      'note = """', 'model_provider = "example"', '"""',
      '[model_providers."syncora"]', 'env_key = "PRIVATE"', '[model_providers.mine]',
      'name = "Local"', '[profiles.work]', 'model_provider = "mine"',
      '[mcp_servers.tools]', 'args = ["a", "b"]', '[features]', 'goals = true'
    ].join('\r\n')
    const result = planCodexImport(source, url, key)
    expect(result.provider).toBe('syncora_2')
    expect(result.model).toBe('local')
    expect(result.next.startsWith(source.replace('"mine" # active', '"syncora_2" # active'))).toBe(true)
    expect(result.next.replaceAll('\r\n', '')).not.toContain('\n')
    expect(planCodexImport(result.next, url, 'sk-next').next).toBe(result.next.replace(key, 'sk-next'))
  })

  it('does not send a new key to a previous endpoint or change its credentials', () => {
    const first = planCodexImport('', url, key)
    const second = planCodexImport(first.next, 'https://other.example', 'sk-next')
    expect(second.provider).toBe('syncora_2')
    expect(second.next).toContain(first.next.slice(first.next.indexOf('[model_providers.')))
  })

  it.each(['[bad', 'model = "a"\nmodel = "b"', 'model_provider = 1', 'model_providers = {}'])('rejects ambiguous or invalid input %s', text => {
    expect(() => planCodexImport(text, url, key)).toThrow()
  })

  it('rejects non-local HTTP endpoints', () => {
    expect(() => planCodexImport('', 'http://example.org', key)).toThrow()
  })

  it('aborts when the file changed after preview', async () => {
    const stream = { abort: vi.fn(), write: vi.fn(), close: vi.fn() }
    const handle = {
      name: 'config.toml',
      getFile: async () => ({ arrayBuffer: async () => new TextEncoder().encode('# changed').buffer }),
      createWritable: async () => stream
    } as unknown as FileSystemFileHandle
    expect(await saveCodexConfig(handle, planCodexImport('', url, key))).toBe(false)
    expect(stream.abort).toHaveBeenCalled()
    expect(stream.write).not.toHaveBeenCalled()
    expect(stream.close).not.toHaveBeenCalled()
  })

  it('discards staged changes if another editor saves during the write', async () => {
    let content = ''
    const stream = { abort: vi.fn(), write: async () => { content = '# external' }, close: vi.fn() }
    const handle = {
      name: 'config.toml',
      getFile: async () => ({ arrayBuffer: async () => new TextEncoder().encode(content).buffer }),
      createWritable: async () => stream
    } as unknown as FileSystemFileHandle
    expect(await saveCodexConfig(handle, planCodexImport('', url, key))).toBe(false)
    expect(stream.abort).toHaveBeenCalledOnce()
    expect(stream.close).not.toHaveBeenCalled()
  })

  it('rejects different filenames before reading', async () => {
    await expect(readCodexConfig({ name: 'auth.json' } as FileSystemFileHandle)).rejects.toThrow('Wrong file')
  })
})
