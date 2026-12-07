import type * as ts from 'typescript'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as enhancedResolve from 'enhanced-resolve'
import { createMatchPath } from 'tsconfig-paths'

export type ResolveFile = (fileName: string) => string | undefined

const missingFile = Object.assign(new Error('File not found'), {
  code: 'ENOENT',
  stack: '',
})

type JsonCache = Map<
  string,
  { version: string; value: Record<string, unknown> | undefined }
>

function readCachedJson(
  cache: JsonCache,
  fileName: string,
  version: string,
): Record<string, unknown> | undefined {
  const cached = cache.get(fileName)
  if (cached?.version === version) return cached.value
  const value: Record<string, unknown> = JSON.parse(
    fs.readFileSync(fileName, 'utf8'),
  )
  cache.set(fileName, { version, value })
  return value
}

/** Map aliases first; use the same file/package rules as relative requests. */
export function createTsConfigPathResolver(
  compilerConfig: ts.CompilerOptions,
  resolveRequest: ResolveFile,
  trackDependency: (fileName: string, content?: boolean) => string,
) {
  const pathsBasePath =
    typeof compilerConfig.pathsBasePath === 'string'
      ? compilerConfig.pathsBasePath
      : undefined
  const configDirectory =
    typeof compilerConfig.configFilePath === 'string'
      ? path.dirname(compilerConfig.configFilePath)
      : process.cwd()
  const paths = compilerConfig.paths ?? {}
  const hasAbsoluteOrWildcardRootPattern = Object.keys(paths).some(
    pattern =>
      pattern.startsWith('*') ||
      pattern.startsWith('/') ||
      /^[A-Za-z]:/.test(pattern),
  )
  const matcher = createMatchPath(
    compilerConfig.baseUrl ?? pathsBasePath ?? configDirectory,
    paths,
  )
  const descriptions: JsonCache = new Map()
  return (request: string) => {
    if (!hasAbsoluteOrWildcardRootPattern && path.isAbsolute(request)) {
      return undefined
    }
    let probedPath: string | undefined
    let probedResult: string | undefined
    const matched = matcher(
      request,
      fileName => {
        const version = trackDependency(fileName, true)
        if (!version) return undefined
        try {
          return readCachedJson(descriptions, fileName, version)
        } catch {
          descriptions.set(fileName, { version, value: undefined })
          return undefined
        }
      },
      fileName => {
        probedPath = fileName
        probedResult = resolveRequest(fileName)
        return !!probedResult
      },
      [],
    )
    if (matched)
      return matched === probedPath ? probedResult : resolveRequest(matched)
  }
}

/** Create a project-scoped package resolver for Mpx component extensions. */
export function createPackagePathResolver(
  resolveFile: ResolveFile,
  trackDependency: (fileName: string, content?: boolean) => string,
  stat: (fileName: string) => fs.Stats | undefined,
) {
  const descriptions: JsonCache = new Map()
  const links = new Map<string, { version: string; target?: string }>()
  const syncOverrides = {
    statSync(fileName: string) {
      trackDependency(fileName)
      return stat(fileName)
    },
    readlinkSync(fileName: string) {
      const version = trackDependency(fileName)
      const cached = links.get(fileName)
      if (cached?.version === version) return cached.target
      let target: string | undefined
      try {
        target = fs.readlinkSync(fileName)
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (code !== 'ENOENT' && code !== 'EINVAL') throw error
      }
      links.set(fileName, { version, target })
      return target
    },
    readJsonSync(fileName: string) {
      const version = trackDependency(fileName, true)
      if (!version) throw missingFile
      return readCachedJson(descriptions, fileName, version)
    },
  }
  const resolver = enhancedResolve.create.sync({
    extensions: ['.mpx', '.js'],
    // The sync resolver uses string paths and supports an optional readJsonSync.
    fileSystem: new Proxy(fs, {
      get(target, key) {
        return Object.hasOwn(syncOverrides, key)
          ? syncOverrides[key as keyof typeof syncOverrides]
          : Reflect.get(target, key)
      },
    }),
    plugins: [
      {
        apply(resolver) {
          resolver
            .getHook('before-file')
            .tapAsync('MpxPlatformFile', (request, context, callback) => {
              const selected = request.path && resolveFile(request.path)
              if (!selected || selected === request.path) return callback()
              resolver.doResolve(
                resolver.ensureHook('file'),
                { ...request, path: selected },
                'Mpx platform file',
                context,
                callback,
              )
            })
        },
      },
    ],
  })

  return (uri: string, baseDir: string) => {
    try {
      return resolver({}, baseDir, uri) || undefined
    } catch {
      return undefined
    }
  }
}
