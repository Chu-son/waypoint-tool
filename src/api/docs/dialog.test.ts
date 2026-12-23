import { describe, expect, it } from 'vitest';
import { ScriptedDialogAPI } from './dialog';

describe('ScriptedDialogAPI', () => {
  it('answers file dialogs with the queued paths in order, then cancels', async () => {
    const dialog = new ScriptedDialogAPI();
    dialog.queuePaths('/a.wptroj', '/b.yaml');

    expect(await dialog.open()).toBe('/a.wptroj');
    expect(await dialog.save()).toBe('/b.yaml');
    expect(await dialog.open()).toBeNull();
  });

  it('gives a multiple-file dialog a list', async () => {
    const dialog = new ScriptedDialogAPI();
    dialog.queuePaths('/one.yaml', ['/a.yaml', '/b.yaml']);

    expect(await dialog.open({ multiple: true })).toEqual(['/one.yaml']);
    expect(await dialog.open({ multiple: true })).toEqual(['/a.yaml', '/b.yaml']);
  });

  it('goes ahead on questions unless told otherwise', async () => {
    const dialog = new ScriptedDialogAPI();
    dialog.queueAnswers(false);
    dialog.queueChoices('no');

    expect(await dialog.ask('Discard?')).toBe(false);
    expect(await dialog.ask('Discard?')).toBe(true);
    expect(await dialog.choose('Save?')).toBe('no');
    expect(await dialog.choose('Save?')).toBe('yes');
  });

  it('records the dialogs shown', async () => {
    const dialog = new ScriptedDialogAPI();

    await dialog.message('Done');
    await dialog.ask('Sure?');

    expect(dialog.calls).toEqual([
      { kind: 'message', message: 'Done' },
      { kind: 'ask', message: 'Sure?' },
    ]);
  });
});
