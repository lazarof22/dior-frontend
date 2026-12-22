import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { keyframes } from '@emotion/react';
import GlassCard from '@/components/common/GlassCard';
import { SideDot } from '@/components/common/SideSelector';
import { ACTIVE_EVENTS } from '@/config/events';
import useCountdown, { formatCountdown } from '@/hooks/useCountdown';
import { colors } from '@/theme/palette';
import heroImage from '@/assets/event-hero.jpg';

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50%      { opacity: .35; }
`;

/**
 * Tarjeta grande "Eventos Activos": región, los dos competidores y la cuenta regresiva.
 * La foto es un marcador de posición tomado del diseño: reemplaza src/assets/event-hero.jpg.
 */
export default function EventHeroCard({ region }) {
  const event = ACTIVE_EVENTS[region.code] ?? ACTIVE_EVENTS.CUBA;
  const countdown = useCountdown(event.startsAt);

  return (
    <GlassCard
      id="eventos"
      elevation={0}
      sx={{ minHeight: { xs: 168, sm: 172 }, display: 'flex', alignItems: 'stretch', scrollMarginTop: 24 }}
    >
      {/* Foto */}
      <Box
        component="img"
        src={heroImage}
        alt=""
        aria-hidden="true"
        sx={{
          position: 'absolute',
          top: 0,
          right: 0,
          height: '100%',
          width: { xs: '100%', sm: '70%' },
          objectFit: 'cover',
          objectPosition: { xs: 'center', sm: 'left 30%' },
        }}
      />
      {/* Degradado oscuro que protege el texto (izquierda) */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          background: {
            xs: `linear-gradient(180deg, ${alpha('#08121A', 0.55)} 0%, ${alpha('#08121A', 0.94)} 100%)`,
            sm: `linear-gradient(90deg, ${alpha('#0A1217', 1)} 0%, ${alpha('#0A1217', 0.94)} 32%, ${alpha('#0A1217', 0.5)} 50%, ${alpha('#0A1217', 0)} 72%), linear-gradient(180deg, ${alpha('#000', 0.25)} 0%, transparent 28%, transparent 72%, ${alpha('#000', 0.35)} 100%)`,
          },
        }}
      />

      <Box sx={{ position: 'relative', zIndex: 1, p: { xs: 2.25, sm: 2.5 }, pl: { sm: 3.5 }, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1.25, width: '100%' }}>
        {/* Los títulos largos (p. ej. "República Dominicana") se reducen para no tapar la foto */}
        <Typography
          variant="h3"
          component="h2"
          sx={{ fontSize: event.title.length > 8 ? { xs: '1.3rem', sm: '1.5rem' } : { xs: '1.4rem', sm: '1.7rem' } }}
        >
          {event.title}
        </Typography>

        <Stack spacing={0.75}>
          {event.competitors.map((c) => (
            <Box key={c.side} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <SideDot side={c.side} size={9} />
              </Stack>
              <Typography sx={{ mt: 0.25, fontSize: { xs: 13, sm: 15 }, fontWeight: 800, textTransform: 'uppercase', lineHeight: 1.2 }}>
                {c.name}
              </Typography>
            </Box>
          ))}
        </Stack>

        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.25 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {countdown.finished && (
              <Box
                sx={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  backgroundColor: colors.red,
                  animation: `${blink} 1.2s infinite`,
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                }}
              />
            )}
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {countdown.finished ? 'EN VIVO' : 'Inicia en'}
            </Typography>
          </Stack>
          <Typography
            aria-label="Cuenta regresiva"
            sx={{ fontSize: { xs: 21, sm: 24 }, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}
          >
            {formatCountdown(countdown)}
          </Typography>
        </Box>
      </Box>
    </GlassCard>
  );
}
