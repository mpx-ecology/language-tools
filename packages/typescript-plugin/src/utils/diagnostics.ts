import type * as ts from 'typescript'
import {
  type Language,
  MpxVirtualCode,
  formatTemplateDiagnosticMessage,
  shouldFormatTemplateDiagnosticMessage,
} from '@mpxjs/language-core'

export const tsServerDiagnosticSources = new WeakMap<
  Language,
  (fileName: string) => MpxVirtualCode | undefined
>()
const diagnosticFiles = new WeakMap<ts.IScriptSnapshot, ts.SourceFile>()

function getDiagnosticSource<T>(language: Language<T>, fileName: string) {
  const lookup = tsServerDiagnosticSources.get(language)
  if (lookup) {
    const code = lookup(fileName)
    return code && { code, useSourceFile: true }
  }
  // Standalone services can also omit Volar's source-length padding. Padded
  // services already have the source line starts and keep their original file.
  for (const plugin of language.plugins) {
    if (
      'getVirtualCode' in plugin &&
      typeof plugin.getVirtualCode === 'function'
    ) {
      const code = plugin.getVirtualCode(fileName)
      if (code instanceof MpxVirtualCode)
        return {
          code,
          useSourceFile:
            plugin.typescript?.getServiceScript(code)?.preventLeadingOffset,
        }
    }
  }
}

function sourceFileForDiagnostic(
  file: ts.SourceFile,
  snapshot: ts.IScriptSnapshot,
) {
  const cached = diagnosticFiles.get(snapshot)
  if (cached && Object.getPrototypeOf(cached) === file) return cached
  // tsserver formats related spans through file.lineMap, which may already
  // contain line starts for generated code. Keep the Program's file intact.
  const sourceFile: ts.SourceFile = Object.create(file, {
    text: {
      value: snapshot.getText(0, snapshot.getLength()),
      enumerable: true,
    },
    lineMap: { value: undefined, writable: true, configurable: true },
  })
  diagnosticFiles.set(snapshot, sourceFile)
  return sourceFile
}

export function transformTemplateDiagnostic<T, D extends ts.Diagnostic>(
  ts: typeof import('typescript'),
  language: Language<T>,
  diagnostic: D,
): D {
  const fileName = diagnostic.file?.fileName.replace(/\\/g, '/')
  const source = fileName ? getDiagnosticSource(language, fileName) : undefined
  const format = (message: string, code = diagnostic.code) => {
    if (
      !shouldFormatTemplateDiagnosticMessage(message, code) ||
      !source ||
      diagnostic.start === undefined ||
      diagnostic.length === undefined
    )
      return message
    return formatTemplateDiagnosticMessage(
      ts,
      source.code,
      diagnostic.start,
      diagnostic.length,
      message,
      code,
    )
  }
  function formatChain(
    chain: ts.DiagnosticMessageChain,
  ): ts.DiagnosticMessageChain {
    return {
      ...chain,
      messageText: format(chain.messageText, chain.code),
      ...(chain.next && { next: chain.next.map(formatChain) }),
    }
  }
  return {
    ...diagnostic,
    ...(diagnostic.file &&
      source?.useSourceFile && {
        file: sourceFileForDiagnostic(diagnostic.file, source.code.snapshot),
      }),
    messageText:
      typeof diagnostic.messageText === 'string'
        ? format(diagnostic.messageText)
        : formatChain(diagnostic.messageText),
    ...(diagnostic.relatedInformation && {
      relatedInformation: diagnostic.relatedInformation.map(info =>
        transformTemplateDiagnostic(ts, language, info),
      ),
    }),
  }
}
