import { useId } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { colors } from '@/theme/palette';

// Geometría del semicírculo (viewBox 320 × 178)
const W = 320;
const H = 178;
const CX = 160;
const CY = 158;
const R = 112;
const STROKE = 34;
const GAP = 0.05; // radianes entre segmentos

// Ángulo a ∈ [0, π]: 0 = extremo izquierdo, π/2 = arriba, π = extremo derecho
const point = (a) => [CX - R * Math.cos(a), CY - R * Math.sin(a)];
const arcPath = (a0, a1) => {
  const [x0, y0] = point(a0);
  const [x1, y1] = point(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/**
 * Gráfico semicircular del diseño ("Total Asset"): arcos con degradado, un arco rayado
 * y chips flotantes en color menta.
 * segments: [{ key, label, value, paint: 'azul' | 'blanco' | 'hatch' }]
 */
export default function AssetDonut({ segments, centerTop, centerBottom, emptyLabel = 'Sin datos en este período' }) {
  const uid = useId().replace(/:/g, '');
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const active = segments.filter((s) => s.value > 0);
  const usable = Math.PI - GAP * Math.max(0, active.length - 1);

  const arcs = active.reduce((list, s) => {
    const span = (s.value / total) * usable;
    const start = list.length ? list[list.length - 1].end + GAP : 0; // cada arco empieza donde acaba el anterior
    return [...list, { ...s, start, end: start + span, mid: start + span / 2, pct: Math.round((s.value / total) * 100) }];
  }, []);

  const strokeFor = { azul: `url(#${uid}-azul)`, blanco: `url(#${uid}-blanco)`, hatch: `url(#${uid}-hatch)` };

  return (
    <Box
      sx={{
        position: 'relative',
        borderRadius: '22px',
        px: 2,
        pt: 2.5,
        pb: 1,
        overflow: 'hidden',
        backgroundImage: [
          `radial-gradient(90% 90% at 50% 100%, ${alpha(colors.chartDark, 0.3)} 0%, transparent 70%)`,
          `linear-gradient(180deg, ${alpha('#000', 0.28)}, ${alpha('#000', 0.1)})`,
        ].join(', '),
        border: `1px solid ${alpha('#FFFFFF', 0.06)}`,
      }}
    >
      <Box sx={{ position: 'relative', width: '100%', maxWidth: 330, mx: 'auto' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Distribución del volumen apostado por ganador"
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          <defs>
            <linearGradient id={`${uid}-azul`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8DB6FF" />
              <stop offset="1" stopColor={colors.blue} />
            </linearGradient>
            <linearGradient id={`${uid}-blanco`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#B9CBC7" />
            </linearGradient>
            <pattern id={`${uid}-hatch`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="9" height="9" fill={alpha(colors.red, 0.14)} />
              <line x1="0" y1="0" x2="0" y2="9" stroke="#F1FFFE" strokeOpacity="0.72" strokeWidth="3.4" />
            </pattern>
          </defs>

          {/* Pista */}
          <path d={arcPath(0, Math.PI)} fill="none" stroke={alpha('#FFFFFF', 0.06)} strokeWidth={STROKE} />

          {arcs.map((a) => (
            <path key={a.key} d={arcPath(a.start, a.end)} fill="none" stroke={strokeFor[a.paint]} strokeWidth={STROKE} />
          ))}
        </svg>

        {/* Chips flotantes sobre los arcos grandes */}
        {arcs
          .filter((a) => a.pct >= 14)
          .map((a) => {
            const [x, y] = point(a.mid);
            return (
              <Chip
                key={a.key}
                size="small"
                label={`${a.label} ${a.pct}%`}
                sx={{
                  position: 'absolute',
                  left: `${(x / W) * 100}%`,
                  top: `${(y / H) * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  height: 24,
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: '#04211C',
                  backgroundColor: alpha(colors.mintSoft, 0.96),
                  boxShadow: `0 4px 16px ${alpha(colors.mint, 0.45)}`,
                  pointerEvents: 'none',
                }}
              />
            );
          })}

        <Box
          sx={{
            position: 'absolute',
            left: '50%',
            bottom: 4,
            transform: 'translateX(-50%)',
            textAlign: 'center',
            width: '58%',
          }}
        >
          {total > 0 ? (
            <>
              {/* los importes en CUP son largos ("1,250,000.00 CUP"): se reduce la letra para que quepan */}
              <Typography sx={{ fontSize: String(centerTop).length > 13 ? 15 : 20, fontWeight: 800, lineHeight: 1.1 }}>{centerTop}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {centerBottom}
              </Typography>
            </>
          ) : (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {emptyLabel}
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  );
}
