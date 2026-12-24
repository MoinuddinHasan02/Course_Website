'use client';

import { Printer } from 'lucide-react';

export function PrintReceiptButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="px-4 py-3 rounded-xl bg-secondary border border-border text-foreground font-semibold text-xs hover:bg-secondary/80 transition-all inline-flex items-center justify-center gap-2 cursor-pointer print:hidden"
    >
      <Printer size={15} />
      <span>Print Receipt</span>
    </button>
  );
}
