import { useState } from "react";
import { Button } from "../../../ui";
import { ApiRequestError, useApi } from "../api";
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
import { issuesByField } from "../../shared/validate";
import { userInputSchema } from "../../../site/shared/validate";

interface Props {
  profile: Profile;
  onSaved: (profile: Profile) => void;
  /** With an ad up, buyers need a way to reach you, so the address stays. */
  requireContact: boolean;
}

/**
 * What buyers see of you, on the Profile tab. The handle is the community's,
 * so it is not asked for here, and a save that leaves it out keeps it.
 */
export default function ProfileForm({
  profile,
  onSaved,
  requireContact,
}: Props) {
  const api = useApi();
  const [form, setForm] = useState({
    displayName: profile.displayName,
    county: profile.county ?? "",
    contactEmail: profile.contactEmail ?? "",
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
      county: (form.county || null) as ProfileInput["county"],
      contactEmail: form.contactEmail || null,
      bio: form.bio || null,
    };
    const check = userInputSchema.safeParse(input);
    if (!check.success) return setErrors(issuesByField(check.error));
    if (requireContact && !check.data.contactEmail)
      return setErrors({
        contactEmail: "Add an email address, so buyers can reach you",
      });
    setErrors({});
    setBusy(true);
    try {
      const result = await api.saveProfile(input);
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
          label="Nickname"
          error={errors.displayName}
          htmlFor="profile-name"
        >
          <TextInput
            id="profile-name"
            value={form.displayName}
            onChange={(e) => set({ displayName: e.target.value })}
            maxLength={40}
            autoComplete="nickname"
          />
        </Field>
        <Field
          label="Home county"
          error={errors.county}
          htmlFor="profile-county"
        >
          <Select
            id="profile-county"
            value={form.county}
            onChange={(e) => set({ county: e.target.value })}
          >
            <option value="">Prefer not to say</option>
            {COUNTIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field
        label="Contact email"
        hint={"Members see it only when they ask for it on a listing"}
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
        label="About you"

        error={errors.bio}
        htmlFor="profile-bio"
      >
        <TextArea
          id="profile-bio"
          value={form.bio}
          onChange={(e) => set({ bio: e.target.value })}
          maxLength={400}
        />
      </Field>

      {errors._ && <Notice level="warn" alert title={errors._} />}
      {saved && <Notice title="Profile saved" />}
      <div className={shared.formActions()}>
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
