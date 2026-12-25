import React, { useState, useEffect } from 'react';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Checkbox } from '../common/Checkbox';
import { AlertBox } from '../common/AlertBox';
import { FieldLabel } from '../common/FieldLabel';
import { BrowseInput } from '../common/BrowseInput';
import { PythonPathWarning } from './PythonPathWarning';
import { BackendAPI } from '../../../api';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { PluginInstance } from '../../../types/store';
import { PythonDependencyDef } from '../../../types/pipeline';
import { Terminal, Loader2 } from 'lucide-react';

export interface VenvSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  plugin: PluginInstance;
  globalPythonPath?: string;
  onComplete?: (venvPythonPath: string) => void;
}

interface NormalizedDependency {
  name: string;
  version?: string;
  spec: string;
  optional: boolean;
  description?: string;
}

export const VenvSetupModal: React.FC<VenvSetupModalProps> = ({
  isOpen,
  onClose,
  plugin,
  globalPythonPath = '',
  onComplete,
}) => {
  const updatePluginSetting = useAppStore((state) => state.updatePluginSetting);
  const t = useT();

  // Normalize dependencies from manifest
  const dependencies: NormalizedDependency[] = React.useMemo(() => {
    const rawDeps = plugin.manifest?.python_dependencies || [];
    return rawDeps.map((dep: string | PythonDependencyDef) => {
      if (typeof dep === 'string') {
        return { name: dep, spec: dep, optional: false };
      }
      let spec = dep.name;
      if (dep.version && dep.version.trim()) {
        const v = dep.version.trim();
        spec = /^[><=~!^]/.test(v) ? `${dep.name}${v}` : `${dep.name}==${v}`;
      }
      return {
        name: dep.name,
        version: dep.version,
        spec,
        optional: Boolean(dep.optional),
        description: dep.description,
      };
    });
  }, [plugin.manifest?.python_dependencies]);

  const [basePython, setBasePython] = useState(globalPythonPath);
  // Filled in from the backend when the modal opens (the app's local data folder, see `defaultVenvDir`).
  const [targetDir, setTargetDir] = useState('');
  const [wheelDir, setWheelDir] = useState('');
  const [detectedEnvs, setDetectedEnvs] = useState<string[]>([]);

  // Selected packages to install (package name -> boolean)
  const [selectedPackages, setSelectedPackages] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    dependencies.forEach((d) => {
      initial[d.name] = true;
    });
    return initial;
  });

  const [status, setStatus] = useState<'idle' | 'creating' | 'installing' | 'success' | 'error'>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Detect available Python environments on open
  useEffect(() => {
    if (!isOpen) return;

    // Reset form states
    setTargetDir('');
    setWheelDir('');
    setBasePython(globalPythonPath);
    setStatus('idle');
    setLogs([]);
    setErrorMessage(null);

    const initialSelection: Record<string, boolean> = {};
    dependencies.forEach((d) => {
      initialSelection[d.name] = true;
    });
    setSelectedPackages(initialSelection);

    let isMounted = true;
    BackendAPI.defaultVenvDir(plugin.id)
      .then((dir) => {
        if (isMounted) setTargetDir((current) => current || dir);
      })
      .catch((err) => console.warn('Failed to get the default venv folder:', err));
    BackendAPI.getPythonEnvironments()
      .then((envs) => {
        if (isMounted && Array.isArray(envs)) {
          setDetectedEnvs(envs);
          if (!globalPythonPath && envs.length > 0) {
            setBasePython(envs[0]);
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to detect python environments:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, plugin.id, globalPythonPath, dependencies]);

  const addLog = (msg: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleTogglePackage = (pkgName: string) => {
    if (status === 'creating' || status === 'installing') return;
    setSelectedPackages((prev) => ({
      ...prev,
      [pkgName]: !prev[pkgName],
    }));
  };

  const handleCreateAndInstall = async () => {
    setStatus('creating');
    setErrorMessage(null);
    setLogs([]);

    try {
      addLog(t('settings.venv.log.start', { dir: targetDir }));
      addLog(t('settings.venv.log.base', { python: basePython.trim() || t('settings.venv.log.defaultPython') }));

      const venvPythonPath = await BackendAPI.createVirtualenv(targetDir, basePython.trim() || undefined);

      addLog(t('settings.venv.log.created', { path: venvPythonPath }));

      const packagesToInstall = dependencies.filter((dep) => selectedPackages[dep.name] ?? true).map((dep) => dep.spec);

      if (packagesToInstall.length > 0) {
        setStatus('installing');
        addLog(t('settings.venv.log.installStart', { packages: packagesToInstall.join(', ') }));

        const findLinks = wheelDir.trim() || undefined;
        if (findLinks) addLog(t('settings.venv.log.wheelDir', { dir: findLinks }));
        const installLog = await BackendAPI.installPipPackages(venvPythonPath, packagesToInstall, findLinks);
        if (installLog) {
          addLog(installLog);
        }
        addLog(t('settings.venv.log.installed'));
      } else {
        addLog(t('settings.venv.log.noPackages'));
      }

      addLog(t('settings.venv.log.updating', { id: plugin.id }));
      updatePluginSetting(plugin.id, { pythonOverridePath: venvPythonPath });
      addLog(t('settings.venv.log.updated', { path: venvPythonPath }));

      setStatus('success');
      if (onComplete) {
        onComplete(venvPythonPath);
      }
    } catch (err: any) {
      const errText = err?.message || String(err);
      addLog(t('settings.venv.log.error', { error: errText }));
      setErrorMessage(errText);
      setStatus('error');
    }
  };

  const isRunning = status === 'creating' || status === 'installing';
  const hasDependencies = dependencies.length > 0;

  return (
    <Modal isOpen={isOpen} onClose={isRunning ? () => {} : onClose} size="lg">
      <ModalHeader
        title={t('settings.venv.title', { name: plugin.manifest?.name || plugin.id })}
        icon={<Terminal className="size-icon-lg text-primary-text" />}
        onClose={isRunning ? undefined : onClose}
      />

      <ModalContent className="space-y-4">
        {/* Base Python Interpreter */}
        <div className="space-y-1.5">
          <FieldLabel>{t('settings.venv.basePython')}</FieldLabel>
          <div className="flex gap-2">
            <Input
              value={basePython}
              onChange={(e) => setBasePython(e.target.value)}
              placeholder={t('settings.venv.basePythonPlaceholder')}
              disabled={isRunning}
              className="font-mono text-label"
            />
            {detectedEnvs.length > 0 && (
              <select
                aria-label={t('settings.venv.detectedSelect')}
                className="text-label bg-surface-panel border border-border-base rounded-control px-2 text-text-muted focus:text-text-base cursor-pointer"
                disabled={isRunning}
                value=""
                onChange={(e) => {
                  if (e.target.value) setBasePython(e.target.value);
                }}
              >
                <option value="">{t('settings.venv.detected', { count: detectedEnvs.length })}</option>
                {detectedEnvs.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="text-caption text-text-muted">{t('settings.venv.basePythonHelp')}</p>
          <PythonPathWarning path={basePython} />
        </div>

        {/* Target Directory */}
        <div className="space-y-1.5">
          <FieldLabel>{t('settings.venv.targetDir')}</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              value={targetDir}
              onChange={(e) => setTargetDir(e.target.value)}
              disabled={isRunning}
              className="font-mono text-label"
            />
          </div>
          <p className="text-caption text-text-muted">{t('settings.venv.targetDirHelp')}</p>
        </div>

        {/* Wheel folder for offline installs */}
        {hasDependencies && (
          <div className="space-y-1.5">
            <FieldLabel>{t('settings.venv.wheelDir')}</FieldLabel>
            <BrowseInput
              value={wheelDir}
              onChange={setWheelDir}
              dialogOptions={{ directory: true }}
              ariaLabel={t('settings.venv.wheelDir')}
              size="sm"
              inputClassName="font-mono"
            />
            <p className="text-caption text-text-muted">{t('settings.venv.wheelDirHelp')}</p>
          </div>
        )}

        {/* Packages to Install */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <FieldLabel className="mb-0">{t('settings.venv.packages', { count: dependencies.length })}</FieldLabel>
            {hasDependencies && (
              <span className="text-caption text-text-muted font-mono">{'plugin.manifest.python_dependencies'}</span>
            )}
          </div>

          {!hasDependencies ? (
            <div className="text-label text-text-muted/70 italic p-3 rounded-group bg-surface-group border border-border-group">
              {t('settings.venv.noDeps')}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto p-2 rounded-group bg-surface-group border border-border-group">
              {dependencies.map((dep) => (
                <label
                  key={dep.name}
                  className="flex items-center justify-between p-1.5 rounded-row hover:bg-surface-hover transition-colors cursor-pointer select-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Checkbox
                      checked={Boolean(selectedPackages[dep.name])}
                      onChange={() => handleTogglePackage(dep.name)}
                      disabled={isRunning}
                    />
                    <div className="truncate">
                      <span className="text-label font-mono font-medium text-text-base">{dep.spec}</span>
                      {dep.description && (
                        <span className="text-caption text-text-muted ml-2">- {dep.description}</span>
                      )}
                    </div>
                  </div>
                  {dep.optional && (
                    <span className="text-caption px-1.5 py-0.2 rounded-control bg-surface-hover text-text-muted border border-border-base">
                      {t('settings.venv.optional')}
                    </span>
                  )}
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <AlertBox variant="danger" title={t('settings.venv.failed')}>
            {errorMessage}
          </AlertBox>
        )}

        {/* Success Alert */}
        {status === 'success' && (
          <AlertBox variant="success" title={t('settings.venv.completed')}>
            {t('settings.venv.completedBody')}
          </AlertBox>
        )}

        {/* Real-time Output Log */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-caption font-semibold text-text-muted">{t('settings.venv.output')}</span>
            {isRunning && (
              <span className="text-caption text-primary-text flex items-center gap-1 font-medium">
                <Loader2 className="size-icon-sm animate-spin" />
                {t(status === 'creating' ? 'settings.venv.creating' : 'settings.venv.installing')}
              </span>
            )}
          </div>
          <pre
            aria-label={t('settings.venv.outputLog')}
            className="bg-surface-canvas text-text-muted font-mono text-caption p-3 rounded-group border border-border-base overflow-y-auto max-h-36 whitespace-pre-wrap select-text leading-relaxed"
          >
            {logs.length === 0 ? t('settings.venv.ready') : logs.join('\n')}
          </pre>
        </div>
      </ModalContent>

      <ModalFooter>
        {status === 'success' ? (
          <Button variant="primary" size="sm" onClick={onClose}>
            {t('settings.venv.done')}
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isRunning}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCreateAndInstall}
              disabled={isRunning || !targetDir.trim()}
              className="gap-1.5 font-bold"
            >
              {isRunning ? (
                <>
                  <Loader2 className="size-icon-sm animate-spin" />
                  <span>{t('settings.venv.processing')}</span>
                </>
              ) : (
                <>
                  <Terminal className="size-icon-sm" />
                  <span>{t('settings.venv.createInstall')}</span>
                </>
              )}
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  );
};
