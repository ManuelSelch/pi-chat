import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { TaskPanel } from './TaskPanel';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

const params = new URLSearchParams(location.search);
document.body.toggleAttribute('data-dev-preview', params.get('embed') === '1');
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: 'blue', fontFamily: 'system-ui, sans-serif' });
createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <TaskPanel narrow={params.get('width') === 'narrow'} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
