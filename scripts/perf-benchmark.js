// @ts-check
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { performance } = require('node:perf_hooks')

const REPO_ROOT = path.resolve(__dirname, '..')
const WORKER_JSON_BEGIN = '__MPX_PERF_JSON_BEGIN__'
const WORKER_JSON_END = '__MPX_PERF_JSON_END__'
const DEFAULT_MAX_OLD_SPACE_SIZE = 3072
const DEFAULT_LARGEST_COUNT = 5
const DEFAULT_MAX_HYDRATED_CLOSED = 32

function printHelp() {
  const usage = `Mpx Language Tools Performance & Memory Benchmark Runner

Usage:
  Run benchmarks against a target Mpx TypeScript project:
    pnpm perf:bench -- --project <dir> [options]

  Compare two saved JSON reports:
    pnpm perf:bench -- --compare <baseline.json> <candidate.json> [options]

Run Options:
  --project <dir>             Target Mpx project directory (env: MPX_PERF_PROJECT)
  --suite <mode>              all | cold-jump | lifecycle (default: all)
  --target <rel-path>         Target .mpx file relative to project (env: MPX_PERF_TARGET)
  --symbol <text>             Symbol in --target for cold jump & quickinfo (env: MPX_PERF_SYMBOL)
  --symbol-occurrence <n>     1-based occurrence of --symbol (default: 1)
  --line <n>                  Explicit 1-based line override for first jump
  --offset <n>                Explicit 1-based column override for first jump
  --warm-symbols <csv>        Comma-separated warm symbols in --target, supports name@occ
                              (env: MPX_PERF_WARM_SYMBOLS)
  --entry <rel-path>          Entry file for lifecycle suite (env: MPX_PERF_ENTRY)
  --largest-count <n>         Number of largest .mpx files to diagnose (default: 5)
  --max-old-space-size <mb>   V8 heap limit in MiB (default: 3072)
  --ts <path>                 Explicit TypeScript module path (env: MPX_PERF_TS)
  --label <name>              Run label (default: <git-branch>@<short-sha>)
  --out <file.json>           Write structured JSON report to file
  --format <fmt>              markdown | json | both (default: markdown)
  --anonymize                 Hide project paths & symbol names (default: true)
  --no-anonymize              Include real relative paths & symbol names in output
  -h, --help                  Show this help message

Compare Options:
  --compare <base> <cand>     Compare baseline JSON and candidate JSON reports
  --anonymize / --no-anonymize
`
  process.stdout.write(usage)
}

function parsePositiveInt(raw, flag) {
  const num = Number(raw)
  if (!Number.isInteger(num) || num <= 0) {
    throw new Error(`${flag} must be a positive integer, received: ${raw}`)
  }
  return num
}

function parseArgs(argv) {
  const args = argv.filter((arg, index) => !(index === 0 && arg === '--'))
  const opts = {
    help: false,
    workerSuite: undefined,
    workerConfig: undefined,
    compare: undefined,
    project: process.env.MPX_PERF_PROJECT || undefined,
    suite: 'all',
    target: process.env.MPX_PERF_TARGET || undefined,
    symbol: process.env.MPX_PERF_SYMBOL || undefined,
    symbolOccurrence: 1,
    line: undefined,
    offset: undefined,
    warmSymbols: process.env.MPX_PERF_WARM_SYMBOLS || '',
    entry: process.env.MPX_PERF_ENTRY || undefined,
    largestCount: DEFAULT_LARGEST_COUNT,
    maxOldSpaceSize: DEFAULT_MAX_OLD_SPACE_SIZE,
    tsPath: process.env.MPX_PERF_TS || undefined,
    label: undefined,
    out: undefined,
    format: 'markdown',
    anonymize: true,
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const next = () => {
      if (i + 1 >= args.length) {
        throw new Error(`Missing value for ${arg}`)
      }
      return args[++i]
    }

    if (arg === '--') continue
    if (arg === '-h' || arg === '--help') {
      opts.help = true
    } else if (arg === '--worker') {
      opts.workerSuite = next()
    } else if (arg === '--worker-config') {
      opts.workerConfig = next()
    } else if (arg === '--compare') {
      const base = next()
      const cand = next()
      opts.compare = [base, cand]
    } else if (arg === '--project') {
      opts.project = next()
    } else if (arg === '--suite') {
      opts.suite = next()
    } else if (arg === '--target') {
      opts.target = next()
    } else if (arg === '--symbol') {
      opts.symbol = next()
    } else if (arg === '--symbol-occurrence') {
      opts.symbolOccurrence = parsePositiveInt(next(), '--symbol-occurrence')
    } else if (arg === '--line') {
      opts.line = parsePositiveInt(next(), '--line')
    } else if (arg === '--offset') {
      opts.offset = parsePositiveInt(next(), '--offset')
    } else if (arg === '--warm-symbols') {
      opts.warmSymbols = next()
    } else if (arg === '--entry') {
      opts.entry = next()
    } else if (arg === '--largest-count') {
      opts.largestCount = parsePositiveInt(next(), '--largest-count')
    } else if (arg === '--max-old-space-size') {
      opts.maxOldSpaceSize = parsePositiveInt(next(), '--max-old-space-size')
    } else if (arg === '--ts') {
      opts.tsPath = next()
    } else if (arg === '--label') {
      opts.label = next()
    } else if (arg === '--out') {
      opts.out = next()
    } else if (arg === '--format') {
      opts.format = next()
    } else if (arg === '--anonymize') {
      opts.anonymize = true
    } else if (arg === '--no-anonymize') {
      opts.anonymize = false
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }

  return opts
}

function getBuildPaths() {
  return {
    pluginPath: path.join(REPO_ROOT, 'packages/typescript-plugin/out/index.js'),
    languageCorePath: path.join(
      REPO_ROOT,
      'packages/language-core/out/index.js',
    ),
  }
}

function assertBuiltOutputs() {
  const { pluginPath, languageCorePath } = getBuildPaths()
  if (!fs.existsSync(pluginPath) || !fs.existsSync(languageCorePath)) {
    throw new Error(
      'Built artifacts not found under packages/*/out. Run `pnpm build` first.',
    )
  }
}

function resolveTypeScriptPath(projectRoot, explicitTsPath) {
  if (explicitTsPath) {
    return require.resolve(path.resolve(explicitTsPath))
  }
  const projectTs = path.join(projectRoot, 'node_modules/typescript')
  if (fs.existsSync(projectTs)) {
    return require.resolve(projectTs)
  }
  return require.resolve('typescript', { paths: [REPO_ROOT] })
}

function getRepoGitInfo() {
  const runGit = args => {
    try {
      return execFileSync('git', args, {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      }).trim()
    } catch (err) {
      void err
      return undefined
    }
  }
  const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown'
  const commit = runGit(['rev-parse', '--short', 'HEAD']) || 'unknown'
  return {
    branch,
    commit,
    defaultLabel: `${branch}@${commit}`,
  }
}

function parseWarmSymbolSpecs(raw) {
  if (!raw || !raw.trim()) return []
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .map(item => {
      const atIdx = item.lastIndexOf('@')
      if (atIdx > 0) {
        const occPart = item.slice(atIdx + 1)
        if (/^\d+$/.test(occPart)) {
          return {
            symbol: item.slice(0, atIdx),
            occurrence: parsePositiveInt(occPart, '--warm-symbols'),
          }
        }
      }
      return { symbol: item, occurrence: 1 }
    })
}

function isIdentChar(ch) {
  return Boolean(ch && /[A-Za-z0-9_$]/.test(ch))
}

function locateSymbol(content, symbol, occurrence = 1) {
  const checkLeft = isIdentChar(symbol[0])
  const checkRight = isIdentChar(symbol[symbol.length - 1])
  let fromIndex = 0
  let count = 0

  while (fromIndex <= content.length) {
    const idx = content.indexOf(symbol, fromIndex)
    if (idx === -1) break
    const leftOk = !checkLeft || !isIdentChar(content[idx - 1])
    const rightOk = !checkRight || !isIdentChar(content[idx + symbol.length])
    if (leftOk && rightOk) {
      count++
      if (count === occurrence) {
        const prefix = content.slice(0, idx).split('\n')
        return {
          line: prefix.length,
          offset: prefix[prefix.length - 1].length + 1,
        }
      }
    }
    fromIndex = idx + 1
  }

  throw new Error(
    `Symbol "${symbol}" (occurrence ${occurrence}) was not found (matched ${count} time(s))`,
  )
}

function shortHash(value) {
  return crypto
    .createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex')
    .slice(0, 8)
}

function normalizeSlash(filePath) {
  return filePath.replace(/\\/g, '/')
}

function measureMem() {
  const m = process.memoryUsage()
  return {
    heapMiB: +(m.heapUsed / 1048576).toFixed(1),
    rssMiB: +(m.rss / 1048576).toFixed(1),
  }
}

function measureCpuMs(prev) {
  const diff = process.cpuUsage(prev)
  return +((diff.user + diff.system) / 1000).toFixed(1)
}

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return +sorted[mid].toFixed(1)
  return +((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1)
}

/**
 * Intercept `.mpx-global-types` reads/writes in memory so running the benchmark
 * never modifies disk files inside the target project or disturbs an active IDE.
 */
function installInMemoryGlobalTypesHook(ts) {
  const memFiles = new Map()
  const origWrite = ts.sys.writeFile.bind(ts.sys)
  const origRead = ts.sys.readFile.bind(ts.sys)
  const origExists = ts.sys.fileExists.bind(ts.sys)
  const origDirExists = ts.sys.directoryExists
    ? ts.sys.directoryExists.bind(ts.sys)
    : undefined
  const origSize = ts.sys.getFileSize
    ? ts.sys.getFileSize.bind(ts.sys)
    : undefined
  const origMtime = ts.sys.getModifiedTime
    ? ts.sys.getModifiedTime.bind(ts.sys)
    : undefined

  const isGlobalTypesPath = p =>
    typeof p === 'string' && p.includes('.mpx-global-types')

  ts.sys.writeFile = (p, data, bom) => {
    if (isGlobalTypesPath(p)) {
      memFiles.set(path.resolve(p), data)
      return
    }
    return origWrite(p, data, bom)
  }

  ts.sys.readFile = (p, enc) => {
    if (isGlobalTypesPath(p)) {
      const resolved = path.resolve(p)
      return memFiles.has(resolved) ? memFiles.get(resolved) : undefined
    }
    return origRead(p, enc)
  }

  ts.sys.fileExists = p => {
    if (isGlobalTypesPath(p)) {
      return memFiles.has(path.resolve(p))
    }
    return origExists(p)
  }

  if (origDirExists) {
    ts.sys.directoryExists = p => {
      if (isGlobalTypesPath(p)) {
        const prefix = path.resolve(p) + path.sep
        for (const key of memFiles.keys()) {
          if (key === path.resolve(p) || key.startsWith(prefix)) {
            return true
          }
        }
        return false
      }
      return origDirExists(p)
    }
  }

  if (origSize) {
    ts.sys.getFileSize = p => {
      if (isGlobalTypesPath(p)) {
        const data = memFiles.get(path.resolve(p))
        return data !== undefined ? Buffer.byteLength(data) : 0
      }
      return origSize(p)
    }
  }

  if (origMtime) {
    const fixedDate = new Date()
    ts.sys.getModifiedTime = p => {
      if (isGlobalTypesPath(p) && memFiles.has(path.resolve(p))) {
        return fixedDate
      }
      return origMtime(p)
    }
  }

  return memFiles
}

function createBenchmarkSession(ts, pluginFactory, appRoot) {
  const noop = () => {}
  const nullLogger = {
    close: noop,
    hasLevel: () => false,
    loggingEnabled: () => false,
    perftrc: noop,
    info: noop,
    startGroup: noop,
    endGroup: noop,
    msg: noop,
    getLogFileName: () => undefined,
  }

  const serverHost = {
    ...ts.sys,
    args: [],
    newLine: '\n',
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    write: noop,
    writeOutputIsTTY: () => false,
    setTimeout,
    clearTimeout,
    setImmediate,
    clearImmediate,
    watchFile: () => ({ close: noop }),
    watchDirectory: () => ({ close: noop }),
    require: (_probePath, name) =>
      name === 'mpx-typescript-plugin-pack'
        ? { module: pluginFactory, error: undefined }
        : { module: undefined, error: new Error(`Unexpected plugin: ${name}`) },
  }

  const session = new ts.server.Session({
    host: serverHost,
    cancellationToken: ts.server.nullCancellationToken,
    useSingleInferredProject: false,
    useInferredProjectPerProjectRoot: false,
    typingsInstaller: ts.server.nullTypingsInstaller,
    byteLength: Buffer.byteLength,
    hrtime: process.hrtime,
    logger: nullLogger,
    canUseEvents: false,
    globalPlugins: ['mpx-typescript-plugin-pack'],
    pluginProbeLocations: [appRoot],
    allowLocalPluginLoads: true,
  })

  let seq = 0
  const send = (command, args) =>
    session.executeCommand({
      seq: ++seq,
      type: 'request',
      command,
      arguments: args,
    }).response

  return { session, send }
}

function classifyDefinitionTargets(definitions, appRoot, targetFile) {
  const resolvedTarget = path.resolve(targetFile)
  const targetLines = []
  const targetKinds = []
  const hashInputs = []

  for (const d of definitions || []) {
    const rawFile = d.file || d.fileName || ''
    const line = d.start?.line ?? 0
    const resolved = rawFile ? path.resolve(rawFile) : ''
    targetLines.push(line)

    if (resolved && resolved === resolvedTarget) {
      targetKinds.push(`same-file:${line}`)
    } else if (rawFile.endsWith('.mpx')) {
      targetKinds.push(`external-mpx:${line}`)
    } else if (/\.([cm]?tsx?|d\.ts)$/.test(rawFile)) {
      targetKinds.push(`external-ts:${line}`)
    } else {
      targetKinds.push(`external:${line}`)
    }

    const rel = rawFile
      ? normalizeSlash(path.relative(appRoot, rawFile))
      : 'unknown'
    hashInputs.push(`${rel}:${line}`)
  }

  return {
    defs: targetLines.length,
    targetLines,
    targetKinds,
    targetsHash: shortHash(hashInputs),
  }
}

function maskQuickInfoDisplay(displayString) {
  if (!displayString) return ''
  return displayString.replace(
    /^((?:\([^)]+\)\s+|(?:const|let|var|function|type|interface|class)\s+))([^:(]+)/,
    '$1<symbol>',
  )
}

function hashDiagnostics(diags) {
  const entries = (diags || [])
    .map(d => `${d.code ?? 'none'}:${d.start?.line ?? 0}`)
    .sort()
  return {
    count: entries.length,
    codesHash: shortHash(entries),
  }
}

function countDuplicateMpxGroups(mpxSourceFiles) {
  const realMap = new Map()
  for (const sf of mpxSourceFiles) {
    let real = sf.fileName
    try {
      real = fs.realpathSync(sf.fileName)
    } catch (err) {
      void err
    }
    const bucket = realMap.get(real)
    if (bucket) {
      bucket.push(sf.fileName)
    } else {
      realMap.set(real, [sf.fileName])
    }
  }
  let dupMpxGroups = 0
  for (const paths of realMap.values()) {
    if (paths.length > 1) dupMpxGroups++
  }
  return dupMpxGroups
}

async function waitForMpxLanguage(project, timeoutMs = 500) {
  const deadline = performance.now() + timeoutMs
  while (performance.now() <= deadline) {
    const program = project.getLanguageService().getProgram()
    const lang = program?.__mpx__?.language
    if (lang) {
      return { program, lang }
    }
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  const program = project.getLanguageService().getProgram()
  return { program, lang: program?.__mpx__?.language }
}

function isSwapSuspected(memSnapshots) {
  return memSnapshots.some(
    m => m && m.heapMiB >= 256 && m.rssMiB < m.heapMiB * 0.85,
  )
}

async function runColdJumpWorker(config) {
  assertBuiltOutputs()
  const ts = require(config.tsPath)
  const memFiles = installInMemoryGlobalTypesHook(ts)
  const pluginFactory = require(getBuildPaths().pluginPath)
  const { MpxVirtualCode } = require(getBuildPaths().languageCorePath)

  const appRoot = normalizeSlash(config.projectRoot)
  const targetFile = normalizeSlash(path.resolve(appRoot, config.targetRel))
  if (!fs.existsSync(targetFile)) {
    throw new Error(`Target file not found: ${targetFile}`)
  }

  const content = fs.readFileSync(targetFile, 'utf8')
  const firstLoc =
    config.line && config.offset
      ? { line: config.line, offset: config.offset }
      : locateSymbol(content, config.symbol, config.symbolOccurrence)

  const warmSpecs = config.warmSpecs.map((spec, idx) => ({
    index: idx + 1,
    symbol: spec.symbol,
    loc: locateSymbol(content, spec.symbol, spec.occurrence),
  }))

  const { session, send } = createBenchmarkSession(ts, pluginFactory, appRoot)

  const cpuOpen = process.cpuUsage()
  const t0 = performance.now()
  send('open', {
    file: targetFile,
    fileContent: content,
    projectRootPath: appRoot,
  })
  const openMs = +(performance.now() - t0).toFixed(1)
  const openCpuMs = measureCpuMs(cpuOpen)
  const memOpen = measureMem()

  const cpuDef = process.cpuUsage()
  const t1 = performance.now()
  const defRes = send('definitionAndBoundSpan', {
    file: targetFile,
    line: firstLoc.line,
    offset: firstLoc.offset,
  })
  const defMs = +(performance.now() - t1).toFixed(1)
  const defCpuMs = measureCpuMs(cpuDef)
  const memDef = measureMem()

  const firstDef = {
    ms: defMs,
    cpuMs: defCpuMs,
    ...classifyDefinitionTargets(defRes?.definitions, appRoot, targetFile),
  }

  const warmJumps = warmSpecs.map(spec => {
    const cpuWarm = process.cpuUsage()
    const tw = performance.now()
    const res = send('definitionAndBoundSpan', {
      file: targetFile,
      line: spec.loc.line,
      offset: spec.loc.offset,
    })
    const ms = +(performance.now() - tw).toFixed(1)
    const cpuMs = measureCpuMs(cpuWarm)
    return {
      index: spec.index,
      anonLabel: `warm-${spec.index}`,
      ...(config.anonymize ? {} : { symbol: spec.symbol }),
      ms,
      cpuMs,
      ...classifyDefinitionTargets(res?.definitions, appRoot, targetFile),
    }
  })

  const warmMsList = warmJumps.map(w => w.ms)
  const warmJumpMedianMs = median(warmMsList)
  const warmJumpMaxMs = warmMsList.length ? Math.max(...warmMsList) : null

  const cpuQi = process.cpuUsage()
  const t2 = performance.now()
  const qiRes = send('quickinfo', {
    file: targetFile,
    line: firstLoc.line,
    offset: firstLoc.offset,
  })
  const qiMs = +(performance.now() - t2).toFixed(1)
  const qiCpuMs = measureCpuMs(cpuQi)
  const rawDisplay = qiRes?.displayString || ''
  const quickInfo = {
    ms: qiMs,
    cpuMs: qiCpuMs,
    kind: qiRes?.kind || '',
    displayMasked: maskQuickInfoDisplay(rawDisplay),
    displayHash: shortHash(rawDisplay),
    ...(config.anonymize ? {} : { displayString: rawDisplay }),
  }

  const cpuDiag = process.cpuUsage()
  const t3 = performance.now()
  const diagsRes = send('semanticDiagnosticsSync', { file: targetFile })
  const diagMs = +(performance.now() - t3).toFixed(1)
  const diagCpuMs = measureCpuMs(cpuDiag)
  const memDiag = measureMem()
  const diag = {
    ms: diagMs,
    cpuMs: diagCpuMs,
    ...hashDiagnostics(diagsRes),
  }

  const proj = session.projectService.getDefaultProjectForFile(targetFile, true)
  const { program, lang } = await waitForMpxLanguage(proj)
  const sourceFiles = program ? program.getSourceFiles() : []
  const mpxSF = sourceFiles.filter(sf => sf.fileName.endsWith('.mpx'))
  const dupMpxGroups = countDuplicateMpxGroups(mpxSF)

  let totalVC = 0
  let hydratedTotal = 0
  let hydratedNonApp = 0
  if (lang) {
    for (const sf of mpxSF) {
      const script = lang.scripts.get(sf.fileName)
      const root = script?.generated?.root
      if (root instanceof MpxVirtualCode) {
        totalVC++
        if (root.isHydrated) {
          hydratedTotal++
          if (!root.fileName.endsWith('/app.mpx')) hydratedNonApp++
        }
      }
    }
  }

  let globalTypesBytes = 0
  for (const [key, val] of memFiles.entries()) {
    const base = path.basename(key)
    if (base.startsWith('mpx_') && base !== 'mpx_native_components.d.ts') {
      globalTypesBytes = Buffer.byteLength(val)
      break
    }
  }

  global.gc()
  global.gc()
  const memPostGc = measureMem()
  const { queryObjects } = require('node:v8')
  const vcObjects = queryObjects(MpxVirtualCode, { format: 'count' })

  return {
    tsVersion: ts.version,
    targetIsAppMpx: targetFile.endsWith('/app.mpx'),
    ...(config.anonymize ? {} : { targetRel: config.targetRel }),
    openMs,
    openCpuMs,
    firstDef,
    totalJumpMs: +(openMs + firstDef.ms).toFixed(1),
    totalJumpCpuMs: +(openCpuMs + firstDef.cpuMs).toFixed(1),
    warmJumps,
    warmJumpMedianMs,
    warmJumpMaxMs,
    quickInfo,
    diag,
    memOpen,
    memDef,
    memDiag,
    memPostGc,
    totalSF: sourceFiles.length,
    mpxSF: mpxSF.length,
    dupMpxGroups,
    totalVC,
    hydratedTotal,
    hydratedNonApp,
    vcObjects,
    globalTypesBytes,
    swapSuspected: isSwapSuspected([memOpen, memDef, memDiag, memPostGc]),
  }
}

function discoverEntryFile(ts, langCore, appRoot, explicitEntryRel, targetRel) {
  if (explicitEntryRel) {
    const candidate = normalizeSlash(path.resolve(appRoot, explicitEntryRel))
    if (!fs.existsSync(candidate)) {
      throw new Error(`Entry file not found: ${candidate}`)
    }
    return { entryFile: candidate, entryRel: normalizeSlash(explicitEntryRel) }
  }

  const tsconfigPath = normalizeSlash(path.join(appRoot, 'tsconfig.json'))
  if (fs.existsSync(tsconfigPath)) {
    const parsed = langCore.createParsedCommandLine(
      ts,
      ts.sys,
      tsconfigPath,
      true,
    )
    const tsEntry = parsed.fileNames.find(
      file => /\.[cm]?tsx?$/.test(file) && !file.endsWith('.d.ts'),
    )
    if (tsEntry && fs.existsSync(tsEntry)) {
      return {
        entryFile: normalizeSlash(tsEntry),
        entryRel: normalizeSlash(path.relative(appRoot, tsEntry)),
      }
    }
    if (!targetRel) {
      const mpxEntry = parsed.fileNames.find(
        file => file.endsWith('.mpx') && fs.existsSync(file),
      )
      if (mpxEntry) {
        return {
          entryFile: normalizeSlash(mpxEntry),
          entryRel: normalizeSlash(path.relative(appRoot, mpxEntry)),
        }
      }
    }
  }

  if (targetRel) {
    const fallback = normalizeSlash(path.resolve(appRoot, targetRel))
    if (fs.existsSync(fallback)) {
      return { entryFile: fallback, entryRel: normalizeSlash(targetRel) }
    }
  }

  throw new Error(
    'Unable to discover an entry file from tsconfig.json. Pass --entry <rel-path>.',
  )
}

async function runLifecycleWorker(config) {
  assertBuiltOutputs()
  const ts = require(config.tsPath)
  installInMemoryGlobalTypesHook(ts)
  const pluginFactory = require(getBuildPaths().pluginPath)
  const langCore = require(getBuildPaths().languageCorePath)
  const { MpxVirtualCode } = langCore
  const { queryObjects } = require('node:v8')

  const appRoot = normalizeSlash(config.projectRoot)
  const { entryFile, entryRel } = discoverEntryFile(
    ts,
    langCore,
    appRoot,
    config.entryRel,
    config.targetRel,
  )

  let steadyStats
  let run = () => {
    const { session, send } = createBenchmarkSession(ts, pluginFactory, appRoot)
    const openedFiles = new Set()

    const cpuEntry = process.cpuUsage()
    const t0 = performance.now()
    send('open', {
      file: entryFile,
      fileContent: fs.readFileSync(entryFile, 'utf8'),
      projectRootPath: appRoot,
    })
    openedFiles.add(entryFile)
    const entryOpenMs = +(performance.now() - t0).toFixed(1)
    const entryOpenCpuMs = measureCpuMs(cpuEntry)

    const proj = session.projectService.getDefaultProjectForFile(
      entryFile,
      true,
    )
    const prog = proj.getLanguageService().getProgram()
    const allSF = prog ? prog.getSourceFiles() : []
    const mpxSF = allSF.filter(sf => sf.fileName.endsWith('.mpx'))

    const largestCandidates = mpxSF
      .map(sf => {
        try {
          return {
            fileName: sf.fileName,
            bytes: fs.statSync(sf.fileName).size,
          }
        } catch (err) {
          void err
          return null
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, config.largestCount)

    const largestFiles = largestCandidates.map((item, idx) => {
      if (!openedFiles.has(item.fileName)) {
        send('open', {
          file: item.fileName,
          fileContent: fs.readFileSync(item.fileName, 'utf8'),
          projectRootPath: appRoot,
        })
        openedFiles.add(item.fileName)
      }
      const cpuDiag = process.cpuUsage()
      const td = performance.now()
      const diags = send('semanticDiagnosticsSync', { file: item.fileName })
      const diagMs = +(performance.now() - td).toFixed(1)
      const diagCpuMs = measureCpuMs(cpuDiag)
      const hashed = hashDiagnostics(diags)
      const rank = idx + 1
      return {
        rank,
        anonName: `largest-${rank}.mpx`,
        ...(config.anonymize
          ? {}
          : { relPath: normalizeSlash(path.relative(appRoot, item.fileName)) }),
        bytes: item.bytes,
        diagMs,
        diagCpuMs,
        diagCount: hashed.count,
        codesHash: hashed.codesHash,
      }
    })

    global.gc()
    global.gc()
    const memSteady = measureMem()
    const vcBeforeClose = queryObjects(MpxVirtualCode, { format: 'count' })

    for (const file of openedFiles) {
      send('close', { file })
    }
    const projects = [
      ...session.projectService.configuredProjects.values(),
      ...session.projectService.inferredProjects,
      ...session.projectService.externalProjects,
    ]
    for (const p of projects) {
      p.close()
    }
    send('exit')

    steadyStats = {
      tsVersion: ts.version,
      totalSF: allSF.length,
      mpxSF: mpxSF.length,
      ...(config.anonymize ? {} : { entryRel }),
      entryOpenMs,
      entryOpenCpuMs,
      largestCount: largestFiles.length,
      largestFiles,
      largestDiagTotalMs: +largestFiles
        .reduce((acc, item) => acc + item.diagMs, 0)
        .toFixed(1),
      memSteady,
      vcBeforeClose,
    }
  }

  run()
  run = null
  await new Promise(resolve => setTimeout(resolve, 150))
  global.gc()
  global.gc()
  const memPostClose = measureMem()
  const liveVcAfterClose = queryObjects(MpxVirtualCode, { format: 'count' })

  return {
    ...steadyStats,
    memPostClose,
    liveVcAfterClose,
    swapSuspected: isSwapSuspected([steadyStats.memSteady, memPostClose]),
  }
}

function invokeWorker(suiteName, workerConfig) {
  const stdout = execFileSync(
    process.execPath,
    [
      '--expose-gc',
      `--max-old-space-size=${workerConfig.maxOldSpaceSize}`,
      __filename,
      '--worker',
      suiteName,
      '--worker-config',
      JSON.stringify(workerConfig),
    ],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    },
  )

  const beginIdx = stdout.indexOf(WORKER_JSON_BEGIN)
  const endIdx = stdout.indexOf(WORKER_JSON_END)
  if (beginIdx === -1 || endIdx === -1 || endIdx <= beginIdx) {
    throw new Error(
      `Worker "${suiteName}" did not emit valid JSON markers.\n${stdout}`,
    )
  }
  return JSON.parse(
    stdout.slice(beginIdx + WORKER_JSON_BEGIN.length, endIdx).trim(),
  )
}

function formatMs(val) {
  return val === null || val === undefined ? '—' : `${val.toFixed(1)} ms`
}

function formatMiB(val) {
  return val === null || val === undefined ? '—' : `${val.toFixed(1)} MiB`
}

function formatHeapRss(mem) {
  if (!mem) return '—'
  return `${formatMiB(mem.heapMiB)}（RSS ${formatMiB(mem.rssMiB)}）`
}

function formatDeltaPct(baseVal, candVal, unit) {
  if (
    baseVal === null ||
    baseVal === undefined ||
    candVal === null ||
    candVal === undefined
  ) {
    return '—'
  }
  const isIntUnit = unit === ' B' || unit === ''
  const rawDiff = candVal - baseVal
  const diff = isIntUnit ? Math.round(rawDiff) : +rawDiff.toFixed(1)
  const sign = diff > 0 ? '+' : ''
  const valText = isIntUnit ? String(diff) : diff.toFixed(1)
  const diffText = unit ? `${sign}${valText}${unit}` : `${sign}${valText}`
  if (baseVal === 0) return diffText
  const pct = +(((candVal - baseVal) / baseVal) * 100).toFixed(1)
  const pctText = `${pct > 0 ? '+' : ''}${pct}%`
  return `${diffText}（${pctText}）`
}

function evaluateHeapDelta(baseVal, candVal) {
  if (baseVal == null || candVal == null) return '⏭️ 未执行'
  const diff = candVal - baseVal
  const pct = baseVal > 0 ? (diff / baseVal) * 100 : 0
  if (pct > 3 && diff > 50) {
    return `⚠️ 劣化预警（+${diff.toFixed(1)} MiB / +${pct.toFixed(1)}%）`
  }
  if (pct < -3 && diff < -30) {
    return `✅ 显著优化（${diff.toFixed(1)} MiB / ${pct.toFixed(1)}%）`
  }
  return `✅ 基本持平（${diff >= 0 ? '+' : ''}${diff.toFixed(1)} MiB / ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%）`
}

function evaluateTimeDelta(baseVal, candVal) {
  if (baseVal == null || candVal == null) return '⏭️ 未执行'
  const diff = candVal - baseVal
  const pct = baseVal > 0 ? (diff / baseVal) * 100 : 0
  if (pct > 8) {
    return `⚠️ 劣化预警（+${diff.toFixed(1)} ms / +${pct.toFixed(1)}%）`
  }
  if (pct < -8) {
    return `✅ 显著优化（${diff.toFixed(1)} ms / ${pct.toFixed(1)}%）`
  }
  return `✅ 基本持平（${diff >= 0 ? '+' : ''}${diff.toFixed(1)} ms / ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%）`
}

function evaluateWarmMedianDelta(baseVal, candVal) {
  if (baseVal == null || candVal == null) return '⏭️ 未执行'
  const diff = candVal - baseVal
  const pct = baseVal > 0 ? (diff / baseVal) * 100 : 0
  if (pct > 50 && candVal > 30) {
    return `⚠️ 劣化预警（+${diff.toFixed(1)} ms / +${pct.toFixed(1)}%）`
  }
  if (pct < -20 && baseVal > 20) {
    return `✅ 显著优化（${diff.toFixed(1)} ms / ${pct.toFixed(1)}%）`
  }
  return `✅ 基本持平（${diff >= 0 ? '+' : ''}${diff.toFixed(1)} ms / ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%）`
}

function getProjectScale(report) {
  const source = report?.coldJump || report?.lifecycle
  if (!source) return '未知'
  return `${source.totalSF} 个 TS 源文件 / ${source.mpxSF} 个 .mpx 文件`
}

function checkSingleRedlines(report) {
  const checks = []
  const cj = report.coldJump
  const lc = report.lifecycle

  if (cj) {
    checks.push({
      name: '符号链接去重（`dupMpxGroups === 0`）',
      ok: cj.dupMpxGroups === 0,
      detail: `dupMpxGroups = ${cj.dupMpxGroups}`,
    })
    const maxAllowedNonApp =
      (cj.targetIsAppMpx ? 0 : 1) + DEFAULT_MAX_HYDRATED_CLOSED
    checks.push({
      name: `关闭文件惰性脱水（\`hydratedNonApp <= ${maxAllowedNonApp}\`）`,
      ok: cj.hydratedNonApp <= maxAllowedNonApp,
      detail: `hydratedNonApp = ${cj.hydratedNonApp} / hydratedTotal = ${cj.hydratedTotal} / mpxSF = ${cj.mpxSF}`,
    })
  }
  if (lc) {
    checks.push({
      name: '关闭项目完全回收（`liveVcAfterClose === 0`）',
      ok: lc.liveVcAfterClose === 0,
      detail: `liveVcAfterClose = ${lc.liveVcAfterClose}`,
    })
  }
  return checks
}

function checkCompareSemanticInvariance(base, cand, anonymize) {
  const issues = []
  const cjB = base.coldJump
  const cjC = cand.coldJump

  if (cjB && cjC) {
    if (
      cjB.firstDef.defs !== cjC.firstDef.defs ||
      cjB.firstDef.targetsHash !== cjC.firstDef.targetsHash
    ) {
      issues.push(
        `firstDef 不一致（${cjB.firstDef.defs} vs ${cjC.firstDef.defs}，targets ${cjB.firstDef.targetKinds.join(',')} vs ${cjC.firstDef.targetKinds.join(',')}）`,
      )
    }
    if (cjB.quickInfo.displayHash !== cjC.quickInfo.displayHash) {
      const bText = anonymize
        ? cjB.quickInfo.displayMasked
        : cjB.quickInfo.displayString || cjB.quickInfo.displayMasked
      const cText = anonymize
        ? cjC.quickInfo.displayMasked
        : cjC.quickInfo.displayString || cjC.quickInfo.displayMasked
      issues.push(`quickinfo 不一致（\`${bText}\` vs \`${cText}\`）`)
    }
    if (
      cjB.diag.count !== cjC.diag.count ||
      cjB.diag.codesHash !== cjC.diag.codesHash
    ) {
      issues.push(
        `目标文件诊断不一致（${cjB.diag.count} vs ${cjC.diag.count}）`,
      )
    }
    if (cjB.warmJumps.length !== cjC.warmJumps.length) {
      issues.push(
        `热态跳转变量数不一致（${cjB.warmJumps.length} vs ${cjC.warmJumps.length}）`,
      )
    }
    const len = Math.min(cjB.warmJumps.length, cjC.warmJumps.length)
    for (let i = 0; i < len; i++) {
      const wb = cjB.warmJumps[i]
      const wc = cjC.warmJumps[i]
      if (wb.defs !== wc.defs || wb.targetsHash !== wc.targetsHash) {
        issues.push(`${wb.anonLabel} 跳转结果不一致`)
      }
    }
  }

  const lcB = base.lifecycle
  const lcC = cand.lifecycle
  if (lcB && lcC) {
    if (lcB.largestFiles.length !== lcC.largestFiles.length) {
      issues.push(
        `最大 .mpx 抽样数不一致（${lcB.largestFiles.length} vs ${lcC.largestFiles.length}）`,
      )
    }
    const len = Math.min(lcB.largestFiles.length, lcC.largestFiles.length)
    for (let i = 0; i < len; i++) {
      const fb = lcB.largestFiles[i]
      const fc = lcC.largestFiles[i]
      if (fb.diagCount !== fc.diagCount || fb.codesHash !== fc.codesHash) {
        issues.push(
          `${fb.anonName} 诊断不一致（${fb.diagCount} vs ${fc.diagCount}）`,
        )
      }
    }
  }

  return issues
}

function renderSwapNotice(reports) {
  const flagged = reports.filter(
    r => r.coldJump?.swapSuspected || r.lifecycle?.swapSuspected,
  )
  if (!flagged.length) return []
  const names = flagged.map(r => `\`${r.meta.label}\``).join('、')
  return [
    `> ⚠️ **检测到疑似内存交换/压缩（Swap）干扰**：${names} 出现 \`rssMiB < heapMiB * 0.85\`，说明测试期间存在高内存压力或后台进程抢占，冷启动墙钟耗时可能偏高。建议关闭高占用进程后紧邻复跑 A/B 对照，并重点参考 CPU 耗时与 GC 后稳态堆内存。`,
    '',
  ]
}

function renderColdJumpRows(cj, anonymize) {
  const qiText = anonymize
    ? cj.quickInfo.displayMasked || '（空）'
    : cj.quickInfo.displayString || cj.quickInfo.displayMasked || '（空）'
  return [
    [
      '冷启动 `open`（墙钟 / CPU）',
      `${formatMs(cj.openMs)}（CPU ${formatMs(cj.openCpuMs)}）`,
      '打开目标 `.mpx` 并完成首次构图',
    ],
    [
      '首次变量定义跳转 `definitionAndBoundSpan`（墙钟 / CPU）',
      `${formatMs(cj.firstDef.ms)}（CPU ${formatMs(cj.firstDef.cpuMs)}）`,
      `结果 ${cj.firstDef.defs} 个（${cj.firstDef.targetKinds.join(', ') || '无'}）`,
    ],
    [
      '**首次变量可跳转总耗时（`open` + 首次跳转）**',
      `**${formatMs(cj.totalJumpMs)}**（CPU ${formatMs(cj.totalJumpCpuMs)}）`,
      '用户打开文件到首次跳转到定义的完整等待',
    ],
    [
      '首次悬停 `quickinfo`',
      `${formatMs(cj.quickInfo.ms)}（CPU ${formatMs(cj.quickInfo.cpuMs)}）`,
      `\`${qiText}\``,
    ],
    [
      '首次语义诊断 `semanticDiagnosticsSync`',
      `${formatMs(cj.diag.ms)}（CPU ${formatMs(cj.diag.cpuMs)}）`,
      `${cj.diag.count} 条诊断`,
    ],
    [
      '打开后堆内存 `heapUsed`（RSS）',
      formatHeapRss(cj.memOpen),
      '`open` 完成后瞬时内存',
    ],
    [
      '诊断后堆内存 `heapUsed`（RSS）',
      formatHeapRss(cj.memDiag),
      '首次跳转、悬停与语义诊断后内存',
    ],
    [
      '**GC 后稳态堆内存 `heapUsed`（RSS）**',
      `**${formatHeapRss(cj.memPostGc)}**`,
      '完整 GC 后的核心内存基准',
    ],
    [
      'TS 源文件 / `.mpx` 源文件 / 重复 `.mpx` 组数',
      `${cj.totalSF} / ${cj.mpxSF} / ${cj.dupMpxGroups}`,
      '重复组数红线 `0`',
    ],
    [
      '常驻 hydrate 非 `app.mpx` / 总 VC / `vcObjects`',
      `${cj.hydratedNonApp} / ${cj.totalVC} / ${cj.vcObjects}`,
      '非活跃关闭文件不常驻 AST/SourceMap',
    ],
    [
      '全局类型文件大小（`mpx_*.d.ts`）',
      `${cj.globalTypesBytes} B`,
      '内存隔离生成，不污染目标项目磁盘',
    ],
  ]
}

function renderSingleMarkdown(report, anonymize) {
  const lines = []
  const { meta, coldJump, lifecycle } = report
  const scale = getProjectScale(report)

  lines.push(`### Mpx 语言服务性能与内存基准（\`${meta.label}\`）`, '')
  lines.push(
    `- **测试环境**：Node \`${meta.nodeVersion}\` | TS \`${meta.tsVersion}\` | \`--max-old-space-size=${meta.maxOldSpaceSize}\` | ${meta.platform} (${meta.arch}) ${meta.totalMemGiB} GiB RAM`,
  )
  lines.push(`- **目标项目规模**：${scale}`)
  lines.push(`- **仓库提交**：\`${meta.branch}\` @ \`${meta.commit}\``)
  lines.push('')
  lines.push(...renderSwapNotice([report]))

  if (coldJump) {
    lines.push(
      '#### 1. 冷启动、首次可跳转与内存驻留（Cold Start & Memory）',
      '',
      '| 指标 | 实测值 | 说明 |',
      '| --- | ---: | --- |',
    )
    for (const row of renderColdJumpRows(coldJump, anonymize)) {
      lines.push(`| ${row[0]} | ${row[1]} | ${row[2]} |`)
    }
    lines.push('')

    if (coldJump.warmJumps.length) {
      lines.push(
        '#### 2. 热态变量定义跳转（Warm Navigation）',
        '',
        '| 模板变量 | 跳转目标 | 墙钟耗时 | CPU 耗时 |',
        '| --- | --- | ---: | ---: |',
      )
      for (const w of coldJump.warmJumps) {
        const name = anonymize ? w.anonLabel : w.symbol || w.anonLabel
        lines.push(
          `| \`${name}\` | ${w.targetKinds.join(', ') || '无'} | ${formatMs(w.ms)} | ${formatMs(w.cpuMs)} |`,
        )
      }
      lines.push(
        `| **热态跳转中位数（最大 ${formatMs(coldJump.warmJumpMaxMs)}）** | — | **${formatMs(coldJump.warmJumpMedianMs)}** | — |`,
      )
      lines.push('')
    }
  }

  if (lifecycle) {
    lines.push(
      '#### 3. 多文件压力诊断与关闭回收（Stress & Lifecycle）',
      '',
      '| 指标 | 实测值 | 说明 |',
      '| --- | ---: | --- |',
      `| 入口文件冷启动 \`open\` | ${formatMs(lifecycle.entryOpenMs)}（CPU ${formatMs(lifecycle.entryOpenCpuMs)}） | 打开工程入口 |`,
      `| 最大 ${lifecycle.largestCount} 个 \`.mpx\` 诊断总耗时 | ${formatMs(lifecycle.largestDiagTotalMs)} | 逐个打开并执行语义诊断 |`,
      `| **诊断最大 ${lifecycle.largestCount} 个 \`.mpx\` 后稳态堆内存** | **${formatHeapRss(lifecycle.memSteady)}** | 多大文件驻留峰值评估 |`,
      `| **关闭项目 + GC 后堆内存** | **${formatHeapRss(lifecycle.memPostClose)}** | \`project.close()\` 后回收残留 |`,
      `| **关闭项目 + GC 后存活 \`MpxVirtualCode\`** | **${lifecycle.liveVcAfterClose}** | 清理红线 \`0\`（关闭前 \`${lifecycle.vcBeforeClose}\`） |`,
      '',
    )
  }

  const redlines = checkSingleRedlines(report)
  lines.push('#### 4. 红线检查', '')
  for (const item of redlines) {
    lines.push(
      `- ${item.ok ? '✅ 通过' : '❌ 失败'}：${item.name}（${item.detail}）`,
    )
  }
  lines.push('')

  return lines.join('\n')
}

function renderCompareMarkdown(base, cand, anonymize) {
  const lines = []
  const bLabel = base.meta.label
  const cLabel = cand.meta.label
  const cjB = base.coldJump
  const cjC = cand.coldJump
  const lcB = base.lifecycle
  const lcC = cand.lifecycle

  lines.push(
    `### Mpx 语言服务性能与内存对比（\`${bLabel}\` vs \`${cLabel}\`）`,
    '',
  )
  lines.push(
    `- **测试环境**：Node \`${cand.meta.nodeVersion}\` | TS \`${cand.meta.tsVersion}\` | \`--max-old-space-size=${cand.meta.maxOldSpaceSize}\` | ${cand.meta.platform} (${cand.meta.arch}) ${cand.meta.totalMemGiB} GiB RAM`,
  )
  lines.push(`- **目标项目规模**：${getProjectScale(cand)}`)
  lines.push(
    `- **对比基线 / 候选**：\`${bLabel}\`（\`${base.meta.commit}\`） → \`${cLabel}\`（\`${cand.meta.commit}\`）`,
  )
  lines.push('')
  lines.push(...renderSwapNotice([base, cand]))

  if (cjB && cjC) {
    const bQi = anonymize
      ? cjB.quickInfo.displayMasked
      : cjB.quickInfo.displayString || cjB.quickInfo.displayMasked
    const cQi = anonymize
      ? cjC.quickInfo.displayMasked
      : cjC.quickInfo.displayString || cjC.quickInfo.displayMasked

    lines.push(
      '#### 1. 冷启动、首次可跳转与内存驻留（Cold Start & Memory）',
      '',
      `| 指标 | ${bLabel} | ${cLabel} | 变化 |`,
      '| --- | ---: | ---: | ---: |',
      `| 冷启动 \`open\`（墙钟 / CPU） | ${formatMs(cjB.openMs)}（CPU ${formatMs(cjB.openCpuMs)}） | ${formatMs(cjC.openMs)}（CPU ${formatMs(cjC.openCpuMs)}） | ${formatDeltaPct(cjB.openMs, cjC.openMs, ' ms')} / CPU ${formatDeltaPct(cjB.openCpuMs, cjC.openCpuMs, ' ms')} |`,
      `| 首次变量定义跳转 \`definitionAndBoundSpan\`（墙钟 / CPU） | ${formatMs(cjB.firstDef.ms)}（CPU ${formatMs(cjB.firstDef.cpuMs)}） | ${formatMs(cjC.firstDef.ms)}（CPU ${formatMs(cjC.firstDef.cpuMs)}） | ${formatDeltaPct(cjB.firstDef.ms, cjC.firstDef.ms, ' ms')} |`,
      `| **首次变量可跳转总耗时（\`open\` + 首次跳转）** | ${formatMs(cjB.totalJumpMs)}（CPU ${formatMs(cjB.totalJumpCpuMs)}） | **${formatMs(cjC.totalJumpMs)}**（CPU ${formatMs(cjC.totalJumpCpuMs)}） | **${formatDeltaPct(cjB.totalJumpMs, cjC.totalJumpMs, ' ms')}** |`,
      `| 首次悬停 \`quickinfo\` | ${formatMs(cjB.quickInfo.ms)}（\`${bQi || '空'}\`） | ${formatMs(cjC.quickInfo.ms)}（\`${cQi || '空'}\`） | ${formatDeltaPct(cjB.quickInfo.ms, cjC.quickInfo.ms, ' ms')} |`,
      `| 首次语义诊断 \`semanticDiagnosticsSync\` | ${formatMs(cjB.diag.ms)}（${cjB.diag.count} 条） | ${formatMs(cjC.diag.ms)}（${cjC.diag.count} 条） | ${formatDeltaPct(cjB.diag.ms, cjC.diag.ms, ' ms')} |`,
      `| 打开后堆内存 \`heapUsed\`（RSS） | ${formatHeapRss(cjB.memOpen)} | ${formatHeapRss(cjC.memOpen)} | ${formatDeltaPct(cjB.memOpen.heapMiB, cjC.memOpen.heapMiB, ' MiB')} |`,
      `| 诊断后堆内存 \`heapUsed\`（RSS） | ${formatHeapRss(cjB.memDiag)} | ${formatHeapRss(cjC.memDiag)} | ${formatDeltaPct(cjB.memDiag.heapMiB, cjC.memDiag.heapMiB, ' MiB')} |`,
      `| **GC 后稳态堆内存 \`heapUsed\`（RSS）** | ${formatHeapRss(cjB.memPostGc)} | **${formatHeapRss(cjC.memPostGc)}** | **${formatDeltaPct(cjB.memPostGc.heapMiB, cjC.memPostGc.heapMiB, ' MiB')}** |`,
      `| TS 源文件 / \`.mpx\` 源文件 / 重复 \`.mpx\` 组数 | ${cjB.totalSF} / ${cjB.mpxSF} / ${cjB.dupMpxGroups} | ${cjC.totalSF} / ${cjC.mpxSF} / ${cjC.dupMpxGroups} | ${cjC.dupMpxGroups === 0 ? '无重复' : `新增重复 ${cjC.dupMpxGroups}`} |`,
      `| 常驻 hydrate 非 \`app.mpx\` / 总 VC / \`vcObjects\` | ${cjB.hydratedNonApp} / ${cjB.totalVC} / ${cjB.vcObjects} | ${cjC.hydratedNonApp} / ${cjC.totalVC} / ${cjC.vcObjects} | ${cjC.hydratedNonApp - cjB.hydratedNonApp === 0 ? '一致' : formatDeltaPct(cjB.hydratedNonApp, cjC.hydratedNonApp, '')} |`,
      `| 全局类型文件大小（\`mpx_*.d.ts\`） | ${cjB.globalTypesBytes} B | ${cjC.globalTypesBytes} B | ${formatDeltaPct(cjB.globalTypesBytes, cjC.globalTypesBytes, ' B')} |`,
      '',
    )

    if (cjB.warmJumps.length || cjC.warmJumps.length) {
      lines.push(
        '#### 2. 热态变量定义跳转（Warm Navigation）',
        '',
        `| 模板变量 | 跳转目标 | ${bLabel} | ${cLabel} | 变化 |`,
        '| --- | --- | ---: | ---: | ---: |',
      )
      const maxLen = Math.max(cjB.warmJumps.length, cjC.warmJumps.length)
      for (let i = 0; i < maxLen; i++) {
        const wb = cjB.warmJumps[i]
        const wc = cjC.warmJumps[i]
        const ref = wc || wb
        const name = anonymize ? ref.anonLabel : ref.symbol || ref.anonLabel
        lines.push(
          `| \`${name}\` | ${ref.targetKinds.join(', ') || '无'} | ${formatMs(wb?.ms)} | ${formatMs(wc?.ms)} | ${formatDeltaPct(wb?.ms, wc?.ms, ' ms')} |`,
        )
      }
      lines.push(
        `| **热态跳转中位数** | — | ${formatMs(cjB.warmJumpMedianMs)} | **${formatMs(cjC.warmJumpMedianMs)}** | ${formatDeltaPct(cjB.warmJumpMedianMs, cjC.warmJumpMedianMs, ' ms')} |`,
        '',
      )
    }
  } else if (cjB || cjC) {
    lines.push(
      '> ⏭️ 仅单侧包含 `cold-jump` 结果，跳过冷启动与热态跳转对照表。',
      '',
    )
  }

  if (lcB && lcC) {
    lines.push(
      '#### 3. 多文件压力诊断与关闭回收（Stress & Lifecycle）',
      '',
      `| 指标 | ${bLabel} | ${cLabel} | 变化 |`,
      '| --- | ---: | ---: | ---: |',
      `| 入口文件冷启动 \`open\` | ${formatMs(lcB.entryOpenMs)} | ${formatMs(lcC.entryOpenMs)} | ${formatDeltaPct(lcB.entryOpenMs, lcC.entryOpenMs, ' ms')} |`,
      `| 最大 ${lcC.largestCount} 个 \`.mpx\` 诊断总耗时 | ${formatMs(lcB.largestDiagTotalMs)} | ${formatMs(lcC.largestDiagTotalMs)} | ${formatDeltaPct(lcB.largestDiagTotalMs, lcC.largestDiagTotalMs, ' ms')} |`,
      `| **诊断最大 ${lcC.largestCount} 个 \`.mpx\` 后稳态堆内存** | ${formatHeapRss(lcB.memSteady)} | **${formatHeapRss(lcC.memSteady)}** | **${formatDeltaPct(lcB.memSteady.heapMiB, lcC.memSteady.heapMiB, ' MiB')}** |`,
      `| **关闭项目 + GC 后堆内存** | ${formatHeapRss(lcB.memPostClose)} | **${formatHeapRss(lcC.memPostClose)}** | ${formatDeltaPct(lcB.memPostClose.heapMiB, lcC.memPostClose.heapMiB, ' MiB')} |`,
      `| **关闭项目 + GC 后存活 \`MpxVirtualCode\`** | ${lcB.liveVcAfterClose} | **${lcC.liveVcAfterClose}** | ${lcC.liveVcAfterClose === 0 ? '完全回收' : `泄漏 ${lcC.liveVcAfterClose}`} |`,
      '',
    )
  } else if (lcB || lcC) {
    lines.push(
      '> ⏭️ 仅单侧包含 `lifecycle` 结果，跳过多文件压力诊断与关闭回收对照表。',
      '',
    )
  }

  const candRedlines = checkSingleRedlines(cand)
  const semanticIssues = checkCompareSemanticInvariance(base, cand, anonymize)
  lines.push('#### 4. 红线与劣化判定', '')
  for (const item of candRedlines) {
    lines.push(
      `- ${item.ok ? '✅ 通过' : '❌ 失败'}：${item.name}（${item.detail}）`,
    )
  }
  lines.push(
    `- ${semanticIssues.length === 0 ? '✅ 通过' : '❌ 失败'}：语义无损校验（${semanticIssues.length === 0 ? '定义跳转 / quickinfo / 语义诊断结果完全一致' : semanticIssues.join('；')}）`,
  )
  if (cjB && cjC) {
    if (cjC.hydratedNonApp > cjB.hydratedNonApp) {
      lines.push(
        `- ⚠️ 常驻非 \`app.mpx\` 数量较基线上升（${cjB.hydratedNonApp} → ${cjC.hydratedNonApp}），需确认是否新增非预期 hydrate`,
      )
    }
    lines.push(
      `- 冷启动 GC 后稳态堆判定：${evaluateHeapDelta(cjB.memPostGc.heapMiB, cjC.memPostGc.heapMiB)}`,
    )
    lines.push(
      `- 首次可跳转总耗时判定：${evaluateTimeDelta(cjB.totalJumpMs, cjC.totalJumpMs)}`,
    )
    lines.push(
      `- 冷启动 \`open\` CPU 耗时判定：${evaluateTimeDelta(cjB.openCpuMs, cjC.openCpuMs)}`,
    )
    if (cjB.warmJumpMedianMs != null && cjC.warmJumpMedianMs != null) {
      lines.push(
        `- 热态跳转中位数判定：${evaluateWarmMedianDelta(cjB.warmJumpMedianMs, cjC.warmJumpMedianMs)}`,
      )
    }
  }
  if (lcB && lcC) {
    lines.push(
      `- 多文件诊断稳态堆判定：${evaluateHeapDelta(lcB.memSteady.heapMiB, lcC.memSteady.heapMiB)}`,
    )
  }
  lines.push('')

  return lines.join('\n')
}

function writeOutFile(outPath, report) {
  const absOut = path.resolve(outPath)
  fs.mkdirSync(path.dirname(absOut), { recursive: true })
  fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + '\n', 'utf8')
}

async function runWorkerMain(opts) {
  const config = JSON.parse(opts.workerConfig)
  const result =
    opts.workerSuite === 'cold-jump'
      ? await runColdJumpWorker(config)
      : opts.workerSuite === 'lifecycle'
        ? await runLifecycleWorker(config)
        : null

  if (!result) {
    throw new Error(`Unknown worker suite: ${opts.workerSuite}`)
  }

  process.stdout.write(
    `\n${WORKER_JSON_BEGIN}\n${JSON.stringify(result)}\n${WORKER_JSON_END}\n`,
  )
  process.exit(0)
}

function validateAndPlanRun(opts) {
  if (!['all', 'cold-jump', 'lifecycle'].includes(opts.suite)) {
    throw new Error(
      `Invalid --suite "${opts.suite}". Expected all, cold-jump, or lifecycle.`,
    )
  }
  if (!['markdown', 'json', 'both'].includes(opts.format)) {
    throw new Error(
      `Invalid --format "${opts.format}". Expected markdown, json, or both.`,
    )
  }
  if (!opts.project) {
    throw new Error(
      'Missing --project <dir> (or MPX_PERF_PROJECT environment variable).',
    )
  }
  const projectRoot = path.resolve(opts.project)
  if (!fs.existsSync(projectRoot) || !fs.statSync(projectRoot).isDirectory()) {
    throw new Error(`Project directory not found: ${projectRoot}`)
  }

  if ((opts.line && !opts.offset) || (!opts.line && opts.offset)) {
    throw new Error('--line and --offset must be provided together.')
  }

  const hasExplicitLoc = Boolean(opts.line && opts.offset)
  const hasColdTarget = Boolean(opts.target)
  const hasColdPosition = Boolean(opts.symbol || hasExplicitLoc)

  if (hasColdTarget && !hasColdPosition) {
    throw new Error(
      '--target requires either --symbol or both --line and --offset.',
    )
  }
  if (!hasColdTarget && hasColdPosition) {
    throw new Error(
      '--symbol / --line / --offset requires --target <rel-path>.',
    )
  }
  if (opts.suite === 'cold-jump' && !hasColdTarget) {
    throw new Error('--suite cold-jump requires --target and --symbol.')
  }

  const suites = []
  if (opts.suite === 'all') {
    if (hasColdTarget) {
      suites.push('cold-jump', 'lifecycle')
    } else {
      process.stderr.write(
        '[perf-benchmark] Skipping cold-jump suite because --target (or MPX_PERF_TARGET) was not provided.\n',
      )
      suites.push('lifecycle')
    }
  } else {
    suites.push(opts.suite)
  }

  return { projectRoot, suites }
}

function runSuiteDriver(opts) {
  assertBuiltOutputs()
  const { projectRoot, suites } = validateAndPlanRun(opts)
  const tsPath = resolveTypeScriptPath(projectRoot, opts.tsPath)
  const gitInfo = getRepoGitInfo()

  const workerConfig = {
    projectRoot,
    tsPath,
    targetRel: opts.target,
    symbol: opts.symbol,
    symbolOccurrence: opts.symbolOccurrence,
    line: opts.line,
    offset: opts.offset,
    warmSpecs: parseWarmSymbolSpecs(opts.warmSymbols),
    entryRel: opts.entry,
    largestCount: opts.largestCount,
    maxOldSpaceSize: opts.maxOldSpaceSize,
    anonymize: opts.anonymize,
  }

  const results = {}
  for (const suiteName of suites) {
    results[suiteName] = invokeWorker(suiteName, workerConfig)
  }

  const report = {
    schemaVersion: 1,
    meta: {
      timestamp: new Date().toISOString(),
      label: opts.label || gitInfo.defaultLabel,
      branch: gitInfo.branch,
      commit: gitInfo.commit,
      nodeVersion: process.version,
      tsVersion:
        results['cold-jump']?.tsVersion ||
        results.lifecycle?.tsVersion ||
        require(tsPath).version,
      maxOldSpaceSize: opts.maxOldSpaceSize,
      platform: os.platform(),
      arch: os.arch(),
      totalMemGiB: +(os.totalmem() / 1073741824).toFixed(1),
      anonymized: opts.anonymize,
      ...(opts.anonymize ? {} : { projectRoot }),
    },
    ...(results['cold-jump'] ? { coldJump: results['cold-jump'] } : {}),
    ...(results.lifecycle ? { lifecycle: results.lifecycle } : {}),
  }

  if (opts.out) {
    writeOutFile(opts.out, report)
  }

  if (opts.format === 'json') {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  } else if (opts.format === 'both') {
    process.stdout.write(renderSingleMarkdown(report, opts.anonymize) + '\n')
    process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  } else {
    process.stdout.write(renderSingleMarkdown(report, opts.anonymize) + '\n')
  }
}

function runCompareMode(opts) {
  const [basePath, candPath] = opts.compare
  const base = JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8'))
  const cand = JSON.parse(fs.readFileSync(path.resolve(candPath), 'utf8'))
  const md = renderCompareMarkdown(base, cand, opts.anonymize)
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
    fs.writeFileSync(path.resolve(opts.out), md + '\n', 'utf8')
  }
  process.stdout.write(md + '\n')
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }
  if (opts.workerSuite) {
    await runWorkerMain(opts)
    return
  }
  if (opts.compare) {
    runCompareMode(opts)
    return
  }
  runSuiteDriver(opts)
}

main().catch(err => {
  console.error(`[perf-benchmark] ${err?.stack || err}`)
  process.exit(1)
})
