import { AnnotationTree } from './AnnotationTree';

export function AnnotationTreePanel() {
  return (
    <div className="flex-1 overflow-y-auto w-full flex flex-col p-3">
      <div className="space-y-2 flex flex-col flex-1">
        <AnnotationTree />
      </div>
    </div>
  );
}
