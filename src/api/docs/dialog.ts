import type {
  ChooseDialogOptions,
  ChooseResult,
  IDialogAPI,
  MessageDialogOptions,
  OpenDialogOptions,
  SaveDialogOptions,
} from '../types';

/** A dialog the app showed in screenshot mode, for the capture script to check or wait on. */
export type DialogCall = { kind: 'open' | 'save' | 'ask' | 'choose' | 'message'; message?: string };

/**
 * The dialogs of the manual's screenshot mode: the capture script queues the answers before the step that
 * opens a dialog, so nothing waits on a person. With nothing queued, file dialogs are cancelled and
 * questions get the answer that goes ahead (`yes`).
 */
export class ScriptedDialogAPI implements IDialogAPI {
  private paths: (string | string[] | null)[] = [];
  private answers: boolean[] = [];
  private choices: ChooseResult[] = [];
  readonly calls: DialogCall[] = [];

  /** Answers for the next file dialogs (open or save), in order. `null` cancels. */
  queuePaths(...paths: (string | string[] | null)[]) {
    this.paths.push(...paths);
  }

  /** Answers for the next yes/no questions, in order. */
  queueAnswers(...answers: boolean[]) {
    this.answers.push(...answers);
  }

  /** Answers for the next yes/no/cancel questions, in order. */
  queueChoices(...choices: ChooseResult[]) {
    this.choices.push(...choices);
  }

  async open(options?: OpenDialogOptions): Promise<string | string[] | null> {
    this.calls.push({ kind: 'open' });
    const path = this.paths.shift() ?? null;
    return options?.multiple && typeof path === 'string' ? [path] : path;
  }

  async save(_options?: SaveDialogOptions): Promise<string | null> {
    this.calls.push({ kind: 'save' });
    const path = this.paths.shift() ?? null;
    return Array.isArray(path) ? (path[0] ?? null) : path;
  }

  async ask(message: string, _options?: unknown): Promise<boolean> {
    this.calls.push({ kind: 'ask', message });
    return this.answers.shift() ?? true;
  }

  async choose(message: string, _options?: ChooseDialogOptions): Promise<ChooseResult> {
    this.calls.push({ kind: 'choose', message });
    return this.choices.shift() ?? 'yes';
  }

  async message(message: string, _options?: MessageDialogOptions): Promise<void> {
    this.calls.push({ kind: 'message', message });
  }
}
