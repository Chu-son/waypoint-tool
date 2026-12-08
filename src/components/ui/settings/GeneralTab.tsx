import { useAppStore } from '../../../stores/appStore';
import { Select } from '../common/Select';
import { FormField } from '../common/FormField';
import { Slider } from '../common/Slider';
import { BrowseInput } from '../common/BrowseInput';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { NumericInput } from '../common/NumericInput';
import { Sliders, Terminal, Settings2, Zap } from 'lucide-react';
import { TabSectionHeader } from './TabSectionHeader';
import { SettingsSection } from './SettingsSection';

export function GeneralTab() {
  const lastDirectory = useAppStore((state) => state.lastDirectory);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const globalPythonPath = useAppStore((state) => state.globalPythonPath);
  const zoomReferenceResolution = useAppStore((state) => state.zoomReferenceResolution);
  const setZoomReferenceResolution = useAppStore((state) => state.setZoomReferenceResolution);

  const exportIntegersAsFloat = useAppStore((state) => state.exportIntegersAsFloat);
  const enableBlendCache = useAppStore((state) => state.enableBlendCache);

  const setIndexStartIndex = useAppStore((state) => state.setIndexStartIndex);
  const setExportIntegersAsFloat = useAppStore((state) => state.setExportIntegersAsFloat);
  const setEnableBlendCache = useAppStore((state) => state.setEnableBlendCache);
  const setGlobalPythonPath = useAppStore((state) => state.setGlobalPythonPath);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <TabSectionHeader
        title="General Settings"
        subtitle="Configure waypoint indexing conventions, numerical precision, and environment execution paths."
        icon={Sliders}
      />

      {/* 1. System & Coordinate Conventions */}
      <SettingsSection
        title="System & Coordinate Conventions"
        description="General application behaviors and coordinate display rules."
        icon={Settings2}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            label="Waypoint Index Start"
            description="Determines whether Waypoint numbers start from 0 or 1 on the Canvas and Exports."
          >
            <Select
              value={indexStartIndex}
              onChange={(e) => setIndexStartIndex(parseInt(e.target.value) as 0 | 1)}
              className="w-full"
            >
              <option value={0}>0 (0-indexed: 0, 1, 2...)</option>
              <option value={1}>1 (1-indexed: 1, 2, 3...)</option>
            </Select>
          </FormField>

          <FormField
            label="Decimal Precision"
            labelRight={String(decimalPrecision)}
            description="Number of decimal places displayed in coordinates and numeric fields."
          >
            <Slider
              min={0}
              max={12}
              step={1}
              value={decimalPrecision}
              onChange={(e) =>
                useAppStore.setState({
                  decimalPrecision: parseInt(e.target.value),
                  isDirty: true,
                })
              }
            />
          </FormField>
        </div>

        <FormField
          label="Zoom Reference Resolution (m/px)"
          description="The zoom readout in the status bar counts from a map of this resolution: at 100%, one pixel of such a map is one pixel on screen."
        >
          <NumericInput
            aria-label="Zoom Reference Resolution (m/px)"
            value={zoomReferenceResolution}
            onChange={setZoomReferenceResolution}
            min={0.001}
            step={0.01}
            precision={3}
            className="w-32"
          />
        </FormField>

        <FormField
          label="Export Integers as Float"
          description="Writes whole numbers as floats (e.g. 0 as 0.0) in exported files. Waypoint index and integer-typed options stay integers."
        >
          <ToggleSwitch
            checked={exportIntegersAsFloat}
            onChange={setExportIntegersAsFloat}
            title="Export Integers as Float"
          />
        </FormField>

        <FormField
          label="Last Used Directory"
          description="Remembered file system location for Open/Save dialogs across sessions."
        >
          <div className="p-3 bg-surface-base/50 border border-border-base/50 rounded-lg text-xs text-text-muted font-mono break-all line-clamp-2 shadow-inner">
            {lastDirectory || 'None'}
          </div>
        </FormField>
      </SettingsSection>

      {/* 2. Performance */}
      <SettingsSection
        title="Performance"
        description="Trade memory for speed when the blended map is regenerated."
        icon={Zap}
      >
        <FormField
          label="Cache Blend Preview Data"
          description="Keeps decoded map layers and rasterized custom layers in memory, so the export preview and the occupancy highlight update faster after an edit. Uses more memory while the preview is shown; turn it off on low-memory machines."
        >
          <ToggleSwitch checked={enableBlendCache} onChange={setEnableBlendCache} title="Cache Blend Preview Data" />
        </FormField>
      </SettingsSection>

      {/* 3. Python Environment */}
      <SettingsSection
        title="Python Environment"
        description="Execution command or virtual environment path for Generator plugins."
        icon={Terminal}
      >
        <FormField
          label="Global Python Interpreter Path"
          description="The default command or absolute path used to execute Python plugins (e.g. `python`, `python3` or `/path/to/venv/bin/python`)."
        >
          <BrowseInput
            value={globalPythonPath}
            onChange={setGlobalPythonPath}
            placeholder="e.g. python, python3, /usr/bin/python3.10"
            list="python-envs"
          />
        </FormField>
      </SettingsSection>
    </div>
  );
}
