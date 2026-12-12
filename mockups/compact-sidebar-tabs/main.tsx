import { createRoot } from 'react-dom/client';
import { createTheme, MantineProvider } from '@mantine/core';
import { Agentation } from 'agentation';
import { SidebarTabsMockup } from './SidebarTabsMockup';
import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

const params = new URLSearchParams(location.search);
document.body.toggleAttribute('data-dev-preview', params.get('embed') === '1');
const theme = createTheme({
  primaryColor: 'blue',
  defaultRadius: 'md',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
});

createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <SidebarTabsMockup size={params.get('state')} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
