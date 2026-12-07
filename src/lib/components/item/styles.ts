// Tailwind classes that both screens share. The font size is 16 px or more, so iOS does not zoom.
export const inputClass =
	'min-h-12 w-full border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive';

export const textareaClass = `${inputClass} min-h-28 py-2`;

export const bigButtonClass =
	'inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50';

export const primaryButtonClass = `${bigButtonClass} bg-primary text-primary-foreground hover:bg-primary/90`;
export const quietButtonClass = `${bigButtonClass} border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground`;
export const dangerButtonClass = `${bigButtonClass} bg-destructive text-white hover:bg-destructive/90`;
