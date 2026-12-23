import { IAppAPI, IBackendAPI, IDialogAPI } from './types';
import { TauriBackendAPI } from './backend/tauri';
import { MockBackendAPI } from './backend/mock';
import { TauriDialogAPI } from './dialog/tauri';
import { MockDialogAPI } from './dialog/mock';
import { TauriAppAPI } from './app/tauri';
import { MockAppAPI } from './app/mock';
import { createDocsBackend, DocsAppAPI, isDocsMode, ScriptedDialogAPI } from './docs';

export const isTauri = () => '__TAURI_INTERNALS__' in window;

export const BackendAPI: IBackendAPI = isTauri()
  ? new TauriBackendAPI()
  : isDocsMode()
    ? createDocsBackend()
    : new MockBackendAPI();

export const DialogAPI: IDialogAPI = isTauri()
  ? new TauriDialogAPI()
  : isDocsMode()
    ? new ScriptedDialogAPI()
    : new MockDialogAPI();

export const AppAPI: IAppAPI = isTauri() ? new TauriAppAPI() : isDocsMode() ? new DocsAppAPI() : new MockAppAPI();
