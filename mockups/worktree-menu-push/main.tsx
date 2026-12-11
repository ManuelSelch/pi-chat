import { createRoot } from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import { Agentation } from 'agentation';
import { WorktreeMenuMockup } from './WorktreeMenuMockup';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

document.body.toggleAttribute('data-dev-preview', new URLSearchParams(location.search).get('embed') === '1');

const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><WorktreeMenuMockup/>{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}</MantineProvider>);
