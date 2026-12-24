import { ExternalLink, MessageCircle, ShieldCheck } from 'lucide-react';

export const RAZORPAY_ME_URL = 'https://razorpay.me/@aejaztraining';
const WHATSAPP_NUMBER = '917829449074';

interface RazorpayMePaymentBoxProps {
  courseTitle?: string;
  formattedPrice?: string;
  studentEmail?: string;
  compact?: boolean;
}

export function RazorpayMePaymentBox({
  courseTitle,
  formattedPrice,
  studentEmail,
  compact = false,
}: RazorpayMePaymentBoxProps) {
  const messageParts = [
    'Hi Aejaz Training, I have completed my Razorpay payment',
    courseTitle ? `for "${courseTitle}"` : 'for the Primavera P6 Training course',
    formattedPrice && formattedPrice !== 'Free' ? `(${formattedPrice})` : '',
    studentEmail ? `using account ${studentEmail}` : '',
    '. Here is my Razorpay Payment ID / screenshot for verification.',
  ].filter(Boolean);

  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    messageParts.join(' ')
  )}`;

  return (
    <div className="space-y-2.5 w-full">
      <a
        href={RAZORPAY_ME_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`w-full rounded-xl bg-primary text-background font-bold hover:bg-accent transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 ${
          compact ? 'py-2.5 px-4 text-xs' : 'py-3 px-4 text-xs'
        }`}
      >
        <span>
          {formattedPrice && formattedPrice !== 'Free'
            ? `Pay ${formattedPrice} via Razorpay.me`
            : 'Pay via Razorpay.me'}
        </span>
        <ExternalLink size={14} />
      </a>

      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full py-2.5 px-4 rounded-xl bg-secondary border border-border text-foreground font-semibold text-xs hover:bg-secondary/80 transition-all flex items-center justify-center gap-2"
      >
        <MessageCircle size={14} className="text-primary" />
        <span>Share Payment ID on WhatsApp</span>
      </a>

      <p className="text-[10px] text-muted flex items-start justify-center gap-1.5 text-center leading-relaxed pt-0.5">
        <ShieldCheck size={12} className="text-primary shrink-0 mt-0.5" />
        <span>
          Official Razorpay.me link. Access is enabled manually after admin verifies your payment in Razorpay Dashboard.
        </span>
      </p>
    </div>
  );
}
