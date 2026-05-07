import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EmailSignup } from "./EmailSignup";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { useI18n } from "@/i18n/I18nContext";

interface EmailSignupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  country?: string;
}

export function EmailSignupDialog({ open, onOpenChange, country }: EmailSignupDialogProps) {
  const { locale } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 border-none bg-transparent shadow-none">
        <VisuallyHidden>
          <DialogTitle>{locale === "tr" ? "Haftalık trend özetleri al" : "Get weekly trend digests"}</DialogTitle>
          <DialogDescription>{locale === "tr" ? "E-posta bültenine abone olun" : "Subscribe to our email newsletter"}</DialogDescription>
        </VisuallyHidden>
        <EmailSignup country={country} />
      </DialogContent>
    </Dialog>
  );
}