import { render } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import diorTheme from '@/theme/diorTheme';

export const renderWithTheme = (node) => render(<ThemeProvider theme={diorTheme}>{node}</ThemeProvider>);
