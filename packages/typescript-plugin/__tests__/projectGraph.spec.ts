import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { createProjectGraphScope } from '../src/utils/projectGraph'

it('reuses realpaths during a graph update, then observes a retargeted symlink', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-graph-realpaths-'))
  const first = path.join(root, 'first.mpx')
  const second = path.join(root, 'second.mpx')
  const alias = path.join(root, 'alias.mpx')
  fs.writeFileSync(first, '')
  fs.writeFileSync(second, '')
  fs.symlinkSync(first, alias)
  const original = vi.fn((fileName: string) => fs.realpathSync(fileName))
  const host = { realpath: original }
  const run = createProjectGraphScope(host)
  try {
    const target = fs.realpathSync(first)
    run(() => {
      expect(host.realpath(alias)).toBe(target)
      run(() => expect(host.realpath(alias)).toBe(target))
      expect(host.realpath(alias)).toBe(target)
    })
    expect(original).toHaveBeenCalledTimes(1)
    fs.unlinkSync(alias)
    fs.symlinkSync(second, alias)
    const updated = fs.realpathSync(second)
    expect(host.realpath(alias)).toBe(updated)
    expect(original).toHaveBeenCalledTimes(2)
    run(() => expect(host.realpath(alias)).toBe(updated))
    expect(original).toHaveBeenCalledTimes(3)
    expect(() =>
      run(() => {
        throw new Error('graph failed')
      }),
    ).toThrow('graph failed')
    expect(host.realpath(alias)).toBe(updated)
    expect(original).toHaveBeenCalledTimes(4)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('supports a host without realpath', () => {
  expect(createProjectGraphScope({})(() => 42)).toBe(42)
})

it('reuses file contents and missing reads only during the current graph', () => {
  const files = new Map([['package.json', '{"main":"first.mpx"}']])
  const original = vi.fn((name: string) => files.get(name))
  const host = { readFile: original }
  const run = createProjectGraphScope(host)
  run(() => {
    for (let i = 0; i < 10; i++) {
      expect(host.readFile('package.json')).toBe('{"main":"first.mpx"}')
      expect(host.readFile('missing.json')).toBeUndefined()
    }
  })
  expect(original).toHaveBeenCalledTimes(2)
  files.set('package.json', '{"main":"second.mpx"}')
  files.set('missing.json', '{}')
  run(() => {
    expect(host.readFile('package.json')).toBe('{"main":"second.mpx"}')
    expect(host.readFile('missing.json')).toBe('{}')
  })
  expect(original).toHaveBeenCalledTimes(4)
  files.delete('package.json')
  expect(host.readFile('package.json')).toBeUndefined()
})

it('caches fileExists, directoryExists, and getDirectories within run() and resets on completion or error', () => {
  const existingFiles = new Set(['src/a.mpx'])
  const existingDirs = new Set(['src'])
  const dirEntries = new Map<string, string[]>([['src', ['a.mpx']]])

  const fileExists = vi.fn((name: string) => existingFiles.has(name))
  const directoryExists = vi.fn((name: string) => existingDirs.has(name))
  const getDirectories = vi.fn((name: string) => dirEntries.get(name) ?? [])

  const host = { fileExists, directoryExists, getDirectories }
  const run = createProjectGraphScope(host)

  run(() => {
    for (let i = 0; i < 5; i++) {
      expect(host.fileExists('src/a.mpx')).toBe(true)
      expect(host.fileExists('src/missing.mpx')).toBe(false)
      expect(host.directoryExists('src')).toBe(true)
      expect(host.directoryExists('missing-dir')).toBe(false)
      expect(host.getDirectories('src')).toEqual(['a.mpx'])
      expect(host.getDirectories('missing-dir')).toEqual([])
    }
    run(() => {
      expect(host.fileExists('src/a.mpx')).toBe(true)
      expect(host.directoryExists('src')).toBe(true)
      expect(host.getDirectories('src')).toEqual(['a.mpx'])
    })
  })

  expect(fileExists).toHaveBeenCalledTimes(2)
  expect(directoryExists).toHaveBeenCalledTimes(2)
  expect(getDirectories).toHaveBeenCalledTimes(2)

  existingFiles.add('src/missing.mpx')
  existingDirs.add('missing-dir')
  dirEntries.set('src', ['a.mpx', 'nested'])

  expect(host.fileExists('src/missing.mpx')).toBe(true)
  expect(host.directoryExists('missing-dir')).toBe(true)
  expect(host.getDirectories('src')).toEqual(['a.mpx', 'nested'])

  expect(() =>
    run(() => {
      expect(host.fileExists('src/missing.mpx')).toBe(true)
      throw new Error('aborted graph update')
    }),
  ).toThrow('aborted graph update')

  existingFiles.delete('src/missing.mpx')
  expect(host.fileExists('src/missing.mpx')).toBe(false)
})
