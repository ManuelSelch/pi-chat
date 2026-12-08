import { createRoot } from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import { Agentation } from 'agentation';
import { LifecycleMockup } from './LifecycleMockup';
import '@mantine/core/styles.css';
import './styles.css';

const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><LifecycleMockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
