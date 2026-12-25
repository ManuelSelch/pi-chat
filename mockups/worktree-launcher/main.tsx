import { createRoot } from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import { Agentation } from 'agentation';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { Workspace } from './Workspace';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

const query = new URLSearchParams(location.search);
document.body.toggleAttribute('data-dev-preview', query.get('embed') === '1');
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark">
  <Workspace initial={query.get('state')} />
  {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);