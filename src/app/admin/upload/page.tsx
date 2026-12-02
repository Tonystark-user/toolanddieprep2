"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function UploadRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/subjects");
  }, [router]);

  return (
    <div className="p-8 text-center text-sm text-muted-foreground">
      Redirecting to Subject Webpage Editor…
    </div>
  );
}
