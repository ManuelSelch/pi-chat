import { createRoot } from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import { Agentation } from 'agentation';
import { MergeMockup } from './MergeMockup';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

if (import.meta.env.DEV) seedAgentationSettings();
document.body.toggleAttribute('data-dev-preview', new URLSearchParams(location.search).get('embed') === '1');
const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'md', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark">
  <MergeMockup />
  {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
