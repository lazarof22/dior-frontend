import Typography from '@mui/material/Typography';
import { ChatBackdrop, ChatBubble } from '@/components/rounds/WhatsAppPreview';

/** El mensaje de ejemplo en su burbuja; sin él, lo que haya que saber en su lugar (`fallback`). */
export default function SampleBubble({ caption, fallback = 'Preparando el ejemplo…', sx }) {
  return (
    <ChatBackdrop sx={{ p: 1.25, ...sx }}>
      {caption ? (
        <ChatBubble text={caption} textTestId="message-preview" />
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary', py: 0.5 }}>
          {fallback}
        </Typography>
      )}
    </ChatBackdrop>
  );
}
