import { MpxCompilerOptions } from '@mpxjs/language-core'
import type { FileSystem } from '@volar/language-service'
import type { TextDocument } from 'vscode-languageserver-textdocument'
import type { URI } from 'vscode-uri'

export enum Commands {
  ParseSfc = 'mpx.parseSfc',
}

// only export types of depend packages
export * from '@volar/language-service/lib/types'
export type * from '@mpxjs/language-core'

declare module '@volar/language-service' {
  export interface ProjectContext {
    mpx?: {
      compilerOptions: MpxCompilerOptions
      typescriptCompilerOptions?: import('typescript').CompilerOptions
      getOpenDocument?(uri: URI): TextDocument | undefined
      /** Live stat for file URIs while the environment awaits a watcher event. */
      stat?: FileSystem['stat']
      includeJsonScript?(uri: import('vscode-uri').URI): void | (() => void)
      refreshesApplicationsOnGet?: boolean
    }
  }
}
