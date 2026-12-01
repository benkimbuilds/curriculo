import { Bookmark } from "lucide-react";

import { toggleGalleryBookmarkAction } from "@/modules/community/db-actions";

export function GalleryBookmarkButton({
  submissionId,
  bookmarked,
  interactive = true,
}: {
  submissionId: string;
  bookmarked: boolean;
  interactive?: boolean;
}) {
  if (!interactive) return null;

  const toggle = toggleGalleryBookmarkAction.bind(null, submissionId);

  return (
    <form action={toggle} className="gallery-bookmark-form">
      <button
        aria-label={bookmarked ? "Quitar proyecto de guardados" : "Guardar proyecto"}
        aria-pressed={bookmarked}
        className={`gallery-bookmark${bookmarked ? " is-bookmarked" : ""}`}
        title={bookmarked ? "Guardado" : "Guardar proyecto"}
        type="submit"
      >
        <Bookmark fill={bookmarked ? "currentColor" : "none"} size={15} />
      </button>
    </form>
  );
}
