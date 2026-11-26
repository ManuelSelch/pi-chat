import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import '@mantine/core/styles.css';
import './styles.css';
import { AttachmentMockup } from './AttachmentMockup';

const theme = createTheme({ primaryColor: 'blue', defaultRadius: 'md', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById('root')!).render(<StrictMode><MantineProvider theme={theme} forceColorScheme="dark"><AttachmentMockup />{import.meta.env.DEV && <Agentation />}</MantineProvider></StrictMode>);
