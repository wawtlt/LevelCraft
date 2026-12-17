import { LeftSidebar } from '@/components/layout/LeftSidebar';
import { RightSidebar } from '@/components/layout/RightSidebar';
import { TopToolbar } from '@/components/layout/TopToolbar';
import { MapCanvas } from '@/features/canvas/MapCanvas';
import { useEditorShortcuts } from '@/features/canvas/useEditorShortcuts';

export function App() {
  useEditorShortcuts();

  return (
    <div className="flex h-full flex-col">
      <TopToolbar />
      <div className="flex min-h-0 flex-1">
        <LeftSidebar />
        <main className="relative min-w-0 flex-1">
          <MapCanvas />
        </main>
        <RightSidebar />
      </div>
    </div>
  );
}
