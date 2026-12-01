"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

export function DeletedUserToast({ show }: { show: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!show) return;
    toast.success("Usuario eliminado permanentemente.");
    router.replace("/admin/usuarios");
  }, [show, router]);

  return null;
}
