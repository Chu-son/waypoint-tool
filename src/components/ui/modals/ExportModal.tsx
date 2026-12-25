import { useState } from 'react';
import { useExportPlan, type ExportSession } from './useExportPlan';
import { Save, Plus, Copy, Trash2, AlertTriangle, FolderInput } from 'lucide-react';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Label } from '../common/Label';
import { BrowseInput } from '../common/BrowseInput';
import { ExportTreePane } from './ExportTreePane';
import { ExportItemInspector } from './ExportItemInspector';
import { useT } from '../../../hooks/useT';
import { AlertBox } from '../common/AlertBox';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Stays mounted while closed so it only holds what the dialog keeps between openings; the content,
 * which follows the project and builds the file preview, is mounted only while open.
 */
export function ExportModal({ isOpen, onClose }: ExportModalProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  if (!isOpen) return null;
  return <ExportModalContent onClose={onClose} session={{ selectedItemId, setSelectedItemId }} />;
}

function ExportModalContent({ onClose, session }: { onClose: () => void; session: ExportSession }) {
  const t = useT();
  const {
    activeProfile,
    allItemsEnabled,
    itemAlerts,
    defaultExportFormats,
    exportTemplates,
    conflictFiles,
    exportProfiles,
    exportRegions,
    layerVisibilitySets,
    waypointSuppressionSets,
    handleAddItem,
    handleAddProfile,
    handleDeleteItem,
    handleSetSelectedItemFolder,
    handleDeleteProfile,
    handleDuplicateProfile,
    handleRootDirChange,
    handleUseProjectDirAsRoot,
    projectDir,
    handleSaveAndExport,
    handleSaveOnly,
    handleToggleAllEnabled,
    handleToggleItemEnabled,
    handleUpdateItem,
    refreshSessionDate,
    rootDir,
    foreignRootDir,
    selectedItem,
    selectedItemId,
    sessionDate,
    setActiveExportProfileId,
    setSelectedItemId,
    treeNodes,
    updateExportProfile,
  } = useExportPlan({ onClose, session });

  const enabledCount = activeProfile.items.filter((i) => i.enabled).length;

  return (
    <Modal isOpen onClose={onClose} size="3xl" className="h-[85vh]">
      <ModalHeader
        onClose={onClose}
        icon={<Save className="size-icon-lg text-primary-text" />}
        title={t('export.title')}
      />

      <ModalContent className="p-0 flex flex-col flex-1 overflow-hidden">
        {/* Profile & Root Bar */}
        <div className="p-4 border-b border-border-base bg-surface-group-head flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-1">
              <Label className="text-label font-bold text-text-muted uppercase tracking-wider whitespace-nowrap">
                {t('export.profile')}
              </Label>
              <select
                value={activeProfile.id}
                onChange={(e) => setActiveExportProfileId(e.target.value)}
                className="h-8 text-label font-semibold px-2 rounded-control bg-surface-panel border border-border-base text-text-base focus:outline-none focus:border-primary-base"
              >
                {exportProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Input
                value={activeProfile.name}
                onChange={(e) => updateExportProfile(activeProfile.id, { name: e.target.value })}
                placeholder={t('export.profileName')}
                className="h-8 text-label w-48 font-medium"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAddProfile}
                title={t('export.addProfile')}
                className="h-8 px-2 text-label flex items-center gap-1 text-text-muted hover:text-text-base"
              >
                <Plus className="size-icon-sm" />
                {t('export.newProfile')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDuplicateProfile}
                title={t('export.duplicateProfile')}
                className="h-8 px-2 text-label flex items-center gap-1 text-text-muted hover:text-text-base"
              >
                <Copy className="size-icon-sm" />
                {t('common.duplicate')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDeleteProfile}
                title={t('export.deleteProfile')}
                aria-label={t('export.deleteProfile')}
                className="h-8 px-2 text-label flex items-center gap-1 text-text-danger hover:bg-status-danger/10"
              >
                <Trash2 className="size-icon-sm" />
              </Button>
            </div>
          </div>

          {/* Root Directory Picker */}
          <div className="flex items-center gap-2">
            <Label className="text-label font-bold text-text-muted uppercase tracking-wider whitespace-nowrap">
              {t('export.root')}
            </Label>
            <div className="flex-1">
              <BrowseInput
                value={rootDir}
                onChange={handleRootDirChange}
                placeholder={t('export.rootPlaceholder')}
                dialogOptions={{ directory: true }}
                size="sm"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleUseProjectDirAsRoot}
              disabled={!projectDir}
              title={
                projectDir ? t('export.useProjectDirHelp', { path: projectDir }) : t('export.useProjectDirDisabled')
              }
              className="h-7 px-2.5 text-label flex items-center gap-1 shrink-0"
            >
              <FolderInput className="size-icon-sm" />
              {t('export.useProjectDir')}
            </Button>
          </div>
          {foreignRootDir && (
            <AlertBox variant="warning" title={t('export.foreignRootTitle')}>
              {t('export.foreignRoot', { path: foreignRootDir })}
            </AlertBox>
          )}
        </div>

        {/* 2-Pane Main Workspace */}
        <div className="flex-1 flex overflow-hidden">
          <ExportTreePane
            treeNodes={treeNodes}
            hasItems={activeProfile.items.length > 0}
            allEnabled={allItemsEnabled}
            selectedItemId={selectedItemId}
            conflictFiles={conflictFiles}
            itemAlerts={itemAlerts}
            sessionDate={sessionDate}
            onSelectItem={setSelectedItemId}
            onToggleItemEnabled={handleToggleItemEnabled}
            onToggleAllEnabled={handleToggleAllEnabled}
            onRefreshSessionDate={refreshSessionDate}
            onAddItem={handleAddItem}
            hasSelectedItem={!!selectedItem}
            onSetSelectedItemFolder={handleSetSelectedItemFolder}
          />

          <div className="w-1/2 flex flex-col overflow-y-auto p-5">
            {selectedItem ? (
              <ExportItemInspector
                item={selectedItem}
                exportRegions={exportRegions}
                defaultExportFormats={defaultExportFormats}
                exportTemplates={exportTemplates}
                layerVisibilitySets={layerVisibilitySets}
                waypointSuppressionSets={waypointSuppressionSets}
                onUpdateItem={handleUpdateItem}
                onDeleteItem={handleDeleteItem}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-text-muted text-label">
                {t('export.selectItem')}
              </div>
            )}
          </div>
        </div>
      </ModalContent>

      <ModalFooter className="flex items-center justify-between">
        {/* Conflict Resolution Strategy */}
        <div className="flex items-center gap-4 text-label">
          <span className="font-bold text-text-muted">{t('export.conflict')}</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="conflictResolution"
              checked={activeProfile.conflictResolution === 'backup_file'}
              onChange={() =>
                updateExportProfile(activeProfile.id, {
                  conflictResolution: 'backup_file',
                })
              }
              className="accent-primary-base"
            />
            {t('export.conflict.backup')}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="conflictResolution"
              checked={activeProfile.conflictResolution === 'overwrite'}
              onChange={() =>
                updateExportProfile(activeProfile.id, {
                  conflictResolution: 'overwrite',
                })
              }
              className="accent-primary-base"
            />
            {t('export.conflict.overwrite')}
          </label>

          {conflictFiles.size > 0 && (
            <span className="flex items-center gap-1 text-caption font-semibold text-status-warning bg-status-warning/10 px-2 py-0.5 rounded-control border border-status-warning/30">
              <AlertTriangle className="size-icon-sm" />
              {t('export.conflictCount', { count: conflictFiles.size })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onClose} className="px-5 text-text-muted font-bold text-label">
            {t('common.cancel')}
          </Button>
          <Button variant="outline" onClick={handleSaveOnly} className="px-4 text-label font-bold">
            {t('export.saveOnly')}
          </Button>
          <Button
            onClick={handleSaveAndExport}
            disabled={enabledCount === 0}
            className="min-w-36 bg-primary-base hover:bg-primary-hover shadow-lg text-label font-bold"
          >
            <Save className="size-icon-sm mr-1.5" />
            {t('export.saveAndExport', { count: enabledCount })}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
}
