import { WaypointTree } from './WaypointTree';
import { WaypointSuppressionSetBar } from './WaypointSuppressionSetBar';

export function WaypointTreePanel() {
  return (
    <div className="flex-1 overflow-y-auto w-full flex flex-col p-3 bg-surface-base/10">
      <div className="space-y-2 flex flex-col flex-1">
        <WaypointSuppressionSetBar />
        <WaypointTree />
      </div>
    </div>
  );
}
