import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import { MarkdownReview } from './MarkdownReview';
import '@mantine/core/styles.css';
import './styles.css';

const theme = createTheme({ primaryColor: 'gray', defaultRadius: 'sm', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontFamilyMonospace: '"SFMono-Regular", Consolas, monospace' });
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><MarkdownReview/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
