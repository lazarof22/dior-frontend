import Typography from '@mui/material/Typography';
import { APP_NAME } from '@/config/app';

const SIZES = { sm: 22, md: 32, lg: 56, xl: 76 };

/** Logotipo DIOR: texto en serif editorial (Readme §1). `size`: 'sm' | 'md' | 'lg' | 'xl' | número en px. */
export default function DiorLogo({ size = 'md', sx, ...rest }) {
  const fontSize = typeof size === 'number' ? size : (SIZES[size] ?? SIZES.md);
  return (
    <Typography
      component="span"
      aria-label={APP_NAME}
      sx={[
        (theme) => ({
          fontFamily: theme.typography.fontFamilySerif,
          fontWeight: 500,
          fontSize,
          lineHeight: 1,
          letterSpacing: '0.01em',
          color: 'text.primary',
          display: 'inline-block',
          userSelect: 'none',
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...rest}
    >
      {APP_NAME}
    </Typography>
  );
}
