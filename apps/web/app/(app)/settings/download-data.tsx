"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { readApiError } from "@/lib/api/errors";

const FAILED = "Couldn't make the file. Check your connection and try again.";

/** Everything stored for the account, as one zip file: the data as JSON, and every photo. */
export function DownloadData() {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      // Through the API client, so an expired access token is refreshed first.
      const { data, error, response } = await api.GET(
        "/api/v1/account/export",
        { parseAs: "blob" },
      );
      if (!data) {
        toast.error(error ? readApiError(error).message : FAILED);
        return;
      }
      const name =
        /filename="([^"]+)"/.exec(
          response.headers.get("content-disposition") ?? "",
        )?.[1] ?? "wearwise.zip";
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" loading={busy} onClick={() => void download()}>
      <Download aria-hidden />
      Download my data
    </Button>
  );
}
