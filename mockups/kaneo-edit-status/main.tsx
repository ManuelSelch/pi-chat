import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import { KaneoMockup } from './KaneoMockup';
import '@mantine/core/styles.css';
import '../kaneo/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

document.body.toggleAttribute('data-dev-preview', new URLSearchParams(location.search).get('embed') === '1');
const theme = createTheme({ primaryColor: 'blue', defaultRadius: 'md', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontSizes: { sm: '13px' } });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><KaneoMockup/>{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}</MantineProvider>);
