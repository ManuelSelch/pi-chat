import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import { WorktreeMockup } from './WorktreeMockup';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

document.body.toggleAttribute('data-dev-preview', new URLSearchParams(location.search).get('embed') === '1');

const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'md', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontSizes: { sm: '13px' } });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><WorktreeMockup/>{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}</MantineProvider>);
