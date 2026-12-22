import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { TextDocument } from 'vscode-languageserver-textdocument'
import { expect, it, onTestFinished } from 'vitest'
import { createJsonProject } from '../../language-server/__tests__/utils/createJsonProject'

it.each([
  ['js', 'subPackages'],
  ['js', 'subpackages'],
  ['json', 'subPackages'],
  ['json', 'subpackages'],
])('resolves %s %s relative to each source directory', async (lang, key) => {
  const project = await createJsonProject()
  onTestFinished(() => {
    project.dispose()
  })
  for (const file of [
    'a/home.mpx',
    'b/home.mpx',
    'b/sub/item.mpx',
    'b/sub/item.wx.mpx',
  ]) {
    mkdirSync(path.dirname(path.join(project.root, file)), { recursive: true })
    await project.write(file, '<template><view /></template>')
  }
  const config = JSON.stringify({
    pages: ['./panel'],
    custom: { pages: ['./not-a-page'] },
    [key]: [
      { root: 'a', pages: ['./home'] },
      { root: 'b', pages: ['./home'] },
      {
        root: 'out',
        srcRoot: './b',
        pages: ['home', 'sub/item?foo=1', './missing?x'],
      },
    ],
  })
  const tag =
    lang === 'js'
      ? 'name="json">\r\nmodule.exports = '
      : 'type="application/json">\r\n'
  const source = `<script ${tag}${config}\r\n</script>`
  await project.edit('app.mpx', source)
  const { service } = project
  const uri = project.uri('app.mpx')
  const document = TextDocument.create(uri.toString(), 'mpx', 1, source)
  const diagnostics = (await service.getDiagnostics(uri)).filter(
    d => d.source === 'mpx-json',
  )
  expect(diagnostics.map(d => document.getText(d.range))).toEqual([
    './missing?x',
  ])
  expect(diagnostics[0].message).toBe(
    "找不到对应路径文件：'./missing?x'，请检查文件路径是否正确。",
  )
  const links = await service.getDocumentLinks(uri)
  expect(links.map(l => [document.getText(l.range), l.target])).toEqual([
    ['./panel', project.uri('panel.mpx').toString()],
    ['./home', project.uri('a/home.mpx').toString()],
    ['./home', project.uri('b/home.mpx').toString()],
    ['home', project.uri('b/home.mpx').toString()],
  ])
  const position = document.positionAt(source.indexOf('sub/item') + 1)
  const definitions = await service.getDefinition(uri, position)
  expect(definitions?.map(d => d.targetUri).sort()).toEqual([
    project.uri('b/sub/item.mpx').toString(),
    project.uri('b/sub/item.wx.mpx').toString(),
  ])
  expect(
    definitions?.map(d => document.getText(d.originSelectionRange)),
  ).toEqual(['sub/item?foo=1', 'sub/item?foo=1'])
  const hover = await service.getHover(uri, position)
  const contents = JSON.stringify(hover?.contents)
  expect(contents).toContain(project.uri('b/sub/item.mpx').toString())
  expect(contents).toContain(project.uri('b/sub/item.wx.mpx').toString())
})

it.each([
  [
    'name="json"',
    "module.exports = { subPackages: [{ root: 'tab', pages: ['./home-'] }] }",
    './home-',
  ],
  [
    'type="application/json"',
    '{"subpackages":[{"root":"dist","srcRoot":"tab","pages":["home-"]}]}',
    'home-',
  ],
  [
    'name="json"',
    "module.exports = {subPackages: [{ root: 'other', pages: ['@/home-'] }]}",
    '@/home-',
  ],
  [
    'name="json"',
    "module.exports = {subPackages: [{ root: 'tab', pages: ['demo/home-'] }]}",
    'demo/home-',
  ],
])('completes only the literal in %s', async (tag, config, text) => {
  const project = await createJsonProject(
    false,
    { paths: { '@/*': ['./tab/*'] } },
    true,
    path.join(__dirname, 'fixtures/static-json'),
  )
  onTestFinished(() => {
    project.dispose()
  })
  const directory = text.startsWith('demo/') ? 'tab/node_modules/demo' : 'tab'
  mkdirSync(path.join(project.root, directory), { recursive: true })
  await project.write(
    directory + '/home-detail.mpx',
    '<template><view /></template>',
  )
  const source = `<script ${tag}>\r\n${config}\r\n</script>`
  await project.edit('app.mpx', source)
  const uri = project.uri('app.mpx')
  const document = TextDocument.create(uri.toString(), 'mpx', 1, source)
  const position = document.positionAt(source.indexOf(text) + text.length)
  const { items } = await project.service.getCompletionItems(uri, position)
  const matches = items.filter(item => item.label === 'home-detail.mpx')
  expect(matches).toHaveLength(1)
  const edit = matches[0].textEdit!
  const range = 'range' in edit ? edit.range : edit.replace
  expect(
    TextDocument.applyEdits(document, [{ range, newText: edit.newText }]),
  ).toBe(source.replace('home-', 'home-detail.mpx'))
})

it('resolves aliases and packages in each source directory without changing relative lookups', async () => {
  const project = await createJsonProject(true, {
    paths: { '@/*': ['./shared/*'] },
  })
  onTestFinished(() => {
    project.dispose()
  })
  for (const file of [
    'shared/page.mpx',
    'a/local.mpx',
    'a/node_modules/demo/home.mpx',
    'b/node_modules/demo/home.mpx',
    'b/demo/home.mpx',
  ]) {
    mkdirSync(path.dirname(path.join(project.root, file)), { recursive: true })
    await project.write(file, '<template><view /></template>')
  }
  const source = `<script name="json">
    const cfg = {}
    cfg.subPackages = [
      { root:'a', pages:['@/page?x', 'demo/home', 'local', './panel', ''] },
      { root:'b', pages:['demo/home'] },
    ]
    module.exports = cfg
  </script>`
  await project.edit('app.mpx', source)
  const uri = project.uri('app.mpx')
  const document = TextDocument.create(uri.toString(), 'mpx', 1, source)
  const links = await project.service.getDocumentLinks(uri)
  expect(links.map(l => [document.getText(l.range), l.target])).toEqual([
    ['@/page?x', project.uri('shared/page.mpx').toString()],
    ['demo/home', project.uri('a/node_modules/demo/home.mpx').toString()],
    ['local', project.uri('a/local.mpx').toString()],
    ['demo/home', project.uri('b/demo/home.mpx').toString()],
  ])
  const diagnostics = await project.service.getDiagnostics(uri)
  expect(
    diagnostics
      .filter(d => d.source === 'mpx-json')
      .map(d => document.getText(d.range)),
  ).toEqual(['./panel'])
  // A new local page supersedes the package fallback without editing app.mpx.
  mkdirSync(path.join(project.root, 'a/demo'))
  await project.write('a/demo/home.mpx', '<template><view /></template>')
  const updated = await project.service.getDocumentLinks(uri)
  expect(
    updated
      .filter(l => document.getText(l.range) === 'demo/home')
      .map(l => l.target),
  ).toEqual([
    project.uri('a/demo/home.mpx').toString(),
    project.uri('b/demo/home.mpx').toString(),
  ])
})
