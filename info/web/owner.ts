/**
 * Who runs the site and how to reach them, as the privacy, terms and support
 * pages say it. Read from the build, never written here: the repository is
 * public and holds no personal details (CLAUDE.md). The release build gets
 * both from repository variables (docs/RELEASES.md). A build without them
 * says so in general words and points to GitHub.
 */
import { BRAND } from "../../site/shared/brand";
const said = (value: string | undefined) => value?.trim() || null;

/** The person responsible for the site: the data controller. */
export const OWNER_NAME = said(import.meta.env.VITE_SITE_OWNER);

/** Where a question reaches them. */
export const CONTACT_EMAIL = said(import.meta.env.VITE_CONTACT_EMAIL);

export const RUN_BY = OWNER_NAME
  ? `${BRAND.name} is a free site run by ${OWNER_NAME}, in Ireland`
  : `${BRAND.name} is a free site run by one person, in Ireland`;
