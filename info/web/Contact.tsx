/** "email someone@…" as a link, or the public issues where no address is set. */
import { Link } from "../../ui";
import { CONTACT_EMAIL } from "./owner";

export function Contact() {
  return CONTACT_EMAIL ? (
    <>
      email <Link href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</Link>
    </>
  ) : (
    <>
      see <Link href="/support">Help and support</Link>
    </>
  );
}
