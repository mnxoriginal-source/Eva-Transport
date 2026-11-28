import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs after the user confirmed and the session was ended. */
  onSignedOut?: () => void;
}

/** "Are you sure you want to sign out?" – only the Sign out button ends the session. */
const SignOutDialog = ({ open, onOpenChange, onSignedOut }: Props) => {
  const { logout } = useAuth();
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);

  const confirm = async (e: React.MouseEvent) => {
    e.preventDefault(); // keep the dialog open until logout finishes
    setBusy(true);
    try {
      await logout();
    } finally {
      setBusy(false);
      onOpenChange(false);
      onSignedOut?.();
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("logout.confirmTitle")}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={confirm} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {busy && <Loader2 className="w-4 h-4 animate-spin me-2" />}
            {t("logout.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default SignOutDialog;
