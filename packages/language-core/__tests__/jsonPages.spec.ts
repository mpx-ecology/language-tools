import path from 'node:path'
import * as ts from 'typescript'
import { expect, it } from 'vitest'
import { parsePages } from '../src/utils/parseJsonPages'
import { forEachEmbeddedCode } from '../src'
import { createTestLanguageService } from './utils/createTestLanguageService'

function parse(source: string) {
  return parsePages(
    ts,
    ts.createSourceFile('config.js', source, ts.ScriptTarget.Latest),
    'js',
  )
}

it('follows exported page and package expressions without collecting unrelated pages', () => {
  const source = `
    const unused = { pages: ['unused'] }
    const page = './index'
    const pages = flag ? [page] : (flag && ['./other'])
    const root = 'pages/tab'
    const extra = ['sub/home']
    const tab = { root, pages: [page, ...extra].concat(flag && ['./detail']) }
    const packages = flag ? [tab] : [{ root: 'output', srcRoot: './src', pages: ['home'] }]
    const config = {
      pages,
      window: { pages: ['window'] },
      subPackages: [...packages].concat(flag && [{ root: 'last', pages: ['end'] }]),
    }
    module.exports = config
  `
  const pages = parse(source)
  expect(pages.map(page => page.text)).toEqual([
    './index',
    './other',
    './index',
    'sub/home',
    './detail',
    'home',
    'end',
  ])
  expect(pages.map(page => page.pathPrefix)).toEqual([
    undefined,
    undefined,
    './pages/tab/',
    './pages/tab/',
    './pages/tab/',
    './src/',
    './last/',
  ])
  for (const page of pages) {
    expect(
      source.slice(page.offset + 1, page.offset + 1 + page.text.length),
    ).toBe(page.text)
  }
})

it('preserves the original span of escaped strings and ignores unrelated nested pages', () => {
  const source = String.raw`module.exports = {
    subPackages: null,
    subpackages: [{ root: "tab", pages: ["foo\u002Dbar"], custom: { pages: ["ignored"] } }],
  }`
  const pages = parse(source)
  expect(pages).toHaveLength(1)
  expect(pages[0].text).toBe('foo-bar')
  expect(source.slice(...pages[0].sourceRange!)).toBe(String.raw`foo\u002Dbar`)
})

it('respects package precedence, rejects invalid roots and stops on cyclic bindings', () => {
  const pages = parse(`
    const cyclic = [...cyclic, 'ok']
    module.exports = {
      subPackages: [
        { root: './bad', srcRoot: 'src', pages: ['bad'] },
        { srcRoot: 'no-target', pages: ['skipped'] },
        { root: dynamic(), pages: ['unknown'] },
        { tarRoot: 'output', srcRoot: 'src', pages: cyclic },
      ],
      subpackages: [{ root: 'ignored', pages: ['ignored'] }],
    }
  `)
  expect(pages.map(page => page.text)).toEqual(['ok'])
})

it('maps just the original literal once even when multiple packages share it', () => {
  const service = createTestLanguageService()
  try {
    const source = `<script name="json">\r\nconst pages = ['./item']
module.exports = { subpackages: [{root: 'one', pages}, {root: 'two', pages}] }
</script>`
    service.updateFile('index.mpx', source)
    const { root, code } = service.getServiceScript('index.mpx')
    const script = [...forEachEmbeddedCode(root)].find(
      code => code.id === 'script_ts',
    )!
    const mappings = script.mappings.filter(m =>
      m.sourceOffsets.includes(source.indexOf('./item')),
    )
    expect(mappings).toHaveLength(1)
    const [mapping] = mappings
    expect(mapping.data).toMatchObject({
      completion: true,
      verification: false,
      semantic: false,
      navigation: false,
    })
    expect(mapping.lengths).toEqual(['./item'.length])
    const [start] = mapping.generatedOffsets
    expect(code.slice(start, start + mapping.lengths[0])).toBe('./item')
    expect(code.slice(0, start)).toMatch(/\.\/one\/$/)
    expect(root.sfc.json?.resolvedPages?.errors).toHaveLength(1)
  } finally {
    service.dispose()
  }
})

it('keeps exact and wildcard tsconfig aliases intact in subpackage imports', () => {
  const service = createTestLanguageService(
    path.join(__dirname, 'fixtures/platform-components'),
  )
  try {
    service.updateFile(
      'index.mpx',
      `<script name="json">
module.exports = { subPackages: [{root:'tab', pages:['@panel?x', '@components/pa', '@panel-other']}] }
</script>`,
    )
    const { code } = service.getServiceScript('index.mpx')
    expect(code).toContain("from '@panel?x'")
    expect(code).toContain("from '@components/pa'")
    expect(code).toContain("from './tab/@panel-other'")
  } finally {
    service.dispose()
  }
})

it('does not infer the source directory from only the static branch', () => {
  const pages = parse(`
    const cycle = cycle
    module.exports = { subPackages: [
      { root: flag ? 'a' : dynamic(), pages: ['dynamic-root'] },
      { root: 'b', srcRoot: flag ? 'src' : getRoot(), pages: ['dynamic-source'] },
      { root: 'c', srcRoot: flag ? 'src' : missing, pages: ['missing'] },
      { root: 'd', srcRoot: flag ? 'src' : cycle, pages: ['cycle'] },
      { root: 'e', srcRoot: flag && 'src', pages: ['conditional'] },
      { root: 'f', srcRoot: flag ? 'src' : 'src', pages: ['known'] },
    ] }
  `)
  expect(pages.map(p => [p.text, p.pathPrefix])).toEqual([['known', './src/']])
})

it('falls back for falsy sources, respects shadowing and normalizes dot directories', () => {
  const pages = parse(`
    const empty = false
    module.exports = { subpackages: [
      { root: 'a', srcRoot: undefined, pages: ['one'] },
      { root: 'b', srcRoot: empty, pages: ['two'] },
      { root: 'c', srcRoot: flag ? null : '', pages: ['three'] },
      { root: 'd', srcRoot: '.', pages: ['four'] },
      { root: 'e', srcRoot: './', pages: ['five'] },
    ] }
    if (flag) {
      const undefined = 'shadow'
      module.exports = { subPackages: [{root:'out',srcRoot:undefined,pages:['six']}] }
    }
  `)
  expect(pages.map(p => p.pathPrefix)).toEqual([
    './a/',
    './b/',
    './c/',
    './',
    './',
    './shadow/',
  ])
})

it('follows writes on the exported binding and merges Object.assign in order', () => {
  const pages = parse(`
    const base = { pages: ['old'] }
    const cfg = {}
    cfg.pages = ['main']
    const tab = {root:'tab'}
    tab.pages = ['home']
    cfg['subPackages'] = [tab]
    { const cfg = {}; cfg.pages = ['unrelated'] }
    const unused = {}
    Object.assign(unused, { pages: ['unused'] })
    module.exports = Object.assign({}, base, cfg, { window: { pages: ['nested'] } })
  `)
  expect(pages.map(p => [p.text, p.pathPrefix])).toEqual([
    ['main', undefined],
    ['home', './tab/'],
  ])
})

it('ignores detached CommonJS exports and follows standalone writes on the exported object', () => {
  const pages = parse(`
    exports.pages = ['detached']
    const cfg = {}
    Object.assign(cfg, { pages: ['main'] })
    module.exports = cfg
    exports.pages = ['still-detached']
    module.exports.subPackages = [{ root: 'tab', srcRoot: '.', pages: ['./home'] }]
  `)
  expect(pages.map(p => [p.text, p.pathPrefix])).toEqual([
    ['main', undefined],
    ['./home', undefined],
  ])
})

it.each(['module.exports', 'exports'])(
  'supports direct writes through %s',
  target => {
    const pages = parse(`
    ${target}.pages = ['./main']
    Object.assign(${target}, { subpackages: [{root:'tab', pages:['home']}] })
    function helper(exports) { exports.pages = ['./not-an-export'] }
  `)
    expect(pages.map(p => p.text)).toEqual(['./main', 'home'])
  },
)

it('keeps both conditional spreads with the corresponding package directories', () => {
  const pages = parse(`
    const cfg = {
      ...(flag ? {pages:['a']} : {pages:['b']}),
      ...(dev ? {subPackages:[{root:'dev', pages:['first']}]} :
        {subpackages:[{...(flag ? {root:'one', pages:['second']} : {root:'two', pages:['third']})}]})
    }
    module.exports = cfg
  `)
  expect(pages.map(p => [p.text, p.pathPrefix])).toEqual(
    expect.arrayContaining([
      ['a', undefined],
      ['b', undefined],
      ['first', './dev/'],
      ['second', './one/'],
      ['third', './two/'],
    ]),
  )
  expect(pages).toHaveLength(5)
})
