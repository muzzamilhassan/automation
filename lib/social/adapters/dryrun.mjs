// #132 Phase 1 (spec D6, EARS S1-5) — the ONLY adapter wired in Phase 1.
// It makes no network calls: it records that the publication would have been
// processed and parks it as held/shadow. Real platform adapters
// (facebook/instagram/tiktok) arrive in Phase 2+ behind the same interface:
//   process(publication) -> Promise<{ status, errorClass, detail, phase,
//                                     externalHandle?, externalPostId?, permalink? }>
export const name = 'dryrun';

export async function process(publication) {
  return {
    phase: 'dryrun',
    status: 'held',
    errorClass: 'shadow',
    detail: `shadow mode — would publish ${publication.source_kind} ${publication.source_video_id} to ${publication.platform}:${publication.account_ref}; nothing was posted`,
  };
}

export default { name, process };
