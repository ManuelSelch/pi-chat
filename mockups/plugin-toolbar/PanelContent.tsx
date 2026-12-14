import { useState } from 'react';
import { Button, SegmentedControl, Select, Text } from '@mantine/core';
import { IconFile } from '@tabler/icons-react';
import type { PanelId } from './ToolbarMockup';

const files = ['README.md', 'package.json', 'src/App.tsx'];
const errors: Partial<Record<PanelId, string>> = { files: 'Could not refresh files.' };

export function PanelContent({ panel, state, running, address, project, onRetry }: {
  panel: PanelId;
  state: 'idle' | 'loading' | 'error';
  running: boolean;
  address: string;
  project: string;
  onRetry(): void;
}) {
  const [file, setFile] = useState('README.md');
  const [comparison, setComparison] = useState<string | null>('Branch');
  const [range, setRange] = useState('7d');
  const [metric, setMetric] = useState('Tokens');
  return (
    <div className="panel-content">
      {state === 'error' && <div className="inline-error" role="alert">
        <Text size="xs">{errors[panel] ?? 'Refresh failed.'}</Text>
        <Button variant="subtle" size="compact-xs" color="red" onClick={onRetry}>Retry</Button>
      </div>}
      {panel === 'files' && <>
        <Select size="xs" aria-label="Selected file" allowDeselect={false} leftSection={<IconFile size={14} />} data={files} value={file} onChange={value => { if (value) setFile(value); }} />
        <pre>{file === 'README.md' ? '# Pi Chat\n\nA browser workspace for Pi.' : file === 'package.json' ? '{\n  "name": "pi-chat"\n}' : 'export function App() {\n  return <Workspace />;\n}'}</pre>
      </>}
      {panel === 'changes' && <>
        <Select size="xs" aria-label="Comparison mode" allowDeselect={false} data={['Branch', 'Uncommitted', 'Commit']} value={comparison} onChange={setComparison} />
        <pre>{comparison === 'Uncommitted' ? '  styles.css\n+ Center compact tab icons' : '  SidePanelProvider.tsx\n+ Render active plugin toolbar'}</pre>
      </>}
      {panel === 'tasks' && <ul>
        <li>{project === 'Pi Chat' ? 'Standardize sidebar actions' : 'Review internal tools'}</li>
        <li>Check compact tab alignment</li>
      </ul>}
      {panel === 'browser' && <Text size="sm">{address}</Text>}
      {panel === 'terminal' && <pre>{running ? '~/projects/pi-chat $' : 'Terminal stopped.'}</pre>}
      {(panel === 'usage' || panel === 'activity') && <>
        <div className="filters">
          <SegmentedControl size="xs" aria-label="Time range" data={['Today', '7d', '30d']} value={range} onChange={setRange} />
          {panel === 'usage' && <SegmentedControl size="xs" aria-label="Metric" data={['Tokens', 'Cost']} value={metric} onChange={setMetric} />}
        </div>
        <Text size="sm" mt="md">{panel === 'activity' ? ({ Today: '3 sessions', '7d': '24 sessions', '30d': '86 sessions' }[range]) :
          metric === 'Cost' ? ({ Today: '$0.18', '7d': '$1.42', '30d': '$6.75' }[range]) :
          ({ Today: '124k tokens', '7d': '820k tokens', '30d': '3.2M tokens' }[range])}</Text>
      </>}
    </div>
  );
}
