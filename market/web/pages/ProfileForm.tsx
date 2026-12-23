import { useState } from "react";
import { Button, Checkbox } from "../../../ui";
import { tv } from "../../../ui/tv";
import { ApiRequestError, useApi } from "../api";
import { useMarketAuth } from "../auth";
import {
  Field,
  Notice,
  Select,
  TextArea,
  TextInput,
  errorMessage,
  sharedStyles,
} from "../components";
import { COUNTIES, type Profile, type ProfileInput } from "../../shared/types";
import { issuesByField, profileInputSchema } from "../../shared/validate";
import { userInputSchema } from "../../../site/shared/validate";
import * as marketCopy from "../../../copy/market";

export const profileFormStyles = tv({
  slots: {
    /** The line about who can see a contact detail, under the fields. */
    note: "m-0 text-body text-ink-muted",
  },
});

interface Props {
  profile: Profile;
  onSaved: (profile: Profile) => void;
  submitLabel?: string;
  /** Selling needs a way to reach you; nothing else on the site does. */
  requireContact?: boolean;
}

/** Edit your profile. Used inline before a first listing, where contact is asked for, and on the account page. */
export default function ProfileForm({
  profile,
  onSaved,
  submitLabel,
  requireContact = false,
}: Props) {
  const api = useApi();
  const auth = useMarketAuth();
  const [form, setForm] = useState({
    displayName: profile.displayName,
    handle: profile.handle,
    county: profile.county ?? "",
    // Offered only where contact is being asked for, never slipped into a plain save.
    contactEmail:
      profile.contactEmail ??
      (requireContact && !profile.contactPhone
        ? (auth.identity.email ?? "")
        : ""),
    contactPhone: profile.contactPhone ?? "",
    contactWhatsapp: profile.contactWhatsapp,
    bio: profile.bio ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setSaved(false);
  };

  const submit = async () => {
    const input: ProfileInput = {
      displayName: form.displayName,
      handle: form.handle,
      county: (form.county || null) as ProfileInput["county"],
      contactEmail: form.contactEmail || null,
      contactPhone: form.contactPhone || null,
      contactWhatsapp: form.contactWhatsapp,
      bio: form.bio || null,
    };
    const check = (
      requireContact ? profileInputSchema : userInputSchema
    ).safeParse(input);
    if (!check.success) return setErrors(issuesByField(check.error));
    setErrors({});
    setBusy(true);
    try {
      const result = await api.saveProfile(input);
      setForm((f) => ({ ...f, handle: result.handle }));
      setSaved(true);
      onSaved(result);
    } catch (e) {
      if (e instanceof ApiRequestError && e.details) setErrors(e.details);
      else setErrors({ _: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const shared = sharedStyles();
  const styles = profileFormStyles();

  return (
    <form
      className={shared.form()}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className={shared.formRow()}>
        <Field
          label={marketCopy.displayName}
          hint={marketCopy.shownOnYourListings}
          error={errors.displayName}
          htmlFor="profile-name"
        >
          <TextInput
            id="profile-name"
            value={form.displayName}
            onChange={(e) => set({ displayName: e.target.value })}
            maxLength={40}
            autoComplete="name"
          />
        </Field>
        <Field
          label={marketCopy.homeCounty}
          error={errors.county}
          htmlFor="profile-county"
        >
          <Select
            id="profile-county"
            value={form.county}
            onChange={(e) => set({ county: e.target.value })}
          >
            <option value="">{marketCopy.preferNotToSay}</option>
            {COUNTIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field
        label={marketCopy.handle}
        hint={marketCopy.howPeopleMentionYouLowercaseLetters}
        error={errors.handle}
        htmlFor="profile-handle"
      >
        <TextInput
          id="profile-handle"
          value={form.handle}
          onChange={(e) => set({ handle: e.target.value })}
          maxLength={30}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      <div className={shared.formRow()}>
        <Field
          label={marketCopy.contactEmail}
          hint={requireContact ? undefined : marketCopy.optionalUntilYouSell}
          error={errors.contactEmail}
          htmlFor="profile-email"
        >
          <TextInput
            id="profile-email"
            type="email"
            value={form.contactEmail}
            onChange={(e) => set({ contactEmail: e.target.value })}
            autoComplete="email"
          />
        </Field>
        <Field
          label={marketCopy.phone}
          hint="optional"
          error={errors.contactPhone}
          htmlFor="profile-phone"
        >
          <TextInput
            id="profile-phone"
            type="tel"
            value={form.contactPhone}
            onChange={(e) => set({ contactPhone: e.target.value })}
            autoComplete="tel"
            placeholder="087 123 4567"
          />
        </Field>
      </div>
      <Checkbox
        checked={form.contactWhatsapp}
        disabled={!form.contactPhone}
        onChange={(e) => set({ contactWhatsapp: e.target.checked })}
      >
        {marketCopy.buyersCanWhatsAppThisNumber}
      </Checkbox>
      <Field
        label={marketCopy.aboutYou}
        hint={marketCopy.shownOnYourSellerPage}
        error={errors.bio}
        htmlFor="profile-bio"
      >
        <TextArea
          id="profile-bio"
          value={form.bio}
          onChange={(e) => set({ bio: e.target.value })}
          maxLength={400}
          placeholder={marketCopy.whereYouRideWhatYouTend}
        />
      </Field>
      <p className={styles.note()}>{marketCopy.onlySignedInMembersCanSee}</p>
      {errors._ && <Notice level="warn" alert title={errors._} />}
      {saved && <Notice title={marketCopy.profileSaved} />}
      <div className={shared.formActions()}>
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? marketCopy.saving : (submitLabel ?? marketCopy.saveProfile)}
        </Button>
      </div>
    </form>
  );
}
