import {
  type CompilerOptions,
  CompletionTriggerKind,
  createLanguageService as createTypeScriptLanguageService,
  type Diagnostic,
  DiagnosticCategory,
  type DiagnosticMessageChain,
  getDefaultCompilerOptions,
  JsxEmit,
  ModuleKind,
  ModuleResolutionKind,
  type QuickInfo,
  ScriptSnapshot,
  ScriptTarget,
  transpile,
  type LanguageService as TypeScriptLanguageService,
} from 'typescript';

import { type PartialRecord } from '@/platform/interfaces/PartialRecord';

import {
  type CompletionItem,
  type Completions,
  type LintIssue,
  type LintIssueLevel,
} from '../../interfaces/LanguageService';
import { decorateCompletionItem } from './decorateCompletionItem';
import {
  type WorkerAction,
  type WorkerActionGenericHandler,
  type WorkerResponse,
  type WorkerResponseResult,
} from './interfaces';

const dummyFilename = 'file.ts';

// Every standard library, as the code runs in an up-to-date browser
const libs = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(
      [
        '/node_modules/typescript/lib/lib.{dom,es5,es20*}.d.ts',
        '!**/*.full.d.ts',
      ],
      { eager: true, exhaustive: true, import: 'default', query: '?raw' },
    ),
  ).map(([path, content]) => [path.slice(path.lastIndexOf('/')), content]),
);

const compilerOptions: CompilerOptions = {
  ...getDefaultCompilerOptions(),
  esModuleInterop: true,
  inlineSourceMap: true,
  jsx: JsxEmit.React,
  lib: ['lib.dom.d.ts', 'lib.es2025.d.ts'],
  // User code is evaluated as a classic script
  // oxlint-disable-next-line typescript/no-deprecated
  module: ModuleKind.None,
  moduleResolution: ModuleResolutionKind.NodeNext,
  skipDefaultLibCheck: true,
  skipLibCheck: true,
  strict: true,
  suppressOutputPathCheck: true,
  target: ScriptTarget.Latest,
};

export type GetCompletionsActionHandler = WorkerActionGenericHandler<
  'getCompletions',
  [string, number],
  Completions | undefined
>;

export type GetQuickInfoActionHandler = WorkerActionGenericHandler<
  'getQuickInfo',
  [string, number],
  QuickInfo | undefined
>;

export type LintActionHandler = WorkerActionGenericHandler<
  'lint',
  [string],
  LintIssue[]
>;

export type TranspileActionHandler = WorkerActionGenericHandler<
  'transpile',
  [string],
  string
>;

export type WorkerActionHandler =
  | GetCompletionsActionHandler
  | GetQuickInfoActionHandler
  | LintActionHandler
  | TranspileActionHandler;

onmessage = ({
  data: action,
}: MessageEvent<WorkerAction<WorkerActionHandler>>) => {
  const { args, type, uuid } = action;

  switch (type) {
    case 'getCompletions': {
      const [code, cursorOffset] = args;
      const tsLanguageService = getTypeScriptLanguageService(code);
      const completionsAtPosition = tsLanguageService.getCompletionsAtPosition(
        dummyFilename,
        cursorOffset,
        { triggerKind: CompletionTriggerKind.Invoked },
      );
      let completions: Completions | undefined;

      if (completionsAtPosition !== undefined) {
        const { entries, optionalReplacementSpan } = completionsAtPosition;

        if (optionalReplacementSpan !== undefined) {
          const { start: startOffset } = optionalReplacementSpan;
          const query = code.slice(startOffset, cursorOffset);

          if (query.length > 0) {
            const items: CompletionItem[] = entries
              .filter(({ name }) => name.startsWith(query) && name !== query)
              .map(({ name }) => decorateCompletionItem({ name, value: name }));

            if (items.length > 0) {
              completions = { items, startOffset };
            }
          }
        } else {
          const exactEntry = entries.find(
            ({ name }) =>
              name.length > 0 &&
              code.slice(cursorOffset - name.length, cursorOffset) === name,
          );

          if (exactEntry !== undefined) {
            const { name } = exactEntry;
            const item = decorateCompletionItem({
              name,
              value: name,
            });

            if (item.value.length > name.length) {
              completions = {
                items: [item],
                startOffset: cursorOffset - name.length,
              };
            }
          }
        }
      }

      sendWorkerResponse<GetCompletionsActionHandler>(uuid, completions);
      break;
    }

    case 'getQuickInfo': {
      const [code, cursorOffset] = args;
      const tsLanguageService = getTypeScriptLanguageService(code);
      const quickInfo = tsLanguageService.getQuickInfoAtPosition(
        dummyFilename,
        cursorOffset,
      );

      sendWorkerResponse<GetQuickInfoActionHandler>(uuid, quickInfo);
      break;
    }

    case 'lint': {
      const [code] = args;
      const tsLanguageService = getTypeScriptLanguageService(code);
      const lintIssues = convertDiagnosticsToLintIssues([
        ...tsLanguageService.getSyntacticDiagnostics(dummyFilename),
        ...tsLanguageService.getSemanticDiagnostics(dummyFilename),
      ]);

      sendWorkerResponse<LintActionHandler>(uuid, lintIssues);
      break;
    }

    case 'transpile': {
      const [code] = args;
      const transpiledCode = transpile(code, compilerOptions);

      sendWorkerResponse<TranspileActionHandler>(uuid, transpiledCode);
      break;
    }

    default:
      console.error(`Unknown action: ${action as string}.`);
      break;
  }
};

function convertDiagnosticsToLintIssues(
  diagnostics: Diagnostic[],
): LintIssue[] {
  const categoryToLintLevelMap: PartialRecord<
    DiagnosticCategory,
    LintIssueLevel
  > = {
    [DiagnosticCategory.Error]: 'error',
    [DiagnosticCategory.Warning]: 'warning',
  };
  const excludedTsCodes = [2307];

  return diagnostics
    .map(
      ({
        category,
        code: tsCode,
        length,
        messageText,
        start,
      }): LintIssue | undefined => {
        const level = categoryToLintLevelMap[category];

        return length !== undefined &&
          level !== undefined &&
          start !== undefined &&
          !excludedTsCodes.includes(tsCode)
          ? {
              length,
              level,
              message: `TS${tsCode}: ${
                typeof messageText === 'string'
                  ? messageText
                  : getMessageFromDiagnosticMessageChain(messageText)
              }`,
              start,
            }
          : undefined;
      },
    )
    .filter((lintIssue): lintIssue is LintIssue => Boolean(lintIssue));
}

function getMessageFromDiagnosticMessageChain({
  messageText,
  next,
}: DiagnosticMessageChain): string {
  return (
    next?.reduce(
      (message, diagnosticMessageChain) =>
        `${message}\n${getMessageFromDiagnosticMessageChain(
          diagnosticMessageChain,
        )}`,
      messageText,
    ) ?? messageText
  );
}

function getTypeScriptLanguageService(code: string): TypeScriptLanguageService {
  const files: Record<string, string> = {
    ...libs,
    [dummyFilename]: code,
  };
  return createTypeScriptLanguageService({
    fileExists: (filename) => Object.hasOwn(files, filename),
    getCompilationSettings: () => compilerOptions,
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: () => '/lib.es2025.d.ts',
    getNewLine: () => '\n',
    getScriptFileNames: () => [dummyFilename],
    getScriptSnapshot(filename) {
      const contents = this.readFile(filename);
      return contents !== undefined
        ? ScriptSnapshot.fromString(contents)
        : undefined;
    },
    getScriptVersion: () => '0',
    readFile: (filename) =>
      Object.hasOwn(files, filename) ? files[filename] : undefined,
    // Required by the TypeScript API, not a hook
    // oxlint-disable-next-line @eslint-react/no-unnecessary-use-prefix
    useCaseSensitiveFileNames: () => true,
  });
}

function sendWorkerResponse<Handler extends WorkerActionGenericHandler>(
  uuid: string,
  result: WorkerResponseResult<Handler>,
) {
  postMessage({ result, uuid } satisfies WorkerResponse<Handler>);
}
